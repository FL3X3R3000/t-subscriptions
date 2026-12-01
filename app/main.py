import hashlib
import secrets
from datetime import date, timedelta
from typing import Annotated
from uuid import UUID

from fastapi import Depends, FastAPI, Header, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select, text
from sqlalchemy.exc import InterfaceError, OperationalError
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_session, now_utc, today_local
from app.errors import ServiceError, conflict, missing
from app.models import DemoSession, Job, ScanSettings, Series, SourceState, User
from app.schemas import (
    ActionInput,
    CalendarMonth,
    CsvImport,
    DemoCredentials,
    EngineState,
    ErrorInfo,
    ErrorResponse,
    Health,
    Run,
    RunAccepted,
    ScanSettingsInput,
    ScanSettingsOutput,
    SeriesDetail,
    SeriesSummary,
    View,
)
from app.source import csv_snapshot, fingerprint
from app.state import (
    ACTIVE,
    IDLE_LIMIT,
    lock_user,
    queue_analysis,
    queue_sync,
    receipt,
    scheduled_at,
    source_state,
    store_receipt,
    touch,
)
from app.views import (
    calendar_month,
    change_decision,
    coverage,
    owned_series,
    read_user,
    series_detail,
    summary,
)
from app.wake import notify_worker

app = FastAPI(
    title="Т-Подписки Backend",
    version="1.0.0-mvp",
    description="Демо API поиска подписок, решений пользователя и календаря.",
    responses={
        401: {"model": ErrorResponse, "description": "Демо-сессия отсутствует или истекла"},
        404: {"model": ErrorResponse, "description": "Запись недоступна"},
        409: {"model": ErrorResponse, "description": "Конфликт состояния или ключа запроса"},
        422: {"model": ErrorResponse, "description": "Ошибка валидации"},
        503: {"model": ErrorResponse, "description": "PostgreSQL недоступна"},
    },
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[item.strip() for item in settings.cors_origins.split(",") if item.strip()],
    allow_headers=["Authorization", "Content-Type", "Idempotency-Key"],
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
)

Db = Annotated[Session, Depends(get_session)]
Idempotency = Annotated[
    str,
    Header(alias="Idempotency-Key", min_length=1, max_length=128, pattern=r"^[a-zA-Z0-9_.:-]+$"),
]
bearer = HTTPBearer(auto_error=False)
Credentials = Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]


def respond_error(error: ServiceError) -> JSONResponse:
    body = ErrorResponse(
        error=ErrorInfo(code=error.code, message=error.message, details=error.details)
    )
    headers = {"WWW-Authenticate": "Bearer"} if error.status_code == 401 else None
    return JSONResponse(
        status_code=error.status_code, content=body.model_dump(mode="json"), headers=headers
    )


@app.exception_handler(ServiceError)
def service_error(_request: Request, error: ServiceError) -> JSONResponse:
    return respond_error(error)


@app.exception_handler(RequestValidationError)
def validation_error(_request: Request, error: RequestValidationError) -> JSONResponse:
    entries = [{"location": list(item["loc"]), "type": item["type"]} for item in error.errors()]
    return respond_error(
        ServiceError(422, "INVALID_REQUEST", "Проверьте параметры запроса.", {"fields": entries})
    )


@app.exception_handler(OperationalError)
@app.exception_handler(InterfaceError)
def db_error(_request: Request, _error: Exception) -> JSONResponse:
    return respond_error(
        ServiceError(503, "DATABASE_UNAVAILABLE", "База данных временно недоступна.")
    )


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def authorized(credentials: Credentials, session: Db) -> DemoSession:
    if credentials is None or len(credentials.credentials) > 128:
        raise ServiceError(401, "UNAUTHORIZED", "Нужна активная демо-сессия.")
    grant = session.get(DemoSession, token_digest(credentials.credentials))
    if grant is None or grant.expires_at <= now_utc():
        raise ServiceError(401, "UNAUTHORIZED", "Нужна активная демо-сессия.")
    return grant


