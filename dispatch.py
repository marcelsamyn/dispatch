"""Dispatch • a versioned Three.js briefing repository. Python 3.10+."""

import argparse
import base64
import hashlib
import html
import json
import math
import mimetypes
import re
import struct
import subprocess
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent
LIB = ROOT / "library"
BOOK = ROOT / "briefings"
ID = re.compile(r"[a-z][a-z0-9-]{0,62}")
KINDS = {
    "models": (".glb",),
    "photos": (".png", ".jpg", ".jpeg", ".webp"),
    "sounds": (".mp3", ".wav"),
    "maps": (".json",),
}
FLEET = {
    "train": ["train-intercity", "train-double-deck"],
    "tram": ["tram-articulated"],
    "bus": ["bus-city"],
    "flight": ["airbus-a320neo", "boeing-737-max-8", "boeing-747-400"],
}
TYPES = set(FLEET) | {
    "station",
    "globe",
    "trail",
    "intro",
    "title",
    "signal",
    "dossier",
    "city",
    "model",
}


def read(f):
    return json.loads(
        f.read_text(encoding="utf-8"),
        parse_constant=lambda x: fail("Nonfinite value " + x),
    )


def fail(msg):
    raise ValueError(msg)


def check(test, msg):
    if not test:
        fail(msg)


def dump(p):
    return json.dumps(p, ensure_ascii=False, indent=2, allow_nan=False) + "\n"


def ident(x):
    check(
        type(x) is str and ID.fullmatch(x),
        "Use a lowercase slug with hyphens: " + str(x)[:60],
    )
    return x


def local(folder, name):
    p = (folder / name).resolve()
    check(p.is_relative_to(folder.resolve()), "Path escapes directory")
    return p


def uri(path):
    return (
        "data:"
        + (mimetypes.guess_type(str(path))[0] or "application/octet-stream")
        + ";base64,"
        + base64.b64encode(path.read_bytes()).decode()
    )


def verify_glb(p):
    b = p.read_bytes()
    check(
        len(b) > 28
        and b[:4] == b"glTF"
        and struct.unpack_from("<II", b, 4) == (2, len(b)),
        f"{p.name}: invalid GLB 2.0",
    )
    doc = json.loads(b[20 : 20 + struct.unpack_from("<I", b, 12)[0]])
    check(
        doc.get("meshes") and doc.get("scenes"),
        f"{p.name}: expected a scene with meshes",
    )
    check(
        not any("uri" in a for key in ["buffers", "images"] for a in doc.get(key, [])),
        f"{p.name}: embed all resources as GLB buffer views",
    )
    check(
        not set(doc.get("extensionsUsed", [])).intersection(
            [
                "KHR_draco_mesh_compression",
                "EXT_meshopt_compression",
                "KHR_texture_basisu",
                "EXT_meshopt_compression",
                "KHR_meshopt_compression",
            ]
        ),
        f"{p.name}: use uncompressed GLB with PNG/JPEG textures",
    )


def catalog():
    result = {k: {} for k in KINDS}
    for kind, exts in KINDS.items():
        for f in sorted((LIB / kind).glob("*.asset.json")):
            data = read(f)
            key = ident(data["id"])
            check(
                f.name == key + ".asset.json" and key not in result[kind],
                f"{f}: ID and filename must match",
            )
            path = local(f.parent, data["file"])
            check(
                path.is_file() and path.suffix.lower() in exts,
                f"{f}: expected an existing {exts} asset",
            )
            check(
                data.get("source") and data.get("rights"),
                f"{f}: credit and usage notes required",
            )
            check(
                hashlib.sha256(path.read_bytes()).hexdigest() == data["sha256"],
                f"{f.name}: file changed. Register a new ID to keep old briefs reproducible.",
            )
            if kind == "models":
                verify_glb(path)
            result[kind][key] = (data, path)
    return result


