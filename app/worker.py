import logging
from dataclasses import dataclass
from datetime import date, timedelta
from threading import Event, Thread
from uuid import UUID, uuid4

from sqlalchemy import exists, or_, select, text
from sqlalchemy.orm import Session, aliased

from app.analysis import Plan, plan_analysis, write_plan
from app.config import settings
from app.db import SessionLocal, engine, now_utc, today_local
from app.errors import ServiceError
from app.models import Job, ScanSettings, Series, SeriesTransaction, Transaction
from app.schemas import ActionInput
from app.source import apply_snapshot, csv_snapshot, demo_snapshot
from app.state import (
    AUTOMATIC,
    IDLE_LIMIT,
    lock_user,
    queue_analysis,
    queue_sync,
    scheduled_at,
    source_state,
)
from app.views import change_decision
from app.wake import wait_for_work

log = logging.getLogger(__name__)
LEASE_DURATION = timedelta(seconds=45)
MAX_ATTEMPTS = 3
WORKER_LOCK = 914762810227


@dataclass(frozen=True)
class Claimed:
    id: UUID
    user_id: UUID
    kind: str
    token: UUID
    payload: dict


def claim() -> Claimed | None:
    now = now_utc()
    other = aliased(Job)
    with SessionLocal.begin() as session:
        while True:
            job = session.scalar(
                select(Job)
                .where(
                    or_(
                        (Job.status == "queued") & (Job.available_at <= now),
                        (Job.status == "running") & (Job.lease_until <= now),
                    ),
                    ~exists(
                        select(other.id).where(
                            other.id != Job.id,
                            other.user_id == Job.user_id,
                            other.status == "running",
                            other.lease_until > now,
                        )
                    ),
                )
                .order_by(Job.available_at, Job.created_at, Job.id)
                .limit(1)
                .with_for_update(skip_locked=True)
            )
            if job is None:
                return None
            if job.attempts >= MAX_ATTEMPTS:
                finish(job, "failed", "LEASE_EXPIRED", "Исполнитель прервался. Запустите повтор.")
                session.flush()
                continue
            job.status = "running"
            job.attempts += 1
            job.lease_token = uuid4()
            job.lease_until = now + LEASE_DURATION
            return Claimed(job.id, job.user_id, job.kind, job.lease_token, dict(job.payload or {}))


def lock_job(session: Session, claimed: Claimed) -> Job | None:
    job = session.scalar(select(Job).where(Job.id == claimed.id).with_for_update())
    if job is None or job.lease_token != claimed.token or job.status != "running":
        return None
    return job if job.lease_until > now_utc() else None


def finish(
    job: Job,
    status: str,
    code: str | None = None,
    message: str | None = None,
    details: dict | None = None,
) -> None:
    job.status = status
    job.error_code = code
    job.error_message = message
    job.error_details = details
    job.finished_at = now_utc()
    job.lease_until = None
    job.lease_token = None


def backoff(job: Job, code: str, message: str) -> None:
    job.status = "queued"
    job.lease_until = None
    job.lease_token = None
    job.error_code = code
    job.error_message = message
    job.available_at = now_utc() + timedelta(seconds=2**job.attempts)


def import_source(claimed: Claimed) -> None:
    today = today_local()
    snapshot = None
    csv_data = claimed.payload.get("csv")
    if csv_data:
        snapshot = csv_snapshot(
            csv_data["text"],
            csv_data["version"],
            date.fromisoformat(csv_data["starts_on"]),
            date.fromisoformat(csv_data["ends_on"]),
        )
    else:
        with SessionLocal() as session:
            adapter = source_state(session, claimed.user_id).adapter
        if adapter != "csv":
            snapshot = demo_snapshot(settings.demo_snapshot_path, today)
    if snapshot and snapshot.ends_on > today:
        raise ServiceError(422, "INVALID_SNAPSHOT", "Покрытие не может заканчиваться в будущем.")
    with SessionLocal.begin() as session:
        job = lock_job(session, claimed)
        if job is None:
            return
        lock_user(session, claimed.user_id)
        if job.lease_until <= now_utc():
            return
        state = source_state(session, claimed.user_id)
        if snapshot:
            apply_snapshot(session, state, snapshot)
        should_analyze = state.published_input_version is None or bool(
            claimed.payload.get("analyze")
        )
        job.input_version = state.input_version
        finish(job, "succeeded")
        job.payload = None
        if should_analyze:
            queue_analysis(session, state, job.trigger, parent_id=job.id)


def read_plan(claimed: Claimed) -> tuple[Plan | None, int, int]:
    with SessionLocal.begin() as session:
        lock_user(session, claimed.user_id)
        state = source_state(session, claimed.user_id)
        versions = state.input_version, state.decisions_version
        if state.coverage_start is None or state.coverage_end is None:
            return None, *versions
        starts_on, ends_on = state.coverage_start, state.coverage_end
        series = list(session.scalars(select(Series).where(Series.user_id == claimed.user_id)))
        links = list(
            session.scalars(
                select(SeriesTransaction)
                .where(SeriesTransaction.user_id == claimed.user_id)
                .order_by(SeriesTransaction.transaction_id)
            )
        )
        operations = list(
            session.scalars(
                select(Transaction)
                .where(Transaction.user_id == claimed.user_id)
                .order_by(Transaction.transaction_date, Transaction.id)
            )
        )
    return plan_analysis(series, links, operations, starts_on, ends_on, today_local()), *versions


