from datetime import datetime, timedelta
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import calendar_zone
from app.db import now_utc
from app.detection import month_date, month_index
from app.errors import conflict, missing
from app.models import Job, RequestReceipt, ScanSettings, SourceState, User

AUTOMATIC = {"daily", "weekly", "monthly"}
ACTIVE = ("queued", "running")
IDLE_LIMIT = timedelta(days=60)


def lock_user(session: Session, user_id: UUID) -> None:
    if session.scalar(select(User.id).where(User.id == user_id).with_for_update()) is None:
        raise missing()


def source_state(session: Session, user_id: UUID) -> SourceState:
    state = session.get(SourceState, user_id)
    if state is None:
        state = SourceState(
            user_id=user_id, snapshot_version=0, input_version=0, decisions_version=0
        )
        session.add(state)
    return state


def scheduled_at(mode: str, now: datetime) -> datetime | None:
    localized = now.astimezone(calendar_zone)
    if mode == "monthly":
        next_date = month_date(month_index(localized.date()) + 1, 1)
    elif mode in {"daily", "weekly"}:
        next_date = localized.date() + timedelta(days=1 if mode == "daily" else 7)
    else:
        return None
    return datetime.combine(next_date, datetime.min.time().replace(hour=9), tzinfo=calendar_zone)


def touch(
    session: Session, user_id: UUID, now: datetime | None = None
) -> tuple[ScanSettings, bool]:
    moment = now or now_utc()
    scan = session.get(ScanSettings, user_id)
    resumed = False
    if scan is None:
        scan = ScanSettings(user_id=user_id, mode="on_open", active_at=moment)
        session.add(scan)
    else:
        resumed = moment - scan.active_at >= IDLE_LIMIT
        scan.active_at = moment
        if resumed:
            scan.next_run_at = scheduled_at(scan.mode, moment)
    return scan, resumed


def receipt(session: Session, user_id: UUID, key: str, request_hash: str) -> RequestReceipt | None:
    saved = session.get(RequestReceipt, (user_id, key))
    if saved and saved.request_hash != request_hash:
        raise conflict("IDEMPOTENCY_CONFLICT", "Этот ключ уже связан с другим запросом.")
    return saved


def store_receipt(
    session: Session, user_id: UUID, key: str, request_hash: str, result: dict
) -> None:
    session.add(RequestReceipt(user_id=user_id, key=key, request_hash=request_hash, result=result))


def queue_sync(
    session: Session,
    user_id: UUID,
    trigger: str,
    analyze: bool,
    payload: dict | None = None,
    parent_id: UUID | None = None,
) -> Job:
    if payload is None and parent_id is None:
        candidates = session.scalars(
            select(Job)
            .where(
                Job.user_id == user_id,
                Job.kind == "sync",
                Job.status.in_(ACTIVE),
            )
            .order_by(Job.created_at, Job.id)
        )
        for job in candidates:
            parameters = job.payload or {}
            if not parameters.get("csv") and (parameters.get("analyze") or not analyze):
                return job
    parameters = {**(payload or {}), "analyze": analyze}
    job = Job(
        user_id=user_id,
        kind="sync",
        trigger=trigger,
        payload=parameters,
        parent_id=parent_id,
        available_at=now_utc(),
    )
    session.add(job)
    session.flush()
    return job


def queue_analysis(
    session: Session, state: SourceState, trigger: str, parent_id: UUID | None = None
) -> Job:
    job = Job(
        user_id=state.user_id,
        kind="analysis",
        trigger=trigger,
        parent_id=parent_id,
        input_version=state.input_version,
        available_at=now_utc(),
    )
    session.add(job)
    session.flush()
    return job
