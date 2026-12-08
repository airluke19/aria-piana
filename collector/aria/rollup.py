"""Medie sul giorno solare Europe/Rome. Funzioni pure."""
from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, timezone
from statistics import fmean
from zoneinfo import ZoneInfo

from .qc import EXCLUDED_FLAGS, MIN_COVERAGE_PCT

ROME = ZoneInfo("Europe/Rome")


def day_local(ts: datetime) -> date:
    return ts.astimezone(ROME).date()


def day_start_utc(day: date) -> datetime:
    return datetime.combine(day, time(), ROME).astimezone(timezone.utc)


def hours_in_day(day: date) -> int:
    """24, oppure 23 / 25 nei giorni di cambio dell'ora."""
    delta = day_start_utc(day + timedelta(days=1)) - day_start_utc(day)
    return round(delta.total_seconds() / 3600)


@dataclass(frozen=True)
class Daily:
    mean: float | None
    sample_count: int
    coverage_pct: float
    qc_status: str


def _status(coverage: float) -> str:
    return "valid" if coverage >= MIN_COVERAGE_PCT else "low_coverage"


def station_day(day: date, samples: Iterable[tuple[datetime, float | None, list[str]]], daily_source: bool) -> Daily:
    """samples: (ts_utc, valore, flag) di una stazione e di un inquinante nel giorno.

    Serie orarie o sub-orarie: media delle medie orarie, copertura = ore con dato / ore del giorno.
    Serie giornaliere (bollettino): un solo valore atteso.
    """
    hours: dict[datetime, list[float]] = defaultdict(list)
    for ts, value, flags in samples:
        if value is None or EXCLUDED_FLAGS.intersection(flags):
            continue
        hours[ts.astimezone(timezone.utc).replace(minute=0, second=0, microsecond=0)].append(value)
    count = sum(len(v) for v in hours.values())
    expected = 1 if daily_source else hours_in_day(day)
    coverage = round(min(len(hours) / expected, 1.0) * 100, 1)
    mean = fmean(fmean(v) for v in hours.values()) if hours else None
    return Daily(mean, count, coverage, _status(coverage))


def place_day(stations: list[Daily]) -> Daily:
    """Media delle sole stazioni valide dello stesso livello. Mai tra livelli diversi."""
    valid = [s for s in stations if s.qc_status == "valid"]
    if valid:
        return Daily(
            fmean(s.mean for s in valid),
            sum(s.sample_count for s in valid),
            round(fmean(s.coverage_pct for s in valid), 1),
            "valid",
        )
    best = max(stations, key=lambda s: s.coverage_pct)
    return Daily(best.mean, sum(s.sample_count for s in stations), best.coverage_pct, "low_coverage")
