"""Step 1. Draw the farm: ground colour, plant health and soil maps, terrain height,
and a position for every tree and house. Writes to build/."""

import os

os.makedirs("build", exist_ok=True)
import numpy as np, cv2, json

rng = np.random.default_rng(7)
f, t, yaw = 1143.76, 0.70165946, -1.03036879
Hc = 500.0
cx, cy = 720, 488
OX, OY, CW, CH, S = 80, 54, 1600, 1084, 2  # overscan, frame in css px, scale
W, H = CW * S, CH * S


def I2G(x, y):
    a = (np.asarray(x, float) - cx) / f
    b = (np.asarray(y, float) - cy) / f
    dy = np.cos(t) - b * np.sin(t)
    dz = np.sin(t) + b * np.cos(t)
    s = Hc / dz
    return a * s, dy * s


def G2I(X, Y, Z=0):
    dz = Hc - Z
    d = Y * np.cos(t) + dz * np.sin(t)
    v = dz * np.cos(t) - Y * np.sin(t)
    return cx + f * X / d, cy + f * v / d


from noise import fbm

xs = (np.arange(W) + 0.5) / S - OX
ys = (np.arange(H) + 0.5) / S - OY
IX, IY = np.meshgrid(xs, ys)
GX, GY = I2G(IX, IY)
GX = GX.astype(np.float32)
GY = GY.astype(np.float32)
U = GX * np.cos(yaw) + GY * np.sin(yaw)
V = -GX * np.sin(yaw) + GY * np.cos(yaw)  # u along rows, v across
rngd = np.sqrt(GX**2 + GY**2 + Hc**2)
fp = rngd / f / S
fpv = fp * 1.4
px = lambda P: np.round((np.array(P, float) + [OX, OY]) * S * 16).astype(np.int32)


def poly(P, aa=True):
    m = np.zeros((H, W), np.uint8)
    cv2.fillPoly(m, [px(P)], 255, cv2.LINE_AA, 4)
    return m


def dist(m):
    return (
        cv2.distanceTransform((m < 128).astype(np.uint8), cv2.DIST_L2, 5) * fp
    )  # approx metres (across view)


def smooth(P, n=12):
    from scipy.interpolate import splprep, splev

    P = np.array(P, float)
    k, _ = splprep(P.T, s=0, k=min(3, len(P) - 1))
    return np.array(splev(np.linspace(0, 1, len(P) * n), k)).T


def ribbon(P, w, sm=True):
    Q = smooth(P) if sm and len(P) > 2 else np.array(P, float)
    g = np.array(I2G(Q[:, 0], Q[:, 1])).T
    g = np.concatenate([np.linspace(g[i], g[i + 1], 8, endpoint=False) for i in range(len(g) - 1)] + [g[-1:]])
    d = np.gradient(g, axis=0)
    n = np.stack([-d[:, 1], d[:, 0]], 1)
    n /= np.linalg.norm(n, axis=1)[:, None]
    a = g + n * w / 2
    b = g - n * w / 2
    m = np.zeros((H, W), np.uint8)
    A = np.array(G2I(a[:, 0], a[:, 1])).T
    B = np.array(G2I(b[:, 0], b[:, 1])).T
    for i in range(len(A) - 1):
        cv2.fillConvexPoly(m, px([A[i], A[i + 1], B[i + 1], B[i]]), 255, cv2.LINE_AA, 4)
    return m


