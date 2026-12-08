"""Scritture sul database e ricalcolo di QC, medie ed eventi."""
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from hashlib import sha256

import psycopg

from .events import EU2030_24H, StationDay, build_events
from .geo import Place
from .qc import RULE_VERSION, Sample, flag_samples
from .rollup import day_local, day_start_utc, place_day, station_day

# Lookback per riconoscere sequenze "stuck" iniziate prima della finestra ricalcolata.
STUCK_LOOKBACK = timedelta(days=30)


def is_daily_source(source: str, pollutant: str) -> bool:
    return source == "arpat" and pollutant in ("pm10", "pm25")


def places(conn: psycopg.Connection) -> list[Place]:
    return [Place(*r) for r in conn.execute("SELECT id, lat, lon, civic_radius_km FROM places ORDER BY sort")]


def save_raw(conn: psycopg.Connection, adapter: str, status: int, body: bytes) -> None:
    conn.execute(
        "INSERT INTO raw_payloads (adapter, http_status, sha256, payload) VALUES (%s, %s, %s, %s)",
        (adapter, status, sha256(body).hexdigest(), body),
    )


def upsert_station(conn, *, id, tier, source, name, place_id, lat, lon, station_type=None,
                   comune=None, province_code=None, zone=None) -> None:
    conn.execute(
        """INSERT INTO stations (id, tier, source, name, place_id, lat, lon, station_type, comune, province_code, zone)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
           ON CONFLICT (id) DO UPDATE SET name = excluded.name, place_id = excluded.place_id,
             lat = excluded.lat, lon = excluded.lon, station_type = excluded.station_type, comune = excluded.comune,
             province_code = excluded.province_code, zone = excluded.zone, last_seen = now()""",
        (id, tier, source, name, place_id, lat, lon, station_type, comune, province_code, zone),
    )


def upsert_measurements(conn, rows: list[tuple]) -> int:
    """rows: (station_id, ts_utc, pollutant, value | None, rh_pct | None). Le correzioni sovrascrivono."""
    if rows:
        with conn.cursor() as cur:
            cur.executemany(
                """INSERT INTO measurements (station_id, ts_utc, pollutant, value_ugm3, rh_pct)
                   VALUES (%s, %s, %s, %s, %s)
                   ON CONFLICT (station_id, ts_utc, pollutant) DO UPDATE
                     SET value_ugm3 = excluded.value_ugm3,
                         rh_pct = coalesce(excluded.rh_pct, measurements.rh_pct)
                     WHERE NOT measurements.validated""",
                rows,
            )
    return len(rows)


def recompute(conn: psycopg.Connection, since: date) -> None:
    """Ricalcola dal giorno locale `since` a oggi, una stazione alla volta. Idempotente."""
    start = day_start_utc(since)
    with conn.transaction():
        _attach_weather(conn, start)
        conn.execute("DELETE FROM station_rollups WHERE day_local >= %s AND rule_version = %s", (since, RULE_VERSION))
        conn.execute("DELETE FROM daily_rollups WHERE day_local >= %s AND rule_version = %s", (since, RULE_VERSION))
        by_place = defaultdict(list)
        stations = conn.execute("SELECT id, source, place_id, tier FROM stations ORDER BY id").fetchall()
        for station in stations:
            _apply_qc(conn, station[0], start)
            _station_rollups(conn, station, start, by_place)
        _place_rollups(conn, by_place)
        _events(conn, since)


def _attach_weather(conn, start: datetime) -> None:
    # Umidità solo sui nodi civici (sensori ottici). Vento sulle serie orarie.
    conn.execute(
        """UPDATE measurements m SET
             rh_pct = CASE WHEN s.tier = 'civic' THEN coalesce(m.rh_pct, w.rh_pct) END,
             wind_dir_deg = w.wind_dir_deg, wind_kmh = w.wind_kmh
           FROM stations s, weather_hourly w
           WHERE s.id = m.station_id AND w.place_id = s.place_id
             AND w.ts_utc = date_trunc('hour', m.ts_utc, 'UTC') AND m.ts_utc >= %s AND NOT m.validated
             AND NOT (s.source = 'arpat' AND m.pollutant IN ('pm10', 'pm25'))""",
        (start,),
    )


