from datetime import date, timedelta
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.db import now_utc, today_local
from app.detection import Schedule, month_date, month_index
from app.errors import conflict, missing
from app.models import (
    DecisionEvent,
    PriceSegment,
    Series,
    SeriesRefund,
    SeriesTransaction,
    SourceState,
    Transaction,
    User,
)
from app.schemas import (
    Action,
    ActionInput,
    CalendarMonth,
    Coverage,
    Event,
    Forecast,
    HistoryEntry,
    OfflineSnapshot,
    PriceHistoryEntry,
    SeriesDetail,
    SeriesSummary,
    Totals,
)

FACT_PREFIX = "fact:"


def read_user(session: Session, user_id: UUID) -> None:
    if session.scalar(select(User.id).where(User.id == user_id).with_for_update(read=True)) is None:
        raise missing()


def owned_series(session: Session, user_id: UUID, series_id: UUID) -> Series:
    item = session.get(Series, series_id)
    if item is None or item.user_id != user_id:
        raise missing()
    return item


def allowed_actions(item: Series) -> list[Action]:
    if item.decision == "rejected":
        return ["clear_rejection", "rename"]
    if item.decision == "confirmed":
        actions: list[Action] = ["unhide" if item.hidden else "hide", "reject", "rename"]
        if item.active and not item.hidden:
            actions.append("set_forecast")
        if item.manual_forecast_minor is not None:
            actions.append("clear_forecast")
        return actions
    return ["confirm", "reject", "rename"] if item.eligible else ["rename"]


def change_decision(
    session: Session, item: Series, state: SourceState, change: ActionInput
) -> None:
    if change.version != item.version:
        raise conflict(
            "VERSION_CONFLICT",
            "Карточка обновилась. Получите свежую версию.",
            current_version=item.version,
        )
    if change.action not in allowed_actions(item):
        raise conflict("ACTION_UNAVAILABLE", "Действие недоступно в текущем состоянии карточки.")
    if change.action == "confirm":
        item.decision = "confirmed"
    elif change.action == "reject":
        item.decision = "rejected"
        item.hidden = False
        item.manual_forecast_minor = None
    elif change.action == "clear_rejection":
        item.decision = "pending"
    elif change.action in {"hide", "unhide"}:
        item.hidden = change.action == "hide"
    elif change.action == "rename":
        item.nickname = change.name
    elif change.action == "set_forecast":
        item.manual_forecast_minor = change.forecast_amount_minor
    elif change.action == "clear_forecast":
        item.manual_forecast_minor = None
    item.version += 1
    state.decisions_version += 1
    session.add(
        DecisionEvent(
            user_id=item.user_id,
            series_id=item.id,
            action=change.action,
            name=change.name,
            forecast_amount_minor=change.forecast_amount_minor,
            version=item.version,
        )
    )


def coverage(state: SourceState | None) -> Coverage:
    return Coverage(
        starts_on=state.coverage_start if state else None,
        ends_on=state.coverage_end if state else None,
    )


def display_name(item: Series) -> str:
    return item.nickname or item.merchant_name


def forecast_for(item: Series, expected_on: date, today: date) -> Forecast:
    tolerance = timedelta(days=Schedule(item.period, item.anchor).tolerance)
    return Forecast(
        expected_on=expected_on,
        window_start=expected_on - tolerance,
        window_end=expected_on + tolerance,
        amount_minor=item.manual_forecast_minor
        if item.manual_forecast_minor is not None
        else item.price_minor,
        amount_source=(
            "manual"
            if item.manual_forecast_minor is not None
            else "automatic"
            if item.price_minor is not None
            else None
        ),
        is_waiting=expected_on < today <= expected_on + tolerance,
    )


def summary(item: Series, today: date) -> SeriesSummary:
    forecast = None
    if item.active and not item.hidden and item.decision != "rejected" and item.next_window:
        potential = forecast_for(item, item.next_window, today)
        if potential.window_end >= today:
            forecast = potential
    if item.decision == "pending":
        status = "pending"
    elif item.decision == "rejected":
        status = "rejected"
    elif item.hidden:
        status = "hidden"
    else:
        status = "active" if item.active else "inactive"
    return SeriesSummary(
        id=item.id,
        name=display_name(item),
        merchant_name=item.merchant_name,
        service_key=item.service_key,
        decision=item.decision,
        status=status,
        classification=item.classification,
        eligible=item.eligible,
        period=item.period,
        regularity_score=item.regularity_score,
        subscription_score=item.subscription_score,
        reasons=item.reasons,
        price_kind=item.price_kind,
        price_minor=item.price_minor,
        manual_forecast_minor=item.manual_forecast_minor,
        possible_price_change=item.price_pending,
        possible_setup_minor=item.possible_setup_minor,
        expected_misses=item.missed_windows,
        allowed_actions=allowed_actions(item),
        version=item.version,
        next_charge=forecast,
    )


