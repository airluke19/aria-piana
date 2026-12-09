"""Pipeline su un Postgres usa e getta (servizio db_test). Fixture solo qui."""
import os
from datetime import date, timedelta

import psycopg
import pytest

from aria import db
from aria.adapters import arpat_validato
from aria.migrate import migrate
from aria.rollup import day_start_utc

URL = os.environ.get("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not URL, reason="TEST_DATABASE_URL non impostata")


@pytest.fixture()
def conn():
    with psycopg.connect(URL, autocommit=True) as c:
        c.execute("DROP SCHEMA public CASCADE")
        c.execute("CREATE SCHEMA public")
        migrate(c, "test-web")
        migrate(c, "test-web")  # idempotente
        yield c


def test_recompute_and_retroactive_correction(conn):
    day = date(2026, 1, 10)
    start = day_start_utc(day)
    db.upsert_station(conn, id="s", tier="official", source="arpat", name="S", place_id="it-po-prato", lat=1, lon=1)
    db.upsert_measurements(conn, [("s", start, "pm10", 61.0, None)])
    db.upsert_measurements(conn, [("s", start + timedelta(hours=h), "no2", 20.0 + h, None) for h in range(24)])
    db.recompute(conn, day)
    rows = dict(conn.execute("SELECT pollutant, mean_ugm3 FROM daily_rollups WHERE qc_status = 'valid'").fetchall())
    assert rows == {"pm10": 61.0, "no2": 31.5}
    first = conn.execute("SELECT id, type FROM timeline_events").fetchall()
    assert [t for _, t in first] == ["superamento_legge"]
    db.recompute(conn, day)
    assert conn.execute("SELECT id, type FROM timeline_events").fetchall() == first  # id stabili

    db.upsert_measurements(conn, [("s", start, "pm10", 30.0, None)])
    db.recompute(conn, day)
    assert conn.execute("SELECT count(*) FROM timeline_events").fetchone()[0] == 0


def test_raw_immutable_and_web_role_is_read_only(conn):
    db.save_raw(conn, "x", 200, b"{}")
    with pytest.raises(psycopg.errors.RaiseException):
        conn.execute("DELETE FROM raw_payloads")
    conn.execute("SET ROLE aria_web")
    conn.execute("SELECT * FROM places")
    conn.execute("""INSERT INTO civic_documents (place_id, doc_date, doc_type, title, summary, source_url)
                    VALUES ('it-po-prato', '2026-01-01', 'atto', 't', 's', 'https://example.org')""")
    for statement in ("DELETE FROM civic_documents", "SELECT * FROM raw_payloads", "UPDATE places SET sort = 9"):
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            conn.execute(statement)
    conn.execute("RESET ROLE")


def test_all_municipalities_seeded(conn):
    counts = dict(conn.execute("SELECT province_code, count(*) FROM places GROUP BY 1").fetchall())
    assert counts == {"AR": 36, "FI": 41, "GR": 28, "LI": 19, "LU": 33, "MS": 17, "PI": 37, "PT": 20, "PO": 7, "SI": 35}
    assert conn.execute("SELECT count(*) FROM places WHERE zone IS NULL OR arpat_name IS NULL").fetchone()[0] == 0
    ids = {r[0] for r in conn.execute("SELECT id FROM places")}
    assert {"it-pt-montale", "it-po-montemurlo", "it-po-prato", "it-pt-pistoia"} <= ids


def test_zone_station_outside_coverage_has_events_without_duplicates(conn):
    day = date(2026, 1, 10)
    db.upsert_station(conn, id="z", tier="official", source="arpat", name="LU-X", place_id=None, lat=1, lon=1)
    db.upsert_measurements(conn, [("z", day_start_utc(day), "pm10", 61.0, None)])
    db.recompute(conn, day)
    db.recompute(conn, day)
    assert conn.execute("SELECT place_id, type FROM timeline_events").fetchall() == [(None, "superamento_legge")]
    assert conn.execute("SELECT count(*) FROM daily_rollups").fetchone()[0] == 0


def test_validated_data_replaces_provisional_and_stays(conn):
    year, day = 2024, date(2024, 1, 10)
    start = day_start_utc(day)
    db.upsert_station(conn, id="s", tier="official", source="arpat", name="S", place_id="it-po-prato", lat=1,
                      lon=1, province_code="PO")
    db.upsert_measurements(conn, [("s", start, "pm10", 80.0, None),
                                  ("s", start + timedelta(days=1), "pm10", 70.0, None)])
    with conn.transaction():
        arpat_validato._store(conn, "PO", year, "https://example.org/a.zip", [("s", start, "pm10", 41.0)])
        db.recompute(conn, date(year, 1, 1))
    # il provvisorio sparisce anche dove l'archivio non ha il dato, e il bollettino non sovrascrive
    db.upsert_measurements(conn, [("s", start, "pm10", 99.0, None)])
    assert conn.execute("SELECT value_ugm3, validated FROM measurements").fetchall() == [(41.0, True)]


def test_validated_values_are_not_filtered_by_our_rules(conn):
    start = day_start_utc(date(2024, 1, 1))
    db.upsert_station(conn, id="s", tier="official", source="arpat", name="S", place_id="it-po-prato", lat=1,
                      lon=1, province_code="PO")
    with conn.transaction():
        arpat_validato._store(conn, "PO", 2024, "u",
                              [("s", start + timedelta(days=i), "pm10", 20.0) for i in range(8)])
        db.recompute(conn, date(2024, 1, 1))
    assert conn.execute("SELECT count(*) FROM station_rollups WHERE qc_status = 'valid'").fetchone()[0] == 8
