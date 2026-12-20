"""Generate the Dispatch surface fleet. Run python3 library/sources/ground.py OUTPUT_DIR."""

import sys
from math import cos, sin, tau
from pathlib import Path

from fleet import amber, glass, ink, shadow, silver, steel, white, write_glb

sides = (-1, 1)
positions = []
colors = []


def quad(a, b, c, d, color):
    positions.extend((a, b, c, a, c, d))
    colors.extend([color] * 6)


def skin(a, b, color):
    for i in range(len(a)):
        quad(a[i - 1], a[i], b[i], b[i - 1], color)


def cap(ring, color):
    for i in range(1, len(ring) - 1):
        quad(ring[0], ring[i], ring[i + 1], ring[0], color)


def box(x, y, z, w, h, d, color):
    a, b = [
        [
            (x + dx * w / 2, y + dy * h / 2, z + dz * d / 2)
            for dx, dy in [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        ]
        for dz in sides
    ]
    skin(a, b, color)
    quad(*a, color)
    quad(*b, color)


def beam(a, b, radius, color):
    # Square cross section in the XY plane for collector arms and mirror struts.
    x, y = b[0] - a[0], b[1] - a[1]
    k = radius / (x * x + y * y) ** 0.5
    skin(
        *[
            [
                (u + i * y * k, v - i * x * k, w + j * radius)
                for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]
            ]
            for u, v, w in (a, b)
        ],
        color,
    )


def wheel(x, r, z, side):
    def ring(radius, depth):
        return [
            (
                x + radius * cos(i * tau / 20),
                r + radius * sin(i * tau / 20),
                side * (z + depth),
            )
            for i in range(20)
        ]

    back = ring(r, -0.29)
    cap(back, ink)
    for radius, depth, color in [
        (1, -0.04, ink),
        (0.91, 0, shadow),
        (0.63, 0, ink),
        (0.58, 0.02, silver),
        (0.47, 0.02, steel),
        (0.31, 0.04, shadow),
    ]:
        front = ring(radius * r, depth)
        skin(back, front, color)
        back = front
    cap(front, silver)


def body(rear, half, bevel, levels):
    """Horizontal body sections (height, nose x, color below)."""
    rings = []
    for y, nose, color in levels:
        ring = [
            (x, y, z)
            for x, z in [
                (rear, -half + bevel),
                (rear + bevel, -half),
                (nose - bevel, -half),
                (nose, -half + bevel),
                (nose + 0.08, 0),
                (nose, half - bevel),
                (nose - bevel, half),
                (rear + bevel, half),
                (rear, half - bevel),
            ]
        ]
        if rings:
            skin(rings[-1], ring, color)
        rings.append(ring)
    cap(rings[0], shadow)
    cap(rings[-1], silver)


def vent(x, y, length):
    box(x, y + 0.10, 0, length, 0.2, 1.66, steel)
    box(x, y + 0.20, 0, length - 0.15, 0.05, 1.48, shadow)
    for i in range(7):
        box(x + length * (i - 3) / 8, y + 0.23, 0, 0.056, 0.04, 1.47, silver)


def pantograph(x, y):
    box(x, y + 0.1, 0, 2.45, 0.2, 1.45, shadow)
    for sign in sides:
        z = sign * 0.39
        box(x + 0.83, y + 0.24, z, 0.27, 0.25, 0.27, amber)
        beam((x + 0.86, y + 0.34, z), (x - 1.19, y + 1.12, z), 0.063, steel)
        beam((x - 1.19, y + 1.12, z), (x + 0.18, y + 1.83, z), 0.044, silver)
        beam((x - 1.06, y + 1.06, z), (x + 0.21, y + 1.70, z), 0.032, steel)
    box(x + 0.18, y + 1.84, 0, 0.12, 0.08, 2.07, shadow)
    box(x + 0.18, y + 1.91, 0, 0.07, 0.07, 1.69, amber)


def window(x, y, z, w, h):
    side = 1 if z > 0 else -1
    box(x, y, z, w, h, 0.036, ink)
    box(x, y, z + side * 0.022, w - 0.1, h - 0.11, 0.023, glass)
    box(x, y + h * 0.32, z + side * 0.035, w - 0.11, 0.04, 0.01, steel)


def door(x, bottom, top, z, w, color):
    side = 1 if z > 0 else -1
    h = top - bottom
    box(x, bottom + h / 2, z + side * 0.02, w, h, 0.06, ink)
    for sign in sides:
        dx = x + sign * w * 0.246
        box(dx, bottom + h / 2, z + side * 0.055, w * 0.47, h - 0.09, 0.029, color)
        window(dx, top - h * 0.39, z + side * 0.08, w * 0.34, h * 0.61)
    box(x, bottom, z + side * 0.078, w, 0.055, 0.06, silver)


def headlights(x, y, z, width):
    for sign in sides:
        box(x, y, z * sign, width * 0.25, 0.23, width, ink)
        box(x + width * 0.13, y, z * sign, 0.072, 0.126, width * 0.79, white)