n1 = fbm(GX, GY, 140, 5, 1)
n2 = fbm(GX, GY, 38, 5, 20)
n3 = fbm(GX, GY, 9, 4, 40)
n4 = fbm(GX, GY, 2.2, 3, 60)
n5 = fbm(GX, GY, 0.8, 2, 65) * np.exp(-((fp / 0.7) ** 2)) + 0.5 * (1 - np.exp(-((fp / 0.7) ** 2)))
rd = fbm(GX, GY, 55, 4, 80, True)
# ---- water
north = [
    (-100, 935),
    (150, 865),
    (330, 795),
    (520, 722),
    (700, 655),
    (800, 622),
    (890, 600),
    (960, 575),
    (1010, 556),
    (1095, 526),
    (1150, 490),
    (1178, 440),
    (1232, 398),
    (1290, 350),
    (1340, 308),
    (1400, 284),
    (1450, 266),
    (1600, 214),
]
south = [
    (1600, 240),
    (1450, 297),
    (1372, 340),
    (1312, 386),
    (1272, 424),
    (1240, 487),
    (1188, 534),
    (1112, 580),
    (1050, 616),
    (940, 662),
    (800, 722),
    (640, 790),
    (480, 850),
    (300, 930),
    (150, 1010),
    (20, 1100),
    (-100, 1100),
]
lake = [
    (-90, 52),
    (60, 72),
    (240, 96),
    (400, 116),
    (520, 132),
    (610, 146),
    (700, 155),
    (780, 149),
    (836, 140),
    (898, 114),
    (945, 99),
    (928, 118),
    (888, 142),
    (862, 159),
    (826, 173),
    (795, 192),
    (742, 209),
    (690, 218),
    (640, 214),
    (600, 199),
    (540, 180),
    (440, 160),
    (300, 138),
    (120, 110),
    (-90, 84),
]
wm = np.maximum(poly(np.r_[smooth(north, 6), smooth(south, 6)]), poly(smooth(lake + lake[:1], 6)))
wd = cv2.GaussianBlur(wm.astype(np.float32), (0, 0), 5) + (n3 - 0.5) * 150 + (n2 - 0.5) * 90
water = np.clip((wd - 127) / 25 + 0.5, 0, 1).astype(np.float32)
dw = dist((water * 255).astype(np.uint8))
# ---- fields: poly, sRGB colour, row spacing m, row strength, tram, mottling, health
D = "1c3a2a"
G_ = "2d5227"
B_ = "457a34"
Y = "8b9440"
O = "9a8638"
L = "6d7f45"
from plan import E

hx = lambda s: np.array([int(s[i : i + 2], 16) for i in (0, 2, 4)], np.float32) / 255
dirt = hx("8a7458")
grass = np.stack(
    [
        0.17 + 0.10 * n1 + 0.06 * n2 + 0.05 * n3,
        0.25 + 0.09 * n1 + 0.07 * n2 + 0.05 * n3,
        0.12 + 0.05 * n1 + 0.03 * n3,
    ],
    -1,
)
dry = np.clip((n2 - 0.55) * 4, 0, 1)[..., None] * 0.5
alb = 0.86 * grass * (1 - dry) + hx("6f7348") * dry * (0.8 + 0.4 * n3[..., None])
tk = fbm(GX, GY, 75, 3, 85, True)
tr_ = np.clip((tk - 0.945) * 40, 0, 1) * (n1 > 0.42)
alb *= (1 + (n4 - 0.5) * 0.7 + (n5 - 0.5) * 0.5 + (n3 - 0.5) * 0.5)[..., None]
alb = alb * (1 - 0.55 * tr_[..., None]) + hx("97875f") * 0.55 * tr_[..., None]
hgt = (n3 - 0.5) * 2.2 + (n4 - 0.5) * 1.0 + (n2 - 0.5) * 1.2 - tr_ * 0.5
fid = np.zeros((H, W), np.uint8)
ndvi = 0.5 + 0.25 * n1 + 0.15 * n2
fm_all = np.zeros((H, W), np.float32)
warp = (fbm(U / 3, V, 26, 3, 90) - 0.5) * 1.6
for i, (nm, P, c, sp, st, tr, mo, hl) in enumerate(E):
    sp = sp * (0.8 if st > 1.2 else 0.66)
    m = poly(P)
    x0, y0, w, h = cv2.boundingRect(m)
    s = np.s_[y0 : y0 + h, x0 : x0 + w]
    M = (m[s] / 255.0).astype(np.float32)
    e = np.clip(dist(255 - m)[s] / 1.0, 0, 3)
    M = M * np.clip(e / 1.2 + 0.35 + (n3[s] - 0.5) * 1.2, 0, 1)
    v = V[s] + warp[s]
    q = 2 * np.pi * v / sp
    aa = np.exp(-((fpv[s] / sp * 1.7) ** 2))
    row = np.cos(q) * aa
    grp = np.interp(
        v % 997.0, np.arange(0, 1000, sp * 2.0), rng.uniform(-1, 1, len(np.arange(0, 1000, sp * 2.0)))
    )
    tl = 0
    if tr:
        tw = sp * tr * 2
        tl = np.exp(-(((np.abs((v % tw) - tw / 2)) / 0.7) ** 2)) * np.exp(-((fpv[s] / 1.6) ** 2))
    a1 = fbm(U[s], V[s], 60, 4, 200 + i)
    a2 = fbm(U[s] / 2.4, V[s], 11, 4, 300 + i)
    swirl = rd[s]
    b = (
        1
        + st * (0.13 * row + 0.13 * grp - 0.3 * tl)
        + mo * ((a1 - 0.5) * 0.62 + (a2 - 0.5) * 0.4 + (swirl - 0.6) * 0.25)
        + ((n4[s] - 0.5) * 0.55 + (n5[s] - 0.5) * 0.5 + (n3[s] - 0.5) * 0.3)
        * (0.55 if nm == "North Field" else 1.0)
    )
    c0 = hx(c)
    lm = c0.mean()
    c0 = lm + (c0 - lm) * 0.86
    c0 = (
        c0
        * np.array([0.90, 0.88, 0.76], np.float32)
        * (
            1.22
            if nm
            in (
                "Lake Meadow",
                "Lake Field",
                "Gold Strip",
                "River Bend",
                "Ferry Field",
                "Orchard Side",
                "East Field",
                "East Gold",
                "South Field",
                "Terrace",
                "Low Field",
            )
            else 1.08 if nm == "North Field" else 1
        )
    )
    C = c0[None, None] * np.clip(b, 0.3, 1.9)[..., None]
    hue = mo * (a1 - 0.5) * 1.2 + st * 0.1 * grp
    tq = 0.55 if nm == "North Field" else 1.0
    C = C * np.stack([1 + hue * 0.55, 1 + hue * 0.12, 1 - hue * 0.35], -1)
    if tr:
        C = C * (1 - 0.35 * np.asarray(tl)[..., None]) + hx("5a4c34") * 0.35 * np.asarray(tl)[..., None] * st
    A = alb[s]
    A[:] = A * (1 - M[..., None]) + C * M[..., None]
    hh = (
        1.0
        + st * (0.42 * row - 0.9 * tl + 0.25 * grp)
        + mo * ((a2 - 0.5) * 1.7 + (swirl - 0.6) * 1.0)
        + ((n4[s] - 0.5) * 1.1 + (n3[s] - 0.5) * 0.7) * (0.5 if nm == "North Field" else 0.8)
    )
    hgt[s] = hgt[s] * (1 - M) + hh * M
    fid[s][M > 0.5] = i + 1
    fm_all[s] = np.maximum(fm_all[s], M)
    nn = hl + mo * ((a1 - 0.5) * 0.38 + (a2 - 0.5) * 0.22) + 0.05 * st * grp
    ndvi[s] = ndvi[s] * (1 - M) + nn * M