def analyze(claimed: Claimed) -> None:
    plan, input_version, decisions_version = read_plan(claimed)
    if plan is None:
        raise ServiceError(409, "SOURCE_NOT_READY", "Сначала загрузите операции.")
    with SessionLocal.begin() as session:
        job = lock_job(session, claimed)
        if job is None:
            return
        lock_user(session, claimed.user_id)
        if job.lease_until <= now_utc():
            return
        state = source_state(session, claimed.user_id)
        if (input_version, decisions_version) != (state.input_version, state.decisions_version):
            job.attempts -= 1
            backoff(job, "INPUT_CHANGED", "Данные изменились. Анализ будет повторён.")
            return
        write_plan(session, claimed.user_id, plan)
        if state.adapter == "demo" and state.published_at is None:
            # Show confirmed spending in the first demo publication.
            session.flush()
            seeded = session.scalars(
                select(Series)
                .join(SeriesTransaction, SeriesTransaction.series_id == Series.id)
                .join(Transaction, Transaction.id == SeriesTransaction.transaction_id)
                .where(
                    Series.user_id == claimed.user_id,
                    Series.eligible.is_(True),
                    Series.decision == "pending",
                    Transaction.external_id.in_(
                        (
                            "tsubs-demo-kion-20261201",
                            "tsubs-demo-20261202-0131",
                            "tsubs-demo-plus-20261202",
                            "tsubs-demo-20261202-0122",
                            "tsubs-demo-20261202-0127",
                        )
                    ),
                )
            )
            for item in seeded.unique():
                change_decision(
                    session, item, state, ActionInput(action="confirm", version=item.version)
                )
        state.published_input_version = input_version
        state.published_at = now_utc()
        job.input_version = input_version
        finish(
            job,
            "partial" if plan.partial_groups else "succeeded",
            "MATCHING_LIMIT" if plan.partial_groups else None,
            "Часть групп превышает предел анализа." if plan.partial_groups else None,
            {"group_count": plan.partial_groups} if plan.partial_groups else None,
        )


def record_failure(claimed: Claimed, error: Exception) -> None:
    code = "IMPORT_FAILED" if claimed.kind == "sync" else "ANALYSIS_FAILED"
    message = (
        "Импорт не завершился."
        if claimed.kind == "sync"
        else "Операции сохранены. Анализ не завершился."
    )
    with SessionLocal.begin() as session:
        job = lock_job(session, claimed)
        if job is None:
            return
        if isinstance(error, ServiceError):
            finish(job, "failed", error.code, error.message, error.details)
        elif job.attempts >= MAX_ATTEMPTS:
            finish(job, "failed", code, message)
        else:
            backoff(job, code, message)


def renew_lease(claimed: Claimed, stop: Event) -> None:
    interval = LEASE_DURATION.total_seconds() / 3
    while not stop.wait(interval):
        try:
            with SessionLocal.begin() as session:
                job = lock_job(session, claimed)
                if job is None:
                    return
                job.lease_until = now_utc() + LEASE_DURATION
        except Exception as error:
            log.warning("Lease renewal failed for %s (%s)", claimed.id, type(error).__name__)


def process(claimed: Claimed) -> None:
    stop = Event()
    heartbeat = Thread(target=renew_lease, args=(claimed, stop), daemon=True)
    heartbeat.start()
    try:
        if claimed.kind == "sync":
            import_source(claimed)
        else:
            analyze(claimed)
    except Exception as error:
        log.warning("Job %s failed (%s)", claimed.id, type(error).__name__)
        record_failure(claimed, error)
    finally:
        stop.set()
        heartbeat.join(timeout=1)


def tick_scheduler() -> None:
    now = now_utc()
    with SessionLocal() as read:
        owners = list(
            read.scalars(
                select(ScanSettings.user_id)
                .where(
                    ScanSettings.mode.in_(AUTOMATIC),
                    ScanSettings.next_run_at <= now,
                    ScanSettings.active_at > now - IDLE_LIMIT,
                )
                .limit(100)
            )
        )
    for user_id in owners:
        with SessionLocal.begin() as session:
            lock_user(session, user_id)
            scan = session.get(ScanSettings, user_id)
            if (
                scan.mode not in AUTOMATIC
                or scan.next_run_at is None
                or scan.next_run_at > now
                or scan.active_at <= now - IDLE_LIMIT
            ):
                continue
            queue_sync(session, user_id, "scheduled", True)
            scan.next_run_at = scheduled_at(scan.mode, now)


def run_forever() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as connection:
        if not connection.scalar(text("SELECT pg_try_advisory_lock(:key)"), {"key": WORKER_LOCK}):
            raise SystemExit("Another worker already owns the scheduler lock.")
        try:
            while True:
                try:
                    tick_scheduler()
                    claimed = claim()
                    if claimed is not None:
                        process(claimed)
                        continue
                except Exception as error:
                    log.error("Worker iteration failed (%s)", type(error).__name__)
                    connection.execute(text("SELECT 1"))
                wait_for_work()
        finally:
            if not connection.invalidated:
                connection.execute(text("SELECT pg_advisory_unlock(:key)"), {"key": WORKER_LOCK})


if __name__ == "__main__":
    run_forever()