def train(double, coach=False):
    # The single deck driving trailer has a long sloping cab. The two-level
    # commuter has a blunt face, short vestibules and a dropped center floor.
    roof = 4.55 if double else 3.82
    nose = 11.7 if coach else 10.36 if double else 8.19
    upper = 3.96 if double else 3.36
    cab_base = 2.26 if double else 2.37
    cab_x = 11.23 + (nose - 11.23) * (cab_base - 1.94) / (upper - 1.94)
    body(
        -11.7,
        1.48,
        0.33,
        [
            (0.53, 11.7 if coach else 11.02, shadow),
            (0.88, 11.57, shadow),
            (1.14, 11.62, shadow),
            (1.79, 11.38, white),
            (1.94, 11.23, amber),
            (cab_base, cab_x, white),
            (upper, nose, glass),
            (upper + 0.16, nose - 0.31, ink),
            (roof, nose if coach else nose - 0.76, shadow),
        ],
    )
    box(-11.80, 1.95, 0, 0.35, 2.84, 1.49, shadow)
    box(-11.98, 2.01, 0, 0.04, 2.26, 1.27, steel)
    box(-12.01, 2.4, 0, 0.03, 0.87, 0.94, glass)
    if coach:
        box(11.80, 1.95, 0, 0.35, 2.84, 1.49, shadow)
    else:
        box(11.57, 0.79, 0, 0.86, 0.27, 0.57, ink)
        headlights(11.52, 1.54, 0.88, 0.62)
        box(11.57, 1.42, 0, 0.12, 0.19, 0.56, ink)
        box(11.64, 1.42, 0, 0.033, 0.11, 0.44, steel)
        box(nose - 0.11, upper + 0.08, 0, 0.28, 0.13, 0.42, white)
        for sign in sides:
            box(-11.74, 1.51, sign * 0.98, 0.12, 0.17, 0.22, amber)
            beam(
                (cab_x + 0.06, cab_base + 0.012, sign * 0.91),
                (
                    cab_x + 0.09 - (cab_x - nose) * 0.29,
                    cab_base + 0.29 * (upper - cab_base),
                    sign * 0.11,
                ),
                0.027,
                ink,
            )

    box(-1.28, 0.68, 0, 10.64, 0.71, 2.8, steel if double else shadow)
    for s in sides:
        z = s * 1.48
        for axle in [-8.52, 7.23]:
            box(axle, 0.53, s * 1.06, 3.98, 0.6, 0.35, shadow)
            for dx in [-1.12, 1.12]:
                wheel(axle + dx, 0.51, 1.24, s)
            box(axle, 0.56, s * 1.28, 1.21, 0.19, 0.09, steel)
        box(-2.39, 2.63, z, 17.92, 1.55, 0.03, white)
        if coach:
            box(9.13, 2.63, z, 5.04, 1.55, 0.03, white)
            for x in [7.6, 9.02, 10.44]:
                window(x, 2.63, z + 0.039 * s, 1.30, 1.08)
        else:
            # Sloped cab windows taper towards a colored nose.
            side_x = z + 0.018 * s
            quad(
                (6.71, cab_base, side_x),
                (nose - 0.38, cab_base, side_x),
                (nose - 0.89, upper, side_x),
                (6.71, upper, side_x),
                white,
            )
            window(7.23, 2.875, z + 0.039 * s, 0.87, 0.82)
        if double:
            if not coach:
                window(8.92, 2.97, z + 0.039 * s, 1.68, 1.18)
            box(-1.25, 2.44, z + 0.01 * s, 12.58, 2.72, 0.05, white)
            box(-1.25, 2.52, z + 0.05 * s, 12.58, 0.22, 0.02, steel)
            for y in [1.87, 3.29]:
                for i in range(8):
                    window(-6.71 + i * 1.56, y, z + 0.04 * s, 1.42, 0.97)
        else:
            box(-1.42, 2.59, z + 0.02 * s, 13.07, 1.14, 0.026, ink)
            for i in range(8):
                window(-7.12 + i * 1.62, 2.57, z + 0.05 * s, 1.49, 1.03)
        for x in [-8.84, 5.91]:
            door(x, 1.03, 3.31, z + 0.042 * s, 1.58, amber if double else steel)
        window(-10.52, 2.56, z + 0.035 * s, 1.32, 1.08)
        box(-2.1, upper + 0.08, z, 18.43, 0.13, 0.024, white)
        for i in range(5):
            box(-4 + i * 1.63, 0.66, s * 1.42, 1.48, 0.32, 0.035, steel)
    vent(-8, roof, 3.73)
    if not coach:
        pantograph(-3.43, roof)
    vent(2.44, roof, 4.27)