def current_user(grant: Annotated[DemoSession, Depends(authorized)]) -> UUID:
    return grant.user_id


Owner = Annotated[UUID, Depends(current_user)]


def issue_token(session: Session, user_id: UUID) -> DemoCredentials:
    token = secrets.token_urlsafe(32)
    expires_at = now_utc() + timedelta(days=settings.session_days)
    session.add(DemoSession(token_hash=token_digest(token), user_id=user_id, expires_at=expires_at))
    return DemoCredentials(user_id=user_id, access_token=token, expires_at=expires_at)


def run_view(session: Session, job: Job) -> Run:
    child_id = None
    if job.kind == "sync":
        child_id = session.scalar(
            select(Job.id)
            .where(
                Job.parent_id == job.id,
                Job.kind == "analysis",
            )
            .order_by(Job.created_at, Job.id)
            .limit(1)
        )
    error = None
    if job.error_code and job.error_message:
        error = ErrorInfo(code=job.error_code, message=job.error_message, details=job.error_details)
    retryable = job.status == "failed" and job.error_code not in {
        "INVALID_SNAPSHOT",
        "SNAPSHOT_OUTDATED",
        "SNAPSHOT_VERSION_CONFLICT",
        "SOURCE_ALREADY_SELECTED",
    }
    return Run(
        id=job.id,
        kind=job.kind,
        trigger=job.trigger,
        status=job.status,
        attempts=job.attempts,
        created_at=job.created_at,
        finished_at=job.finished_at,
        input_version=job.input_version,
        parent_run_id=job.parent_id,
        analysis_run_id=child_id,
        retryable=retryable,
        error=error,
    )


def get_job(session: Session, user_id: UUID, run_id: UUID) -> Job:
    job = session.get(Job, run_id)
    if job is None or job.user_id != user_id:
        raise missing()
    return job


def save_command(session: Session, user_id: UUID, key: str, digest: str, job: Job) -> RunAccepted:
    result = RunAccepted(run_id=job.id)
    store_receipt(session, user_id, key, digest, result.model_dump(mode="json"))
    session.commit()
    notify_worker()
    return result


@app.get("/health", tags=["System"], response_model=Health)
def health() -> Health:
    return Health(status="ok")


@app.get("/health/db", tags=["System"], response_model=Health)
def health_db(session: Db) -> Health:
    session.execute(text("SELECT 1"))
    return Health(status="ok")


@app.post("/demo-sessions", tags=["Demo"], status_code=201)
def create_demo_session(session: Db) -> DemoCredentials:
    user = User()
    session.add(user)
    session.flush()
    touch(session, user.id)
    result = issue_token(session, user.id)
    session.commit()
    return result


@app.delete("/demo-sessions/current", tags=["Demo"], status_code=204)
def revoke_demo_session(
    grant: Annotated[DemoSession, Depends(authorized)], session: Db
) -> Response:
    session.delete(grant)
    session.commit()
    return Response(status_code=204)


@app.post("/sync-runs", tags=["Engine"], status_code=202)
def request_sync(session: Db, user_id: Owner, key: Idempotency) -> RunAccepted:
    digest = fingerprint("sync/open")
    lock_user(session, user_id)
    saved = receipt(session, user_id, key, digest)
    if saved:
        return RunAccepted.model_validate(saved.result)
    scan, resumed = touch(session, user_id)
    analyze = scan.mode == "on_open" or (resumed and scan.mode != "manual")
    job = queue_sync(session, user_id, "resume" if resumed else "open", analyze)
    return save_command(session, user_id, key, digest, job)


@app.post("/analysis-runs", tags=["Engine"], status_code=202)
def request_analysis(session: Db, user_id: Owner, key: Idempotency) -> RunAccepted:
    digest = fingerprint("analysis/manual")
    lock_user(session, user_id)
    saved = receipt(session, user_id, key, digest)
    if saved:
        return RunAccepted.model_validate(saved.result)
    touch(session, user_id)
    job = queue_sync(session, user_id, "manual", True)
    return save_command(session, user_id, key, digest, job)


