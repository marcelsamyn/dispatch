"""Render original 72 BPM stems. Only the composer needs Massive X, Pedalboard, SciPy and FFmpeg."""

import argparse
import subprocess
from pathlib import Path

import numpy as np
from pedalboard import load_plugin
from scipy.signal import butter, fftconvolve, sosfilt

RATE = 44100
BEAT = RATE * 60 // 72
ROOT = 440 * 2 ** ((28 - 69) / 12)  # E1
rng = np.random.default_rng(411)


def band(x, low, high):
    return sosfilt(butter(3, [low, high], btype="bandpass", fs=RATE, output="sos"), x)


def clock(seconds):
    return np.arange(round(seconds * RATE)) / RATE


def wave(cycles):
    return np.sin(2 * np.pi * cycles)


def place(track, beat, mono, level=1, pan=0):
    """Fold decays back through the downbeat so long releases survive the loop."""
    at = round(BEAT * beat) % track.shape[1]
    audio = level * np.sqrt([[1 - pan], [1 + pan]]) * mono
    n = min(len(mono), track.shape[1] - at)
    track[:, at : at + n] += audio[:, :n]
    track[:, : len(mono) - n] += audio[:, n:]


def instrument(synth, pitch, seconds, colour):
    synth.parameters["osc_1_pos"].raw_value = colour
    synth.parameters["osc_2_level"].raw_value = 0.39
    events = [([144, pitch, 94], 0), ([128, pitch, 0], seconds)]
    # Keep one MIDI session open. Resetting between notes can stall the VST host.
    audio = synth(events, duration=seconds + 0.5, sample_rate=RATE, reset=False).mean(
        axis=0
    )
    if not np.isfinite(audio).all() or np.max(abs(audio)) < 0.001:
        raise ValueError("Check Massive X activation and audio output")
    return audio / np.std(audio)


def pulse(synth):
    track = np.zeros((2, BEAT * 32))
    t = clock(1.42)
    # A short downward pitch bend and a second, softer contraction.
    sub = wave(ROOT * t - 0.37 * np.exp(-33 * t))
    voices = [instrument(synth, 28, 1.5, pos)[: len(t)] for pos in (0.25, 0.38, 0.56)]
    for i in range(32):
        strength = [1, 0.68, 0.82, 0.59][i % 4] * (1 + 0.08 * wave(i / 10))
        if i in (15, 23, 31):
            continue
        colour = band(voices[i % 3], 65, 130 + strength * 140)
        body = np.tanh(
            sub * 1.45 + 0.48 * wave(2 * ROOT * t) + 0.52 * colour * np.exp(-3.3 * t)
        )
        note = body * (1 - np.exp(-160 * t)) * np.exp(-(6.1 - strength * 2.8) * t)
        place(track, i, note, strength)
        if i in (2, 4, 7, 10, 12, 16, 20, 25, 26, 29):
            place(track, i + 0.51, note * np.exp(-5 * t), 0.37)
    return track


def undertone(synth):
    track = np.zeros((2, BEAT * 64))
    # Slowly moving upper neighbours over a fixed pedal. No cadence at the seam.
    for i, pitch in enumerate([35, 40, 41, 35, 36, 40, 47, 41]):
        t = clock(14)
        note = band(instrument(synth, pitch, 14, 0.2 + i * 0.07)[: len(t)], 53, 300)
        swell = wave(t / 28) ** 2 * (0.85 + 0.15 * wave(t * 0.43))
        for side in (-1, 1):
            drift = side * (0.0018 * t + 0.001 * wave(t / 4))
            place(
                track, 8 * i - 6, np.interp(t + drift, t, note) * swell, 1, side * 0.64
            )
    return track


def chamber(track, decay, wet):
    """Dark stereo reflections, including the tail from the previous phrase."""
    t = clock(3)
    for channel in track:
        impulse = band(rng.normal(size=len(t)), 150, 1550) * np.exp(-decay * t)
        impulse[: int(RATE * 0.024)] = 0
        reflections = fftconvolve(channel, impulse)
        reflections[: len(impulse) - 1] += reflections[len(channel) :]
        channel += wet * channel.std() * reflections[: len(channel)] / reflections.std()
    return track


