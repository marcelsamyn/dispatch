"""Extract the platforms and facade of the original Quiet station, without its mock city."""

import json
import struct
import sys
from pathlib import Path

source = Path(__file__).resolve().parents[1] / "models/station.glb"
raw = source.read_bytes()
end = 20 + struct.unpack_from("<I", raw, 12)[0]
doc = json.loads(raw[20:end])
# The first 695 boxes describe the station. The rest are surrounding city blocks.
count = 695 * 36
data = bytearray()
for view, accessor in zip(doc["bufferViews"], doc["accessors"]):
    offset = end + 8 + view["byteOffset"]
    part = raw[offset : offset + count * 12]
    axes = list(zip(*struct.iter_unpack("<fff", part)))
    accessor.update(count=count, min=list(map(min, axes)), max=list(map(max, axes)))
    view.update(byteOffset=len(data), byteLength=len(part))
    data.extend(part)
doc["buffers"][0]["byteLength"] = len(data)
meta = json.dumps(doc, separators=(",", ":")).encode()
meta += b" " * (-len(meta) % 4)
with Path(sys.argv[1]).open("xb") as out:
    out.write(
        struct.pack(
            "<4sIII4s", b"glTF", 2, 28 + len(meta) + len(data), len(meta), b"JSON"
        )
    )
    out.write(meta)
    out.write(struct.pack("<I4s", len(data), b"BIN\0"))
    out.write(data)
