"""ARPAT Toscana, API REST pubblica (https://api.arpat.toscana.it/swagger/aria).

PM10 e PM2.5: medie giornaliere del bollettino (/bollettini/banca_dati).
NO2: serie oraria (/nrt/banca_dati). L'NO2 del bollettino è il massimo orario, non la media: non si usa.
Ultimo valore orario di ogni sostanza: /nrt/ultimi_valori, in latest_values.
Gli orari nrt non dichiarano il fuso: sono letti come ora solare (UTC+1).
"""
from datetime import date, datetime, timedelta, timezone

from .. import db
from ..rollup import day_start_utc
from .http import AdapterError, get_json

BASE = "https://api.arpat.toscana.it/app/air/pub"
SOLAR = timezone(timedelta(hours=1))
DAILY = {"PM10": "pm10", "PM2.5": "pm25"}
PROVINCES = {"PRATO": "PO", "PISTOIA": "PT", "FIRENZE": "FI", "LUCCA": "LU", "PISA": "PI", "AREZZO": "AR",
             "SIENA": "SI", "LIVORNO": "LI", "GROSSETO": "GR", "MASSA CARRARA": "MS"}
PAGE = 5000


def value_or_none(raw) -> float | None:
    if raw in (None, "", "-", "n.d."):
        return None
    return float(raw)  # un formato nuovo deve far fallire il run, non diventare NULL


def _items(conn, settings, path: str, params: dict) -> list:
    items, offset = [], 0
    while True:
        data = get_json(conn, "arpat", BASE + path, {**params, "limit": PAGE, "offset": offset},
                        settings.user_agent or "AriaPiana/0.1")
        if not isinstance(data, dict) or not isinstance(data.get("items"), list):
            raise AdapterError("schema non conforme: manca 'items'", 200)
        items.extend(data["items"])
        if not data.get("hasMore"):
            return items
        offset += len(data["items"])


def parse_daily(items: list, station_id: str) -> list[tuple]:
    return [
        (station_id, day_start_utc(date.fromisoformat(i["data_osservazione"])), DAILY[i["inquinante"]],
         value_or_none(i["valore"]), None)
        for i in items if i["inquinante"] in DAILY
    ]


def parse_hourly(items: list, station_id: str) -> list[tuple]:
    return [
        (station_id, datetime.fromisoformat(i["data_ora_osservazione"]).replace(tzinfo=SOLAR), "no2",
         value_or_none(i.get("valore")), None)
        for i in items if i["inquinante"] == "NO2"
    ]


def parse_latest(items: list, codes: set[str]) -> list[tuple]:
    """Righe (station_id, sostanza, ts_utc, valore, unità). Senza valore la riga si salta."""
    rows = []
    for i in items:
        value = value_or_none(i.get("valore"))
        if i["stazione"] in codes and value is not None:
            ts = datetime.fromisoformat(i["data_ora_osservazione"]).replace(tzinfo=SOLAR)
            rows.append((f"arpat-{i['stazione']}", i["inquinante"], ts, value, i["unita_di_misura"]))
    return rows


def _store_latest(conn, rows: list[tuple]) -> None:
    with conn.transaction(), conn.cursor() as cur:
        cur.execute("DELETE FROM latest_values")  # vale solo ciò che ARPAT pubblica adesso
        cur.executemany(
            """INSERT INTO latest_values (station_id, substance, ts_utc, value, unit) VALUES (%s, %s, %s, %s, %s)
               ON CONFLICT (station_id, substance) DO NOTHING""", rows)


def select_stations(items: list, places: list[tuple]) -> list[dict]:
    """Centraline della rete regionale dentro le province coperte o nelle zone omogenee dei loro comuni.

    places: (id, nome ARPAT del comune, sigla provincia, zona). Campagne con mezzo mobile escluse.
    """
    by_comune = {(name, province): pid for pid, name, province, _ in places}
    provinces = {province for _, _, province, _ in places}
    zones = {zone for *_, zone in places}
    selected = []
    for s in items:
        province = PROVINCES.get(s["provincia"])
        if s["rete"] != "REGIONALE" or not (province in provinces or s["zona_omogenea"] in zones):
            continue
        code = s["stazione"]
        selected.append(dict(
            id=f"arpat-{code}", tier="official", source="arpat", name=code,
            place_id=by_comune.get((s["comune"], province)), lat=s["wgs84_lat"], lon=s["wgs84_long"],
            station_type=f"{s['tipo_zona']} {s['tipo_stazione']}", comune=s["comune"],
            province_code=province, zone=s["zona_omogenea"]))
    return selected


def run(conn, settings, since: date, history: bool) -> tuple[int, str]:
    """history: caricamento iniziale, una stazione alla volta. Altrimenti una sola richiesta per serie."""
    places = conn.execute("SELECT id, arpat_name, province_code, zone FROM places").fetchall()
    written = 0
    try:
        stations = select_stations(_items(conn, settings, "/rete/stazioni", {}), places)
        if not stations:
            raise AdapterError("schema non conforme: nessuna stazione regionale nelle zone coperte", 200)
        for station in stations:
            db.upsert_station(conn, **station)
        codes = {s["name"] for s in stations}
        _store_latest(conn, parse_latest(_items(conn, settings, "/nrt/ultimi_valori", {}), codes))
        window = {"startdate": since.isoformat()}
        for group in ([{"stazione": c} for c in sorted(codes)] if history else [{}]):
            daily = _items(conn, settings, "/bollettini/banca_dati", {**window, **group})
            hourly = _items(conn, settings, "/nrt/banca_dati", {**window, **group, "inquinante": "NO2"})
            for code in codes:
                sid = f"arpat-{code}"
                written += db.upsert_measurements(
                    conn, parse_daily([i for i in daily if i["stazione"] == code], sid))
                written += db.upsert_measurements(
                    conn, parse_hourly([i for i in hourly if i["stazione"] == code], sid))
    except (KeyError, TypeError, ValueError) as err:
        raise AdapterError(f"schema non conforme: {err!r}", 200) from err
    return written, f"{len(codes)} stazioni dal {since.isoformat()}"
