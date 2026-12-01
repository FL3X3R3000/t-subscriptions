from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import date
from fractions import Fraction
from uuid import UUID, uuid4

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.detection import (
    FIXED_LIMIT,
    MAX_GROUP_OPERATIONS,
    VARIABLE_LIMIT,
    Charge,
    Match,
    Price,
    Schedule,
    assess,
    eligible_charge,
    find_candidates,
    in_band,
    lifecycle,
    same_explicit_service,
    tariff_pair,
)
from app.models import PriceSegment, Series, SeriesRefund, SeriesTransaction, Transaction


@dataclass
class Track:
    id: UUID
    merchant: str
    service_key: str | None
    schedule: Schedule
    series: Series | None = None
    matches: dict[date, Match] = field(default_factory=dict)
    disputed: set[date] = field(default_factory=set)

    def evidence(self, refunded: set[UUID]) -> tuple[Match, ...]:
        return tuple(
            match for _, match in sorted(self.matches.items()) if match.charge.id not in refunded
        )


@dataclass(frozen=True)
class Plan:
    tracks: list[Track]
    refunds: list[Transaction]
    fully_refunded: set[UUID]
    starts_on: date
    ends_on: date
    today: date
    partial_groups: int
    preserved_tracks: set[UUID]


@dataclass(frozen=True)
class Choice:
    track_id: UUID
    match: Match
    rank: tuple[bool, bool, int, Fraction]


def charges_from_rows(rows: list[Transaction]) -> dict[UUID, Charge]:
    return {
        row.id: Charge(
            row.id,
            row.transaction_date,
            -row.amount_minor,
            row.merchant_name or "",
            row.description or "",
            row.mcc_code or "",
            row.service_key,
            row.auto_renewal,
        )
        for row in rows
        if row.amount_minor < 0 and row.merchant_name
    }


def compatible(track: Track, charge: Charge) -> bool:
    return track.merchant == charge.merchant and (
        not track.service_key or not charge.service_key or track.service_key == charge.service_key
    )


def options_for_track(track: Track, charges: list[Charge], refunded: set[UUID]) -> list[Choice]:
    evidence = track.evidence(refunded)
    price = assess(track.schedule, evidence).price
    if price.kind == "unknown" and track.series and track.series.price_minor is not None:
        price = Price(track.series.price_kind, track.series.price_minor)
    matches = [
        Match(charge, expected)
        for charge in charges
        if compatible(track, charge)
        and (expected := track.schedule.near(charge.booked_on)) is not None
        and expected not in track.matches
    ]
    by_date: dict[date, list[Match]] = defaultdict(list)
    for match in matches:
        by_date[match.expected_on].append(match)
    result = []
    for match in matches:
        charge = match.charge
        amount = charge.amount_minor
        exact_service = bool(track.service_key and track.service_key == charge.service_key)
        reference = price.amount_minor
        if reference is not None and not in_band(amount, reference, VARIABLE_LIMIT):
            if not exact_service:
                continue
            neighbors = (
                (match, neighbor)
                for neighbor in by_date.get(track.schedule.advance(match.expected_on), [])
            )
            previous = (
                (neighbor, match)
                for neighbor in by_date.get(track.schedule.advance(match.expected_on, -1), [])
            )
            if not any(
                same_explicit_service(pair) and tariff_pair(track.schedule, reference, *pair, True)
                for pair in (*neighbors, *previous)
            ):
                track.disputed.add(match.expected_on)
                continue
        stable = reference is not None and in_band(
            amount, reference, FIXED_LIMIT if price.kind == "fixed" else VARIABLE_LIMIT
        )
        distance = Fraction(abs(amount - reference), reference) if reference else Fraction(0)
        result.append(Choice(track.id, match, (exact_service, stable, -match.deviation, -distance)))
    return result


def extend_tracks(
    tracks: dict[UUID, Track], charges: list[Charge], refunded: set[UUID]
) -> set[UUID]:
    candidates: dict[UUID, list[Choice]] = defaultdict(list)
    grouped: dict[str, list[Charge]] = defaultdict(list)
    for charge in charges:
        grouped[charge.merchant].append(charge)
    for track in tracks.values():
        for choice in options_for_track(track, grouped[track.merchant], refunded):
            candidates[choice.match.charge.id].append(choice)
    assigned: set[UUID] = set()
    reserved: set[UUID] = set()
    by_window: dict[tuple[UUID, date], list[Choice]] = defaultdict(list)
    for charge_id, choices in candidates.items():
        choices.sort(key=lambda item: item.rank, reverse=True)
        first = choices[0]
        tied = [choice for choice in choices if choice.rank == first.rank]
        if len(tied) > 1:
            for choice in tied:
                tracks[choice.track_id].disputed.add(choice.match.expected_on)
            reserved.add(charge_id)
        else:
            by_window[(first.track_id, first.match.expected_on)].append(first)
    for (track_id, expected), choices in by_window.items():
        choices.sort(key=lambda item: item.rank, reverse=True)
        if len(choices) > 1 and choices[0].rank == choices[1].rank:
            tracks[track_id].disputed.add(expected)
            reserved.update(choice.match.charge.id for choice in choices)
            continue
        match = choices[0].match
        tracks[track_id].matches[expected] = match
        assigned.add(match.charge.id)
    return assigned | reserved


