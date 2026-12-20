"""Generate one narration cue and register it in the local sound library."""

import argparse
import http.client
import json
import os
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import dispatch as d


def generate(key: str, voice: str, payload: dict) -> bytes:
    conn = http.client.HTTPSConnection("api.elevenlabs.io", timeout=60)
    try:
        conn.request(
            "POST",
            f"/v1/text-to-speech/{voice}?output_format=mp3_44100_128",
            json.dumps(payload),
            {"Content-Type": "application/json", "xi-api-key": key},
        )
        response = conn.getresponse()
        if (
            response.status != 200
            or response.headers.get_content_type() != "audio/mpeg"
        ):
            raise ValueError(
                f"ElevenLabs did not return MP3 audio (HTTP {response.status})"
            )
        audio = response.read()
        if not audio:
            raise ValueError("ElevenLabs returned an empty recording")
        return audio
    finally:
        conn.close()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("id", type=d.ident)
    parser.add_argument("--text", required=True)
    parser.add_argument("--voice", required=True, help="ElevenLabs voice ID")
    parser.add_argument(
        "--model",
        choices=("eleven_multilingual_v2", "eleven_v4"),
        default="eleven_multilingual_v2",
    )
    parser.add_argument("--style", type=float)
    parser.add_argument("--stability", type=float)
    parser.add_argument(
        "--rights", required=True, help="Usage note for the generated recording"
    )
    parser.add_argument(
        "--generate", action="store_true", help="Send text and spend credits"
    )
    args = parser.parse_args()
    if (
        not args.text.strip()
        or not args.rights.strip()
        or not args.voice.isascii()
        or not args.voice.isalnum()
    ):
        parser.error("Supply narration, an alphanumeric voice ID and usage notes")
    payload = {"text": args.text, "model_id": args.model}
    credit = f"ElevenLabs {args.model} • voice {args.voice}"
    if args.model == "eleven_v4":
        if args.style is not None or args.stability is not None:
            parser.error(
                "Use inline delivery tags with Eleven v4. Omit --style and --stability."
            )
    else:
        style = 0.15 if args.style is None else args.style
        stability = 0.55 if args.stability is None else args.stability
        if not (0 <= style <= 1 and 0 <= stability <= 1):
            parser.error("Style and stability must be in [0, 1]")
        payload["voice_settings"] = {
            "style": style,
            "stability": stability,
            "similarity_boost": 0.75,
        }
        credit += f" • style {style} • stability {stability}"
    if any(
        (d.LIB / "sounds" / (args.id + ext)).exists()
        for ext in (".asset.json", ".mp3", ".wav")
    ):
        parser.error("Choose a new sound ID before generating a recording")
    print(
        f"{args.id} • {args.model} • {len(args.text)} characters • {args.text}",
        flush=True,
    )
    if not args.generate:
        return
    key = os.getenv("ELEVENLABS_API_KEY")
    if not key:
        parser.error("Set ELEVENLABS_API_KEY in the local environment")
    audio = generate(key, args.voice, payload)
    with tempfile.TemporaryDirectory() as folder:
        source = Path(folder) / "voice.mp3"
        source.write_bytes(audio)
        print(d.register("sounds", args.id, source, credit, args.rights))


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, http.client.HTTPException) as error:
        sys.exit(f"Narration failed. Check usage before retrying. {error}")
