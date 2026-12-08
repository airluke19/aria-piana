"""Sensor.Community: letture degli ultimi minuti, una sola richiesta per tutta l'area. Solo PM."""
from datetime import datetime, timezone

from .. import db
from ..geo import assign_place
from .http import AdapterError, get_json

# Cerchio che contiene le province di Firenze, Pistoia e Prato.
URL = "https://data.sensor.community/airrohr/v1/filter/area=43.88,11.15,80"
POLLUTANTS = {"P1": "pm10", "P2": "pm25"}


def _float(value) -> float | None:
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def parse(items: list, places) -> tuple[dict, list]:
    """Restituisce (stazioni, misure). Scarta indoor e nodi fuori da ogni raggio."""
    stations: dict[str, dict] = {}
    measures: dict[tuple, float | None] = {}
    humidity: dict[str, list[tuple[datetime, float]]] = {}
    for item in items:
        loc = item["location"]
        if loc.get("indoor"):
            continue
        sid = f"sc-{loc['id']}"
        ts = datetime.strptime(item["timestamp"], "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc)
        values = {v["value_type"]: _float(v["value"]) for v in item["sensordatavalues"]}
        if values.get("humidity") is not None:
            humidity.setdefault(sid, []).append((ts, values["humidity"]))
        pm = {POLLUTANTS[k]: v for k, v in values.items() if k in POLLUTANTS}
        if not pm:
            continue
        lat, lon = float(loc["latitude"]), float(loc["longitude"])
        place = assign_place(lat, lon, places)
        if place is None:
            continue
        stations[sid] = dict(id=sid, tier="civic", source="sensorcommunity", name=f"Nodo {loc['id']}",
                             place_id=place, lat=lat, lon=lon,
                             station_type=item["sensor"]["sensor_type"]["name"])
        for pollutant, value in pm.items():
            measures[(sid, ts, pollutant)] = value

    rows = []
    for (sid, ts, pollutant), value in measures.items():
        near = [(abs((t - ts).total_seconds()), rh) for t, rh in humidity.get(sid, [])]
        rh = min(near)[1] if near and min(near)[0] <= 900 else None
        rows.append((sid, ts, pollutant, value, rh))
    return stations, rows


def run(conn, settings) -> tuple[int, str]:
    if not settings.user_agent:
        raise AdapterError("SENSOR_COMMUNITY_USER_AGENT vuoto in .env")
    places = db.places(conn)
    items = get_json(conn, "sensorcommunity", URL, None, settings.user_agent)
    if not isinstance(items, list):
        raise AdapterError("schema non conforme: attesa una lista", 200)
    try:
        stations, rows = parse(items, places)
    except (KeyError, TypeError, ValueError) as err:
        raise AdapterError(f"schema non conforme: {err!r}", 200) from err
    for station in stations.values():
        db.upsert_station(conn, **station)
    written = db.upsert_measurements(conn, rows)
    return written, f"{len(stations)} nodi PM esterni entro i raggi"
