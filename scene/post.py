"""Step 3. Grade the renders. Letters pick the layers: python post.py sno
(s satellite, n NDVI, o soil). Writes to build/out/."""

import sys, numpy as np, cv2
from grade import load, look

aux = np.load("build/aux.npz")
rng = aux["rng"].astype(np.float32)
wat = aux["water"].astype(np.float32)
D = "build/out/"
import os

os.makedirs(D, exist_ok=True)


def go(p, out, q, ex, W, sat, mode):
    o = load(p)
    k = [q for q in o if "Combined" in q][0]
    L = o[k][..., :3].astype(np.float32)
    h, w = L.shape[:2]
    r = cv2.resize(rng, (w, h), interpolation=cv2.INTER_AREA)
    v = look(L, r, ex).astype(np.float32)
    wm = cv2.resize(wat, (w, h), interpolation=cv2.INTER_AREA)
    if mode == "s":
        wd = cv2.dilate(wm, np.ones((9, 9)))
        wl = v.mean(-1)
        hot = (wd > 0.3) & (wm > 0.02) & (wl > 0.34)
        v[hot] *= (0.26 / wl[hot])[:, None]
        # sun glitter down the middle reach of the river, soft current streaks elsewhere
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        X = xx / w * 1600 - 80
        Y = yy / h * 1084 - 54
        cl = np.array(
            [
                (1130, 535),
                (1180, 500),
                (1215, 455),
                (1250, 415),
                (1290, 375),
                (1335, 335),
                (1390, 305),
                (1450, 280),
            ],
            np.float32,
        )
        m = np.zeros((h, w), np.float32)
        P = ((cl + [80, 54]) * w / 1600 * 8).astype(np.int32)
        cv2.polylines(m, [P], False, 1.0, int(9 * w / 1600), cv2.LINE_AA, 3)
        m = cv2.GaussianBlur(m, (0, 0), 6 * w / 1600) * 1.5
        R = np.random.default_rng(5)
        n = R.random((h, w)).astype(np.float32)
        sp = (n > 0.975).astype(np.float32)
        sp = cv2.GaussianBlur(sp, (0, 0), 0.55) * 1.9
        big = cv2.resize(
            R.random((h // 60, w // 60)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC
        )
        v += (np.clip(sp * m * np.clip(big * 1.7 - 0.2, 0, 1.3), 0, 1) * wm * 0.85)[..., None] * np.array(
            [0.95, 0.98, 1.0]
        )
        v += (m * wm * 0.035)[..., None]
    l = v.mean(-1, keepdims=True)
    v = l + (v - l) * sat
    b = cv2.GaussianBlur(v, (0, 0), 1.1)
    v = np.clip(v + (v - b) * 0.35, 0, 1)
    im = (v[..., ::-1] * 255 + 0.5).astype(np.uint8)
    if W != w:
        im = cv2.resize(im, (W, round(h * W / w)), interpolation=cv2.INTER_AREA)
    cv2.imwrite(D + out, im, [cv2.IMWRITE_WEBP_QUALITY, q])
    print(out, im.shape)
    return im


if "s" in sys.argv[1]:
    go("build/satellite.exr", "satellite.webp", 80, 1.0, 3200, 0.84, "s")
if "n" in sys.argv[1]:
    go("build/ndvi.exr", "ndvi.webp", 78, 0.95, 2000, 1.45, "n")
if "o" in sys.argv[1]:
    go("build/soil.exr", "soil.webp", 78, 1.05, 2000, 1.1, "o")
