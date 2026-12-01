from datetime import UTC, date, datetime
from typing import Annotated, Any, Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    PlainSerializer,
    StringConstraints,
    model_validator,
)

Utc = Annotated[
    datetime,
    PlainSerializer(lambda value: value.astimezone(UTC).isoformat().replace("+00:00", "Z")),
]
Kind = Literal["sync", "analysis"]
RunStatus = Literal["queued", "running", "succeeded", "failed", "partial"]
Trigger = Literal["open", "manual", "scheduled", "upload", "retry", "resume"]
Decision = Literal["pending", "confirmed", "rejected"]
Classification = Literal["likely", "ambiguous", "early"]
Period = Literal["weekly", "biweekly", "monthly"]
View = Literal["main", "hidden", "rejected"]
PriceKind = Literal["unknown", "variable", "fixed"]
Action = Literal[
    "confirm",
    "reject",
    "clear_rejection",
    "hide",
    "unhide",
    "rename",
    "set_forecast",
    "clear_forecast",
]
ForecastSource = Literal["automatic", "manual"]
ScanMode = Literal["daily", "weekly", "monthly", "on_open", "manual"]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ErrorInfo(BaseModel):
    code: str
    message: str
    details: dict[str, Any] | None = None


class ErrorResponse(BaseModel):
    error: ErrorInfo


class Health(BaseModel):
    status: Literal["ok"]


class DemoCredentials(BaseModel):
    user_id: UUID
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_at: Utc


class Coverage(BaseModel):
    starts_on: date | None
    ends_on: date | None


class RunAccepted(BaseModel):
    run_id: UUID


class Run(BaseModel):
    id: UUID
    kind: Kind
    trigger: Trigger
    status: RunStatus
    attempts: int
    created_at: Utc
    finished_at: Utc | None
    input_version: int | None
    parent_run_id: UUID | None
    analysis_run_id: UUID | None
    retryable: bool
    error: ErrorInfo | None


class EngineState(BaseModel):
    coverage: Coverage
    calendar_timezone: str
    last_sync_at: Utc | None
    last_published_at: Utc | None
    input_version: int
    published_input_version: int | None
    has_unpublished_data: bool
    paused: bool
    active_runs: list[Run]
    latest_sync: Run | None
    latest_analysis: Run | None


class CsvImport(StrictModel):
    text: Annotated[str, Field(min_length=1, max_length=1_048_576)]
    version: Annotated[int, Field(strict=True, ge=1, le=2_147_483_647)]
    starts_on: date
    ends_on: date


class ActionInput(StrictModel):
    action: Action
    version: Annotated[int, Field(strict=True, ge=1)]
    name: (
        Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)] | None
    ) = None

    forecast_amount_minor: (
        Annotated[int, Field(strict=True, gt=0, le=9_007_199_254_740_991)] | None
    ) = None

    @model_validator(mode="after")
    def check_action_payload(self) -> "ActionInput":
        if (self.action == "rename") != (self.name is not None):
            raise ValueError("Указывайте name только для переименования.")
        if (self.action == "set_forecast") != (self.forecast_amount_minor is not None):
            raise ValueError("Указывайте forecast_amount_minor только при задании прогноза.")
        if self.name and "\0" in self.name:
            raise ValueError("Имя содержит недопустимый символ.")
        return self


class ScoreReason(BaseModel):
    code: str
    count: int | None = None
    points: int | None = None
    expected_windows: int | None = None
    total_deviation_days: int | None = None


class Forecast(BaseModel):
    expected_on: date
    window_start: date
    window_end: date
    amount_minor: int | None
    amount_source: ForecastSource | None = None
    currency: Literal["RUB"] = "RUB"
    is_waiting: bool


class SeriesSummary(BaseModel):
    id: UUID
    name: str
    merchant_name: str
    service_key: str | None
    decision: Decision
    status: Literal["pending", "active", "inactive", "hidden", "rejected"]
    classification: Classification | None
    eligible: bool
    period: Period
    regularity_score: Annotated[int, Field(ge=0, le=100)] | None
    subscription_score: Annotated[int, Field(ge=0, le=100)]
    reasons: list[ScoreReason]
    price_kind: PriceKind
    price_minor: int | None
    manual_forecast_minor: int | None = None
    currency: Literal["RUB"] = "RUB"
    possible_price_change: bool
    possible_setup_minor: int | None
    expected_misses: int
    allowed_actions: list[Action]
    version: int
    next_charge: Forecast | None


class Event(BaseModel):
    id: str
    subscription_id: UUID
    name: str
    kind: Literal["charge", "refund", "forecast"]
    date: date
    expected_on: date | None
    amount_minor: int | None
    currency: Literal["RUB"] = "RUB"
    related_event_id: str | None = None
    amount_source: ForecastSource | None = None
    is_waiting: bool = False


class HistoryEntry(Event):
    description: str | None = None
    mcc_code: str | None = None


class PriceHistoryEntry(BaseModel):
    starts_on: date
    amount_minor: int
    currency: Literal["RUB"] = "RUB"


class SeriesDetail(SeriesSummary):
    history: list[HistoryEntry]
    price_history: list[PriceHistoryEntry]


class Totals(BaseModel):
    actual_minor: int
    forecast_known_minor: int
    forecast_unknown_count: int
    forecast_manual_count: int = 0
    currency: Literal["RUB"] = "RUB"


class OfflineSnapshot(BaseModel):
    schema_version: Literal[1] = 1
    account_id: UUID
    saved_at: Utc
    month: str


class CalendarMonth(BaseModel):
    month: str
    timezone: str
    coverage: Coverage
    last_published_at: Utc | None
    stale: bool
    events: list[Event]
    totals: Totals
    offline_snapshot: OfflineSnapshot


class ScanSettingsOutput(BaseModel):
    mode: ScanMode
    next_run_at: Utc | None
    paused: bool
    inactivity_pause_days: Literal[60] = 60


class ScanSettingsInput(StrictModel):
    mode: ScanMode
