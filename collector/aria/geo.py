"""Assegnazione dei nodi civici: luogo più vicino tra quelli il cui raggio contiene il nodo."""
from dataclasses import dataclass
from math import asin, cos, radians, sin, sqrt


@dataclass(frozen=True)
class Place:
    id: str
    lat: float
    lon: float
    civic_radius_km: float


def distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    dlat, dlon = radians(lat2 - lat1), radians(lon2 - lon1)
    a = sin(dlat / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon / 2) ** 2
    return 2 * 6371.0 * asin(sqrt(a))


def assign_place(lat: float, lon: float, places: list[Place]) -> str | None:
    inside = []
    for p in places:
        d = distance_km(lat, lon, p.lat, p.lon)
        if d <= p.civic_radius_km:
            inside.append((d, p.id))
    return min(inside)[1] if inside else None