def plan_analysis(
    series: list[Series],
    links: list[SeriesTransaction],
    operations: list[Transaction],
    starts_on: date,
    ends_on: date,
    today: date,
) -> Plan:
    refunds = [row for row in operations if row.refund_of_id and row.amount_minor > 0]
    summed: Counter[UUID] = Counter()
    for row in refunds:
        summed[row.refund_of_id] += row.amount_minor
    charges = charges_from_rows(operations)
    refunded = {
        charge_id
        for charge_id, amount in summed.items()
        if charge_id in charges and charges[charge_id].amount_minor <= amount
    }
    eligible = {
        charge_id: charge for charge_id, charge in charges.items() if eligible_charge(charge)
    }
    merchant_counts = Counter(charge.merchant for charge in eligible.values())
    limited_merchants = {
        merchant for merchant, count in merchant_counts.items() if count > MAX_GROUP_OPERATIONS
    }
    eligible = {
        charge_id: charge
        for charge_id, charge in eligible.items()
        if charge.merchant not in limited_merchants
    }
    preserved = {item.id for item in series if item.merchant_key in limited_merchants}
    tracks = {
        item.id: Track(
            item.id, item.merchant_key, item.service_key, Schedule(item.period, item.anchor), item
        )
        for item in series
        if item.id not in preserved
    }
    retained: set[UUID] = set()
    for link in links:
        track = tracks.get(link.series_id)
        if track is None:
            continue
        charge = eligible.get(link.transaction_id)
        if charge is None or not compatible(track, charge):
            continue
        expected = track.schedule.near(charge.booked_on)
        if expected is None or expected in track.matches:
            continue
        track.matches[expected] = Match(charge, expected)
        retained.add(charge.id)
    # Re-evaluate an undecided schedule only if it still explains every retained payment.
    pending = [
        track
        for track in tracks.values()
        if track.series and track.series.decision == "pending" and len(track.matches) == 2
    ]
    if pending:
        options, _ = find_candidates(
            [
                charge
                for charge_id, charge in eligible.items()
                if charge_id not in refunded
                and (
                    charge_id not in retained
                    or any(
                        any(match.charge.id == charge_id for match in track.matches.values())
                        for track in pending
                    )
                )
            ],
            starts_on,
            ends_on,
        )
        for track in pending:
            previous_ids = {match.charge.id for match in track.matches.values()}
            improvements = [
                option
                for option in options
                if len(option.matches) > len(previous_ids)
                and previous_ids <= option.operation_ids
                and not (option.operation_ids - previous_ids) & retained
            ]
            if len(improvements) == 1:
                choice = improvements[0]
                track.schedule = choice.schedule
                track.service_key = choice.service_key
                track.matches = {match.expected_on: match for match in choice.matches}
                retained.update(choice.operation_ids)
    unused = [
        charge for charge_id, charge in eligible.items() if charge_id not in refunded | retained
    ]
    matched = extend_tracks(tracks, unused, refunded)
    reserved = set()
    for track in tracks.values():
        for charge in unused:
            if (
                compatible(track, charge)
                and track.schedule.near(charge.booked_on) in track.disputed
                and track.schedule.near(charge.booked_on) not in track.matches
            ):
                reserved.add(charge.id)
    new, partial = find_candidates(
        [charge for charge in unused if charge.id not in matched | reserved], starts_on, ends_on
    )
    for candidate in new:
        track = Track(
            uuid4(),
            candidate.merchant,
            candidate.service_key,
            candidate.schedule,
            matches={match.expected_on: match for match in candidate.matches},
        )
        tracks[track.id] = track
    if refunded:
        extend_tracks(
            tracks,
            [eligible[charge_id] for charge_id in refunded - retained if charge_id in eligible],
            refunded,
        )
    return Plan(
        list(tracks.values()),
        refunds,
        refunded,
        starts_on,
        ends_on,
        today,
        len(partial | limited_merchants),
        preserved,
    )


