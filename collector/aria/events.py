"""Eventi della cronologia, derivati dalle medie giornaliere valide."""
from collections import defaultdict
from dataclasses import dataclass
from datetime import date
from statistics import fmean

LAW_24H = {"pm10": 50.0}
EU2030_24H = {"pm10": 45.0, "pm25": 25.0, "no2": 50.0}  # Direttiva (UE) 2024/2881


@dataclass(frozen=True)
class StationDay:
    day: date
    station_id: str
    place_id: str | None  # None: centralina di zona fuori dalle province coperte
    tier: str
    pollutant: str
    mean: float


@dataclass(frozen=True)
class Event:
    place_id: str
    day: date
    tier: str
    type: str
    pollutant: str
    subject: str
    value: float
    threshold: float
    station_ids: tuple[str, ...]


def build_events(rows: list[StationDay]) -> list[Event]:
    events: list[Event] = []
    civic: dict[tuple[str, date, str], list[StationDay]] = defaultdict(list)
    for r in rows:
        ue = EU2030_24H[r.pollutant]
        if r.tier == "civic":
            if r.mean > ue:
                civic[(r.place_id, r.day, r.pollutant)].append(r)
            continue
        law = LAW_24H.get(r.pollutant)
        if law is not None and r.mean > law:
            kind, limit = "superamento_legge", law
        elif r.mean > ue:
            kind, limit = "sopra_ue2030", ue
        else:
            continue
        events.append(Event(r.place_id, r.day, "official", kind, r.pollutant, r.station_id, r.mean, limit, (r.station_id,)))

    for (place, day, pollutant), nodes in civic.items():
        kind = "episodio_locale" if len(nodes) >= 2 else "nodo_singolo"
        events.append(Event(place, day, "civic", kind, pollutant, "", fmean(n.mean for n in nodes),
                            EU2030_24H[pollutant], tuple(sorted(n.station_id for n in nodes))))
    return events
