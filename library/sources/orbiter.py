"""Generate the original Relay orbiter. Usage: python3 library/sources/orbiter.py /tmp/orbiter.glb"""

import sys, math, json, struct
from pathlib import Path
from math import cos, sin, pi

positions = []
colors = []
metal = (0.38, 0.54, 0.61)
light = (0.85, 0.94, 0.92)
dark = (0.025, 0.057, 0.086)
foil = (0.92, 0.34, 0.042)
cell = (0.022, 0.19, 0.38)


def quad(a, b, c, d, col):
    for p in (a, b, c, a, c, d):
        positions.append(p)
        colors.append(col)


def box(x, y, z, w, h, d, col):
    v = [
        (
            x + (i % 2 - 0.5) * w,
            y + ((i >> 1) % 2 - 0.5) * h,
            z + ((i >> 2) % 2 - 0.5) * d,
        )
        for i in range(8)
    ]
    for q in [
        (0, 2, 3, 1),
        (4, 5, 7, 6),
        (0, 1, 5, 4),
        (2, 6, 7, 3),
        (1, 3, 7, 5),
        (0, 4, 6, 2),
    ]:
        quad(*(v[i] for i in q), col)


def lathe(y, z, sections, col, count=40):
    for (r1, d1), (r2, d2) in zip(sections, sections[1:]):

        def v(i, r, d):
            t = 2 * pi * i / count
            return r * cos(t), y + r * sin(t), z + d

        for i in range(count):
            quad(v(i, r1, d1), v(i + 1, r1, d1), v(i + 1, r2, d2), v(i, r2, d2), col)


box(0, 0, 0, 1.28, 1.28, 1.53, foil)
for h in [-0.63, 0.63]:
    box(0, h, 0, 1.43, 0.1, 1.72, light)
    for x in [-0.61, 0.61]:
        box(x, 0, h, 0.14, 1.32, 0.11, dark)
for x in [-0.51, -0.26, 0, 0.26, 0.51]:
    box(x, 0.705, 0, 0.19, 0.05, 1.35, metal)
for sign in [-1, 1]:
    box(sign * 0.84, 0, 0, 0.49, 0.14, 0.12, light)
    for j in range(3):
        x = sign * (1.67 + j * 1.24)
        box(x, 0, 0, 1.21, 1.72, 0.07, metal)
        box(x, 0, 0.04, 1.16, 1.67, 0.04, dark)
        for ix in range(6):
            for iy in range(10):
                box(
                    x + (ix - 2.5) * 0.19,
                    (iy - 4.5) * 0.164,
                    0.075,
                    0.177,
                    0.153,
                    0.015,
                    cell if iy % 3 else (0.028, 0.23, 0.49),
                )
    for z in [-0.45, 0, 0.45]:
        box(sign * 0.665, 0, z, 0.06, 0.98, 0.17, metal)
    box(sign * 0.53, 0.98, -0.49, 0.018, 0.7, 0.018, light)
    box(sign * 0.53, 1.36, -0.49, 0.048, 0.095, 0.048, foil)
lathe(0, 0.77, [(0.51, 0), (0.51, 0.21), (0.31, 0.28), (0.31, 0.4)], dark)
lathe(
    0,
    1.15,
    [(0.06, 0), (0.22, 0.018), (0.48, 0.12), (0.72, 0.3), (0.91, 0.55), (0.93, 0.57)],
    light,
)
lathe(0, 1.15, [(0.93, 0.57), (0.94, 0.6), (0.89, 0.6)], foil)
lathe(
    0, 1.1, [(0.042, 0), (0.042, 0.86), (0.14, 0.86), (0.14, 1.02), (0.001, 1.02)], foil
)
lathe(
    0,
    -0.8,
    [(0.48, 0), (0.28, -0.35), (0.49, -0.71), (0.43, -0.71), (0.24, -0.39)],
    metal,
)


def pack(arr):
    return b"".join(struct.pack("<fff", *pt) for pt in arr)


raw = pack(positions) + pack(colors)
n = len(positions)
doc = {
    "asset": {"version": "2.0", "generator": "Dispatch / Relay"},
    "scene": 0,
    "scenes": [{"nodes": [0]}],
    "nodes": [{"mesh": 0, "name": "Relay"}],
    "meshes": [
        {"primitives": [{"attributes": {"POSITION": 0, "COLOR_0": 1}, "material": 0}]}
    ],
    "materials": [
        {
            "doubleSided": True,
            "pbrMetallicRoughness": {"metallicFactor": 0.24, "roughnessFactor": 0.51},
        }
    ],
    "accessors": [
        dict(
            bufferView=i,
            count=n,
            componentType=5126,
            type="VEC3",
            min=list(map(min, zip(*v))),
            max=list(map(max, zip(*v))),
        )
        for i, v in enumerate([positions, colors])
    ],
    "bufferViews": [
        dict(buffer=0, byteOffset=i * 12 * n, byteLength=n * 12, target=34962)
        for i in [0, 1]
    ],
    "buffers": [{"byteLength": len(raw)}],
}
js = json.dumps(doc, separators=(",", ":")).encode()
js += b" " * (-len(js) % 4)
with Path(sys.argv[1]).open("xb") as f:
    f.write(
        struct.pack("<4sIII4s", b"glTF", 2, 28 + len(js) + len(raw), len(js), b"JSON")
        + js
        + struct.pack("<I4s", len(raw), b"BIN\0")
        + raw
    )
