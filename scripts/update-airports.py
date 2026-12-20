"""Convert a downloaded OurAirports CSV to the application's reference dataset."""
import csv
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

if len(sys.argv) != 2:
    raise SystemExit("Usage: python3 scripts/update-airports.py airports.csv")
rows = []
with open(sys.argv[1], encoding="utf-8", newline="") as source:
    for r in csv.DictReader(source):
        if r["type"] in ("large_airport", "medium_airport") and r["iata_code"] and r["scheduled_service"] == "yes":
            rows.append(dict(iata=r["iata_code"], icao=r["ident"], name=r["name"], city=r["municipality"],
                             country=r["iso_country"], lat=float(r["latitude_deg"]), lon=float(r["longitude_deg"])))
target = Path(__file__).resolve().parents[1] / "data/airports/airports.json"
target.write_text(json.dumps(dict(source="https://ourairports.com/data/", license="Public domain",
                                  retrievedAt=datetime.now(timezone.utc).isoformat(), airports=rows),
                             separators=(",", ":")), encoding="utf-8")
