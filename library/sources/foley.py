"""Synthesize short mechanical, paper, rail and water sounds for Dispatch. Requires NumPy."""

import sys
import wave
from pathlib import Path

import numpy as np

out = Path(sys.argv[1])
out.mkdir()
rate = 44100
rng = np.random.default_rng(814)


def clock(seconds: float) -> np.ndarray:
    return np.arange(round(seconds * rate)) / rate


def tone(hz: float, t: np.ndarray) -> np.ndarray:
    return np.sin(2 * np.pi * hz * t)


def noise(t: np.ndarray, low: int, high: int) -> np.ndarray:
    frequencies = np.fft.rfftfreq(len(t), 1 / rate)
    spectrum = np.fft.rfft(rng.normal(size=len(t)))
    band = np.exp(-((frequencies / high) ** 2)) - np.exp(-((frequencies / low) ** 2))
    samples = np.fft.irfft(spectrum * band, n=len(t))
    return samples / samples.std()


def save(name: str, samples: np.ndarray) -> None:
    fade = min(len(samples) // 3, 400)
    samples[-fade:] *= np.linspace(1, 0, fade)
    pcm = (samples * (27000 / np.max(np.abs(samples)))).astype("<i2")
    with wave.open(str(out / f"motion-{name}.wav"), "wb") as file:
        file.setparams((1, 2, rate, 0, "NONE", "not compressed"))
        file.writeframes(pcm.tobytes())


t = clock(0.065)
save(
    "tick",
    (noise(t, 2200, 7200) * 0.46 + tone(1340, t) + 0.45 * tone(2970, t))
    * np.exp(-t * 142),
)
t = clock(0.46)
save(
    "ping",
    (tone(740, t) + 0.43 * tone(1108, t)) * np.exp(-t * 12) * np.minimum(1, t * 280),
)
t = clock(0.16)
save("shift", noise(t, 580, 6300) * np.exp(-t * 29) * (0.2 + 0.8 * (tone(46, t) > 0.3)))
t = clock(1.6)
wind = (
    noise(t, 35, 350) + 0.25 * noise(t, 400, 2700) + 0.38 * tone(130, t - 0.19 * t * t)
)
save("air", wind * np.sin(np.pi * t / 1.6) ** 2)
t = clock(0.48)
rustle = noise(t, 1000, 6900) * (0.38 + 0.26 * tone(18, t) + 0.19 * noise(t, 10, 140))
save("slide", (rustle + 0.56 * noise(t, 160, 770)) * np.sin(np.pi * t / 0.48) ** 1.4)
t = clock(0.34)
slap = np.zeros_like(t)
for delay, force in [(0, 1), (0.012, 0.63), (0.039, 0.24)]:
    dt = np.maximum(0, t - delay)
    slap += (
        force
        * (dt > 0)
        * (
            noise(t, 550, 5700) * np.exp(-dt * 95)
            + (
                1.3 * tone(165, dt + 0.016 * (1 - np.exp(-65 * dt)))
                + 0.5 * noise(t, 50, 490)
            )
            * np.exp(-dt * 33)
        )
    )
save("slap", slap)
t = clock(0.62)
brook = 0.27 * noise(t, 880, 6600)
for _ in range(21):
    dt = np.maximum(0, t - rng.uniform(0, 0.51))
    brook += (
        tone(rng.uniform(1150, 3800), dt + 0.72 * dt**2)
        * np.exp(-dt * 148)
        * np.minimum(1, dt * 650)
    )
save("water", brook * np.sin(np.pi * t / 0.62))
t = clock(0.41)
rail = np.zeros_like(t)
for delay, strength in [(0, 1), (0.082, 0.57)]:
    dt = np.maximum(0, t - delay)
    rail += (
        strength
        * (dt > 0)
        * (
            (noise(t, 65, 620) + 0.23 * noise(t, 1400, 5300)) * np.exp(-dt * 43)
            + (0.67 * tone(136, dt) + 0.13 * tone(955, dt)) * np.exp(-dt * 19)
        )
    )
save("rail", rail)
t = clock(2.4)
save(
    "motor",
    (
        noise(t, 32, 175)
        + 0.23 * noise(t, 360, 1200)
        + 0.49 * tone(218, t + 0.051 * t * t)
        + 0.37 * tone(111, t + 0.035 * t * t)
    )
    * np.sin(np.pi * t / 2.4),
)
