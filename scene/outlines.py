"""Trace the field plan into the outlines, areas and health scores used in src/data.js."""

import json, numpy as np, cv2
from plan import E

f, t, cx, cy = 1143.76, 0.70165946, 720, 488


def g(p):
    p = np.array(p, float)
    x = (p[:, 0] - cx) / f
    y = (p[:, 1] - cy) / f
    dz = np.sin(t) + y * np.cos(t)
    q = 500 / dz
    return np.stack([x * q, (np.cos(t) - y * np.sin(t)) * q], 1).astype(np.float32)


ar = lambda p: cv2.contourArea(g(p))
G = {}
for e in E:
    if e[0]:
        G.setdefault(e[0], []).append(e)
out = []
K = 4
NF = [(812, 325), (995, 262), (1188, 382), (1042, 470), (950, 399), (905, 408)]
for n, L in G.items():
    m = np.zeros((1300 * K, 1900 * K), np.uint8)
    for e in L:
        cv2.fillPoly(m, [np.int32((np.array(e[1], float) + [200, 150]) * K)], 255)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((17, 17)))
    C, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    C = sorted([c for c in C if cv2.contourArea(c) > 2000], key=lambda c: c[:, 0, 0].min())
    for i, c in enumerate(C):
        P = cv2.approxPolyDP(c, 1.7 * K, True)[:, 0] / K - [200, 150]
        if n == "North Field":
            P = np.array(NF, float)
        inn = [
            e
            for e in L
            if cv2.pointPolygonTest(
                c.astype(np.float32), tuple(float(v) for v in ((np.mean(e[1], 0) + [200, 150]) * K)), False
            )
            >= 0
        ]
        w = [ar(e[1]) for e in inn]
        h = sum(x * e[7] for x, e in zip(w, inn)) / sum(w)
        mo = cv2.moments(np.float32(P))
        out.append(
            dict(
                n=n + (f" {i+1}" if len(C) > 1 else ""),
                p=[[round(float(x), 1), round(float(y), 1)] for x, y in P],
                c=[round(mo["m10"] / mo["m00"], 1), round(mo["m01"] / mo["m00"], 1)],
                a=float(ar(P)),
                h=round(h * 100),
            )
        )
tot = sum(o["a"] for o in out)
for o in out:
    o["a"] = round(o["a"] / tot * 248, 1)
k = max(out, key=lambda o: o["a"])
k["a"] = round(k["a"] + 248 - sum(o["a"] for o in out), 1)
print(sum(o["a"] for o in out))
[print(o["n"], o["a"], o["h"], o["c"], len(o["p"])) for o in out]
json.dump(out, open("build/fields.json", "w"))