fields = fm_all > 0.4
# ---- villages
VL = [
    [(742, 502), (796, 466), (852, 484), (874, 516), (806, 562), (756, 548)],
    [(485, 190), (560, 172), (640, 215), (640, 240), (560, 252), (500, 250)],
    [(650, 96), (740, 82), (780, 96), (740, 116), (670, 116)],
    [(985, 30), (1040, 14), (1078, 34), (1040, 58), (990, 52)],
    [(1225, 208), (1262, 198), (1345, 240), (1372, 262), (1300, 262), (1246, 240)],
    [(1332, 430), (1380, 408), (1470, 430), (1470, 486), (1420, 476), (1372, 458), (1345, 470)],
    [(1186, 560), (1240, 536), (1284, 552), (1304, 590), (1240, 612), (1190, 590)],
    [(1236, 156), (1275, 146), (1284, 162), (1246, 172)],
    [(1270, 300), (1296, 294), (1312, 308), (1286, 320)],
    [(1012, 122), (1030, 116), (1040, 126), (1022, 132)],
    [(560, 425), (585, 418), (655, 496), (640, 500)],
    [(1400, 340), (1500, 330), (1560, 380), (1440, 392)],
    [(150, 140), (330, 160), (330, 190), (180, 190)],
    [(860, 900), (1000, 860), (1060, 920), (900, 980)],
]
vm = np.zeros((H, W), np.uint8)
for P in VL:
    vm = np.maximum(vm, poly(P))