def register(kind, key, source, credit, rights):
    ident(key)
    check(
        source.is_file() and source.suffix.lower() in KINDS[kind],
        "Check path and file type",
    )
    if kind == "models":
        verify_glb(source)
    if kind == "maps":
        data = read(source)
        check(
            data.get("type") == "city"
            and data.get("city", {}).get("credit")
            and "map" not in data,
            "Expected a single embedded city scene with credit",
        )
        validate_map(data["city"])
    dest = LIB / kind / (key + source.suffix.lower())
    desc = LIB / kind / (key + ".asset.json")
    check(
        not desc.exists() and not dest.exists(), "ID already exists. Choose a new ID."
    )
    check(credit.strip() and rights.strip(), "Supply source and usage notes")
    dest.parent.mkdir(parents=True, exist_ok=True)
    with dest.open("xb") as f:
        f.write(source.read_bytes())
    with desc.open("x") as f:
        f.write(
            dump(
                {
                    "id": key,
                    "file": dest.name,
                    "source": credit,
                    "rights": rights,
                    "sha256": hashlib.sha256(dest.read_bytes()).hexdigest(),
                }
            )
        )
    return desc


def number(x):
    return type(x) in (float, int) and math.isfinite(x)


def point(x):
    return (
        isinstance(x, list)
        and len(x) in (2, 3)
        and all(map(number, x))
        and abs(x[0]) <= 180
        and abs(x[1]) <= 90
    )


def validate_map(m: dict, *, require_center: bool = False) -> None:
    check(isinstance(m, dict), "Invalid map")
    if require_center or "center" in m:
        check(
            point(m.get("center"))
            and len(m["center"]) == 2
            and abs(m["center"][1]) <= 84,
            "Expected map center",
        )
    n = m["size"]
    check(
        type(n) is int
        and 2 <= n <= 257
        and len(m["heights"]) in (0, n * n)
        and all(x is None or number(x) for x in m["heights"])
        and number(m["widthM"])
        and m["widthM"] > 0
        and re.match("^data:image/(png|jpeg);base64,", m["image"])
        and m.get("credit"),
        "Invalid terrain map",
    )
    for label in m.get("names", []):
        check(
            isinstance(label, list)
            and len(label) == 3
            and all(number(v) and 0 <= v <= 1 for v in label[:2])
            and isinstance(label[2], str),
            "Invalid map label",
        )
    for b in m.get("blocks", []):
        check(
            3 <= len(b["points"]) <= 120
            and all(
                len(q) == 2 and all(number(v) and 0 <= v <= 1 for v in q)
                for q in b["points"]
            )
            and number(b["height"]),
            "Check map geometry",
        )


def check_coverage(city: dict, positions: list) -> None:
    lon, lat = city["center"]
    scale = 40075016.69 * math.cos(math.radians(lat)) / city["widthM"]

    def north(y: float) -> float:
        return math.asinh(math.tan(math.radians(y))) / math.tau

    for x, y, *_ in positions:
        dx = ((x - lon + 180) % 360 - 180) / 360
        dy = north(y) - north(lat)
        check(
            max(abs(dx), abs(dy)) * scale <= 0.5,
            "Location outside map. Capture a wider area.",
        )


def local_time(value: object, field: str) -> datetime:
    check(
        isinstance(value, str)
        and re.fullmatch(
            r"^[1-9][0-9]{3}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9][+-]([01][0-9]|2[0-3]):[0-5][0-9]$",
            value,
        ),
        "Expected date, time and numeric UTC offset in " + field,
    )
    return datetime.fromisoformat(value)


