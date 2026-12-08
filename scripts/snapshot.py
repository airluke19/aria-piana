#!/usr/bin/env python3
"""Salva in file le risposte delle API, per la versione fissa del sito (web/lib/static.ts).

Uso: snapshot.py http://localhost:3000 web/public/data
"""
import json
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

POLLUTANTS = ("pm10", "pm25", "no2")
base, out = sys.argv[1].rstrip("/"), Path(sys.argv[2])


def get(path: str):
    with urllib.request.urlopen(f"{base}/api/{path}", timeout=120) as response:
        return json.load(response)


def save(name: str, data) -> None:
    target = out / f"{name}.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


places = get("overview")["places"]
selections = [(p, f"province={p}") for p in ("PO", "PT", "FI")] + [(p["id"], f"place={p['id']}") for p in places]


def one(job) -> None:
    (key, where), pollutant = job
    overview = get(f"overview?{where}&pollutant={pollutant}&window=365d")
    years = overview["years"]
    overview["summaries"] = {
        year: get(f"overview?{where}&pollutant={pollutant}&window=7d&year={year}")["summary"] for year in years
    }
    save(f"overview/{key}-{pollutant}", overview)
    save(f"exceedances/{key}-{pollutant}", get(f"exceedances?{where}&pollutant={pollutant}"))
    pages = [get(f"timeline?{where}&pollutant={pollutant}&type=sforamento&year={year}") for year in years]
    if any(page["truncated"] for page in pages):
        raise SystemExit(f"timeline troncata: {key} {pollutant}")
    timeline = pages[0] if pages else get(f"timeline?{where}&pollutant={pollutant}&type=sforamento")
    timeline["items"] = [item for page in pages for item in page["items"]]
    save(f"timeline/{key}-{pollutant}", timeline)


with ThreadPoolExecutor(4) as pool:
    list(pool.map(one, [(s, p) for s in selections for p in POLLUTANTS]))
for pollutant in POLLUTANTS:
    save(f"exceedances/all-{pollutant}", get(f"exceedances?pollutant={pollutant}"))
    save(f"compare/{pollutant}", get(f"compare?pollutant={pollutant}&window=365d"))
save("documents", get("timeline?type=documento"))
save("health", get("health"))
print(f"{len(selections)} selezioni, {sum(1 for _ in out.rglob('*.json'))} file")
