"""Save a reproducible city scene for registration with dispatch.py add maps."""

import argparse
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import dispatch as d

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("output", type=Path)
p.add_argument("--lon", type=float, required=True)
p.add_argument("--lat", type=float, required=True)
p.add_argument("--zoom", type=int, default=14, choices=range(6, 17))
p.add_argument("--flat", action="store_true")
p.add_argument("--no-buildings", action="store_true")
a = p.parse_args()
if a.output.exists():
    p.error("Choose an unused output path")
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.getenv("DISPATCH_CHROME"))
    page = b.new_page()
    page.goto((d.ROOT / "Dispatch.html").as_uri())
    page.evaluate("player.ready")
    scene = page.evaluate(
        "params=>MapDesk.acquire(...params)",
        [a.lon, a.lat, a.zoom, not a.flat, not a.no_buildings],
    )
    b.close()
with a.output.open("x") as out:
    out.write(d.dump(scene))
print(
    a.output,
    scene["point"],
    scene.get("elevation"),
    len(scene["city"]["blocks"]),
    "structures",
)
