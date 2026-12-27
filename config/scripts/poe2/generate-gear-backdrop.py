#!/usr/bin/env python3
"""Carves our own engraving into one slab of dark stone: the picture behind the equipment.

Usage (needs Pillow and NumPy): python3 -I config/scripts/poe2/generate-gear-backdrop.py
"""
import math
import re
from pathlib import Path

import numpy as np
from PIL import Image

FORGE = Path(__file__).resolve().parents[3] / 'src/renderer/src/poe2/assets/forge'
WIDTH, HEIGHT = 1440, 1080
# The engraving's own units: its circle is 148 around (250, 160).
MIDDLE, ROUND, SCALE = (250, 160), 150, HEIGHT * 0.42 / 148
# Radius, width and depth of the rings the engraving does not have.
FINE_RINGS = [(143.6, 0.35, 0.4), (107.4, 0.35, 0.4), (62, 0.7, 0.7), (58.5, 0.3, 0.4), (170, 0.4, 0.5),
              (172.8, 0.3, 0.35), (203, 0.7, 0.6), (207, 0.3, 0.4), (240, 0.4, 0.4)]


def engraved_lines():
    path = re.search(r' d="([^"]+)"', (FORGE / 'engraving.svg').read_text())[1]
    circles, lines = [], []
    at = start = (0.0, 0.0)
    for command, words in re.findall(r'([MLAZ])([^MLAZHVC]*)', re.sub(r'[HVC][^MLAZHVC]*', '', path)):
        numbers = [float(word) for word in re.findall(r'-?\d+(?:\.\d+)?', words)]
        if command == 'M':
            at = start = (numbers[0], numbers[1])
        elif command == 'A':
            circles.append(numbers[0])
        else:
            to = start if command == 'Z' else (numbers[0], numbers[1])
            if at != to and max(math.dist(point, MIDDLE) for point in (at, to)) < ROUND:
                lines.append((at, to))
            at = to
    return sorted(set(circles)), lines


def carve(depth, near, width, how_deep):
    """A groove with soft shoulders; where two meet, the deeper one stays."""
    edge = np.clip((near - width) / 0.75, 0, 1)
    return np.maximum(depth, how_deep * (1 - edge * edge * (3 - 2 * edge)))


def noise(random, cells, octaves):
    """Smooth and never repeated."""
    total = np.zeros((HEIGHT, WIDTH), np.float32)
    for octave in range(octaves):
        size = (max(2, round(cells * 2**octave)), max(2, round(cells * 0.75 * 2**octave)))
        field = Image.fromarray(random.normal(size=size[::-1]).astype(np.float32))
        total += np.asarray(field.resize((WIDTH, HEIGHT), Image.Resampling.BICUBIC)) / 2**octave
    return total / total.std()


def main():
    random = np.random.default_rng(40)
    y, x = np.mgrid[0:HEIGHT, 0:WIDTH].astype(np.float32)
    x, y = (x - WIDTH / 2) / SCALE, (y - HEIGHT / 2) / SCALE
    away = np.hypot(x, y)
    depth = np.zeros_like(x)
    circles, lines = engraved_lines()
    for radius in circles:
        depth = carve(depth, abs(away - radius), 0.55, 1)
    for radius, width, how_deep in FINE_RINGS:
        depth = carve(depth, abs(away - radius), width, how_deep)
    for (ax, ay), (bx, by) in lines:
        ax, bx, ay, by = ax - MIDDLE[0], bx - MIDDLE[0], ay - MIDDLE[1], by - MIDDLE[1]
        length = (bx - ax) ** 2 + (by - ay) ** 2
        along = np.clip(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length, 0, 1)
        depth = carve(depth, np.hypot(x - ax - along * (bx - ax), y - ay - along * (by - ay)), 0.42, 0.8)
    # The finest marks, as on a measuring dial.
    turn = np.arctan2(y, x) / (2 * math.pi)
    for count, inside, outside, how_deep in ((120, 164, 168, 0.45), (24, 161, 168, 0.6), (72, 209, 213, 0.4)):
        step = abs((turn * count + 0.5) % 1 - 0.5) / count * 2 * math.pi * away
        beyond = np.maximum(np.maximum(inside - away, away - outside), 0)
        depth = carve(depth, np.hypot(step, beyond), 0.3, how_deep)

    # Worn in places, as a carving is.
    worn = np.clip(0.86 + 0.14 * noise(random, 5, 3), 0.5, 1)
    surface = 0.8 * noise(random, 60, 5) - 6.5 * depth * worn
    slope_y, slope_x = np.gradient(surface)
    facing = 0.55 * slope_x + 0.83 * slope_y
    cloud = 1 + 0.06 * noise(random, 3, 4)
    glow = np.exp(-((away / 150) ** 2))[..., None]
    stone = np.array([42, 36, 32]) + glow * np.array([17, 9, 3.5])
    shade = (1 - 0.5 * depth * worn + 0.3 * np.clip(facing, -1.6, 0)) * cloud
    # The edge that meets the light catches a little of the ember.
    lit = np.clip(facing, 0, 2.4)[..., None] * (np.array([20, 14.5, 10]) + glow * np.array([12, 7, 3]))
    picture = stone * shade[..., None] + lit + random.normal(0, 0.5, (HEIGHT, WIDTH, 1))
    picture = Image.fromarray(np.clip(picture, 0, 255).astype(np.uint8))
    picture.save(FORGE / 'backdrop.webp', quality=94, method=6, use_sharp_yuv=True)


main()
