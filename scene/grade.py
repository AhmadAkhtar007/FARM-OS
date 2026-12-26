"""Colour grading shared by post.py: haze, filmic curve, cool shadows."""

import OpenEXR, numpy as np


def load(p):
    c = OpenEXR.File(p).channels()
    o = {}
    for k, v in c.items():
        o[k] = v.pixels
    return o


def tone(x):  # filmic curve
    a, b, c, d, e = 2.51, 0.03, 2.43, 0.59, 0.14
    return np.clip(x * (a * x + b) / (x * (c * x + d) + e), 0, 1)


def look(L, rng, exp=1.0):
    L = L * exp
    hz = 1 - np.exp(-np.clip(rng - 650, 0, None) / 2600.0)
    hz = hz[..., None]
    L = L * (1 - hz) + np.array([0.10, 0.17, 0.20]) * hz * 1.05
    v = tone(L * 0.82) ** (1 / 2.2)
    l = v.mean(-1, keepdims=True)
    sh = np.clip(1 - l * 2.2, 0, 1)
    v = v * (1 - sh * 0.16) + np.array([0.035, 0.10, 0.11]) * sh * 0.5
    v = l + (v - l) * 0.78
    v = v * np.array([1.03, 0.985, 0.97])
    return np.clip(v, 0, 1)
