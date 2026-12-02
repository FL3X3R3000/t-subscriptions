import csv
import hashlib
import io
import json
import re
from collections import Counter
from dataclasses import asdict, dataclass, fields
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import now_utc
from app.errors import ServiceError, conflict
from app.models import SourceState, Transaction

CSV_FIELDS = ("id", "date", "amount", "merchant_name", "mcc_code", "description")
AMOUNT = re.compile(r"[+-]?[0-9]{1,17}(?:\.[0-9]{1,2})?")
MAX_ROWS = 10_000
MAX_CSV = 1_048_576
HISTORY_LIMIT_DAYS = 366 * 4
SOURCE = "demo_csv"


@dataclass(frozen=True)
class Operation:
    external_id: str
    transaction_date: date
    amount_minor: int
    merchant_name: str | None
    mcc_code: str | None
    description: str | None
    service_key: str | None = None
    auto_renewal: bool = False
    refund_of_external_id: str | None = None


@dataclass(frozen=True)
class Snapshot:
    version: int
    starts_on: date
    ends_on: date
    adapter: str
    rows: tuple[Operation, ...]

    @property
    def digest(self) -> str:
        canonical = sorted(self.rows, key=lambda row: row.external_id)
        return fingerprint([self.starts_on, self.ends_on, [asdict(row) for row in canonical]])


def fingerprint(data: object) -> str:
    canonical = json.dumps(
        data, ensure_ascii=False, sort_keys=True, default=str, separators=(",", ":")
    )
    return hashlib.sha256(canonical.encode()).hexdigest()


def invalid(message: str, **details: object) -> ServiceError:
    return ServiceError(422, "INVALID_SNAPSHOT", message, details or None)


def validate_bounds(starts_on: date, ends_on: date) -> None:
    if (
        not date(1900, 1, 1) <= starts_on <= ends_on <= date(2100, 12, 31)
        or (ends_on - starts_on).days > HISTORY_LIMIT_DAYS
    ):
        raise invalid("Проверьте даты покрытия. Максимальный диапазон — четыре года.")


def parse_csv(text: str) -> tuple[Operation, ...]:
    if len(text.encode("utf-8")) > MAX_CSV:
        raise invalid("CSV превышает 1 МиБ.")
    reader = csv.DictReader(io.StringIO(text.removeprefix("\ufeff"), newline=""), strict=True)
    operations: dict[str, Operation] = {}
    try:
        if tuple(reader.fieldnames or ()) != CSV_FIELDS:
            raise invalid(
                "Порядок колонок CSV отличается от ожидаемого.", expected_columns=list(CSV_FIELDS)
            )
        for row in reader:
            line = reader.line_num
            if line > MAX_ROWS + 1:
                raise invalid("CSV содержит слишком много строк.", line=line)
            if None in row or None in row.values() or any("\0" in value for value in row.values()):
                raise invalid("Неверное число колонок или недопустимый символ.", line=line)
            external_id = row["id"].strip()
            amount = row["amount"].strip()
            if not external_id or len(external_id) > 128:
                raise invalid("ID операции должен содержать от 1 до 128 символов.", line=line)
            if not AMOUNT.fullmatch(amount):
                raise invalid(
                    "Ожидается сумма с десятичной точкой и максимум двумя знаками.", line=line
                )
            amount_minor = int(Decimal(amount) * 100)
            if not -(2**63) < amount_minor < 2**63:
                raise invalid("Сумма выходит за допустимый диапазон.", line=line)
            raw_date = row["date"].strip()
            try:
                booked_on = date.fromisoformat(raw_date)
            except ValueError as error:
                raise invalid("Ожидается дата YYYY-MM-DD.", line=line) from error
            if booked_on.isoformat() != raw_date:
                raise invalid("Ожидается дата YYYY-MM-DD.", line=line)
            operation = Operation(
                external_id,
                booked_on,
                amount_minor,
                row["merchant_name"].strip() or None,
                row["mcc_code"].strip() or None,
                row["description"].strip() or None,
            )
            if external_id in operations and operations[external_id] != operation:
                raise invalid(
                    "У одного ID разные данные в этом CSV.", line=line, external_id=external_id
                )
            operations[external_id] = operation
    except csv.Error as error:
        raise invalid("Ошибка чтения CSV.", line=reader.line_num) from error
    return tuple(operations.values())


def csv_snapshot(csv_text: str, version: int, starts_on: date, ends_on: date) -> Snapshot:
    validate_bounds(starts_on, ends_on)
    rows = parse_csv(csv_text)
    for row in rows:
        if not starts_on <= row.transaction_date <= ends_on:
            raise invalid(
                "Операция находится за пределами заявленного покрытия.", external_id=row.external_id
            )
    return Snapshot(version, starts_on, ends_on, "csv", rows)