def check_itinerary(steps: object) -> None:
    check(isinstance(steps, list) and steps, "Expected itinerary steps")
    previous = end = None
    for i, step in enumerate(steps, 1):
        label = f"Itinerary step {i}"
        check(isinstance(step, dict), label)
        for key in ("title", "description", "alternative"):
            if key != "alternative" or key in step:
                check(
                    isinstance(step.get(key), str) and step[key], f"{label} needs {key}"
                )
        if "url" in step:
            check(
                isinstance(step["url"], str)
                and re.fullmatch(
                    r"https://(?:[a-zA-Z0-9-]+[.])+[a-zA-Z]{2,}(?:/[^\s]*)?",
                    step["url"],
                ),
                f"{label} needs an HTTPS link",
            )
        start = local_time(step.get("localTime"), label)
        check(
            previous is None or start > previous and start >= end,
            f"{label} is out of order or overlaps",
        )
        previous = end = start
        if "until" in step:
            end = local_time(step["until"], label)
            check(end > start, f"{label} must end after it starts")
        if "tripType" in step:
            check(
                step["tripType"] in ("Trip", "TrainTrip", "BusTrip")
                and "until" in step,
                f"{label} needs a trip type and arrival",
            )


def trip_jsonld(project: dict) -> dict:
    return {
        "@context": "https://schema.org",
        "@type": "Trip",
        "name": project["name"],
        "subTrip": [
            {
                "@type": step["tripType"],
                "name": step["title"],
                "description": step["description"],
                "departureTime": step["localTime"],
                "arrivalTime": step["until"],
            }
            for step in project.get("itinerary", [])
            if "tripType" in step
        ],
    }


