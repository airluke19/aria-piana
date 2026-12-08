"""Regole qc-v1. Funzioni pure."""
from dataclasses import dataclass
from datetime import datetime

RULE_VERSION = "qc-v1"
PM25_PM10_RATIO = 1.15
STUCK_SAMPLES = 6
HUMID_RH = 85.0
PM10_MAX = 1000.0
MIN_COVERAGE_PCT = 75.0
EXCLUDED_FLAGS = frozenset({"suspect", "stuck"})  # humid_bias resta nelle medie, segnalato


@dataclass(frozen=True)
class Sample:
    station_id: str
    ts_utc: datetime
    pollutant: str
    value: float | None
    rh_pct: float | None = None


Key = tuple[str, datetime, str]


def flag_samples(samples: list[Sample]) -> dict[Key, list[str]]:
    flags: dict[Key, set[str]] = {(s.station_id, s.ts_utc, s.pollutant): set() for s in samples}
    pairs: dict[tuple[str, datetime], dict[str, float]] = {}
    series: dict[tuple[str, str], list[Sample]] = {}

    for s in samples:
        key = (s.station_id, s.ts_utc, s.pollutant)
        series.setdefault((s.station_id, s.pollutant), []).append(s)
        if s.rh_pct is not None and s.rh_pct >= HUMID_RH:
            flags[key].add("humid_bias")
        if s.value is None:
            continue
        pairs.setdefault((s.station_id, s.ts_utc), {})[s.pollutant] = s.value
        if s.value < 0 or (s.pollutant == "pm10" and s.value > PM10_MAX):
            flags[key].add("suspect")

    for (station, ts), values in pairs.items():
        if "pm10" in values and "pm25" in values and values["pm25"] > values["pm10"] * PM25_PM10_RATIO:
            flags[(station, ts, "pm10")].add("suspect")
            flags[(station, ts, "pm25")].add("suspect")

    for items in series.values():
        items.sort(key=lambda s: s.ts_utc)
        start = 0
        for i in range(1, len(items) + 1):
            if i < len(items) and items[i].value is not None and items[i].value == items[start].value:
                continue
            if items[start].value is not None and i - start >= STUCK_SAMPLES:
                for s in items[start:i]:
                    flags[(s.station_id, s.ts_utc, s.pollutant)].add("stuck")
            start = i

    return {k: sorted(v) for k, v in flags.items()}
