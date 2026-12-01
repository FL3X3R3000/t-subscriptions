import calendar
import re
import unicodedata
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, timedelta
from fractions import Fraction
from typing import Iterable
from uuid import UUID

EPOCH = date(2024, 1, 1)
PERIODS = {"weekly": (7, 1), "biweekly": (14, 2), "monthly": (0, 3)}
DIGITAL_MCCS = {"4816", "5815", "5816", "5817", "5818"}
CATALOG = {
    "демокино": "demo-cinema",
    "демомузыка": "demo-music",
    "демокниги": "demo-books",
    "демооблако": "demo-cloud",
}
DIGITAL_MERCHANTS = {"netflix", "spotify", "apple.com/bill", "yandex plus"}
DIGITAL_TEXT = re.compile(
    r"кин|музык|облач|цифров|электронн|сервис|видео|стрим|software|stream|digital|cloud"
)
SUBSCRIPTION_TEXT = re.compile(r"подписк|subscription|абонемент")
NON_DIGITAL_TEXT = re.compile(
    r"жкх|коммунальн|погашение кредита|разов(ая|ый|ое) (покупк|плат[её]ж|списан)"
)
FIXED_LIMIT = Fraction(2, 100)
VARIABLE_LIMIT = Fraction(30, 100)
MAX_GROUP_OPERATIONS = 240
MAX_TRACK_SEEDS = 24


@dataclass(frozen=True)
class Charge:
    id: UUID
    booked_on: date
    amount_minor: int
    merchant_name: str
    description: str = ""
    mcc_code: str = ""
    service_key: str | None = None
    auto_renewal: bool = False

    @property
    def merchant(self) -> str:
        text = unicodedata.normalize("NFKC", self.merchant_name)
        return " ".join(text.casefold().split())

    @property
    def digital(self) -> bool:
        return bool(
            self.service_key
            or self.merchant in CATALOG
            or self.merchant in DIGITAL_MERCHANTS
            or DIGITAL_TEXT.search(self.description.casefold())
            and SUBSCRIPTION_TEXT.search(self.description.casefold())
        )

    @property
    def catalog_match(self) -> bool:
        return self.merchant in CATALOG and self.service_key == CATALOG[self.merchant]


