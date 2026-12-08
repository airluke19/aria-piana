"""Archivio ARPAT dei dati validati (ciclo di validazione concluso): uno ZIP di CSV per provincia e anno.

PM10 e PM2.5 sono medie giornaliere; NO2 è la media oraria, con l'ora di fine misura in ora solare.
I collegamenti si leggono dalla pagina indice: i nuovi anni compaiono senza modifiche al codice.
"""
import io
import json
import re
import zipfile
from datetime import date, datetime, timedelta
from pathlib import Path

from .. import db
from ..rollup import day_start_utc
from .arpat import SOLAR
from .http import AdapterError, get_bytes

INDEX = "https://www.arpat.toscana.it/datiemappe/qualita-dellaria-dati-orari/"
LINK = re.compile(
    r"https://www\.arpat\.toscana\.it/app/uploads/\d{4}/\d{2}/([A-Z]{2})_DATI_QA_(\d{4})_CSV(?:-\d+)?\.zip")
MEMBER = re.compile(r"(?:^|/)([^/_]+)_(PM10|PM2\.5|NO2)_(\d{4})\.csv$", re.IGNORECASE)
POLLUTANTS = {"PM10": "pm10", "PM2.5": "pm25", "NO2": "no2"}
MAX_CSV = 5_000_000


def parse_links(html: str) -> dict[tuple[str, int], str]:
    return {(m.group(1), int(m.group(2))): m.group(0) for m in LINK.finditer(html)}


def parse_csv(text: str, pollutant: str, station_id: str) -> list[tuple]:
    """Righe (station_id, ts_utc, pollutant, valore | None). Valore non valido o nan: None."""
    lines = text.splitlines()
    header = lines[0].upper() if lines else ""
    hourly = pollutant == "no2"
    expected = "MEDIA ORARIA" if hourly else "MEDIA GIORNALIERA"
    if expected not in header or "G/M" not in header or "VALIDITA" not in header:
        raise ValueError(f"intestazione inattesa: {header[:120]}")
    rows = []
    for line in lines[1:]:
        if not line.strip():
            continue
        fields = line.split(";")
        if len(fields) != (6 if hourly else 5):
            raise ValueError(f"riga inattesa: {line[:80]}")
        day = datetime.strptime(fields[2], "%Y%m%d").date()
        raw, valid = fields[-2].strip(), fields[-1].strip()
        value = float(raw) if valid == "1" and raw.lower() != "nan" else None
        if hourly:
            start = datetime(day.year, day.month, day.day, tzinfo=SOLAR) + timedelta(hours=int(fields[3]) - 1)
        else:
            start = day_start_utc(day)
        rows.append((station_id, start, pollutant, value))
    return rows


def parse_zip(body: bytes, known: set[str]) -> list[tuple]:
    """Legge in memoria i soli CSV delle stazioni note. Nulla viene estratto su disco."""
    rows = []
    with zipfile.ZipFile(io.BytesIO(body)) as archive:
        for info in archive.infolist():
            match = MEMBER.search(info.filename)
            if not match or match.group(1) not in known:
                continue
            if info.file_size > MAX_CSV:
                raise ValueError(f"file troppo grande: {info.filename}")
            text = archive.read(info).decode("latin-1")
            rows += parse_csv(text, POLLUTANTS[match.group(2).upper()], f"arpat-{match.group(1)}")
    return rows


def _store(conn, province: str, year: int, url: str, rows: list[tuple]) -> None:
    # Per un anno certificato spariscono i valori provvisori, anche dove l'archivio non ha il dato.
    conn.execute(
        """DELETE FROM measurements m USING stations s
           WHERE s.id = m.station_id AND s.source = 'arpat' AND s.province_code = %s AND NOT m.validated
             AND m.ts_utc >= %s AND m.ts_utc < %s""",
        (province, day_start_utc(date(year, 1, 1)), day_start_utc(date(year + 1, 1, 1))),
    )
    conn.execute("CREATE TEMP TABLE incoming (station_id text, ts_utc timestamptz, pollutant text, value float8) "
                 "ON COMMIT DROP")
    with conn.cursor() as cur, cur.copy("COPY incoming FROM STDIN") as copy:
        for row in rows:
            copy.write_row(row)
    conn.execute(
        """INSERT INTO measurements (station_id, ts_utc, pollutant, value_ugm3, validated)
           SELECT station_id, ts_utc, pollutant, value, true FROM incoming
           ON CONFLICT (station_id, ts_utc, pollutant) DO UPDATE
             SET value_ugm3 = excluded.value_ugm3, validated = true, qc_flags = '{}'""")
    conn.execute("DROP TABLE incoming")
    conn.execute(
        """INSERT INTO certified_years (province_code, year, source_url) VALUES (%s, %s, %s)
           ON CONFLICT (province_code, year) DO UPDATE SET source_url = excluded.source_url, loaded_at = now()""",
        (province, year, url),
    )


def sources(conn, settings):
    """Collegamenti per (provincia, anno) e funzione che restituisce lo ZIP.

    Con ARPAT_ARCHIVE_DIR si leggono copie originali già scaricate, descritte da manifest.json:
    serve dove il sito ARPAT rifiuta le richieste, come sui server di GitHub.
    """
    if settings.archive_dir:
        folder = Path(settings.archive_dir)
        manifest = json.loads((folder / "manifest.json").read_text())
        links = {key: url for url in manifest.values() for key in parse_links(url)}
        return links, lambda province, year: (folder / f"{province}_{year}.zip").read_bytes()
    agent = settings.user_agent or "AriaPiana/0.1"
    links = parse_links(get_bytes(conn, "arpat_validato", INDEX, None, agent).decode("utf-8", "replace"))
    return links, lambda province, year: get_bytes(conn, "arpat_validato", links[(province, year)], None, agent)


def run(conn, settings, today: date) -> tuple[int, str]:
    stations = conn.execute("SELECT name, province_code FROM stations WHERE source = 'arpat'").fetchall()
    if not stations:
        raise AdapterError("anagrafica stazioni non ancora caricata")
    provinces = {province for _, province in stations}
    done = set(conn.execute("SELECT province_code, year FROM certified_years").fetchall())
    links, fetch = sources(conn, settings)
    if not links:
        raise AdapterError("schema non conforme: nessun archivio nella pagina indice", 200)
    wanted = sorted((p, y) for p, y in links
                    if p in provinces and settings.history_from <= y < today.year and (p, y) not in done)
    if not wanted:
        last = max((y for _, y in done), default=None)
        return 0, f"nessun nuovo archivio; ultimo anno validato caricato: {last}"

    downloads = []
    for province, year in wanted:  # prima si scarica tutto, poi si scrive in un'unica transazione
        downloads.append((province, year, links[(province, year)], fetch(province, year)))

    written = 0
    try:
        with conn.transaction():
            for province, year, url, body in downloads:
                rows = parse_zip(body, {name for name, p in stations if p == province})
                if not rows:
                    raise AdapterError(f"schema non conforme: nessun dato in {url}", 200)
                _store(conn, province, year, url, rows)
                written += len(rows)
            db.recompute(conn, date(min(year for _, year, _, _ in downloads), 1, 1))
    except (ValueError, IndexError, zipfile.BadZipFile) as err:
        raise AdapterError(f"schema non conforme: {err!r}", 200) from err
    years = sorted({year for _, year, _, _ in downloads})
    return written, f"validati {years[0]}-{years[-1]}, {len(downloads)} archivi"
