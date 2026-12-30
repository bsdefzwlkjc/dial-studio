"""Print capture durations, channel counts and standard Raw Input events only."""
from collections import Counter
from datetime import datetime
import json
from pathlib import Path

root = Path(__file__).resolve().parent / "captures"
for stamp in ("094236-400", "095257-598", "095408-696", "095503-120", "095604-408"):
    path, = root.glob(f"20261230-{stamp}-*.jsonl")
    records = [json.loads(line) for line in path.read_text(encoding="utf-8-sig").splitlines()]
    ready = next(r for r in records if r["channel"] == "status" and r["data"].startswith("READY"))
    start = datetime.fromisoformat(ready["time"])

    def ms(row):
        return round((datetime.fromisoformat(row["time"]) - start).total_seconds() * 1000)

    print(path.name, ms(records[-1]), "ms", dict(Counter(r["channel"] for r in records)))
    for row in records:
        channel = row["channel"]
        if channel in ("Keyboard", "Consumer", "Mouse", "System", "Touchscreen"):
            raw = bytes.fromhex(row["data"].replace("-", " "))
            print(ms(row), channel, row["data"] if any(raw) else f"zero[{len(raw)}]")
        elif channel in ("error", "batteryPercent", "service"):
            print(ms(row), channel, row["data"])