vf = np.clip(
    cv2.GaussianBlur(vm.astype(np.float32) / 255, (0, 0), 6) * 1.6 + (n2 - 0.5) * 1.2 - 0.35, 0, 1
) * (1 - fm_all)
plots = (np.floor(U / 22) * 7.13 + np.floor(V / 16) * 3.77) % 1.0
pc = np.where(
    plots[..., None] < 0.45, hx("7a6a55"), np.where(plots[..., None] < 0.75, hx("4c5f34"), hx("8f8168"))
) * (0.75 + 0.5 * n3[..., None])
alb = alb * (1 - 0.75 * vf[..., None]) + pc * 0.75 * vf[..., None]
# ---- roads
R = [
    ([(200, 360), (400, 303), (478, 281), (640, 245), (690, 234.5), (806, 205), (948, 167)], 4.6, 0),
    (
        [(300, 474), (470, 425), (565, 396), (669, 362), (800, 323), (995, 261.5), (1062, 236), (1122, 213)],
        6.4,
        0,
    ),
    ([(786, 459), (905, 409.5), (1030, 355.5), (1100, 324)], 4.6, 0),
    ([(560, 662), (712, 592), (890, 527), (1042, 471), (1192, 382)], 5.4, 0),
    ([(300, 190), (440, 285), (478, 316), (567, 397)], 4.6, 0),
    ([(536, 412), (600, 462), (655, 508), (690, 555), (714, 592)], 5, 0),
    ([(686, 235), (708, 255), (798, 323)], 4.4, 0),
    ([(562, 262), (595, 296), (669, 362)], 2.6, 0),
    ([(864, 498), (893, 527)], 4, 0),
    ([(906, 156), (971, 181.5), (1062, 236)], 3, 0),
    (
        [
            (965, 83),
            (1010, 92),
            (1052, 105),
            (1110, 129),
            (1170, 158),
            (1205, 173),
            (1270, 200),
            (1340, 234),
            (1400, 249),
            (1480, 262),
            (1600, 278),
        ],
        7.5,
        1,
    ),
    ([(836, 139), (880, 121), (912, 103), (940, 80), (966, 48), (986, 22), (1004, -14), (1012, -60)], 7, 1),
    ([(940, 80), (900, 68), (866, 52), (800, 40)], 3.6, 1),
    ([(1180, 566), (1240, 530), (1300, 499), (1345, 470), (1400, 440), (1445, 418), (1530, 380)], 5.6, 1),
    ([(1284, 546), (1312, 562)], 3.5, 0),
    ([(1030, 356), (1121, 418)], 1.6, 0),
    ([(929, 284), (1030, 355)], 1.4, 0),
    ([(772, 540), (824, 520), (866, 498)], 3.4, 0),
    ([(790, 472), (818, 512), (822, 552)], 3, 0),
    ([(1238, 206), (1290, 244), (1330, 262)], 3, 0),
    ([(1204, 600), (1236, 572), (1262, 540)], 3.4, 0),
    ([(1376, 414), (1412, 446), (1442, 480)], 3.4, 0),
    ([(820, 452), (866, 498)], 3, 0),
    ([(505, 246), (540, 215), (590, 190)], 3, 0),
    ([(700, 960), (900, 870), (1080, 860), (1240, 770), (1440, 680), (1600, 600)], 5, 0),
]
rm = np.zeros((H, W), np.float32)
for P, w, pale in R:
    w *= 0.66
    m = ribbon(P, w).astype(np.float32) / 255
    m = np.clip(m * (1.15 + (n3 - 0.5) * 0.9), 0, 1)
    c = (hx("b3a58d") if pale else hx("a18a6c")) * (0.82 + 0.4 * n3[..., None])
    ctr = ribbon(P, w * 0.22).astype(np.float32) / 255 * 0.3
    alb = alb * (1 - m[..., None]) + c * m[..., None]
    alb = alb * (1 - ctr[..., None]) + hx("6d6a48") * ctr[..., None]
    hgt = hgt * (1 - m) + (-0.2 + n4 * 0.2) * m
    rm = np.maximum(rm, m)