def tram():
    for i in range(5):
        x = (i - 2) * 5.11
        end = i == 4
        nose = x + 2.32
        body(
            x - 2.32,
            1.23,
            0.29,
            [
                (0.33, nose - 0.27, ink),
                (0.44, nose, silver),
                (0.97, nose, white),
                (1.05, nose, amber),
                (1.32, nose, ink),
                (2.79, nose - (0.54 if end else 0), glass),
                (3.03, nose - (0.76 if end else 0), ink),
                (3.28, nose - (0.91 if end else 0), white),
            ],
        )
        if i:
            for j in range(6):
                box(
                    x - 2.78 + j * 0.083,
                    1.81,
                    0,
                    0.081,
                    2.74,
                    2.21 if j % 2 else 2.32,
                    steel if j % 2 else ink,
                )
        if i == 2:
            pantograph(x, 3.28)
        else:
            vent(x - 0.18, 3.28, 2.35)
        for s in sides:
            z = s * 1.23
            if i % 2 == 0:
                for dx in [-0.94, 0.94]:
                    wheel(x + dx, 0.34, 1.18, s)
            door(x - 0.72, 0.37, 2.94, z, 1.44, silver)
            window(x + (0.65 if end else 1), 1.99, z, 1.25 if end else 1.77, 1.78)
            box(x - 1.68, 1.65, z, 0.25, 2.73, 0.039, silver)
            box(x - 0.27, 3.06, z, 3.43, 0.117, 0.037, amber)
    headlights(12.58, 0.76, 0.76, 0.42)
    for sign in sides:
        box(-12.57, 0.76, 0.76 * sign, 0.093, 0.15, 0.25, amber)
        beam((12.58, 1.31, sign * 0.74), (12.47, 1.74, sign * 0.14), 0.025, ink)


def bus():
    body(
        -5.96,
        1.26,
        0.15,
        [
            (0.31, 5.91, ink),
            (0.56, 5.97, steel),
            (1.02, 5.93, white),
            (1.17, 5.92, amber),
            (2.62, 5.88, glass),
            (2.98, 5.86, ink),
            (3.11, 5.76, white),
        ],
    )
    vent(-1.16, 3.11, 3.47)
    box(2.64, 3.16, 0, 1.13, 0.1, 1.12, silver)
    for s in sides:
        z = s * 1.26
        box(-5.99, 0.85, 0.96 * s, 0.074, 0.58, 0.21, ink)
        box(-6.03, 0.86, 0.96 * s, 0.03, 0.34, 0.15, amber)
        for x in [-3.47, 3.26]:
            box(x, 0.66, s * 1.265, 1.28, 0.69, 0.052, shadow)
            wheel(x, 0.53, 1.34, s)
        for x in [-4.94, -3.45, -1.96, 1.60, 3.17]:
            window(x, 1.96, z, 1.43, 1.41)
        for x in [-0.18, 4.95]:
            door(x, 0.35, 2.87, z, 1.47, shadow)
        box(-1.27, 2.91, z, 8.85, 0.106, 0.034, amber)
        box(-4.93, 0.77, z, 1.39, 0.51, 0.051, shadow)
        for i in range(5):
            box(-4.93, 0.56 + i * 0.105, s * 1.29, 1.32, 0.042, 0.03, steel)
        beam((5.61, 2.88, z), (6.02, 2.79, s * 1.55), 0.038, steel)
        box(6.02, 2.53, s * 1.55, 0.17, 0.57, 0.21, ink)
        box(6, 2.66, s * 1.55, 0.19, 0.086, 0.22, amber)
        beam((6.029, 1.19, s * 0.74), (6.031, 1.43, s * 0.17), 0.018, ink)
        for i in range(3):
            box(-4.5 + 4.5 * i, 3.01, z, 0.154, 0.034, 0.033, amber)
    for i in range(4):
        box(-5.98, 0.65 + i * 0.096, 0, 0.046, 0.054, 1.41, steel)
    headlights(6, 0.737, 0.941, 0.37)
    box(6.03, 0.755, 0, 0.068, 0.328, 1.16, shadow)
    box(6.06, 0.705, 0, 0.028, 0.123, 0.53, silver)
    # Abstract LED lettering keeps the vehicle independent of the bus line.
    box(5.96, 2.78, 0, 0.053, 0.347, 2.19, ink)
    for i in range(3):
        box(6, 2.79, 0.925 - i * 0.176, 0.036, 0.217, 0.092, amber)
    for i in range(12):
        box(6, 2.8, 0.294 - i * 0.108, 0.036, 0.109 if i % 3 else 0.077, 0.075, amber)


if __name__ == "__main__":
    for name, build in [
        ("train-intercity", lambda: train(False)),
        ("train-double-deck", lambda: train(True)),
        ("train-intercity-coach", lambda: train(False, True)),
        ("train-double-deck-coach", lambda: train(True, True)),
        ("tram-articulated", tram),
        ("bus-city", bus),
    ]:
        positions.clear()
        colors.clear()
        build()
        write_glb(Path(sys.argv[1]) / f"{name}.glb", positions, colors)
