"""Render a Dispatch sequence using the browser renderer and FFmpeg."""

import argparse
import base64
import math
import os
import subprocess
import tempfile
import wave
from pathlib import Path

from playwright.sync_api import sync_playwright

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("sequence", type=Path)
p.add_argument("output", type=Path)
p.add_argument(
    "--mix", type=Path, help="A complete soundtrack, replacing the scene effects"
)
p.add_argument(
    "--chrome",
    default=os.getenv("DISPATCH_CHROME"),
    help="Path to a local Chrome or Chromium executable",
)
p.add_argument("--fps", type=int, default=24, choices=[24, 25, 30, 60])
p.add_argument("--portrait", action="store_true", help="Render vertical 1080 × 1920")
args = p.parse_args()
if args.output.exists():
    p.error("Choose a new output name.")

with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=args.chrome, args=["--enable-gpu"])
    page = browser.new_page()
    page.goto(args.sequence.resolve().as_uri())
    page.evaluate("player.ready")
    meta = page.evaluate(
        """vertical=>{
  window.seq=Dispatch.compile(DispatchProjects[0]);
  window.surface=document.createElement('canvas');
  surface.width=vertical?1080:1600;surface.height=vertical?1920:1000;
  window.renderKit=Dispatch.renderer(surface);
  return {duration:seq.duration,audio:seq.clips.length>0 || seq.motionVolume>0};
 }""",
        args.portrait,
    )
    page.evaluate("renderKit.prepare(seq)")
    d = meta["duration"]
    cmd = [
        "ffmpeg",
        "-n",
        "-loglevel",
        "error",
        "-f",
        "image2pipe",
        "-vcodec",
        "mjpeg",
        "-framerate",
        str(args.fps),
        "-i",
        "-",
    ]
    if args.mix:
        cmd += ["-i", str(args.mix), "-af", "apad"]
    elif meta["audio"]:
        path = Path(folder) / "soundtrack.wav"
        rate = 44100
        frames = math.ceil(d * rate)
        block = 4 * rate
        with wave.open(str(path), "wb") as audio:
            audio.setparams((2, 2, rate, frames, "NONE", "not compressed"))
            for first in range(0, frames, block):
                pcm = page.evaluate(
                    "params => Soundtrack.pcm(seq.clips, ...params, seq.wind)",
                    [first, min(block, frames - first), rate],
                )
                audio.writeframesraw(base64.b64decode(pcm))
        cmd += ["-i", str(path)]
    cmd += [
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "18",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-movflags",
        "+faststart",
        "-t",
        str(d),
        str(args.output),
    ]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as proc:
        for i in range(math.ceil(d * args.fps)):
            raw = page.evaluate(
                """t=>{renderKit.draw(Dispatch.sample(seq,t));return surface.toDataURL('image/jpeg',.97).split(',')[1]}""",
                i / args.fps,
            )
            proc.stdin.write(base64.b64decode(raw))
        proc.stdin.close()
        if proc.wait():
            raise SystemExit("FFmpeg export failed")
    browser.close()
print(args.output)