ndvi = ndvi * (1 - np.maximum(rm, vf * 0.7)) + 0.12 * np.maximum(rm, vf * 0.7)
# banks
bk = np.clip(1 - dw / 7, 0, 1) * (1 - water)
alb = alb * (1 - 0.5 * bk[..., None]) + hx("5b5a40") * 0.5 * bk[..., None]
ws = cv2.GaussianBlur(water, (0, 0), 3)
hgt = np.minimum(hgt, 0.3) * ws + hgt * (1 - ws)
hgt = hgt * (1 - ws) - 1.1 * ws
alb = alb * (1 - 0.45 * np.clip(1 - dw / 4, 0, 1) * (1 - water))[..., None]
# ---- trees: density per m2
de = np.clip((n1 - 0.5) * 5 + 0.1, 0, 1) * 0.35 + np.clip((n2 - 0.62) * 6, 0, 1) * 0.4
de = np.maximum(de, np.clip(1.25 - dw / (30 + 44 * n1), 0, 1) * np.clip(0.72 + 2.2 * (n2 - 0.45), 0.12, 1))
F = [
    (
        [
            (1005, -70),
            (1600, -70),
            (1600, 205),
            (1405, 196),
            (1292, 132),
            (1180, 92),
            (1100, 96),
            (1052, 82),
            (1000, 66),
        ],
        1,
    ),
    (
        [
            (1096, 186),
            (1140, 196),
            (1240, 232),
            (1300, 268),
            (1385, 262),
            (1300, 335),
            (1262, 318),
            (1200, 262),
            (1124, 216),
        ],
        0.95,
    ),
    ([(960, 690), (1120, 585), (1200, 600), (1300, 600), (1250, 720), (900, 770)], 1),
    ([(960, 560), (1190, 392), (1260, 372), (1150, 490), (1000, 556)], 0.9),
    ([(1240, 480), (1312, 392), (1440, 300), (1600, 240), (1600, 340), (1420, 370), (1330, 440)], 0.95),
    ([(640, 520), (720, 560), (760, 520), (745, 560), (700, 600), (660, 570)], 0.6),
    ([(330, 560), (520, 560), (640, 650), (300, 760)], 0.7),
    ([(690, 80), (830, 80), (850, 120), (780, 146), (650, 130)], 0.8),
    ([(520, 110), (660, 120), (600, 140), (480, 120)], 0.7),
    ([(480, 320), (560, 400), (540, 425), (420, 420)], 0.55),
    ([(1040, 100), (1000, 60), (1080, 70), (1130, 110)], 0.7),
    ([(-80, -60), (700, -60), (480, 40), (-80, 60)], 0.8),
    ([(720, 360), (690, 350), (600, 378), (610, 392), (700, 376)], 0.75),
    ([(1300, 260), (1440, 240), (1600, 250), (1440, 275)], 0.8),
    ([(1190, 384), (1160, 330), (1200, 356), (1240, 372)], 0.7),
    ([(1230, 286), (1275, 314), (1300, 335), (1330, 330), (1260, 280)], 0.8),
    ([(840, 445), (910, 412), (900, 420), (836, 452)], 0.5),
]
for P, v in F:
    m = cv2.GaussianBlur(poly(P).astype(np.float32) / 255, (0, 0), 9)
    de = np.maximum(de, v * np.clip(m * 1.5 + (n2 - 0.5) * 1.3 - 0.2, 0, 1))
de = np.where(vm > 128, np.clip((n2 - 0.34) * 4, 0, 0.8), de)
cut = cv2.dilate(((fields) | (rm > 0.3) | (water > 0.4)).astype(np.uint8), np.ones((5, 5)))
de = de * (1 - cut)


def look(M, X, Y):
    x, y = G2I(X, Y)
    i = ((x + OX) * S).astype(int)
    j = ((y + OY) * S).astype(int)
    ok = (i >= 0) & (i < W) & (j >= 0) & (j < H)
    return np.where(ok, M[np.clip(j, 0, H - 1), np.clip(i, 0, W - 1)], -1)


