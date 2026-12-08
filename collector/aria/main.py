"""Ciclo di raccolta. Un processo, un adapter alla volta."""
import logging
import os
import time
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path

import psycopg

from . import db
from .adapters import arpat, arpat_validato, openmeteo, sensorcommunity
from .migrate import migrate
from .rollup import day_local

log = logging.getLogger("aria")
RESYNC_DAYS = 14
RESYNC_EVERY = 6 * 3600  # la rilettura completa dei 14 giorni; le altre ore bastano 2 giorni
READY = Path("/tmp/aria-ready")


@dataclass(frozen=True)
class Settings:
    database_url: str
    web_password: str
    user_agent: str
    arpat_enabled: bool
    civic_interval: int
    history_from: int = 2018
    civic_enabled: bool = False
    archive_dir: str = ""

    @classmethod
    def from_env(cls) -> "Settings":
        return cls(
            database_url=os.environ.get("DATABASE_URL", ""),  # vuoto: variabili PG*
            web_password=os.environ.get("WEB_DB_PASSWORD", ""),
            user_agent=os.environ.get("SENSOR_COMMUNITY_USER_AGENT", "").strip(),
            arpat_enabled=os.environ.get("ARPAT_ENABLED", "true").strip().lower() == "true",
            civic_interval=max(600, int(os.environ.get("CIVIC_INTERVAL_SECONDS", "600"))),
            history_from=int(os.environ.get("ARPAT_HISTORY_FROM") or 2018),
            civic_enabled=os.environ.get("CIVIC_ENABLED", "false").strip().lower() == "true",
            archive_dir=os.environ.get("ARPAT_ARCHIVE_DIR", "").strip(),
        )


def arpat_since(today: date, history_loaded: bool, full: bool = True) -> date:
    """Il bollettino serve solo per gli anni non ancora validati: anno in corso e precedente.

    Poi 14 giorni, o 2 tra una rilettura completa e l'altra.
    """
    if not history_loaded:
        return date(today.year - 1, 1, 1)
    return today - timedelta(days=RESYNC_DAYS if full else 2)


def _history_loaded(conn, today: date) -> bool:
    return conn.execute(
        "SELECT 1 FROM adapter_runs WHERE adapter = 'arpat' AND status = 'ok' AND message LIKE '%%stazioni dal %%-01-01' "
        "AND started_at > %s LIMIT 1", (db.utcnow() - timedelta(days=365),)).fetchone() is not None


def run_adapter(conn, settings: Settings, name: str, state: dict) -> None:
    started = db.utcnow()
    today = day_local(started)
    since = today - timedelta(days=RESYNC_DAYS)
    try:
        if name == "arpat":
            loaded = _history_loaded(conn, today)
            full = time.monotonic() - state.get("arpat_full", -RESYNC_EVERY) >= RESYNC_EVERY
            since = arpat_since(today, loaded, full)
            rows, message = arpat.run(conn, settings, since, history=not loaded)
            if full:
                state["arpat_full"] = time.monotonic()
        elif name == "arpat_validato":
            rows, message = arpat_validato.run(conn, settings, today)  # ricalcola da sé
            since = today
        elif name == "openmeteo":
            rows, message = openmeteo.run(conn, settings, RESYNC_DAYS + 1)
        else:
            rows, message = sensorcommunity.run(conn, settings)
            since = today - timedelta(days=1)
        db.recompute(conn, since)
        db.record_run(conn, name, started, "ok", 200, rows, message)
        log.info("%s ok: %s righe, %s", name, rows, message)
    except Exception as err:  # un adapter rotto non ferma gli altri
        log.warning("%s errore: %s", name, err)
        db.record_run(conn, name, started, "error", getattr(err, "http_status", None), 0, str(err))


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    READY.unlink(missing_ok=True)
    settings = Settings.from_env()
    with psycopg.connect(settings.database_url, autocommit=True) as conn:
        migrate(conn, settings.web_password)
        READY.touch()
        # Solo sorgenti certificate di default. Open-Meteo (modello) serve unicamente ai sensori civici.
        intervals = {}
        if settings.arpat_enabled:
            intervals.update(arpat=3600, arpat_validato=86400)
        if settings.civic_enabled:
            intervals.update(sensorcommunity=settings.civic_interval, openmeteo=3600)
        for name, why in (("arpat", "ARPAT_ENABLED=false"), ("arpat_validato", "ARPAT_ENABLED=false"),
                          ("sensorcommunity", "CIVIC_ENABLED=false: dati non certificati"),
                          ("openmeteo", "CIVIC_ENABLED=false: stima da modello")):
            if name not in intervals:
                db.record_run(conn, name, db.utcnow(), "disabled", message=why)
        # Dopo un riavvio non si interroga la sorgente prima dell'intervallo.
        due = {}
        for name, every in intervals.items():
            row = conn.execute(
                "SELECT extract(epoch FROM now() - max(started_at)) FROM adapter_runs "
                "WHERE adapter = %s AND status = 'ok'", (name,)).fetchone()
            due[name] = time.monotonic() + (max(0.0, every - float(row[0])) if row[0] is not None else 0.0)
        if settings.arpat_enabled and not conn.execute("SELECT 1 FROM certified_years LIMIT 1").fetchone():
            due["arpat_validato"] = time.monotonic()
        state: dict = {}
        while True:
            for name, every in intervals.items():
                if time.monotonic() >= due[name]:
                    due[name] = time.monotonic() + every
                    run_adapter(conn, settings, name, state)
            time.sleep(5)


if __name__ == "__main__":
    main()