def event_from_link(item: Series, link: SeriesTransaction | SeriesRefund) -> Event:
    charge = isinstance(link, SeriesTransaction)
    return Event(
        id=FACT_PREFIX + str(link.transaction_id),
        subscription_id=item.id,
        name=display_name(item),
        kind="charge" if charge else "refund",
        date=link.booked_on,
        expected_on=link.expected_on if charge else None,
        amount_minor=link.amount_minor,
        related_event_id=None if charge else FACT_PREFIX + str(link.charge_id),
    )


def series_detail(session: Session, item: Series) -> SeriesDetail:
    history = []
    for model in (SeriesTransaction, SeriesRefund):
        entries = session.execute(
            select(model, Transaction)
            .join(Transaction, model.transaction_id == Transaction.id)
            .where(model.series_id == item.id)
        )
        for link, operation in entries:
            history.append(
                HistoryEntry(
                    **event_from_link(item, link).model_dump(),
                    description=operation.description,
                    mcc_code=operation.mcc_code,
                )
            )
    history.sort(key=lambda row: (row.date, row.id), reverse=True)
    prices = session.scalars(
        select(PriceSegment)
        .where(PriceSegment.series_id == item.id)
        .order_by(PriceSegment.starts_on)
    )
    return SeriesDetail(
        **summary(item, today_local()).model_dump(),
        history=history,
        price_history=[
            PriceHistoryEntry(starts_on=row.starts_on, amount_minor=row.amount_minor)
            for row in prices
        ],
    )


def calendar_month(session: Session, user_id: UUID, start: date, today: date) -> CalendarMonth:
    end = month_date(month_index(start) + 1, 1)
    state = session.get(SourceState, user_id)
    confirmed = {
        row.id: row
        for row in session.scalars(
            select(Series).where(
                Series.user_id == user_id,
                Series.decision == "confirmed",
            )
        )
    }
    events: list[Event] = []
    for model in (SeriesTransaction, SeriesRefund):
        facts = session.scalars(
            select(model).where(
                model.user_id == user_id,
                model.booked_on >= start,
                model.booked_on < end,
                model.series_id.in_(confirmed),
            )
        )
        events.extend(event_from_link(confirmed[link.series_id], link) for link in facts)
    occupied = set(
        session.execute(
            select(
                SeriesTransaction.series_id,
                SeriesTransaction.expected_on,
            ).where(
                SeriesTransaction.user_id == user_id,
                SeriesTransaction.expected_on >= start - timedelta(days=3),
                SeriesTransaction.expected_on < end,
                SeriesTransaction.series_id.in_(confirmed),
            )
        ).all()
    )
    for item in confirmed.values():
        if item.hidden or not item.active or item.next_window is None or item.next_window >= end:
            continue
        schedule = Schedule(item.period, item.anchor)
        expected = item.next_window
        margin = timedelta(days=schedule.tolerance)
        earliest = max(start, today) - margin
        if expected < earliest:
            expected = schedule.advance(expected, max(0, schedule.count(expected, earliest) - 1))
        while expected < end:
            view = forecast_for(item, expected, today)
            event_date = today if view.is_waiting else expected
            if (
                view.window_end >= today
                and start <= event_date < end
                and (item.id, expected) not in occupied
            ):
                events.append(
                    Event(
                        id=f"forecast:{item.id}:{expected}",
                        subscription_id=item.id,
                        name=display_name(item),
                        kind="forecast",
                        date=event_date,
                        expected_on=expected,
                        amount_minor=view.amount_minor,
                        amount_source=view.amount_source,
                        is_waiting=view.is_waiting,
                    )
                )
            expected = schedule.advance(expected)
    events.sort(key=lambda event: (event.date, event.kind, event.id))
    month = start.strftime("%Y-%m")
    return CalendarMonth(
        month=month,
        timezone=settings.calendar_timezone,
        coverage=coverage(state),
        last_published_at=state.published_at if state else None,
        stale=state is None
        or state.coverage_end is None
        or state.coverage_end < today
        or state.input_version != state.published_input_version,
        events=events,
        totals=Totals(
            actual_minor=sum(
                (event.amount_minor or 0) * (-1 if event.kind == "refund" else 1)
                for event in events
                if event.kind != "forecast"
            ),
            forecast_known_minor=sum(
                event.amount_minor or 0 for event in events if event.kind == "forecast"
            ),
            forecast_manual_count=sum(event.amount_source == "manual" for event in events),
            forecast_unknown_count=sum(
                event.amount_minor is None for event in events if event.kind == "forecast"
            ),
        ),
        offline_snapshot=OfflineSnapshot(month=month, saved_at=now_utc(), account_id=user_id),
    )