x0, x1 = -1250, 1250
y0, y1 = 150, 2150
st = 6.2
gx, gy = np.meshgrid(np.arange(x0, x1, st), np.arange(y0, y1, st))
gx = gx.ravel() + rng.uniform(-3, 3, gx.size)
gy = gy.ravel() + rng.uniform(-3, 3, gy.size)
# shadow casters outside the frame edge: keep only inside
d = look(de.astype(np.float32), gx, gy)
k = rng.random(gx.size) < d
tx, ty = gx[k], gy[k]
dd = d[k]
sz = np.clip(rng.lognormal(0, 0.26, tx.size), 0.5, 1.75) * (0.72 + 0.5 * np.clip(dd, 0, 1))
# hedges along some lines and single trees near roads
hed = [
    ([(782, 440), (706, 380), (690, 352)], 1),
    ([(800, 452), (840, 440), (900, 412)], 0.8),
    ([(657, 503), (782, 443)], 0.35),
    ([(1118, 214), (1236, 286)], 1),
    ([(1005, 130), (1052, 162), (1118, 212)], 0.9),
    ([(690, 226), (800, 200), (860, 182), (930, 160)], 0.9),
    ([(480, 275), (640, 238)], 0.7),
    ([(570, 400), (690, 360)], 0.9),
    ([(1062, 100), (1200, 166), (1330, 226)], 0.45),
    ([(1150, 318), (1240, 284)], 0.5),
    ([(1196, 353), (1262, 318)], 0.5),
    ([(1190, 386), (1100, 330)], 0.12),
    ([(1290, 528), (1362, 464)], 0.4),
    ([(1165, 104), (1285, 152)], 0.8),
    ([(1172, 148), (1216, 134)], 0.6),
    ([(560, 264), (480, 284)], 0.5),
    ([(470, 430), (330, 472), (440, 562)], 0.8),
    ([(300, 345), (380, 448)], 0.8),
    ([(945, 118), (1040, 162)], 0.8),
]
hx_, hy_, hs = [], [], []
for P, p in hed:
    g = np.array(I2G(*np.array(P, float).T)).T
    for a, b in zip(g[:-1], g[1:]):
        L_ = np.linalg.norm(b - a)
        n = int(L_ / 4.5)
        for q in range(n):
            if rng.random() < p * 0.8:
                c = a + (b - a) * (q + rng.random()) / n + rng.normal(0, 1.6, 2)
                hx_.append(c[0])
                hy_.append(c[1])
                hs.append(np.clip(rng.lognormal(-0.55, 0.42), 0.25, 1.3))
hx_, hy_, hs = map(np.array, (hx_, hy_, hs))
ok = (look(rm, hx_, hy_) < 0.3) & (look(water, hx_, hy_) < 0.3)
tx = np.r_[tx, hx_[ok]]
ty = np.r_[ty, hy_[ok]]
sz = np.r_[sz, hs[ok]]
# scrub and bushes on open ground
n = 52000
bx = rng.uniform(x0, x1, n)
by = rng.uniform(y0, y1, n)
op = (1 - np.clip(fields + (rm > 0.25) + (water > 0.3), 0, 1)).astype(np.float32)
p = look(op * np.clip((n2 - 0.38) * 3.2, 0.05, 0.9).astype(np.float32), bx, by)
p = np.where(look(vm.astype(np.float32), bx, by) > 128, 0.55, p)
k = (rng.random(n) < p) & (look(rm, bx, by) < 0.2)
bs = np.clip(rng.lognormal(-1.35, 0.45, n), 0.12, 0.8)
tx = np.r_[tx, bx[k]]
ty = np.r_[ty, by[k]]
sz = np.r_[sz, bs[k]]
trees = np.stack([tx, ty, sz, rng.uniform(0, 2 * np.pi, tx.size), rng.integers(0, 12, tx.size)], 1)
print("trees", len(trees))
# ---- houses
hs = []
for P in VL:
    g = np.array(I2G(*np.array(P, float).T)).T
    lo, hi = g.min(0), g.max(0)
    area = cv2.contourArea(g.astype(np.float32))
    pts = []
    for _ in range(6000):
        c = lo + (hi - lo) * rng.random(2)
        if cv2.pointPolygonTest(g.astype(np.float32), (float(c[0]), float(c[1])), False) < 0:
            continue
        if any((c[0] - q[0]) ** 2 + (c[1] - q[1]) ** 2 < 11.5**2 for q in pts):
            continue
        if look(rm, c[:1], c[1:])[0] > 0.1 or look(water, c[:1], c[1:])[0] > 0.1:
            continue
        pts.append(c)
        if len(pts) > area / 330:
            break
    for c in pts:
        a = yaw + rng.choice([0, np.pi / 2]) + rng.normal(0, 0.12)
        l, w = rng.uniform(6, 10), rng.uniform(4.5, 6)
        hs.append([*c, a, l, w, rng.uniform(2.4, 3.6), rng.uniform(1.5, 2.6), rng.integers(0, 7)])
        if rng.random() < 0.6:
            hs.append(
                [
                    c[0] + rng.uniform(-10, 10),
                    c[1] + rng.uniform(-10, 10),
                    a,
                    rng.uniform(3.5, 7),
                    rng.uniform(3, 4.5),
                    2.4,
                    1.1,
                    rng.integers(0, 7),
                ]
            )
