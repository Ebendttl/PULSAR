#!/usr/bin/env python3
"""Generates the original cover art and content for PULSAR's demo drops.

Everything here is made from scratch (procedural art, synthesised audio,
original text) so the showcase uses no third-party copyrighted material.

    python3 scripts/demo_assets.py <out_dir>
"""

import math
import random
import struct
import sys
import wave
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

SIZE = 1200
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "demo-assets")
OUT.mkdir(parents=True, exist_ok=True)


def grain(img: Image.Image, amount: float = 0.08) -> Image.Image:
    noise = Image.effect_noise(img.size, 64).convert("RGB")
    return Image.blend(img, ImageChops.overlay(img, noise), amount)


def vertical_gradient(top, bottom, size=SIZE):
    img = Image.new("RGB", (size, size))
    draw = ImageDraw.Draw(img)
    for y in range(size):
        t = y / (size - 1)
        draw.line([(0, y), (size, y)], fill=tuple(int(a + (b - a) * t) for a, b in zip(top, bottom)))
    return img


def glow(img, xy, radius, color, strength=1.0):
    layer = Image.new("RGB", img.size, (0, 0, 0))
    d = ImageDraw.Draw(layer)
    x, y = xy
    d.ellipse([x - radius, y - radius, x + radius, y + radius], fill=color)
    layer = layer.filter(ImageFilter.GaussianBlur(radius * 0.6))
    return ImageChops.add(img, Image.eval(layer, lambda v: int(v * strength)))


def danfo_dreams():
    """Music: sound waves radiating from a hot core, palm-oil orange."""
    rnd = random.Random(7)
    img = vertical_gradient((26, 8, 3), (6, 4, 4))
    d = ImageDraw.Draw(img)
    cx, cy = SIZE * 0.5, SIZE * 0.56
    for i in range(46):
        r = 40 + i * 24
        amp = 6 + i * 0.9
        pts = []
        for k in range(361):
            a = math.radians(k)
            wobble = math.sin(a * (5 + i % 4) + i * 0.7) * amp * (0.4 + rnd.random() * 0.2)
            pts.append((cx + (r + wobble) * math.cos(a), cy + (r + wobble) * math.sin(a) * 0.62))
        shade = max(30, 255 - i * 5)
        d.line(pts, fill=(255, int(107 + (shade - 30) * 0.35), 44 + i), width=2)
    img = glow(img, (cx, cy), 150, (255, 150, 70), 1.2)
    img = glow(img, (cx, cy), 50, (255, 240, 220), 1.4)
    return grain(img, 0.12)


