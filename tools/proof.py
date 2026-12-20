"""Build the current catalog and check scene initialization and screenshots in headless Chromium."""

from pathlib import Path
import os, sys
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import dispatch as d

assets = d.catalog()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("DISPATCH_CHROME"))
    for key in sys.argv[1:] or d.ids():
        file, p = d.build(key, assets)
        page = browser.new_page(viewport={"width": 1360, "height": 930})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on(
            "console",
            lambda msg: errors.append(msg.text) if msg.type == "error" else None,
        )
        page.goto(file.as_uri())
        page.evaluate("player.ready")
        for i, s in enumerate(p["scenes"]):
            page.evaluate(
                "i=>{const a=Dispatch.compile(DispatchProjects[0]).scenes[i];player.go(a.start+(a.end-a.start)*.65)}",
                i,
            )
            page.locator("#screen").screenshot(
                path=file.parent / "proofs" / f"{i + 1:02d}-{s['type']}.jpg"
            )
        page.set_viewport_size(dict(width=375, height=800))
        if page.evaluate("document.body.scrollWidth>innerWidth"):
            errors.append("Horizontal overflow at 375px")
        if errors:
            raise RuntimeError((key, errors))
        print(key, len(p["scenes"]), "frames", file.parent / "proofs")
        page.close()
    browser.close()
