#!/usr/bin/env python3
"""Aspetta che la raccolta avviata ora sia riuscita. Fallisce se ARPAT non risponde: resta online il sito di ieri."""
import json
import sys
import time
import urllib.request
from datetime import datetime, timezone

base = sys.argv[1].rstrip("/")
start = datetime.now(timezone.utc)
deadline = time.time() + 40 * 60
status = {}
while time.time() < deadline:
    try:
        with urllib.request.urlopen(f"{base}/api/health", timeout=30) as response:
            runs = {a["adapter"]: a["lastRun"] for a in json.load(response)["adapters"]}
    except OSError:
        runs = {}
    status = {name: (runs.get(name) or {}).get("status") for name in ("arpat", "arpat_validato")}
    if "error" in status.values():
        sys.exit(f"raccolta fallita: {runs['arpat']} {runs['arpat_validato']}")
    # La serie provvisoria va riletta adesso; l'archivio validato basta che sia stato caricato nelle ultime 24 ore.
    fresh = runs.get("arpat") and datetime.fromisoformat(runs["arpat"]["startedAt"].replace("Z", "+00:00")) >= start
    if fresh and set(status.values()) == {"ok"}:
        print("dati pronti")
        sys.exit(0)
    time.sleep(15)
sys.exit(f"raccolta non conclusa in tempo: {status}")
