"""Migrazioni idempotenti e ruolo di sola lettura per il web. Solo il collector le esegue."""
from pathlib import Path

import psycopg
from psycopg import sql

MIGRATIONS = Path(__file__).parent / "migrations"


def migrate(conn: psycopg.Connection, web_password: str | None) -> None:
    with conn.transaction():
        conn.execute("SELECT pg_advisory_xact_lock(4211)")
        conn.execute("CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY)")
        done = {r[0] for r in conn.execute("SELECT version FROM schema_migrations")}
        for path in sorted(MIGRATIONS.glob("*.sql")):
            if path.stem in done:
                continue
            conn.execute(path.read_text(encoding="utf-8"))
            conn.execute("INSERT INTO schema_migrations VALUES (%s)", (path.stem,))
        if web_password:
            _web_role(conn, web_password)


def _web_role(conn: psycopg.Connection, password: str) -> None:
    """aria_web: SELECT ovunque tranne i payload grezzi, INSERT solo sui documenti civici."""
    exists = conn.execute("SELECT 1 FROM pg_roles WHERE rolname = 'aria_web'").fetchone()
    verb = sql.SQL("ALTER" if exists else "CREATE")
    conn.execute(sql.SQL("{} ROLE aria_web LOGIN PASSWORD {}").format(verb, sql.Literal(password)))
    conn.execute("GRANT USAGE ON SCHEMA public TO aria_web")
    conn.execute("GRANT SELECT ON ALL TABLES IN SCHEMA public TO aria_web")
    conn.execute("REVOKE SELECT ON raw_payloads FROM aria_web")
    conn.execute("GRANT INSERT ON civic_documents TO aria_web")