def wire(synth):
    track = np.zeros((2, BEAT * 48))
    t = clock(2.5)
    cache = {
        p: band(instrument(synth, p, 2.5, 0.34)[: len(t)], 165, 710)
        for p in (47, 52, 53, 58)
    }
    for bar, top in enumerate([53, 52, 58, 53, 52, 53]):
        for offset, pitch, level in [
            (0.75, 47, 0.6),
            (2.5, top, 0.84),
            (3.25, 52, 0.36),
            (5.5, 47, 0.58),
        ]:
            if bar in (1, 4) and offset > 2:
                continue
            pan = rng.uniform(-0.4, 0.4)
            note = (
                np.tanh(cache[pitch])
                * np.exp(-t * rng.uniform(3, 5))
                * (1 - np.exp(-t * 24))
            )
            if offset == 2.5:
                place(track, 8 * bar + offset - len(t) / BEAT, note[::-1], 0.48, -pan)
            for echo in range(5):
                place(
                    track,
                    8 * bar + offset + echo * 0.75,
                    note,
                    level * 0.51**echo,
                    pan * (-1) ** echo,
                )
    return chamber(track, 2.1, 0.94)


def skin():
    track = np.zeros((2, BEAT * 24))
    t = clock(1)
    for i in range(6):
        for beat, strength in [(0.5, 0.35), (1.75, 0.31), (2, 0.8), (3.5, 0.43)]:
            if beat == 1.75 and i % 2:
                continue
            air = band(rng.normal(size=len(t)), 480, 1640) * np.exp(-21 * t)
            drum = sum(
                wave(f * t - 0.42 * np.exp(-56 * t)) * np.exp(-t * f / 9)
                for f in (65, 101, 172, 279)
            )
            hit = (0.17 * drum + air) * (1 - np.exp(-210 * t))
            place(
                track,
                4 * i + beat + rng.uniform(-0.011, 0.011),
                hit,
                strength * rng.uniform(0.73, 1),
                rng.uniform(-0.3, 0.3),
            )
    return chamber(track, 4.8, 0.63)


def bow():
    track = np.zeros((2, BEAT * 40))
    t = clock(9)
    for i, pitch in enumerate([52, 59, 53, 52, 58]):
        for side in (-1, 1):
            hz = 440 * 2 ** ((pitch - 69) / 12)
            vibrato = 0.032 * wave(t * 4.7) + 0.28 * wave(t / 3.2)
            swell = wave(t / 18) ** 3 * (0.82 + 0.18 * wave(t * 0.6))
            for n in range(6):
                phase = (hz + rng.normal() * 0.92) * t + vibrato + rng.random()
                friction = band(rng.normal(size=len(t)), 400, 900)
                tone = wave(phase) + 0.29 * wave(phase * 2) + 0.34 * friction
                place(
                    track, i * 8 - 3 + rng.uniform(-1, 1), tone * swell, 1, 0.8 * side
                )
    return track


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument(
        "--plugin", default="/Library/Audio/Plug-Ins/VST3/Massive X.vst3"
    )
    args = parser.parse_args()
    args.folder.mkdir(parents=True, exist_ok=False)
    synth = load_plugin(args.plugin)
    for name, part in [
        ("pulse", pulse(synth)),
        ("undertone", undertone(synth)),
        ("wire", wire(synth)),
        ("skin", skin()),
        ("bow", bow()),
    ]:
        # Leave a little post-roll so the player can set the loop end by beat count.
        mix = np.tanh(0.22 * part / part.std())
        mix *= min(0.14 / mix.std(), 0.88 / abs(mix).max())
        pcm = np.concatenate((mix, mix[:, : RATE // 4]), axis=1).T.astype("<f4")
        subprocess.run(
            [
                "ffmpeg",
                "-v",
                "error",
                "-n",
                "-f",
                "f32le",
                "-ar",
                str(RATE),
                "-ac",
                "2",
                "-i",
                "-",
                "-b:a",
                "256k",
                str(args.folder / f"undertow-{name}.mp3"),
            ],
            input=pcm.tobytes(),
            check=True,
        )


if __name__ == "__main__":
    main()
