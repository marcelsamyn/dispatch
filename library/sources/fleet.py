"""Shared fleet palette and indexed, vertex-colored GLB writer."""

import json
import math
import struct
from pathlib import Path

# Linear RGB under the cool studio lights.
ink = (0.008, 0.015, 0.023)
glass = (0.019, 0.052, 0.074)
shadow = (0.073, 0.090, 0.108)
steel = (0.24, 0.29, 0.32)
silver = (0.60, 0.65, 0.66)
white = (0.95, 0.96, 0.93)
amber = (1, 0.27, 0.031)


def face_normal(a, b, c):
    x, y, z = (j - i for i, j in zip(a, b))
    u, v, w = (j - i for i, j in zip(a, c))
    normal = y * w - z * v, z * u - x * w, x * v - y * u
    length = math.hypot(*normal)
    if length:
        return tuple(component / length for component in normal)


def write_glb(path, positions, colors, normals=None):
    if len(positions) % 3 or len(colors) != len(positions):
        raise ValueError("Supply three positions and three colors per triangle")
    vertices = {}
    indices = []
    for i in range(0, len(positions), 3):
        flat = face_normal(*positions[i : i + 3])
        if flat is None:
            continue
        for j in range(i, i + 3):
            normal = (normals[j] if normals is not None else None) or flat
            # A 20-byte stride keeps attributes aligned to four bytes for WebGL.
            vertex = struct.pack(
                "<3f3bx4B",
                *positions[j],
                *(round(127 * n) for n in normal),
                *(round(255 * c) for c in colors[j]),
                255,
            )
            indices.append(vertices.setdefault(vertex, len(vertices)))

    data = b"".join(vertices)
    offset = len(data)
    index_type, fmt = (5123, "H") if len(vertices) < 65536 else (5125, "I")
    data += struct.pack(f"<{len(indices)}{fmt}", *indices)
    count = len(vertices)
    axes = list(zip(*positions))
    doc = {
        "asset": {"version": "2.0", "generator": "Dispatch"},
        "extensionsUsed": ["KHR_mesh_quantization"],
        "extensionsRequired": ["KHR_mesh_quantization"],
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0}],
        "meshes": [
            {
                "primitives": [
                    {
                        "attributes": {"POSITION": 0, "NORMAL": 1, "COLOR_0": 2},
                        "indices": 3,
                        "material": 0,
                    }
                ]
            }
        ],
        "materials": [
            {
                "doubleSided": True,
                "pbrMetallicRoughness": {
                    "metallicFactor": 0.18,
                    "roughnessFactor": 0.46,
                },
            }
        ],
        "accessors": [
            {
                "bufferView": 0,
                "count": count,
                "type": "VEC3",
                "componentType": 5126,
                "min": list(map(min, axes)),
                "max": list(map(max, axes)),
            },
            {
                "bufferView": 0,
                "byteOffset": 12,
                "count": count,
                "type": "VEC3",
                "componentType": 5120,
                "normalized": True,
            },
            {
                "bufferView": 0,
                "byteOffset": 16,
                "count": count,
                "type": "VEC4",
                "componentType": 5121,
                "normalized": True,
            },
            {
                "bufferView": 1,
                "count": len(indices),
                "type": "SCALAR",
                "componentType": index_type,
            },
        ],
        "bufferViews": [
            {"buffer": 0, "byteLength": offset, "byteStride": 20, "target": 34962},
            {
                "buffer": 0,
                "byteOffset": offset,
                "byteLength": len(data) - offset,
                "target": 34963,
            },
        ],
        "buffers": [{"byteLength": len(data)}],
    }
    meta = json.dumps(doc, separators=(",", ":"), allow_nan=False).encode()
    meta += b" " * (-len(meta) % 4)
    data += b"\0" * (-len(data) % 4)
    with Path(path).open("xb") as out:
        out.write(
            struct.pack(
                "<4sIII4s", b"glTF", 2, 28 + len(meta) + len(data), len(meta), b"JSON"
            )
        )
        out.write(meta)
        out.write(struct.pack("<I4s", len(data), b"BIN\0"))
        out.write(data)
