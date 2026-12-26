"""Step 4. Draw the clouds as one transparent layer."""

import os
import numpy as np, cv2
from noise import fbm

os.makedirs("build/out", exist_ok=True)
W, H = 1600, 1084
X, Y = np.meshgrid(np.arange(W, dtype=np.float32) - 80, np.arange(H, dtype=np.float32) - 54)
# blobs: x,y,rx,ry,amp,angle
B = [
    (1440, 640, 130, 70, 1.05, -25),
    (1330, 650, 120, 46, 0.8, -20),
    (1230, 662, 80, 30, 0.66, -10),
    (1150, 690, 90, 36, 0.62, 0),
    (1420, 560, 60, 50, 0.62, -40),
    (1500, 760, 190, 110, 1.1, 0),
    (1290, 760, 130, 60, 0.95, 10),
    (1110, 790, 120, 45, 0.8, 15),
    (1370, 880, 130, 60, 0.8, 0),
    (1240, 900, 60, 36, 0.5, 0),
    (1098, 152, 42, 17, 0.78, 25),
    (1062, 160, 34, 15, 0.5, -15),
    (1152, 172, 46, 13, 0.64, 18),
    (1205, 182, 30, 10, 0.5, 10),
    (1240, 196, 20, 8, 0.3, 0),
    (1300, 78, 34, 12, 0.55, -20),
    (1365, 62, 42, 17, 0.7, 10),
    (1425, 80, 34, 16, 0.55, 0),
    (1450, 150, 34, 50, 0.9, 0),
    (1480, 60, 60, 40, 0.8, 0),
    (800, 72, 26, 18, 0.62, -60),
    (786, 96, 20, 16, 0.6, -30),
    (830, 58, 20, 9, 0.4, 0),
    (520, 215, 52, 26, 0.42, -30),
    (520, 275, 46, 22, 0.36, 10),
    (480, 240, 50, 40, 0.36, 0),
    (200, 60, 160, 40, 0.6, 8),
    (60, 700, 170, 70, 0.7, -15),
    (330, 960, 180, 50, 0.7, -10),
]
cov = np.zeros((H, W), np.float32)
for x, y, rx, ry, a, an in B:
    t = np.radians(an)
    dx, dy = X - x, Y - y
    u = (dx * np.cos(t) + dy * np.sin(t)) / rx
    v = (-dx * np.sin(t) + dy * np.cos(t)) / ry
    cov = np.maximum(cov, a * np.exp(-(u * u + v * v) * 0.55)) + 0.12 * a * np.exp(-(u * u + v * v) * 0.5)


def dens(X, Y):
    wx = (fbm(X, Y, 70, 4, 501) - 0.5) * 60
    wy = (fbm(X, Y, 70, 4, 511) - 0.5) * 46
    return 0.74 * fbm(X + wx, (Y + wy) * 1.25, 62, 7, 521) + 0.26 * (
        1.32 - fbm(X + wx * 0.5, (Y + wy * 0.5) * 1.2, 30, 5, 531, True)
    )


n = dens(X, Y)
d = np.clip((n - 0.54) * 3.0 + cov * 1.5 - 0.42, 0, 2.2)
a = 1 - np.exp(-d * 1.7)
a = np.clip(a * np.clip(cov * 3, 0, 1), 0, 1)
s = lambda k: cv2.warpAffine(
    d.astype(np.float32), np.float32([[1, 0, -k], [0, 1, k * 0.7]]), (W, H), borderMode=cv2.BORDER_REPLICATE
)
th = sum(cv2.GaussianBlur(s(k), (0, 0), k * 0.5) for k in (5, 12, 24)) / 3 * 0.8
lit = np.exp(-th * 1.5)
L = np.clip(0.54 + 0.52 * lit + 0.10 * (n - 0.5) * 2, 0, 1)
c = np.stack([L * 0.965, L * 0.985, L * 1.0], -1) * np.array([0.90, 0.90, 0.91])
o = np.dstack([c[..., ::-1] * 255, (a**1.15) * 0.93 * 255]).clip(0, 255).astype(np.uint8)
cv2.imwrite("build/out/clouds.webp", o, [cv2.IMWRITE_WEBP_QUALITY, 82])
