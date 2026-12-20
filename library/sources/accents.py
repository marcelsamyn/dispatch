"""Write the original stereo transfer, scan and release accents to an unused directory."""

import sys
import wave
from pathlib import Path

import numpy as np

out = Path(sys.argv[1])
out.mkdir()
rate = 44100
rng = np.random.default_rng(116)
t = np.arange(2 * rate) / rate


def band(low, high):
    hz = np.fft.rfftfreq(len(t), 1 / rate)
    envelope = np.exp(-((hz / high) ** 2)) - np.exp(-((hz / low) ** 2))
    noise = np.fft.irfft(np.fft.rfft(rng.standard_normal(len(t))) * envelope)
    return noise / noise.std()


def decay(start, attack, tail):
    elapsed = np.maximum(0, t - start)
    return (1 - np.exp(-elapsed / attack)) * np.exp(-elapsed / tail)


def wave_at(phase):
    return np.sin(2 * np.pi * phase)


# Keys follow the changes in the score. Breaks in the transient follow the scan bands.
for name, key, weight, burst in [
    ("uplink", 293.66, 0.19, 3),
    ("transfer", 233.08, 0.14, 2),
    ("survey", 349.23, 0.1, 1),
    ("release", 146.83, 0.23, 0),
]:
    stereo = []
    for side in (-1, 1):
        fundamental = key + side * 0.49
        hit = wave_at(key * t / 3 + 1.86 * (1 - np.exp(-28 * t))) * decay(
            0, 0.004, 0.24
        )
        air = band(58, 410) * decay(0.015, 0.048, 0.29)
        air += 0.3 * band(590, 5300) * decay(0, 0.042, 0.127)
        echo = sum(
            wave_at(fundamental * k * t + 0.04 * wave_at(t * 3.1))
            * decay(0.025, 0.027, 0.41 / k)
            / k
            for k in (1, 1.5, 3.012, 4.02)
        )
        signal = 0.49 * hit + 0.42 * air + 0.23 * echo
        for i in range(burst):
            mark = (1 + i * 3) / 24
            burst_voice = band(1900, 7100) + wave_at(fundamental * (2 + i) * t)
            signal += (
                (0.4 - i * 0.085)
                * burst_voice
                * decay(mark + side * 0.001, 0.0008, 0.011)
            )
        signal += 0.072 * band(500, 2200) * decay(0.08, 0.14, 0.45)
        stereo.append(signal)
    mix = np.column_stack(stereo) * np.minimum(1, (2 - t) * 4)[:, None]
    with wave.open(str(out / (name + ".wav")), "wb") as file:
        file.setparams((2, 2, rate, 0, "NONE", "not compressed"))
        file.writeframes((mix * weight * 32767).astype("<i2").tobytes())
