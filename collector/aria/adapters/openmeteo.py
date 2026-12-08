"""Open-Meteo: umidità relativa e vento a 10 m, orari (stima da modello, non misura)."""
from datetime import datetime, timezone

from .. import db
from .http import AdapterError, get_json

URL = "https://api.open-meteo.com/v1/forecast"
FIELDS = ("relative_humidity_2m", "wind_direction_10m", "wind_speed_10m")


def run(conn, settings, past_days: int) -> tuple[int, str]:
    # Solo i comuni con almeno una stazione o un nodo; una richiesta per tutti.
    places = conn.execute(
        "SELECT id, lat, lon FROM places WHERE id IN (SELECT place_id FROM stations) ORDER BY id").fetchall()
    if not places:
        return 0, "nessun comune con stazioni"
    now = db.utcnow()
    data = get_json(conn, "openmeteo", URL, {
        "latitude": ",".join(str(p[1]) for p in places), "longitude": ",".join(str(p[2]) for p in places),
        "hourly": ",".join(FIELDS), "past_days": past_days, "forecast_days": 1, "timezone": "UTC",
    }, settings.user_agent or "AriaPiana/0.1")
    rows = []
    try:
        results = data if isinstance(data, list) else [data]
        for (place_id, _, _), result in zip(places, results, strict=True):
            hourly = result["hourly"]
            for stamp, rh, wdir, wkmh in zip(hourly["time"], *(hourly[f] for f in FIELDS), strict=True):
                ts = datetime.fromisoformat(stamp).replace(tzinfo=timezone.utc)
                if ts <= now:
                    rows.append((place_id, ts, rh, wdir, wkmh))
    except (KeyError, TypeError, ValueError) as err:
        raise AdapterError(f"schema non conforme: {err!r}", 200) from err
    with conn.cursor() as cur:
        cur.executemany(
            """INSERT INTO weather_hourly VALUES (%s, %s, %s, %s, %s)
               ON CONFLICT (place_id, ts_utc) DO UPDATE SET rh_pct = excluded.rh_pct,
                 wind_dir_deg = excluded.wind_dir_deg, wind_kmh = excluded.wind_kmh""",
            rows,
        )
    return len(rows), f"{len(places)} comuni"