@dataclass(frozen=True)
class Schedule:
    period: str
    anchor: int

    @property
    def tolerance(self) -> int:
        return PERIODS[self.period][1]

    def near(self, booked_on: date) -> date | None:
        days = PERIODS[self.period][0]
        if days:
            index = ((booked_on - EPOCH).days - self.anchor + days // 2) // days
            expected = EPOCH + timedelta(days=index * days + self.anchor)
        else:
            month = month_index(booked_on)
            expected = min(
                (month_date(i, self.anchor) for i in range(month - 1, month + 2)),
                key=lambda day: abs((day - booked_on).days),
            )
        return expected if abs((expected - booked_on).days) <= self.tolerance else None

    def advance(self, expected: date, count: int = 1) -> date:
        days = PERIODS[self.period][0]
        if days:
            return expected + timedelta(days=days * count)
        return month_date(month_index(expected) + count, self.anchor)

    def count(self, first: date, last: date) -> int:
        days = PERIODS[self.period][0]
        if days:
            return (last - first).days // days + 1
        return month_index(last) - month_index(first) + 1


@dataclass(frozen=True)
class Match:
    charge: Charge
    expected_on: date

    @property
    def deviation(self) -> int:
        return abs((self.charge.booked_on - self.expected_on).days)


@dataclass(frozen=True)
class Price:
    kind: str
    amount_minor: int | None
    segments: tuple[tuple[date, int], ...] = ()
    pending: bool = False
    possible_setup_minor: int | None = None


@dataclass(frozen=True)
class Assessment:
    classification: str | None
    regularity: int | None
    subscription: int
    reasons: list[dict[str, int | str]]
    price: Price


@dataclass(frozen=True)
class Candidate:
    merchant: str
    service_key: str | None
    schedule: Schedule
    matches: tuple[Match, ...]
    assessment: Assessment

    @property
    def operation_ids(self) -> frozenset[UUID]:
        return frozenset(match.charge.id for match in self.matches)

    @property
    def rank(self) -> tuple[int, ...]:
        return (
            sum(bool(match.charge.service_key) for match in self.matches),
            len(self.matches),
            self.assessment.regularity or 0,
            -sum(match.deviation for match in self.matches),
        )


def month_index(day: date) -> int:
    return day.year * 12 + day.month - 1


def month_date(index: int, anchor: int) -> date:
    year, month = divmod(index, 12)
    month += 1
    return date(year, month, min(anchor, calendar.monthrange(year, month)[1]))


def median(amounts: Iterable[int]) -> Fraction:
    ordered = sorted(amounts)
    midpoint = len(ordered) // 2
    if len(ordered) % 2:
        return Fraction(ordered[midpoint])
    return Fraction(ordered[midpoint - 1] + ordered[midpoint], 2)


def round_half_up(value: Fraction) -> int:
    return int(value + Fraction(1, 2))


def in_band(amount: int, reference: Fraction | int, limit: Fraction) -> bool:
    return abs(amount - reference) <= reference * limit


def fixed_band(amounts: list[int]) -> bool:
    reference = median(amounts)
    return all(in_band(amount, reference, FIXED_LIMIT) for amount in amounts)


def same_explicit_service(matches: Iterable[Match]) -> bool:
    keys = set(match.charge.service_key for match in matches)
    return None not in keys and len(keys) == 1


def tariff_pair(
    schedule: Schedule, old_price: Fraction | int, first: Match, second: Match, explicit: bool
) -> bool:
    amounts = [first.charge.amount_minor, second.charge.amount_minor]
    return (
        schedule.advance(first.expected_on) == second.expected_on
        and fixed_band(amounts)
        and all(not in_band(amount, old_price, FIXED_LIMIT) for amount in amounts)
        and (amounts[0] > old_price) == (amounts[1] > old_price)
        and (explicit or all(in_band(amount, old_price, VARIABLE_LIMIT) for amount in amounts))
    )


def assess_price(schedule: Schedule, matches: tuple[Match, ...]) -> Price:
    if len(matches) < 2:
        return Price("unknown", None)
    amounts = [match.charge.amount_minor for match in matches]
    setup = None
    starts_at = 0
    if (
        len(matches) >= 4
        and amounts[0] > median(amounts[1:4])
        and not in_band(amounts[0], median(amounts[1:4]), FIXED_LIMIT)
        and fixed_band(amounts[1:4])
        and same_explicit_service(matches[:4])
        and all(
            schedule.advance(a.expected_on) == b.expected_on
            for a, b in zip(matches[1:3], matches[2:4])
        )
    ):
        starts_at = 1
        setup = round_half_up(amounts[0] - median(amounts[1:4]))
    remaining = amounts[starts_at:]
    if fixed_band(remaining):
        value = round_half_up(median(remaining))
        return Price(
            "fixed",
            value,
            ((matches[starts_at].charge.booked_on, value),),
            possible_setup_minor=setup,
        )
    if len(remaining) >= 3 and fixed_band(remaining[:3]):
        segments: list[tuple[date, int]] = []
        values = remaining[:3]
        first = starts_at
        pending: Match | None = None
        for match in matches[starts_at + 3 :]:
            amount = match.charge.amount_minor
            old_price = median(values)
            if in_band(amount, old_price, FIXED_LIMIT) and fixed_band([*values, amount]):
                values.append(amount)
                pending = None
            elif pending and tariff_pair(
                schedule,
                old_price,
                pending,
                match,
                same_explicit_service([matches[first], pending, match]),
            ):
                segments.append((matches[first].charge.booked_on, round_half_up(old_price)))
                first = matches.index(pending)
                values = [pending.charge.amount_minor, amount]
                pending = None
            else:
                pending = match
        value = round_half_up(median(values))
        segments.append((matches[first].charge.booked_on, value))
        return Price("fixed", value, tuple(segments), pending is not None, setup)
    reference = median(amounts)
    if any(match.charge.digital for match in matches) and all(
        in_band(amount, reference, VARIABLE_LIMIT) for amount in amounts
    ):
        price_minor = round_half_up(median(amounts[-3:])) if len(amounts) >= 3 else None
        return Price("variable", price_minor)
    return Price("unknown", None)


def regularity(schedule: Schedule, matches: tuple[Match, ...]) -> int | None:
    count = len(matches)
    if count < 2:
        return None
    exactness = (
        sum(Fraction(schedule.tolerance - row.deviation, schedule.tolerance) for row in matches)
        / count
    )
    windows = schedule.count(matches[0].expected_on, matches[-1].expected_on)
    score = round_half_up(
        45 * exactness + 25 * Fraction(count, windows) + 30 * min(Fraction(count - 1, 3), 1)
    )
    return min(score, 59) if count == 2 else score


def assess(schedule: Schedule, matches: tuple[Match, ...]) -> Assessment:
    r = regularity(schedule, matches)
    charges = [match.charge for match in matches]
    reasons: list[dict[str, str | int]] = [{"code": "matched_operations", "count": len(matches)}]
    if len(matches) > 1:
        reasons.append(
            {
                "code": "date_alignment",
                "total_deviation_days": sum(match.deviation for match in matches),
                "expected_windows": schedule.count(matches[0].expected_on, matches[-1].expected_on),
            }
        )
    s = 0
    if any(charge.catalog_match for charge in charges):
        s = 75
        reasons.append({"code": "recognized_subscription", "points": 75})
    elif any(
        DIGITAL_TEXT.search(charge.description.casefold())
        and SUBSCRIPTION_TEXT.search(charge.description.casefold())
        for charge in charges
    ):
        s = 65
        reasons.append({"code": "digital_subscription_description", "points": 65})
    elif any(charge.digital for charge in charges):
        s = 30
        reasons.append({"code": "digital_merchant", "points": 30})
    if any(charge.auto_renewal for charge in charges):
        s += 15
        reasons.append({"code": "renewal_signal", "points": 15})
    if any(charge.mcc_code in DIGITAL_MCCS for charge in charges):
        s += 10
        reasons.append({"code": "digital_mcc", "points": 10})
    classification = None
    price = assess_price(schedule, matches)
    if r is not None and price.kind != "unknown":
        if len(matches) >= 3 and r >= 75 and s >= 70:
            classification = "likely"
        elif len(matches) >= 3 and r >= 65 and s >= 35:
            classification = "ambiguous"
        elif (
            len(matches) == 2
            and r >= 50
            and s >= 70
            and schedule.advance(matches[0].expected_on) == matches[1].expected_on
        ):
            classification = "early"
    return Assessment(classification, r, s, reasons, price)


def eligible_charge(charge: Charge) -> bool:
    return bool(charge.merchant and not NON_DIGITAL_TEXT.search(charge.description.casefold()))


def candidate_tracks(
    charges: list[Charge], schedule: Schedule, starts_on: date, ends_on: date
) -> list[tuple[Match, ...]]:
    grouped: dict[date, list[Match]] = defaultdict(list)
    for charge in charges:
        expected = schedule.near(charge.booked_on)
        if expected is not None:
            grouped[expected].append(Match(charge, expected))
    if len(grouped) < 2:
        return []
    prices = sorted({charge.amount_minor for charge in charges})
    selectors: list[int | None] = [None]
    if len(prices) <= MAX_TRACK_SEEDS:
        selectors.extend(prices)
    tracks: dict[tuple[UUID, ...], tuple[Match, ...]] = {}
    margin = timedelta(days=schedule.tolerance)
    ordered = sorted(grouped.items())
    for target in selectors:
        track = []
        for _, matches in ordered:
            if target is None:
                options = [(match.deviation, 0, match) for match in matches]
            else:
                options = [
                    (match.deviation, abs(match.charge.amount_minor - target), match)
                    for match in matches
                    if in_band(match.charge.amount_minor, target, VARIABLE_LIMIT)
                ]
            options.sort(key=lambda option: option[:2])
            if options and (len(options) == 1 or options[0][:2] != options[1][:2]):
                track.append(options[0][2])
        if len(track) < 2:
            continue
        # The covered interval must include the actual first and last operations and
        # the history between their expected windows. A partly open last window may have a fact.
        required_from = min(track[0].charge.booked_on, track[0].expected_on - margin)
        required_to = max(track[-1].charge.booked_on, min(track[-1].expected_on, ends_on))
        if starts_on <= required_from and required_to <= ends_on:
            tracks[tuple(match.charge.id for match in track)] = tuple(track)
    return list(tracks.values())


def find_candidates(
    charges: list[Charge], starts_on: date, ends_on: date
) -> tuple[list[Candidate], set[str]]:
    groups: dict[str, list[Charge]] = defaultdict(list)
    for charge in charges:
        if eligible_charge(charge):
            groups[charge.merchant].append(charge)
    results: list[Candidate] = []
    partial: set[str] = set()
    for merchant, group in sorted(groups.items()):
        if len(group) > MAX_GROUP_OPERATIONS:
            partial.add(merchant)
            continue
        services = sorted({charge.service_key for charge in group if charge.service_key})
        service_groups = [(None, [charge for charge in group if not charge.service_key])]
        service_groups.extend(
            (service, [charge for charge in group if charge.service_key in (None, service)])
            for service in services
        )
        candidates: dict[tuple[str | None, frozenset[UUID]], Candidate] = {}
        for service, members in service_groups:
            if len(members) < 2:
                continue
            for period, (days, _) in PERIODS.items():
                anchors = range(days) if days else range(1, 32)
                for anchor in anchors:
                    schedule = Schedule(period, anchor)
                    for matches in candidate_tracks(members, schedule, starts_on, ends_on):
                        keys = {match.charge.service_key for match in matches}
                        if service and service not in keys:
                            continue
                        assessment = assess(schedule, matches)
                        if assessment.classification is None:
                            continue
                        candidate = Candidate(merchant, service, schedule, matches, assessment)
                        key = (service, candidate.operation_ids)
                        existing = candidates.get(key)
                        # For identical monthly evidence, keep the end-of-month anchor when tied.
                        if existing is None or (
                            candidate.rank,
                            candidate.schedule.period == "monthly"
                            and candidate.schedule.anchor == 31,
                        ) > (
                            existing.rank,
                            existing.schedule.period == "monthly"
                            and existing.schedule.anchor == 31,
                        ):
                            candidates[key] = candidate
        claimed: set[UUID] = set()
        blocked: set[UUID] = set()
        ranks: dict[tuple[int, ...], list[Candidate]] = defaultdict(list)
        for candidate in candidates.values():
            ranks[candidate.rank].append(candidate)
        for rank in sorted(ranks, reverse=True):
            pool = [
                candidate
                for candidate in ranks[rank]
                if not candidate.operation_ids & (claimed | blocked)
            ]
            appearances: dict[UUID, int] = defaultdict(int)
            for candidate in pool:
                for operation_id in candidate.operation_ids:
                    appearances[operation_id] += 1
            for candidate in pool:
                if any(appearances[operation_id] > 1 for operation_id in candidate.operation_ids):
                    blocked.update(candidate.operation_ids)
                else:
                    results.append(candidate)
                    claimed.update(candidate.operation_ids)
    return results, partial


def lifecycle(
    schedule: Schedule,
    last_fact: date | None,
    disputed: set[date],
    starts_on: date,
    ends_on: date,
    today: date,
) -> tuple[int, date | None]:
    if last_fact is None:
        return 0, None
    margin = timedelta(days=schedule.tolerance)
    expected = schedule.advance(last_fact)
    misses = 0
    inactive = False
    while expected + margin < today and expected + margin <= ends_on:
        if expected - margin >= starts_on:
            misses = 0 if expected in disputed else misses + 1
            inactive = inactive or misses >= 2
        expected = schedule.advance(expected)
    return max(misses, 2) if inactive else misses, None if inactive else expected