def compile_project(p, assets):
    check(p.get("version") == 1, "Unsupported version. This build reads version 1.")
    ident(p["id"])
    check(
        p.get("name")
        and p.get("code")
        and number(p["bpm"])
        and 20 <= p["bpm"] <= 300
        and p.get("scenes"),
        "Check name, code, BPM and scenes",
    )
    style = read(ROOT / "styles" / (ident(p["style"]) + ".json"))
    for k in ("accent", "ice", "paper", "ink"):
        check(re.fullmatch("#[0-9A-Fa-f]{6}", style[k]), "Invalid style colour")
    deps = {kind: set() for kind in KINDS}

    def use(kind, key):
        check(key in assets[kind], f"Missing {kind}/{key}")
        deps[kind].add(key)
        return assets[kind][key][1]

    scenes = []
    for field in ("music", "selectionSound", "mix"):
        if field in p:
            use("sounds", ident(p[field]))
    if "score" in p:
        score = p["score"]
        check(
            "music" not in p and "mix" not in p,
            "Use only one score, music track or master mix",
        )
        check(
            isinstance(score, dict)
            and number(score.get("bpm"))
            and 20 <= score["bpm"] <= 300
            and isinstance(score.get("stems"), list)
            and score["stems"],
            "A score needs a tempo and at least one stem",
        )
        for stem in score["stems"]:
            check(
                isinstance(stem, dict)
                and number(stem.get("beats"))
                and 0 < stem["beats"] <= 1024
                and all(
                    number(stem.get(k)) and 0 <= stem[k] <= 1 for k in ("quiet", "full")
                ),
                "Check stem beats and quiet and full levels",
            )
            use("sounds", ident(stem.get("sound")))
    check(
        isinstance(p.get("sampleItinerary", False), bool),
        "Expected sampleItinerary flag",
    )
    if "itinerary" in p:
        check_itinerary(p["itinerary"])
    volume = p.get("motionVolume", 0)
    check(number(volume) and 0 <= volume <= 1, "Motion volume must be between 0 and 1")
    if p.get("mix"):
        check(
            not (
                "motionVolume" in p
                or p.get("music")
                or p.get("selectionSound")
                or any(a.get("voice") for a in p["scenes"])
            ),
            "Use a master mix or separate music and voice tracks",
        )
    for i, a in enumerate(p["scenes"]):
        try:
            t = a["type"]
            vehicle = t in FLEET
            if vehicle:
                model = a.get("model", FLEET[t][0])
                check(model in FLEET[t], f"Invalid {t} model")
                use("models", model)
                if t == "train":
                    use("models", model + "-coach")
                if t != "flight":
                    use("models", "street" if t == "bus" else "track")
                if t == "flight" or any(k in a for k in ("map", "city", "endpoints")):
                    check("route" in a, "Enter a route for this trip")
            if "alternative" in a:
                check(
                    (vehicle or t == "trail") and type(a["alternative"]) is bool,
                    "Expected an alternative route flag",
                )
            if "energy" in a:
                check(
                    number(a["energy"]) and 0 <= a["energy"] <= 1,
                    "Score energy must be between 0 and 1",
                )
            for field in ("localTime", "arriveAt"):
                if field in a:
                    local_time(a[field], field)
            if "arriveAt" in a:
                check(
                    (t == "trail" or vehicle)
                    and "localTime" in a
                    and datetime.fromisoformat(a["arriveAt"])
                    > datetime.fromisoformat(a["localTime"]),
                    "Trip arrival must follow departure",
                )
            if "endpoints" in a:
                labels = a["endpoints"]
                check(
                    (t == "trail" or vehicle)
                    and isinstance(labels, list)
                    and len(labels) == 2
                    and all(isinstance(label, str) and label for label in labels),
                    "Expected two endpoint labels",
                )
            if volume:
                effects = {
                    "dossier": ("brush", "print-1", "print-2", "print-3"),
                    "trail": ("creek", "canopy", "dial-1", "dial-3"),
                    "train": ("rail", "carriage", "passing", "air"),
                    "station": ("motor", "dial-3"),
                    "globe": ("dial-2",),
                    "intro": ("shift", "tick", "ping"),
                }
                for effect in effects.get(t, ()):
                    use("sounds", "motion-" + effect)
            if "details" in a:
                check(
                    isinstance(a["details"], list)
                    and 1 <= len(a["details"]) <= 4
                    and all(
                        isinstance(line, str)
                        and line
                        and not re.search(r"[\r\n]", line)
                        for line in a["details"]
                    ),
                    "Expected one to four detail lines",
                )
            for field in ("label", "note", "routeCredit"):
                if field in a:
                    check(type(a[field]) is str, "Expected text in " + field)
            if "pictures" in a:
                check(
                    isinstance(a["pictures"], list)
                    and len(a["pictures"]) <= 5
                    and all(
                        re.match(r"^data:image/(jpeg|png);base64,", x)
                        for x in a["pictures"]
                    ),
                    "Expected embedded JPEG or PNG pictures",
                )
            check(
                t in TYPES
                and isinstance(a["title"], str)
                and number(a["beats"])
                and 0 < a["beats"] <= 1024,
                "Check type, title or beats",
            )
            if "map" in a:
                ident(a["map"])
                check("city" not in a, "Use a library map ID or an inline capture")
                data = read(use("maps", a["map"]))
                if t == "city":
                    if "point" in a and "center" in data["city"]:
                        data.pop("elevation", None)
                    a = {**data, **a}
                else:
                    a = {"point": data["city"].get("center"), "city": data["city"], **a}
            if t == "city" or "city" in a:
                check(
                    t in ("city", "station", "trail", "model")
                    or (vehicle and t != "flight"),
                    "Unsupported map scene",
                )
                validate_map(a["city"], require_center=t != "city")
            if t == "model":
                use("models", a["model"])
                check(
                    a.get("camera", "orbit") in ("orbit", "push", "profile"),
                    "Invalid model camera",
                )
            if t == "station":
                use("models", "station-core" if "city" in a else "station")
                use("models", "train")
            for k in ("relief", "elevation", "yaw"):
                if k in a:
                    check(number(a[k]), "Expected numeric " + k)
            if t == "globe" or "point" in a:
                check(point(a.get("point")), "Expected [longitude,latitude]")
            if "route" in a:
                check(
                    isinstance(a["route"], list)
                    and len(a["route"]) >= 2
                    and all(point(x) for x in a["route"])
                    and (
                        not vehicle
                        or any(x[:2] != a["route"][0][:2] for x in a["route"])
                    ),
                    "Invalid route",
                )
            if "city" in a and "center" in a["city"]:
                m = a["city"]
                if t == "trail" or vehicle:
                    positions = (
                        a.get("route")
                        or read(LIB / "geo/trail.geojson")["geometry"]["coordinates"]
                    )
                else:
                    positions = [a.get("point", m["center"])]
                check_coverage(m, positions)
            if "voice" in a:
                use("sounds", ident(a["voice"]))
            if a.get("sound"):
                use("sounds", a["sound"])
            if a.get("photo"):
                use("photos", a["photo"])
            if t == "dossier":
                check(0 < len(a["photos"]) <= 5, "Expected 1–5 photos")
            for k in a.get("photos", []):
                use("photos", k)
            scenes.append(a)
        except (ValueError, TypeError, KeyError) as e:
            fail(f"Scene {i + 1}: {e}")
    return {**p, "scenes": scenes}, deps, style


