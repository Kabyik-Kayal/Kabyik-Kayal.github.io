"""Paints the interface art (paper, wooden signs, brush stroke) into world/img/ui. Run: python paint_ui.py"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "img" / "ui"
INK = np.array([74, 46, 60], float)


def noise(x, y, period, cells, seed):
    """Smooth value noise that repeats every `period` pixels, so 9-slice tiles join without a seam."""
    g = np.random.default_rng(seed).random((cells, cells))
    u, v = (x / period * cells) % cells, (y / period * cells) % cells
    i, j = u.astype(int), v.astype(int)
    fu, fv = u - i, v - j
    fu, fv = fu * fu * (3 - 2 * fu), fv * fv * (3 - 2 * fv)
    i1, j1 = (i + 1) % cells, (j + 1) % cells
    return (g[j, i] * (1 - fu) + g[j, i1] * fu) * (1 - fv) + (g[j1, i] * (1 - fu) + g[j1, i1] * fu) * fv


def rounded(w, h, margin, radius):
    """Pixel grid and signed distance to a rounded rectangle (negative inside)."""
    y, x = np.mgrid[0:h, 0:w].astype(float) + 0.5
    qx = np.abs(x - w / 2) - (w / 2 - margin - radius)
    qy = np.abs(y - h / 2) - (h / 2 - margin - radius)
    d = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - radius
    return x, y, d


def mix(a, b, t):
    return a + (np.asarray(b, float) - a) * np.clip(t, 0, 1)[..., None]


def finish(rgb, alpha, shadow, drop, blur, name):
    """Lays the painted shape over its own soft shadow and saves it."""
    mask = Image.fromarray((alpha * 255).astype(np.uint8))
    soft = Image.new("L", mask.size)
    soft.paste(mask, (0, drop))
    s = np.asarray(soft.filter(ImageFilter.GaussianBlur(blur)), float) / 255 * shadow
    a = alpha + s * (1 - alpha)
    col = (rgb * alpha[..., None] + np.array([62, 38, 58.]) * (s * (1 - alpha))[..., None]) / np.maximum(a, 1e-4)[..., None]
    out = np.dstack([np.clip(col, 0, 255), a * 255]).astype(np.uint8)
    Image.fromarray(out, "RGBA").save(OUT / name, quality=92, method=6)
    print(name, mask.size, (OUT / name).stat().st_size, "bytes")


def paper(name, base, deep, seed):
    size, cut = 600, 60
    p = size - 2 * cut
    x, y, d = rounded(size, size, 18, 30)
    u, v = x - cut, y - cut
    d = d + (noise(u, v, p, 6, seed) - .5) * 9 + (noise(u, v, p, 30, seed + 1) - .5) * 3.4
    alpha = np.clip(.5 - d, 0, 1)
    rgb = np.ones((size, size, 3)) * base
    wash = noise(u, v, p, 3, seed + 2) * .6 + noise(u, v, p, 8, seed + 3) * .4
    rgb = mix(rgb, deep, (wash - .45) * .75)
    rgb = mix(rgb, [214, 168, 122], np.exp(np.minimum(d, 0) / 15) * .55 * (.5 + noise(u, v, p, 12, seed + 4)))
    rgb += ((noise(u, v, p, 220, seed + 5) - .5) * 9)[..., None]
    width = 3.2 + (noise(u, v, p, 14, seed + 6) - .5) * 3.4
    rgb = mix(rgb, INK, np.clip(d + width, 0, 1) * .88)
    finish(rgb, alpha, .34, 7, 7, name)


def plank(name, base, dark, light, seed):
    w, h = 420, 150
    x, y, d = rounded(w, h, 12, 26)
    d = d + (noise(x, y, 256, 7, seed) - .5) * 6 + (noise(x, y, 256, 40, seed + 1) - .5) * 2
    alpha = np.clip(.5 - d, 0, 1)
    rgb = np.ones((h, w, 3)) * base
    bend = noise(x, y, 512, 7, seed + 2) * 24
    grain = np.sin((y + bend) * .42) * .5 + np.sin((y + bend * 1.7) * .17) * .5
    rgb = mix(rgb, dark, (grain - .35) * .7)
    rgb = mix(rgb, light, (-grain - .45) * .6)
    rgb = mix(rgb, light, np.clip((34 - y) / 26, 0, 1) * .55)
    rgb = mix(rgb, dark, np.clip((y - (h - 44)) / 28, 0, 1) * .75)
    rgb += ((noise(x, y, 256, 128, seed + 3) - .5) * 12)[..., None]
    rgb = mix(rgb, INK, np.clip(d + 5.5, 0, 1) * .94)
    for nx in (30, w - 30):
        r = np.hypot(x - nx, y - h / 2)
        rgb = mix(rgb, INK, np.clip(6.5 - r, 0, 1))
        rgb = mix(rgb, [255, 226, 170], np.clip(2.8 - np.hypot(x - nx + 1.5, y - h / 2 + 1.5), 0, 1))
    finish(rgb, alpha, .4, 6, 5, name)


def swash(name, seed):
    w, h = 600, 60
    y, x = np.mgrid[0:h, 0:w].astype(float) + 0.5
    t = x / w
    mid = h * .55 - np.sin(t * np.pi * .9) * 7 + (noise(x, y, 512, 6, seed) - .5) * 8
    half = 17 * np.clip(np.sin(np.clip(t * .96 + .02, 0, 1) * np.pi), 0, 1) ** .35 + (noise(x, y, 128, 24, seed + 1) - .5) * 8
    a = np.clip(half - np.abs(y - mid), 0, 1)
    bristle = noise(x * .06, y, 64, 20, seed + 2)
    a *= 1 - np.clip((t - .62) / .38, 0, 1) * (bristle > .52)
    a *= .72 + .28 * noise(x, y, 256, 10, seed + 3)
    rgba = np.dstack([np.full((h, w, 3), 255.), a * 255]).astype(np.uint8)
    Image.fromarray(rgba, "RGBA").save(OUT / name, quality=90, method=6)
    print(name, (w, h), (OUT / name).stat().st_size, "bytes")


OUT.mkdir(parents=True, exist_ok=True)
paper("paper.webp", [253, 245, 228], [243, 227, 198], 11)
plank("sign-wood.webp", [197, 137, 82], [128, 76, 46], [232, 182, 120], 21)
plank("sign-red.webp", [201, 70, 46], [136, 36, 34], [238, 122, 82], 31)
swash("swash.webp", 41)