def write_plan(session: Session, user_id: UUID, plan: Plan) -> None:
    current_links = {
        row.transaction_id: (row.series_id, row.expected_on, row.amount_minor, row.booked_on)
        for row in session.scalars(
            select(SeriesTransaction).where(SeriesTransaction.user_id == user_id)
        )
    }
    current_refunds = {
        row.transaction_id: (row.series_id, row.charge_id, row.amount_minor, row.booked_on)
        for row in session.scalars(select(SeriesRefund).where(SeriesRefund.user_id == user_id))
    }
    refunds_by_charge = defaultdict(list)
    for refund in plan.refunds:
        refunds_by_charge[refund.refund_of_id].append(refund)
    target_links = {
        key: value for key, value in current_links.items() if value[0] in plan.preserved_tracks
    }
    target_refunds = {
        key: value for key, value in current_refunds.items() if value[0] in plan.preserved_tracks
    }
    links_by_series = defaultdict(dict)
    refunds_by_series = defaultdict(dict)
    for key, value in current_links.items():
        links_by_series[value[0]][key] = value
    for key, value in current_refunds.items():
        refunds_by_series[value[0]][key] = value
    for track in plan.tracks:
        evidence = track.evidence(plan.fully_refunded)
        assessment = assess(track.schedule, evidence)
        matches = tuple(sorted(track.matches.items()))
        last = evidence[-1].expected_on if evidence else matches[-1][0] if matches else None
        missed, next_window = lifecycle(
            track.schedule,
            last,
            track.disputed - track.matches.keys(),
            plan.starts_on,
            plan.ends_on,
            plan.today,
        )
        item = track.series
        latest = max(
            (match.charge for _, match in matches),
            key=lambda charge: charge.booked_on,
            default=None,
        )
        price = assessment.price
        previous = (
            links_by_series[track.id],
            refunds_by_series[track.id],
        )
        projected_links = {}
        projected_refunds = {}
        for expected, match in matches:
            charge = match.charge
            projected_links[charge.id] = (track.id, expected, charge.amount_minor, charge.booked_on)
            for refund in refunds_by_charge[charge.id]:
                projected_refunds[refund.id] = (
                    track.id,
                    charge.id,
                    refund.amount_minor,
                    refund.transaction_date,
                )
        target_links.update(projected_links)
        target_refunds.update(projected_refunds)
        data = {
            "merchant_name": latest.merchant_name
            if latest
            else item.merchant_name
            if item
            else track.merchant,
            "service_key": track.service_key,
            "period": track.schedule.period,
            "anchor": track.schedule.anchor,
            "classification": assessment.classification,
            "eligible": assessment.classification is not None,
            "regularity_score": assessment.regularity,
            "subscription_score": assessment.subscription,
            "reasons": assessment.reasons,
            "price_kind": price.kind,
            "price_minor": price.amount_minor,
            "price_pending": price.pending,
            "possible_setup_minor": price.possible_setup_minor,
            "last_window": last,
            "next_window": next_window,
            "missed_windows": missed,
            "active": missed < 2 and bool(evidence),
        }
        if item is None:
            item = Series(id=track.id, user_id=user_id, merchant_key=track.merchant, **data)
            session.add(item)
            session.flush([item])
        else:
            persisted = session.get(Series, item.id)
            changed = previous != (projected_links, projected_refunds)
            for key, value in data.items():
                if getattr(persisted, key) != value:
                    setattr(persisted, key, value)
                    changed = True
            if changed:
                persisted.version += 1
        if item is not None and price.segments:
            stored = {
                row.starts_on: row
                for row in session.scalars(
                    select(PriceSegment).where(PriceSegment.series_id == track.id)
                )
            }
            for starts_on, amount_minor in price.segments:
                if starts_on in stored:
                    stored[starts_on].amount_minor = amount_minor
                else:
                    session.add(
                        PriceSegment(
                            series_id=track.id,
                            starts_on=starts_on,
                            user_id=user_id,
                            amount_minor=amount_minor,
                        )
                    )
    session.flush()
    replaced_links = [key for key, value in current_links.items() if target_links.get(key) != value]
    replaced_refunds = [
        key for key, value in current_refunds.items() if target_refunds.get(key) != value
    ]
    if replaced_links:
        session.execute(
            delete(SeriesTransaction).where(SeriesTransaction.transaction_id.in_(replaced_links))
        )
    if replaced_refunds:
        session.execute(
            delete(SeriesRefund).where(SeriesRefund.transaction_id.in_(replaced_refunds))
        )
    for key, (series_id, expected_on, amount_minor, booked_on) in target_links.items():
        if current_links.get(key) != target_links[key]:
            session.add(
                SeriesTransaction(
                    transaction_id=key,
                    series_id=series_id,
                    user_id=user_id,
                    expected_on=expected_on,
                    amount_minor=amount_minor,
                    booked_on=booked_on,
                )
            )
    for key, (series_id, charge_id, amount_minor, booked_on) in target_refunds.items():
        if current_refunds.get(key) != target_refunds[key]:
            session.add(
                SeriesRefund(
                    transaction_id=key,
                    series_id=series_id,
                    user_id=user_id,
                    charge_id=charge_id,
                    amount_minor=amount_minor,
                    booked_on=booked_on,
                )
            )