def load(key, assets):
    path = BOOK / ident(key) / "briefing.json"
    p = read(path)
    check(p["id"] == key, "Folder name must match briefing ID")
    return compile_project(p, assets)


def player_shell(studio: bool, globe: bool, bootstrap: str | None) -> tuple[str, str]:
    engine = ROOT / "engine"
    page = (engine / "shell.html").read_text()
    css = (engine / "style.css").read_text()
    css = re.sub(
        r"url\(\.\./assets/fonts/([^)]+)\)",
        lambda m: "url(" + uri(LIB / "fonts" / m[1]) + ")",
        css,
    )
    if not studio:
        css += "\n.tools,#edit,.author{display:none!important} #project{pointer-events:none;appearance:none}"
    page = page.replace("<!--STYLE-->", "<style>" + css + "</style>")
    scripts = [(engine / "vendor/runtime.js").read_text()]
    if bootstrap is not None:
        scripts.append(bootstrap)
    if globe:
        scripts.append((engine / "vendor/orbit.js").read_text())
        scripts.append((engine / "globe.js").read_text())
    scripts.extend(
        (engine / f).read_text()
        for f in [
            "assets.js",
            "map.js",
            "terrain.js",
            "wind.js",
            "audio.js",
            "journey.js",
            "timeline.js",
            "caption.js",
            "hud.js",
            "composite.js",
            "intro.js",
            "transport.js",
            "scene.js",
            "itinerary.js",
            "player.js",
        ]
    )
    if bootstrap is None:
        # The hosted shell contains code only. Fetch one owner's data before initializing the engine.
        loader = (engine / "hosted.js").read_text()
        scripts = [scripts[0], loader.replace("/* ENGINE */", "\n".join(scripts[1:]))]
    page = page.replace(
        "<!--ENGINE-->",
        "\n".join(
            "<script>"
            + re.sub("</script", lambda m: r"<\/script", s, flags=re.IGNORECASE)
            + "</script>"
            for s in scripts
        ),
    )
    return page, css