hs = np.array(hs)
print("houses", len(hs))
if len(hs):
    dmin = np.array([((trees[:, 0] - h[0]) ** 2 + (trees[:, 1] - h[1]) ** 2) for h in hs[:0]])
    keep = np.ones(len(trees), bool)
    for h in hs:
        keep &= ((trees[:, 0] - h[0]) ** 2 + (trees[:, 1] - h[1]) ** 2) > (
            h[3] * 0.45 + 4.5 * trees[:, 2]
        ) ** 2
    trees = trees[keep]
    print("trees kept", len(trees))
alb = np.clip(alb, 0, 1)
cv2.imwrite("build/alb.png", (alb[..., ::-1] * 255 + 0.5).astype(np.uint8))


def ramp(v, st):
    v = np.clip(v, 0, 1)
    return np.stack([np.interp(v, [a for a, _ in st], [hx(c)[k] for _, c in st]) for k in range(3)], -1)


det = (1 + (n4 - 0.5) * 0.5 + (n5 - 0.5) * 0.3)[..., None]
nd = (
    ramp(
        ndvi + (n4 - 0.5) * 0.08,
        [
            (0, "3a1a12"),
            (0.2, "8a3018"),
            (0.38, "c8641e"),
            (0.52, "d9b428"),
            (0.64, "9cc22a"),
            (0.76, "3f9e26"),
            (0.88, "14801e"),
            (1, "0a5c18"),
        ],
    )
    * det
    * 0.9
)
cv2.imwrite("build/alb_ndvi.png", (np.clip(nd, 0, 1)[..., ::-1] * 255 + 0.5).astype(np.uint8))
fr = np.array([0] + list(rng.uniform(-0.16, 0.16, len(E))), np.float32)[fid]
mo_ = 0.5 + (n1 - 0.5) * 1.3 + (n2 - 0.5) * 0.5 + fr + 0.25 * np.clip(1 - dw / 60, 0, 1)
so = ramp(mo_, [(0, "b08a5c"), (0.3, "93683f"), (0.5, "74492e"), (0.7, "543222"), (1, "33211a")])
so = (
    so
    * (1 - 0.45 * (1 - fm_all))[..., None]
    * det
    * (1 + 0.10 * np.cos(2 * np.pi * V / 2.6) * np.exp(-((fpv / 1.6) ** 2)) * fm_all)[..., None]
)
so = so * (1 - 0.6 * rm[..., None]) + hx("b9a88c") * 0.6 * rm[..., None]
cv2.imwrite("build/alb_soil.png", (np.clip(so, 0, 1)[..., ::-1] * 255 + 0.5).astype(np.uint8))
np.save("build/moist.npy", cv2.resize(mo_, (CW // 2, CH // 2), interpolation=cv2.INTER_AREA))
np.save("build/nd.npy", cv2.resize(ndvi, (CW // 2, CH // 2), interpolation=cv2.INTER_AREA))
np.save("build/fid.npy", fid[::4, ::4])
cv2.imwrite("build/water.png", (water * 255).astype(np.uint8))
np.savez(
    "build/scene.npz",
    trees=trees.astype(np.float32),
    houses=hs.astype(np.float32),
    h=cv2.resize(hgt.astype(np.float32), (CW * 5 // 4, CH * 5 // 4), interpolation=cv2.INTER_AREA),
)
np.savez(
    "build/aux.npz",
    ndvi=ndvi.astype(np.float16),
    fid=fid,
    water=water.astype(np.float16),
    rm=rm.astype(np.float16),
    vf=vf.astype(np.float16),
    rng=rngd.astype(np.float16),
)
cv2.imwrite("build/hgt.png", (np.clip(hgt / 5 + 0.5, 0, 1) * 65535).astype(np.uint16))
json.dump(sorted({e[0] for e in E if e[0]}), open("build/names.json", "w"))
v = alb[..., ::-1] * 255
v = v * (1 - water[..., None]) + np.array([60, 45, 30]) * water[..., None]
v = cv2.resize(v.astype(np.uint8), (1600, 1084), interpolation=3)
for a in trees:
    x, y = G2I(a[0], a[1])
    cv2.circle(v, (int(x + OX), int(y + OY)), 2, (20, 60, 20), -1)
cv2.imwrite("build/prev.png", v)