@app.post("/imports", tags=["Engine"], status_code=202)
def request_import(body: CsvImport, session: Db, user_id: Owner, key: Idempotency) -> RunAccepted:
    payload = body.model_dump(mode="json")
    digest = fingerprint(["upload", payload])
    lock_user(session, user_id)
    saved = receipt(session, user_id, key, digest)
    if saved:
        return RunAccepted.model_validate(saved.result)
    csv_snapshot(body.text, body.version, body.starts_on, body.ends_on)
    if body.ends_on > today_local():
        raise ServiceError(422, "INVALID_SNAPSHOT", "Покрытие не может заканчиваться в будущем.")
    touch(session, user_id)
    job = queue_sync(session, user_id, "upload", True, {"csv": payload})
    return save_command(session, user_id, key, digest, job)


@app.get("/runs/{run_id}", tags=["Engine"])
def get_run(run_id: UUID, session: Db, user_id: Owner) -> Run:
    read_user(session, user_id)
    return run_view(session, get_job(session, user_id, run_id))


@app.post("/runs/{run_id}/retry", tags=["Engine"], status_code=202)
def retry_run(run_id: UUID, session: Db, user_id: Owner, key: Idempotency) -> RunAccepted:
    digest = fingerprint(["retry", run_id])
    lock_user(session, user_id)
    saved = receipt(session, user_id, key, digest)
    if saved:
        return RunAccepted.model_validate(saved.result)
    previous = get_job(session, user_id, run_id)
    if not run_view(session, previous).retryable:
        raise conflict("RUN_NOT_RETRYABLE", "Повтор для этой задачи недоступен.")
    touch(session, user_id)
    queued_retry = session.scalar(
        select(Job)
        .where(
            Job.parent_id == previous.id,
            Job.trigger == "retry",
            Job.status.in_(ACTIVE),
        )
        .limit(1)
    )
    if queued_retry is not None:
        return save_command(session, user_id, key, digest, queued_retry)
    if previous.kind == "analysis":
        job = queue_analysis(
            session, source_state(session, user_id), "retry", parent_id=previous.id
        )
    else:
        job = queue_sync(
            session,
            user_id,
            "retry",
            bool((previous.payload or {}).get("analyze")),
            previous.payload,
            previous.id,
        )
    return save_command(session, user_id, key, digest, job)


@app.get("/engine-state", tags=["Engine"])
def engine_state(session: Db, user_id: Owner) -> EngineState:
    read_user(session, user_id)
    state = session.get(SourceState, user_id)
    scan = session.get(ScanSettings, user_id)
    active = list(
        session.scalars(
            select(Job)
            .where(
                Job.user_id == user_id,
                Job.status.in_(ACTIVE),
            )
            .order_by(Job.created_at, Job.id)
        )
    )
    last = {
        kind: session.scalar(
            select(Job)
            .where(
                Job.user_id == user_id,
                Job.kind == kind,
            )
            .order_by(Job.created_at.desc(), Job.id.desc())
            .limit(1)
        )
        for kind in ("sync", "analysis")
    }
    return EngineState(
        coverage=coverage(state),
        calendar_timezone=settings.calendar_timezone,
        last_sync_at=state.synced_at if state else None,
        last_published_at=state.published_at if state else None,
        input_version=state.input_version if state else 0,
        published_input_version=state.published_input_version if state else None,
        has_unpublished_data=bool(state and state.input_version != state.published_input_version),
        paused=bool(scan and now_utc() - scan.active_at >= IDLE_LIMIT),
        active_runs=[run_view(session, job) for job in active],
        latest_sync=run_view(session, last["sync"]) if last["sync"] else None,
        latest_analysis=run_view(session, last["analysis"]) if last["analysis"] else None,
    )