def third_mainland():
    """Writing: dawn over a long bridge across the lagoon."""
    img = vertical_gradient((12, 40, 52), (232, 150, 96))
    d = ImageDraw.Draw(img)
    horizon = int(SIZE * 0.64)
    img = glow(img, (SIZE * 0.62, horizon - 30), 120, (255, 200, 140), 1.3)
    d = ImageDraw.Draw(img)
    d.rectangle([0, horizon, SIZE, SIZE], fill=(9, 28, 36))
    for i in range(70):
        y = horizon + 6 + i * i * 0.11
        w = 40 + i * 9
        x = SIZE * 0.62 - w / 2 + math.sin(i) * 12
        d.line([(x, y), (x + w, y)], fill=(255, 190, 130), width=1 + i // 25)
    deck = horizon - 70
    d.line([(-20, deck + 40), (SIZE + 20, deck - 30)], fill=(10, 18, 22), width=14)
    for k in range(0, SIZE + 80, 80):
        top = deck + 40 - (k / SIZE) * 70
        d.line([(k, top), (k, horizon + 4)], fill=(10, 18, 22), width=8)
    return grain(img.filter(ImageFilter.GaussianBlur(0.6)), 0.1)


def adire_frequencies():
    """Art: indigo resist-dye geometry, a nod to Yoruba adire cloth."""
    img = Image.new("RGB", (SIZE, SIZE), (18, 14, 58))
    d = ImageDraw.Draw(img)
    cell = SIZE // 8
    rnd = random.Random(3)
    for gy in range(8):
        for gx in range(8):
            x0, y0 = gx * cell, gy * cell
            cx, cy = x0 + cell / 2, y0 + cell / 2
            motif = (gx + gy * 3) % 4
            ink = (198, 189, 255) if (gx + gy) % 2 else (139, 124, 255)
            if motif == 0:
                for r in range(cell // 2 - 6, 4, -14):
                    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=ink, width=4)
            elif motif == 1:
                for k in range(6):
                    off = k * cell / 6
                    d.line([(x0 + off, y0), (x0, y0 + off)], fill=ink, width=3)
                    d.line([(x0 + cell, y0 + off), (x0 + off, y0 + cell)], fill=ink, width=3)
            elif motif == 2:
                for _ in range(26):
                    px, py = x0 + rnd.random() * cell, y0 + rnd.random() * cell
                    d.ellipse([px - 4, py - 4, px + 4, py + 4], fill=ink)
            else:
                d.rectangle([x0 + 18, y0 + 18, x0 + cell - 18, y0 + cell - 18], outline=ink, width=5)
                d.line([(cx, y0 + 18), (cx, y0 + cell - 18)], fill=ink, width=5)
    blurred = img.filter(ImageFilter.GaussianBlur(2.2))
    img = Image.blend(img, blurred, 0.55)
    img = glow(img, (SIZE / 2, SIZE / 2), 260, (60, 40, 160), 0.9)
    return grain(img, 0.14)


def eko_after_dark():
    """Film: neon perspective grid and a sinking sun over the city."""
    img = vertical_gradient((20, 4, 26), (60, 8, 40))
    img = glow(img, (SIZE / 2, SIZE * 0.5), 260, (255, 79, 139), 0.9)
    d = ImageDraw.Draw(img)
    hy = int(SIZE * 0.56)
    sun_r = 230
    for i, y in enumerate(range(hy - sun_r, hy)):
        if (y // 18) % 2 and y > hy - sun_r * 0.6:
            continue
        half = math.sqrt(max(0, sun_r**2 - (y - hy) ** 2))
        t = i / sun_r
        d.line([(SIZE / 2 - half, y), (SIZE / 2 + half, y)], fill=(255, int(194 - 110 * t), int(75 + 60 * t)))
    rnd = random.Random(11)
    x = 0
    while x < SIZE:
        w = rnd.randint(40, 110)
        h = rnd.randint(60, 260)
        d.rectangle([x, hy - h, x + w, hy], fill=(14, 2, 18))
        for wy in range(hy - h + 12, hy - 8, 22):
            for wx in range(x + 8, x + w - 8, 18):
                if rnd.random() < 0.3:
                    d.rectangle([wx, wy, wx + 6, wy + 8], fill=(255, 163, 194))
        x += w + rnd.randint(2, 10)
    d.rectangle([0, hy, SIZE, SIZE], fill=(12, 2, 16))
    for k in range(-20, 21):
        d.line([(SIZE / 2 + k * 30, hy), (SIZE / 2 + k * 260, SIZE)], fill=(255, 79, 139), width=2)
    y, step = hy, 6.0
    while y < SIZE:
        d.line([(0, y), (SIZE, y)], fill=(255, 79, 139), width=2)
        y += step
        step *= 1.22
    return grain(img, 0.1)


def harmattan(seed: int):
    """Photography-style wallpaper: dusty harmattan haze."""
    rnd = random.Random(seed)
    top = (rnd.randint(200, 240), rnd.randint(160, 200), rnd.randint(110, 150))
    img = vertical_gradient(top, (70, 52, 40))
    img = glow(img, (SIZE * rnd.uniform(0.3, 0.7), SIZE * 0.42), 90, (255, 236, 200), 1.0)
    d = ImageDraw.Draw(img)
    base = SIZE * 0.72
    for layer in range(4):
        pts = [(0, SIZE)]
        for x in range(0, SIZE + 40, 40):
            pts.append((x, base + layer * 60 + math.sin(x / 140 + layer * 2 + seed) * 30))
        pts.append((SIZE, SIZE))
        tone = 120 - layer * 25
        d.polygon(pts, fill=(tone, int(tone * 0.78), int(tone * 0.6)))
    for _ in range(9):
        x = rnd.uniform(0, SIZE)
        y = base + rnd.uniform(-20, 30)
        h = rnd.uniform(140, 260)
        d.line([(x, y), (x + rnd.uniform(-10, 10), y - h)], fill=(40, 30, 24), width=5)
        for k in range(7):
            a = math.radians(-160 + k * 23)
            d.line([(x, y - h), (x + math.cos(a) * 70, y - h + math.sin(a) * 50 + 30)], fill=(40, 30, 24), width=4)
    img = img.filter(ImageFilter.GaussianBlur(1.5))
    haze = Image.new("RGB", img.size, (236, 196, 150))
    return grain(Image.blend(img, haze, 0.22), 0.16)


def synth_track(path: Path, seconds: float = 24.0, rate: int = 22050):
    """An original Amapiano-flavoured loop: log-drum bass, shaker, keys."""
    bpm = 112
    beat = 60 / bpm
    n = int(seconds * rate)
    out = [0.0] * n
    rnd = random.Random(5)

    def add(start_s, dur_s, fn):
        s0 = int(start_s * rate)
        for i in range(int(dur_s * rate)):
            j = s0 + i
            if j >= n:
                break
            out[j] += fn(i / rate)

    chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]  # Am F C G
    hz = lambda m: 440 * 2 ** ((m - 69) / 12)
    bars = int(seconds / (beat * 4)) + 1
    log_pattern = [0, 0.75, 1.5, 2.5, 3.25]
    for bar in range(bars):
        t0 = bar * beat * 4
        chord = chords[bar % 4]
        for k in range(4):  # kick on every beat
            add(t0 + k * beat, 0.25, lambda t: math.sin(2 * math.pi * (50 + 90 * math.exp(-t * 30)) * t) * math.exp(-t * 14) * 0.55)
        for k in range(16):  # shaker
            add(t0 + k * beat / 4, 0.05, lambda t: (rnd.random() * 2 - 1) * math.exp(-t * 90) * (0.12 if k % 2 else 0.07))
        root = hz(chord[0] - 24)
        for off in log_pattern:  # log drum: pitched, gliding bass
            add(t0 + off * beat, 0.45, lambda t, f=root: math.tanh(2.2 * math.sin(2 * math.pi * f * (1 + 0.5 * math.exp(-t * 18)) * t)) * math.exp(-t * 6) * 0.32)
        for k in (1, 3):  # clap
            add(t0 + k * beat, 0.12, lambda t: (rnd.random() * 2 - 1) * math.exp(-t * 35) * 0.16)
        for note in chord:  # soft keys stabs, off-beat
            for k in (0.5, 1.5, 2.5, 3.5):
                add(t0 + k * beat, 0.3, lambda t, f=hz(note): (math.sin(2 * math.pi * f * t) + 0.3 * math.sin(4 * math.pi * f * t)) * math.exp(-t * 7) * 0.06)
    fade = int(rate * 1.5)
    for i in range(fade):
        out[i] *= i / fade
        out[n - 1 - i] *= i / fade
    peak = max(abs(v) for v in out) or 1
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(b"".join(struct.pack("<h", int(v / peak * 0.89 * 32767)) for v in out))


STORY = """THIRD MAINLAND, 5AM

The bridge is still a rumour at this hour.
Fog sits on the lagoon like it paid rent.

A danfo coughs awake somewhere behind me,
the conductor already singing the route:
CMS, Obalende, CMS, as if the words could pull the sun up faster.

My mother crossed this bridge every morning for thirty-one years.
She said the water keeps a list of everyone who hurries.
I used to laugh. Now I drive slower.

Under us, the fishermen of Makoko are counting nets.
Above us, the sky goes from ink to orange to something there is no word for in English.
In Yoruba we would just say: o ti mo. It has dawned.

This is the part nobody films.
Not the traffic, not the noise.
The ten quiet minutes when Lagos holds its breath
and decides, again, to be extraordinary.

— written for the PULSAR demo
"""


if __name__ == "__main__":
    danfo_dreams().save(OUT / "danfo-cover.jpg", quality=86, optimize=True)
    synth_track(OUT / "danfo-track.wav")
    third_mainland().save(OUT / "mainland-cover.jpg", quality=86, optimize=True)
    (OUT / "mainland-story.txt").write_text(STORY)
    adire_frequencies().save(OUT / "adire-cover.jpg", quality=86, optimize=True)
    adire_frequencies().resize((2000, 2000), Image.LANCZOS).save(OUT / "adire-full.png", optimize=True)
    eko_after_dark().save(OUT / "eko-cover.jpg", quality=86, optimize=True)
    (OUT / "eko-treatment.txt").write_text(
        "EKO AFTER DARK: Treatment (excerpt)\n\nA night bus driver, a DJ and a runaway generator cross paths "
        "between Ikeja and Victoria Island over one blackout.\n\nThe full short premieres to pass holders.\n"
    )
    harmattan(1).save(OUT / "harmattan-cover.jpg", quality=86, optimize=True)
    harmattan(2).resize((1600, 1600), Image.LANCZOS).save(OUT / "harmattan-wallpaper.png", optimize=True)
    for f in sorted(OUT.iterdir()):
        print(f"{f.name:28} {f.stat().st_size / 1024:8.0f} KB")
