"""Draws the paper behind the pages: apps/web/public/brand/paper.webp. Needs numpy and Pillow.

    python design/brand/paper.py

The tile repeats without a seam, because every step wraps around at its edges.
"""

from pathlib import Path

import numpy as np
from PIL import Image

SIZE = 384
SHADES = 12
GROUND = np.array([8, 13, 24], float)  # --color-bg
random = np.random.default_rng(7)
fx = np.fft.fftfreq(SIZE)[None, :]
fy = np.fft.fftfreq(SIZE)[:, None]


def soft(across: float, along: float, turn: float = 0.0) -> np.ndarray:
    """Noise that is blurred more along one direction than across it."""
    u = fx * np.cos(turn) + fy * np.sin(turn)
    v = -fx * np.sin(turn) + fy * np.cos(turn)
    keep = np.exp(-2 * np.pi**2 * ((u * along) ** 2 + (v * across) ** 2))
    made = np.fft.ifft2(np.fft.fft2(random.standard_normal((SIZE, SIZE))) * keep).real
    return made / made.std()


# Pressed pulp: fine grain, larger clouds, and fibers in a few directions.
grain = soft(0.7, 0.7)
clouds = soft(14, 14)
fibers = sum(np.clip(soft(0.8, 9, turn) - 2.1, 0, None) for turn in (0.2, 1.1, 1.9, 2.8))
height = 0.55 * grain + 0.12 * clouds + 1.5 * fibers
# Light from the upper left makes the surface readable as a surface.
relief = height - np.roll(height, (1, 1), (0, 1))
shade = 2.0 * relief + 0.35 * clouds + 2.4 * fibers

shade = np.clip((shade - np.median(shade)) * 1.7, -7, 15)
# Few shades and no loss: a lossy file would wipe out exactly this grain.
step = (shade.max() - shade.min()) / (SHADES - 1)
shade = np.round(shade / step) * step

tile = GROUND + shade[..., None] * np.array([0.9, 1.0, 1.25])
target = Path(__file__).parents[2] / "apps/web/public/brand/paper.webp"
pixels = np.clip(tile, 0, 255).round().astype("uint8")
Image.fromarray(pixels).save(target, lossless=True, quality=100, method=6)
print(target.stat().st_size, "bytes, lightest", pixels.max(axis=(0, 1)), "average", pixels.mean(axis=(0, 1)).round(1))