def _apply_qc(conn, station_id: str, start: datetime) -> None:
    rows = conn.execute(
        """SELECT station_id, ts_utc, pollutant, value_ugm3, rh_pct, qc_flags
           FROM measurements WHERE station_id = %s AND ts_utc >= %s AND NOT validated""",
        (station_id, start - STUCK_LOOKBACK),
    ).fetchall()
    flags = flag_samples([Sample(*r[:5]) for r in rows])
    changed = [
        (flags[(r[0], r[1], r[2])], r[0], r[1], r[2])
        for r in rows
        if r[1] >= start and flags[(r[0], r[1], r[2])] != r[5]
    ]
    if changed:
        with conn.cursor() as cur:
            cur.executemany(
                "UPDATE measurements SET qc_flags = %s WHERE station_id = %s AND ts_utc = %s AND pollutant = %s",
                changed,
            )


def _station_rollups(conn, station: tuple, start: datetime, by_place: dict) -> None:
    sid, source, place, tier = station
    groups = defaultdict(list)
    for pollutant, ts, value, flags in conn.execute(
        """SELECT pollutant, ts_utc, value_ugm3, qc_flags FROM measurements
           WHERE station_id = %s AND ts_utc >= %s""",
        (sid, start),
    ):
        groups[(day_local(ts), pollutant)].append((ts, value, flags))
    rows = []
    for (day, pollutant), samples in groups.items():
        d = station_day(day, samples, is_daily_source(source, pollutant))
        rows.append((day, sid, pollutant, d.mean, d.sample_count, d.coverage_pct, d.qc_status, RULE_VERSION))
        if place is not None:
            by_place[(day, place, tier, pollutant)].append(d)
    if rows:
        with conn.cursor() as cur:
            cur.executemany("INSERT INTO station_rollups VALUES (%s, %s, %s, %s, %s, %s, %s, %s)", rows)


def _place_rollups(conn, by_place: dict) -> None:
    rows = []
    for (day, place, tier, pollutant), items in by_place.items():
        d = place_day(items)
        rows.append((day, place, tier, pollutant, d.mean, d.sample_count, d.coverage_pct, d.qc_status, RULE_VERSION))
    if rows:
        with conn.cursor() as cur:
            cur.executemany("INSERT INTO daily_rollups VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)", rows)


def _events(conn, since: date) -> None:
    rows = [
        StationDay(*r)
        for r in conn.execute(
            """SELECT r.day_local, s.id, s.place_id, s.tier, r.pollutant, r.mean_ugm3
               FROM station_rollups r JOIN stations s ON s.id = r.station_id
               WHERE r.day_local >= %s AND r.qc_status = 'valid' AND r.rule_version = %s
                 AND r.mean_ugm3 > CASE r.pollutant WHEN 'pm10' THEN %s::float8 WHEN 'pm25' THEN %s::float8
                                                   ELSE %s::float8 END""",
            (since, RULE_VERSION, EU2030_24H["pm10"], EU2030_24H["pm25"], EU2030_24H["no2"]),
        )
    ]
    events = build_events(rows)
    keep = []
    for e in events:
        keep.append(conn.execute(
            """INSERT INTO timeline_events (place_id, day_local, tier, type, pollutant, subject,
                 value_ugm3, threshold_ugm3, station_ids, rule_version)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
               ON CONFLICT (place_id, day_local, type, pollutant, subject) DO UPDATE SET
                 value_ugm3 = excluded.value_ugm3, threshold_ugm3 = excluded.threshold_ugm3,
                 station_ids = excluded.station_ids, rule_version = excluded.rule_version
               RETURNING id""",
            (e.place_id, e.day, e.tier, e.type, e.pollutant, e.subject, e.value, e.threshold,
             list(e.station_ids), RULE_VERSION),
        ).fetchone()[0])
    # Una correzione retroattiva può far sparire un evento.
    conn.execute("DELETE FROM timeline_events WHERE day_local >= %s AND NOT (id = ANY(%s))", (since, keep))


def record_run(conn, adapter: str, started: datetime, status: str, http_status=None, rows=0, message=None) -> None:
    conn.execute(
        """INSERT INTO adapter_runs (adapter, started_at, status, http_status, rows_written, message)
           VALUES (%s, %s, %s, %s, %s, %s)""",
        (adapter, started, status, http_status, rows, message and message[:500]),
    )


def utcnow() -> datetime:
    return datetime.now(timezone.utc)