def build(key, assets, studio=False, target=None, *, package=False):
    check(not package or (key and not studio), "A package contains one briefing")

    engine = ROOT / "engine"
    items = [load(k, assets) for k in ([key] if key else ids())]
    projects = [p for p, _, _ in items]
    # Store every named snapshot once, even when several shots share the same area.
    for project in projects:
        for shot in project["scenes"]:
            if shot.get("map"):
                del shot["city"]
    deps = {
        kind: set(assets[kind])
        if studio
        else set.union(*(d[kind] for _, d, _ in items))
        for kind in KINDS
    }

    def packed(kind):
        return {k: uri(assets[kind][k][1]) for k in sorted(deps[kind])}

    styles = {p["style"]: style for p, _, style in items}
    if studio:
        styles = {f.stem: read(f) for f in sorted((ROOT / "styles").glob("*.json"))}
    geo = LIB / "geo"
    data = {
        "images": packed("photos"),
        "models": packed("models"),
        "sounds": packed("sounds"),
        "styles": styles,
        "studio": studio,
        "fleet": FLEET,
        "maps": {k: read(assets["maps"][k][1]) for k in sorted(deps["maps"])},
    }
    if studio:
        examples = {}
        for project in projects:
            if project["id"] in ("quiet-january", "westbound"):
                for shot in project["scenes"]:
                    if shot["type"] in FLEET and shot.get("route"):
                        examples.setdefault(
                            shot["type"],
                            {
                                k: shot[k]
                                for k in (
                                    "title",
                                    "model",
                                    "map",
                                    "route",
                                    "endpoints",
                                    "routeCredit",
                                )
                                if k in shot
                            },
                        )
        data["examples"] = examples
    types = {s["type"] for p in projects for s in p["scenes"]}
    default_trails = [
        s
        for p in projects
        for s in p["scenes"]
        if s["type"] == "trail" and not s.get("route")
    ]
    if studio or default_trails:
        data["route"] = read(geo / "trail.geojson")["geometry"]["coordinates"]
    if studio or any(not (s.get("map") or s.get("city")) for s in default_trails):
        data["height"] = read(geo / "terrain.json")
    if (
        studio
        or "globe" in types
        or any(
            s["type"] == "intro" and s.get("point")
            for p in projects
            for s in p["scenes"]
        )
        or any(
            s["type"] in FLEET
            and s.get("route")
            and not (s.get("map") or s.get("city"))
            for project in projects
            for s in project["scenes"]
        )
    ):
        data["atlas"] = uri(geo / "atlas.png")
    if studio or "globe" in types:
        data.update(
            relief=uri(geo / "relief.jpg"),
            orbits=read(geo / "orbits.json"),
        )

    def js(x):
        return json.dumps(x, ensure_ascii=False, separators=(",", ":")).replace(
            "<", "\\u003c"
        )

    licenses = [(ROOT / "LICENSE").read_text(encoding="utf-8")]
    licenses.extend(p.read_text() for p in sorted((LIB / "fonts").glob("*/OFL.txt")))
    notices = licenses + [
        p.read_text() for p in sorted((engine / "vendor").glob("*LICENSE*"))
    ]
    notices.extend(
        sorted(
            {
                shot["routeCredit"]
                for project in projects
                for shot in project["scenes"]
                if shot.get("routeCredit")
            }
        )
    )
    if "atlas" in data and "orbits" not in data:
        notices.append("World map from Natural Earth, public domain.")
    if "orbits" in data:
        notices.append(
            "Globe and shaded relief from Natural Earth, public domain. Orbital elements from CelesTrak via Vantage. Estimates with satellite.js.\n"
            + dump(data["orbits"])
        )
    notices.extend(
        dump(assets[kind][k][0]) for kind in deps for k in sorted(deps[kind])
    )
    if package:
        project = projects[0]
        out = ROOT / "dist" / key / (key + ".dispatch")
        out.parent.mkdir(parents=True, exist_ok=True)
        payload = js({"project": project, "data": data, "credits": notices}).encode()
        header = js(
            {"format": "dispatch-v1", "name": project["name"], "bytes": len(payload)}
        ).encode()
        check(
            len(project["name"]) <= 200 and len(header) < 1024,
            "Trip name too long",
        )
        with out.open("wb") as file:
            file.write(header + b"\n")
            file.write(payload)
        return out, project

    bootstrap = (
        "window.DispatchData="
        + js(data)
        + ";window.DispatchProjects="
        + js(projects)
        + ";"
    )
    page, css = player_shell(studio, "orbits" in data, bootstrap)
    page = page.replace(
        "</body>",
        '<template id="credits">'
        + html.escape("\n".join(notices))
        + "</template></body>",
    )
    out = target or (
        ROOT / "Dispatch.html" if studio else ROOT / "dist" / key / "index.html"
    )
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(page, encoding="utf-8")
    if not studio:
        (out.parent / "credits.txt").write_text("\n".join(notices))
        project = projects[0]
        reference_path = out.parent / "itinerary.html"
        trip_path = out.parent / "trip.jsonld"
        if "itinerary" in project:
            plan = {
                k: project[k]
                for k in ("name", "sampleItinerary", "itinerary")
                if k in project
            }
            script = (engine / "itinerary.js").read_text()
            credits = html.escape("\n".join(licenses))
            reference = (
                '<!doctype html><html lang="en"><meta charset="utf-8">'
                '<meta name="viewport" content="width=device-width, initial-scale=1">'
                f"<title>{html.escape(project['name'])} · Itinerary</title><style>{css}</style>"
                '<body class="reference"><main id="plan"></main>'
                f'<template id="credits">{credits}</template>'
                f'<script>{script}\nshowItinerary(document.getElementById("plan"),{js(plan)})</script></body></html>'
            )
            reference_path.write_text(reference, encoding="utf-8")
        elif target is None:
            reference_path.unlink(missing_ok=True)
        trip = trip_jsonld(project)
        if not project.get("sampleItinerary") and trip["subTrip"]:
            trip_path.write_text(dump(trip), encoding="utf-8")
        elif target is None:
            trip_path.unlink(missing_ok=True)
    return out, projects[0]