def demo_snapshot(path: Path, today: date) -> Snapshot:
    from app.detection import month_date, month_index

    text = path.read_text(encoding="utf-8")
    if path.suffix.lower() == ".csv":
        rows = tuple(row for row in parse_csv(text) if row.transaction_date <= today)
        starts_on = min((row.transaction_date for row in rows), default=today)
        return Snapshot(today.toordinal(), starts_on, today, "demo", rows)

    fixtures = json.loads(text)
    rows: list[Operation] = []
    for item in fixtures["charges"]:
        period = item["period"]
        if period == "monthly":
            dates = [
                month_date(month_index(today) + offset, item["day"])
                for offset in range(-item["count"], 1)
            ]
            dates = [booked for booked in dates if booked <= today][-item["count"] :]
        else:
            days_since_anchor = (today - date(2024, 1, 1)).days % period
            last = today - timedelta(days=days_since_anchor)
            dates = [last - timedelta(days=i * period) for i in reversed(range(item["count"]))]
        for booked in dates:
            rows.append(
                Operation(
                    f"{item['key']}-{booked}",
                    booked,
                    -item["amount_minor"],
                    item["merchant"],
                    item.get("mcc"),
                    item["description"],
                    item["key"],
                    item.get("auto_renewal", False),
                )
            )
    for item in fixtures["linked_refunds"]:
        original = next(
            (
                row
                for row in reversed(rows)
                if row.service_key == item["service_key"]
                and row.amount_minor < 0
                and row.transaction_date + timedelta(days=item["delay_days"]) <= today
            ),
            None,
        )
        if original is None:
            continue
        refunded = original.transaction_date + timedelta(days=item["delay_days"])
        rows.append(
            Operation(
                f"refund-{original.external_id}",
                refunded,
                item["refund_minor"],
                original.merchant_name,
                None,
                "Связанный возврат",
                refund_of_external_id=original.external_id,
            )
        )
    return Snapshot(today.toordinal(), today - timedelta(days=365), today, "demo", tuple(rows))


def apply_snapshot(session: Session, state: SourceState, snapshot: Snapshot) -> None:
    if state.adapter and state.adapter != snapshot.adapter:
        raise conflict("SOURCE_ALREADY_SELECTED", "Для этого демо-аккаунта уже выбран источник.")
    if snapshot.version < state.snapshot_version:
        raise conflict("SNAPSHOT_OUTDATED", "Версия снимка старее уже сохранённой.")
    if snapshot.version == state.snapshot_version:
        if snapshot.digest != state.snapshot_digest:
            raise conflict(
                "SNAPSHOT_VERSION_CONFLICT", "У сохранённой версии снимка другое содержимое."
            )
        state.synced_at = now_utc()
        return
    if state.coverage_start is not None and state.coverage_end is not None:
        offset = timedelta(days=1)
        if (
            snapshot.starts_on > state.coverage_end + offset
            or snapshot.ends_on < state.coverage_start - offset
        ):
            raise invalid("Новый диапазон покрытия отделён от уже сохранённого.")
    previous = {
        row.external_id: row
        for row in session.scalars(
            select(Transaction).where(
                Transaction.user_id == state.user_id, Transaction.source == SOURCE
            )
        )
    }
    source_fields = [
        field.name for field in fields(Operation) if field.name != "refund_of_external_id"
    ]
    changed = False
    for item in snapshot.rows:
        transaction = previous.get(item.external_id)
        if transaction is None:
            transaction = Transaction(
                user_id=state.user_id, source=SOURCE, external_id=item.external_id
            )
            session.add(transaction)
            previous[item.external_id] = transaction
            changed = True
        for name in source_fields:
            value = getattr(item, name)
            if getattr(transaction, name) != value:
                setattr(transaction, name, value)
                changed = True
    if len(previous) > MAX_ROWS:
        raise invalid("Один демо-аккаунт поддерживает не более 10 000 операций.")
    session.flush()
    for item in snapshot.rows:
        transaction = previous[item.external_id]
        original = previous.get(item.refund_of_external_id or "")
        if item.refund_of_external_id and (
            original is None
            or original.amount_minor >= 0
            or item.amount_minor <= 0
            or original.transaction_date > item.transaction_date
        ):
            raise invalid("Не удалось проверить связь возврата.", external_id=item.external_id)
        refund_of_id = original.id if original else None
        if transaction.refund_of_id != refund_of_id:
            transaction.refund_of_id = refund_of_id
            changed = True
    returned: Counter[UUID] = Counter()
    operations_by_id = {row.id: row for row in previous.values()}
    for transaction in previous.values():
        if transaction.refund_of_id:
            original = operations_by_id[transaction.refund_of_id]
            if (
                transaction.amount_minor <= 0
                or transaction.transaction_date < original.transaction_date
            ):
                raise invalid("Даты или суммы связанного возврата противоречат исходной операции.")
            returned[original.id] += transaction.amount_minor
            if returned[original.id] > -original.amount_minor:
                raise invalid("Связанные возвраты превышают исходное списание.")
    starts_on = min(snapshot.starts_on, state.coverage_start or snapshot.starts_on)
    ends_on = max(snapshot.ends_on, state.coverage_end or snapshot.ends_on)
    validate_bounds(starts_on, ends_on)
    if changed or (starts_on, ends_on) != (state.coverage_start, state.coverage_end):
        state.input_version += 1
    state.adapter = snapshot.adapter
    state.coverage_start = starts_on
    state.coverage_end = ends_on
    state.snapshot_version = snapshot.version
    state.snapshot_digest = snapshot.digest
    state.synced_at = now_utc()
