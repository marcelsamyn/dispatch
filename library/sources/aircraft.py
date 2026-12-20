"""Generate the three original, illustrative airliners with python3 library/sources/aircraft.py /tmp.

Profiles use hundredths of the length. Reference proportions from Airbus A320neo
specifications, Boeing 737 MAX specifications and Boeing 747-400 airport planning.
"""

import itertools
import sys
from math import cos, pi, sin
from pathlib import Path

from fleet import amber, glass, shadow, silver, steel, white, write_glb


def airliner(
    path: Path,
    length: float,
    span: float,
    diameter: float,
) -> None:
    jumbo = path.stem == "boeing-747-400"
    split = path.stem == "boeing-737-max-8"
    positions, colors = [], []

    def quad(a, b, c, d, color):
        positions.extend((a, b, c, a, c, d))
        colors.extend([color] * 6)

    # The upper deck blends into the crown aft of the wing root.
    radius = diameter * 50 / length
    profile = [
        # station, center height, radius fraction, upper deck
        (-50, 1.4, 0.035, 0),
        (-49, 1.4, 0.10, 0),
        (-45, 1.25, 0.30, 0),
        (-40, 0.78, 0.62, 0),
        (-35, 0.37, 0.85, 0),
        (-30, 0.08, 0.98, 0),
        (-26, 0, 1, 0),
        (9, 0, 1, 0),
        (12, 0, 1, 0.32),
        (16, 0, 1, 1.8),
        (20, 0, 1, 2.45),
        (24, 0, 1, 2.55),
        (36, 0, 1, 2.55),
        (39, 0, 0.99, 2.44),
        (41, -0.05, 0.97, 2),
        (43, -0.2, 0.92, 0.68),
        (45, -0.46, 0.83 if not split else 0.74, 0),
        (47.5, -0.8, 0.62 if not split else 0.49, 0),
        (49, -1, 0.40 if not split else 0.29, 0),
        (49.8, -1, 0.18 if not split else 0.12, 0),
        (50, -1, 0.008, 0),
    ]

    def hull(x, angle, side, lift=0):
        for a, b in itertools.pairwise(profile):
            if x <= b[0]:
                u = (x - a[0]) / (b[0] - a[0])
                y, r, upper = [i + (j - i) * u for i, j in zip(a[1:], b[1:])]
                r = radius * r + lift
                crown = upper * max(0, sin(angle)) ** 2 if jumbo else 0
                return x, y + r * sin(angle) + crown, side * r * cos(angle)
        raise ValueError(x)

    for x in (-50, 50):
        quad(
            hull(x, -pi / 2, 1),
            hull(x, 0, 1),
            hull(x, pi / 2, 1),
            hull(x, 0, -1),
            steel,
        )

    def half(side: int) -> None:
        for a, b in itertools.pairwise(profile):
            for i in range(-10, 10):
                lo, hi = pi * i / 20, pi * (i + 1) / 20
                color = shadow if i < -4 else amber if i < -3 else white
                quad(
                    hull(a[0], lo, side),
                    hull(b[0], lo, side),
                    hull(b[0], hi, side),
                    hull(a[0], hi, side),
                    color,
                )

        def panel(x, angle, width, height, color, lift=0.06):
            left, right = x - width / 2, x + width / 2
            bottom, top = angle - height / 2, angle + height / 2
            quad(
                hull(left, bottom, side, lift),
                hull(right, bottom, side, lift),
                hull(right, top, side, lift),
                hull(left, top, side, lift),
                color,
            )

        doors = [-27, -11, 5, 21, 38] if jumbo else [-27, 35]
        for x in doors:
            for i in range(-3, 4):
                panel(x, 0.12 * i, 1.65 if jumbo else 2.7, 0.12, steel)
                panel(x, 0.116 * i, 1.3 if jumbo else 2.2, 0.116, silver, 0.09)
            panel(x, 0.18, 0.57 if jumbo else 0.94, 0.15, glass, 0.14)
        pitch = 1.17 if jumbo else 2
        for i in range(54 if jumbo else 30):
            x = -25 + i * pitch
            if min(abs(x - d) for d in doors) > pitch * 0.83:
                panel(x, 0.16, pitch * 0.54, 0.22, glass)
        if jumbo:
            for i in range(13):
                panel(21 + 1.35 * i, 0.706, 0.7, 0.14, glass)

        # Raked windshield and quarter lights wrap around the nose.
        # Follow the changing curvature up to the center post.
        panes = [
            (38, 0.27, 37.8, 0.61),
            (40.4, 0.31, 40.2, 0.65),
            (40.8, 0.32, 40.6, 0.66),
            (43, 0.44, 42.4, 0.77),
            (43.35, 0.48, 42.75, 0.8),
            (45, 0.71, 44.1, 0.96),
            (46.6, 1.08, 45.55, 1.23),
            (47.35, 1.53, 46.25, 1.53),
        ]

        def edge(section):
            x, t, u, v = section
            if jumbo:
                x, t, u, v = (
                    37 + (x - 38) * 0.7,
                    min(t + 0.36, 1.53),
                    36.7 + (u - 38) * 0.7,
                    min(v + 0.32, 1.53),
                )
            return [
                hull(x + (u - x) * i / 3, t + (v - t) * i / 3, side, 0.13)
                for i in range(4)
            ]

        for i in [0, 2, 4, 5, 6]:
            previous = edge(panes[i])
            for j in range(1, 4):
                current = edge(
                    [a + (b - a) * j / 3 for a, b in zip(panes[i], panes[i + 1])]
                )
                for k in range(3):
                    quad(
                        previous[k], current[k], current[k + 1], previous[k + 1], glass
                    )
                previous = current

        # Each wing station specifies distance outboard, height and chord endpoints.
        def foil(stations, vertical=False):
            def section(station, u, face):
                z, y, front, rear = station
                thickness = (0.01 + 0.043 * sin(pi * u**0.70)) * (front - rear) * face
                x = front + (rear - front) * u
                if vertical:
                    return x, y, thickness
                return x, y + thickness, side * z

            chord = [0, 0.08, 0.42, 0.71, 0.735, 1]
            cap = stations[-1][:4]
            for u, v in itertools.pairwise(chord):
                quad(
                    section(cap, u, -1),
                    section(cap, v, -1),
                    section(cap, v, 1),
                    section(cap, u, 1),
                    white,
                )
            for a, b in itertools.pairwise(stations):
                for face in [-1, 1]:
                    for i, (u, v) in enumerate(itertools.pairwise(chord)):
                        color = (
                            b[4]
                            if len(b) > 4
                            else [steel, white, silver, steel, white][i]
                        )
                        quad(
                            section(a[:4], u, face),
                            section(a[:4], v, face),
                            section(b[:4], v, face),
                            section(b[:4], u, face),
                            color,
                        )
                for u in [0, 1]:
                    quad(
                        section(a[:4], u, -1),
                        section(a[:4], u, 1),
                        section(b[:4], u, 1),
                        section(b[:4], u, -1),
                        steel,
                    )

        tip = 50 * span / length
        end = -16 if jumbo else -10
        wing = [(2, -2.5, 14, -10), (14, -1.45, 7, -9), (tip - 2, 2, end, end - 4)]
        wing += [
            (tip - 0.9, 3, end - 1, end - 4.4, amber),
            (tip, 5 if jumbo else 8, end - 3, end - 5, amber),
        ]
        foil(wing)
        if split:
            foil([wing[2], (tip, -1.5, end - 3, end - 5, shadow)])
        foil([(1, 1, -31, -45), (16, 4, -43, -48)])
        if side == 1:
            foil(
                [
                    (0, 2, -23, -45),
                    (0, 5, -29, -45, shadow),
                    (0, 13, -36, -46, shadow),
                    (0, 15, -37.4, -46.25, amber),
                    (0, 19 if jumbo else 21, -42, -47, shadow),
                ],
                True,
            )

        def engine(x, y, z, r, leading):
            def point(dx, radial, index):
                a = pi * index / 12
                return (
                    x + dx * r,
                    y + radial * r * sin(a),
                    side * (z + radial * r * cos(a)),
                )

            rings = [
                (-2.2, 0.02, steel),
                (-1.7, 0.44, steel),
                (-1.64, 0.58, glass),
                (-1.18, 0.66, steel),
                (-1.16, 0.83, shadow),
                (-0.52, 1, shadow),
                (0.58, 1, shadow),
                (0.76, 0.97, silver),
                (0.81, 0.87, white),
                (0.69, 0.81, steel),
                (0.36, 0.76, glass),
                (0.36, 0.02, glass),
            ]
            for a, b in itertools.pairwise(rings):
                for i in range(24):
                    quad(
                        point(*a[:2], i),
                        point(*a[:2], i + 1),
                        point(*b[:2], i + 1),
                        point(*b[:2], i),
                        b[2],
                    )
            for i in range(0, 24, 2):
                quad(
                    point(0.39, 0.17, i),
                    point(0.39, 0.76, i + 1),
                    point(0.39, 0.76, i + 1.78),
                    point(0.39, 0.17, i + 1),
                    steel,
                )
                quad(
                    point(0.62, 0.03, i),
                    point(0.62, 0.03, i + 2),
                    point(0.38, 0.21, i + 2),
                    point(0.38, 0.21, i),
                    silver,
                )
            # Extend aft beneath the leading edge and fair into the nacelle.
            outline = [
                (leading - 2, y + r * 1.40),
                (leading, y + r * 1.40),
                (x + 1, y + r * 0.92),
                (x - r * 1.4, y + r * 0.34),
            ]
            for dz in [-0.29, 0.29]:
                quad(*[(ax, ay, side * (z + dz)) for ax, ay in outline], silver)
            for a, b in itertools.pairwise(outline):
                quad(
                    (*a, side * (z - 0.29)),
                    (*a, side * (z + 0.29)),
                    (*b, side * (z + 0.29)),
                    (*b, side * (z - 0.29)),
                    steel,
                )

        if jumbo:
            engine(9, -4.65, 17, 2.56, 4.6)
            engine(0, -3.3, 30, 2.56, -5.6)
        else:
            engine(11, -5.4, 15, 2.95 if split else 3.32, 6.3)

    half(-1)
    half(1)
    write_glb(path, [tuple(v * length / 100 for v in p) for p in positions], colors)


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    airliner(folder / "airbus-a320neo.glb", 37.57, 35.8, 3.95)
    airliner(folder / "boeing-737-max-8.glb", 39.5, 35.9, 3.76)
    airliner(folder / "boeing-747-400.glb", 70.67, 64.44, 6.50)