@app.get("/findings", tags=["Subscriptions"])
def findings(session: Db, user_id: Owner) -> list[SeriesSummary]:
    read_user(session, user_id)
    items = session.scalars(
        select(Series)
        .where(
            Series.user_id == user_id,
            Series.decision == "pending",
            Series.eligible.is_(True),
        )
        .order_by(Series.regularity_score.desc().nulls_last(), Series.id)
    )
    today = today_local()
    return [summary(item, today) for item in items]


@app.get("/subscriptions", tags=["Subscriptions"])
def subscriptions(session: Db, user_id: Owner, view: View = "main") -> list[SeriesSummary]:
    read_user(session, user_id)
    decision = "rejected" if view == "rejected" else "confirmed"
    filters = [Series.user_id == user_id, Series.decision == decision]
    if view != "rejected":
        filters.append(Series.hidden.is_(view == "hidden"))
    items = session.scalars(
        select(Series).where(*filters).order_by(Series.merchant_name, Series.id)
    )
    today = today_local()
    return [summary(item, today) for item in items]


@app.get("/subscriptions/{series_id}", tags=["Subscriptions"])
def get_series(series_id: UUID, session: Db, user_id: Owner) -> SeriesDetail:
    read_user(session, user_id)
    return series_detail(session, owned_series(session, user_id, series_id))


@app.post("/subscriptions/{series_id}/actions", tags=["Subscriptions"])
def act(
    series_id: UUID, body: ActionInput, session: Db, user_id: Owner, key: Idempotency
) -> SeriesDetail:
    payload = body.model_dump(mode="json")
    if body.forecast_amount_minor is None:
        payload.pop("forecast_amount_minor")
    digest = fingerprint(["action", series_id, payload])
    lock_user(session, user_id)
    saved = receipt(session, user_id, key, digest)
    if saved:
        return SeriesDetail.model_validate(saved.result)
    item = owned_series(session, user_id, series_id)
    change_decision(session, item, source_state(session, user_id), body)
    scan, resumed = touch(session, user_id)
    if resumed:
        queue_sync(session, user_id, "resume", scan.mode != "manual")
    result = series_detail(session, item)
    store_receipt(session, user_id, key, digest, result.model_dump(mode="json"))
    session.commit()
    if resumed:
        notify_worker()
    return result


@app.get("/calendar", tags=["Calendar"])
def calendar(
    session: Db,
    user_id: Owner,
    month: Annotated[str, Query(pattern=r"^(19[0-9]{2}|20[0-9]{2}|2100)-(0[1-9]|1[0-2])$")],
) -> CalendarMonth:
    read_user(session, user_id)
    return calendar_month(session, user_id, date.fromisoformat(f"{month}-01"), today_local())


@app.get("/scan-settings", tags=["Settings"])
def get_scan_settings(session: Db, user_id: Owner) -> ScanSettingsOutput:
    read_user(session, user_id)
    scan = session.get(ScanSettings, user_id)
    if scan is None:
        return ScanSettingsOutput(mode="on_open", next_run_at=None, paused=False)
    paused = now_utc() - scan.active_at >= IDLE_LIMIT
    return ScanSettingsOutput(
        mode=scan.mode, next_run_at=None if paused else scan.next_run_at, paused=paused
    )


@app.patch("/scan-settings", tags=["Settings"])
def patch_scan_settings(body: ScanSettingsInput, session: Db, user_id: Owner) -> ScanSettingsOutput:
    lock_user(session, user_id)
    now = now_utc()
    scan, resumed = touch(session, user_id, now)
    if scan.mode != body.mode:
        scan.mode = body.mode
        scan.next_run_at = scheduled_at(body.mode, now)
    if resumed:
        queue_sync(session, user_id, "resume", body.mode != "manual")
    result = ScanSettingsOutput(mode=scan.mode, next_run_at=scan.next_run_at, paused=False)
    session.commit()
    if resumed:
        notify_worker()
    return result