def ids():
    return sorted(
        (p.parent.name for p in BOOK.glob("*/briefing.json")),
        key=lambda k: (k != "quiet", k),
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    for name in ["check", "catalog", "studio"]:
        sub.add_parser(name)
    for name in ["build", "package", "render", "new", "import"]:
        q = sub.add_parser(name)
        q.add_argument("id", type=ident)
        if name == "new":
            q.add_argument("--from", dest="base", default="signal")
        if name == "import":
            q.add_argument("file", type=Path)
        if name == "render":
            q.add_argument("--portrait", action="store_true")
            q.add_argument("--fps", type=int, choices=[24, 25, 30, 60], default=24)
            q.add_argument("--output", type=Path)
    a = sub.add_parser("add")
    a.add_argument("kind", choices=KINDS)
    a.add_argument("id", type=ident)
    a.add_argument("path", type=Path)
    a.add_argument("--source", required=True)
    a.add_argument("--rights", required=True)
    args = parser.parse_args()
    cmd = args.command
    if cmd == "add":
        print(register(args.kind, args.id, args.path, args.source, args.rights))
        return
    assets = catalog()
    if cmd == "catalog":
        for k, items in assets.items():
            for name, (meta, _) in items.items():
                print(k, name, meta["source"], meta["rights"], sep=" | ")
    elif cmd in ("new", "import"):
        p = read(
            BOOK / ident(args.base) / "briefing.json" if cmd == "new" else args.file
        )
        check(p.get("version") == 1, "Unsupported project version")
        p.update(id=args.id)
        if cmd == "new":
            p.update(name=args.id.replace("-", " ").title(), code=args.id.upper()[:10])
        compile_project(p, assets)
        folder = BOOK / args.id
        folder.mkdir()
        (folder / "briefing.json").write_text(dump(p))
        print(folder)
    elif cmd == "check":
        for k in ids():
            p, _, _ = load(k, assets)
            print(
                f"{k} | {len(p['scenes'])} shots | {sum(a['beats'] for a in p['scenes']) * 60 / p['bpm']:.2f}s"
            )
        print(sum(map(len, assets.values())), "assets checked")
    elif cmd == "studio":
        print(build(None, assets, True)[0])
    else:
        out, _ = build(args.id, assets, package=cmd == "package")
        print(out, flush=True)
        if cmd == "render":
            args2 = [
                sys.executable,
                str(ROOT / "tools/render.py"),
                str(out),
                str(args.output or out.with_name(args.id + ".mp4")),
                "--fps",
                str(args.fps),
            ]
            if args.portrait:
                args2 += ["--portrait"]
            subprocess.run(args2, check=True)


if __name__ == "__main__":
    try:
        main()
    except (
        KeyError,
        ValueError,
        OSError,
        TypeError,
        subprocess.CalledProcessError,
    ) as e:
        sys.exit(f"Dispatch: {e}")
