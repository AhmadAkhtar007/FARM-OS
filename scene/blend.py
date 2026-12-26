"""Step 2. Build the farm in Blender and render it with Cycles.

MODE= (satellite), ndvi or soil:  MODE=ndvi python blend.py SCALE SAMPLES build/ndvi.exr
SCALE 1 is 1600 x 1084 pixels."""

import bpy, numpy as np, sys, math, time

scale = float(sys.argv[1])
spp = int(sys.argv[2])
out = sys.argv[3]
crop = [float(v) for v in sys.argv[4].split(",")] if len(sys.argv) > 4 else None
import os

T0 = time.time()
mode = os.environ.get("MODE", "")
f, t, yaw = 1143.76, 0.70165946, -1.03036879
OX, OY, CW, CH = 80, 54, 1600, 1084
cx, cy = 720, 488
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
Z = np.load("build/scene.npz")
rng = np.random.default_rng(3)


def mesh(n, co, fs, smooth=False, uv=None, k=4):
    m = bpy.data.meshes.new(n)
    m.vertices.add(len(co))
    m.vertices.foreach_set("co", co.astype(np.float32).ravel())
    N = len(fs)
    m.loops.add(N * k)
    m.loops.foreach_set("vertex_index", fs.astype(np.int32).ravel())
    m.polygons.add(N)
    m.polygons.foreach_set("loop_start", np.arange(0, N * k, k, dtype=np.int32))
    if smooth:
        m.polygons.foreach_set("use_smooth", np.ones(N, bool))
    if uv is not None:
        l = m.uv_layers.new(name="UV")
        l.data.foreach_set("uv", uv[fs.ravel()].astype(np.float32).ravel())
    m.update()
    return m


def add(n, m, mat=None):
    o = bpy.data.objects.new(n, m)
    sc.collection.objects.link(o)
    if mat:
        m.materials.append(mat)
    return o


def mat(n):
    m = bpy.data.materials.new(n)
    m.use_nodes = True
    N = m.node_tree.nodes
    N.clear()
    return m, N, m.node_tree.links


# ground
h = Z["h"]
hh, hw = h.shape
gx = (np.arange(hw) + 0.5) / hw
gy = (np.arange(hh) + 0.5) / hh
UX, UY = np.meshgrid(gx, gy)
a = (UX * CW - OX - cx) / f
b = (UY * CH - OY - cy) / f
dy = np.cos(t) - b * np.sin(t)
dz = np.sin(t) + b * np.cos(t)
s = (500 - h) / dz
co = np.stack([a * s, dy * s, h], -1).reshape(-1, 3)
uv = np.stack([UX, 1 - UY], -1).reshape(-1, 2)
i = np.arange(hh * hw).reshape(hh, hw)
fs = np.stack([i[1:, :-1], i[1:, 1:], i[:-1, 1:], i[:-1, :-1]], -1).reshape(-1, 4)
m, N, L = mat("ground")
tc = N.new("ShaderNodeTexCoord")
im = N.new("ShaderNodeTexImage")
im.image = bpy.data.images.load(os.path.abspath("build/alb%s.png" % (mode and "_" + mode)))
wi = N.new("ShaderNodeTexImage")
wi.image = bpy.data.images.load(os.path.abspath("build/water.png"))
wi.image.colorspace_settings.name = "Non-Color"
for q in (im, wi):
    L.new(tc.outputs["UV"], q.inputs[0])
    q.extension = "EXTEND"
d = N.new("ShaderNodeBsdfDiffuse")
L.new(im.outputs[0], d.inputs[0])
hi = N.new("ShaderNodeTexImage")
hi.image = bpy.data.images.load(os.path.abspath("build/hgt.png"))
hi.image.colorspace_settings.name = "Non-Color"
L.new(tc.outputs["UV"], hi.inputs[0])
b2 = N.new("ShaderNodeBump")
b2.inputs["Strength"].default_value = 0.38
b2.inputs["Distance"].default_value = 5
L.new(hi.outputs[0], b2.inputs["Height"])
L.new(b2.outputs[0], d.inputs["Normal"])
geo = N.new("ShaderNodeNewGeometry")
nz = N.new("ShaderNodeTexNoise")
nz.inputs["Scale"].default_value = 0.55
nz.inputs["Detail"].default_value = 4
L.new(geo.outputs["Position"], nz.inputs["Vector"])
bp = N.new("ShaderNodeBump")
bp.inputs["Strength"].default_value = 0.09
bp.inputs["Distance"].default_value = 0.6
L.new(nz.outputs[0], bp.inputs["Height"])
g = N.new("ShaderNodeBsdfGlossy")
g.inputs["Roughness"].default_value = 0.12
g.inputs["Color"].default_value = (0.5, 0.66, 0.78, 1)
L.new(bp.outputs[0], g.inputs["Normal"])
wd = N.new("ShaderNodeBsdfDiffuse")
wd.inputs[0].default_value = (0.012, 0.030, 0.036, 1)
fr = N.new("ShaderNodeFresnel")
fr.inputs[0].default_value = 1.33
L.new(bp.outputs[0], fr.inputs["Normal"])
wm = N.new("ShaderNodeMixShader")
L.new(fr.outputs[0], wm.inputs[0])
L.new(wd.outputs[0], wm.inputs[1])
L.new(g.outputs[0], wm.inputs[2])
mx = N.new("ShaderNodeMixShader")
L.new(wi.outputs[0], mx.inputs[0])
L.new(d.outputs[0], mx.inputs[1])
L.new(wm.outputs[0], mx.inputs[2])
o = N.new("ShaderNodeOutputMaterial")
L.new(mx.outputs[0], o.inputs[0])
add("ground", mesh("ground", co, fs, True, uv), m)


# tree
def treemat(n, c):
    m, N, L = mat(n)
    oi = N.new("ShaderNodeObjectInfo")
    geo = N.new("ShaderNodeNewGeometry")
    rp = N.new("ShaderNodeValToRGB")
    e = rp.color_ramp.elements
    e[0].color = (*c[0], 1)
    e[1].color = (*c[-1], 1)
    for k, q in enumerate(c[1:-1]):
        x = e.new((k + 1) / (len(c) - 1))
        x.color = (*q, 1)
    L.new(oi.outputs["Random"], rp.inputs[0])
    hs = N.new("ShaderNodeHueSaturation")
    L.new(rp.outputs[0], hs.inputs["Color"])
    mr = N.new("ShaderNodeMapRange")
    mr.inputs["To Min"].default_value = 0.7
    mr.inputs["To Max"].default_value = 1.3
    L.new(geo.outputs["Random Per Island"], mr.inputs[0])
    L.new(mr.outputs[0], hs.inputs["Value"])
    d = N.new("ShaderNodeBsdfDiffuse")
    tr = N.new("ShaderNodeBsdfTranslucent")
    x = N.new("ShaderNodeMixShader")
    x.inputs[0].default_value = 0.28
    for q in (d, tr):
        L.new(hs.outputs[0], q.inputs[0])
    L.new(d.outputs[0], x.inputs[1])
    L.new(tr.outputs[0], x.inputs[2])
    o = N.new("ShaderNodeOutputMaterial")
    L.new(x.outputs[0], o.inputs[0])
    return m


PAL = {
    "ndvi": [
        (0.004, 0.13, 0.012),
        (0.008, 0.20, 0.015),
        (0.02, 0.27, 0.02),
        (0.006, 0.16, 0.015),
        (0.10, 0.30, 0.02),
        (0.003, 0.10, 0.01),
    ],
    "soil": [
        (0.055, 0.048, 0.036),
        (0.07, 0.06, 0.042),
        (0.085, 0.07, 0.048),
        (0.06, 0.055, 0.04),
        (0.09, 0.075, 0.05),
        (0.05, 0.045, 0.035),
    ],
}
lm = treemat(
    "leaf",
    PAL.get(mode)
    or [
        (0.070, 0.135, 0.040),
        (0.10, 0.185, 0.046),
        (0.14, 0.225, 0.052),
        (0.08, 0.15, 0.054),
        (0.175, 0.24, 0.062),
        (0.06, 0.125, 0.044),
    ],
)


def tree(k):
    r = np.random.default_rng(100 + k)
    R = 5.2 * r.uniform(0.9, 1.1)
    Hh = r.uniform(3.6, 5.8)
    zc = Hh + 2.2
    P = []
    Q = []
    n = int(r.integers(13, 21))
    lob = [(np.array([0, 0, zc + Hh * 0.35]), R * 0.5)]
    for q in range(n):
        th = q * 2.39996 + r.uniform(-0.3, 0.3)
        z = r.uniform(-0.55, 0.85)
        rr = np.sqrt(max(0, 1 - z * z)) * r.uniform(0.6, 0.85)
        lob.append(
            (
                np.array([np.cos(th) * rr * R, np.sin(th) * rr * R, zc + z * Hh * 0.72]),
                R * r.uniform(0.26, 0.46),
            )
        )
    for c, lr in lob:
        m = int(230 * (lr / 1.8) ** 2) + 90
        v = r.normal(size=(m, 3))
        v /= np.linalg.norm(v, axis=1)[:, None]
        p = c + v * lr * r.uniform(0.72, 1.08, (m, 1)) * [1, 1, 0.85]
        nn = v + r.normal(0, 0.42, (m, 3)) + [0, 0, 0.25]
        nn /= np.linalg.norm(nn, axis=1)[:, None]
        a = np.cross(nn, r.normal(size=(m, 3)))
        a /= np.linalg.norm(a, axis=1)[:, None]
        b = np.cross(nn, a)
        z = r.uniform(0.2, 0.4, (m, 1))
        P.append(p)
        Q.append(np.stack([p - a * z, p - b * z * 0.7, p + a * z, p + b * z * 0.7], 1))
    v = np.concatenate(Q).reshape(-1, 3)
    # dark cores
    return mesh("t%d" % k, v, np.arange(len(v)).reshape(-1, 4))


TM = [tree(k) for k in range(12)]
for m in TM:
    m.materials.append(lm)
for j, (x, y, sz, r, k) in enumerate(Z["trees"]):
    o = bpy.data.objects.new("T", TM[int(k)])
    o.location = (x, y, -0.8)
    o.rotation_euler = (0, 0, r)
    sz *= 0.94
    o.scale = (sz, sz, sz * (0.85 + 0.3 * ((j * 37 % 17) / 17)))
    sc.collection.objects.link(o)
# houses
C = np.array(
    [
        (0.30, 0.29, 0.28),
        (0.16, 0.17, 0.19),
        (0.20, 0.12, 0.09),
        (0.42, 0.41, 0.40),
        (0.13, 0.10, 0.085),
        (0.24, 0.26, 0.29),
        (0.33, 0.24, 0.19),
    ]
)
co = []
fs = []
col = []
for x, y, a, l, w, hh_, rh, c in Z["houses"]:
    c0 = C[int(c)] * 0.72 * rng.uniform(0.7, 1.35)
    wc = np.array([0.30, 0.28, 0.25]) * rng.uniform(0.6, 1.1)
    ca, sa = math.cos(a), math.sin(a)
    l /= 2
    w /= 2
    ov = 0.5

    def q(ps, cc):
        n = len(co)
        for p in ps:
            co.append((x + p[0] * ca - p[1] * sa, y + p[0] * sa + p[1] * ca, p[2]))
        fs.append(range(n, n + 4))
        col.extend([(*cc, 1)] * 4)

    B = [(-l, -w), (l, -w), (l, w), (-l, w)]
    for k in range(4):
        p, p2 = B[k], B[(k + 1) % 4]
        q([(*p, -1), (*p2, -1), (*p2, hh_), (*p, hh_)], wc)
    for s_ in (-1, 1):
        q(
            [
                (-l - ov, s_ * (w + ov), hh_ - 0.3),
                (l + ov, s_ * (w + ov), hh_ - 0.3),
                (l + ov, 0, hh_ + rh),
                (-l - ov, 0, hh_ + rh),
            ],
            c0 * (1 if s_ > 0 else 0.95),
        )
    for s_ in (-1, 1):
        q([(s_ * l, -w, hh_), (s_ * l, w, hh_), (s_ * l, 0, hh_ + rh), (s_ * l, 0, hh_ + rh - 0.01)], wc)
m, N, L = mat("house")
at = N.new("ShaderNodeVertexColor")
at.layer_name = "C"
d = N.new("ShaderNodeBsdfDiffuse")
L.new(at.outputs[0], d.inputs[0])
o = N.new("ShaderNodeOutputMaterial")
L.new(d.outputs[0], o.inputs[0])
hm = mesh("houses", np.array(co), np.array([list(q) for q in fs]))
ca = hm.color_attributes.new("C", "FLOAT_COLOR", "CORNER")
ca.data.foreach_set("color", np.array(col, np.float32).ravel())
add("houses", hm, m)
# light: shadows fall to image left, slightly toward the viewer
az = math.radians(195)
el = math.radians(31)
sd = np.array([math.cos(az), math.sin(az)])
su = bpy.data.lights.new("sun", "SUN")
su.energy = 6.4
su.angle = math.radians(0.9)
su.color = (1, 0.87, 0.68) if not mode else (1, 0.95, 0.87)
so = add("sun", su)
from mathutils import Vector

so.rotation_euler = (
    Vector((sd[0] * math.cos(el), sd[1] * math.cos(el), -math.sin(el))).to_track_quat("-Z", "Y").to_euler()
)
w = bpy.data.worlds.new("w")
sc.world = w
w.use_nodes = True
bg = w.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0.30, 0.46, 0.62, 1)
bg.inputs[1].default_value = 0.62
cd = bpy.data.cameras.new("c")
cd.sensor_width = 36
cd.lens = 36 * f / CW
cd.clip_end = 6000
cd.shift_x = 0
# principal point: css (720,488) = frame centre (800,542) with overscan
co_ = add("cam", cd)
co_.location = (0, 0, 500)
co_.rotation_euler = (math.pi / 2 - t, 0, 0)
sc.camera = co_
r = sc.render
r.engine = "CYCLES"
r.resolution_x = CW
r.resolution_y = CH
r.resolution_percentage = int(scale * 100)
if crop:
    r.use_border = True
    r.use_crop_to_border = True
    r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = crop
c = sc.cycles
c.samples = spp
c.use_adaptive_sampling = False
c.use_denoising = True
c.denoiser = "OPENIMAGEDENOISE"
c.max_bounces = 4
c.diffuse_bounces = 2
c.glossy_bounces = 2
c.transmission_bounces = 2
c.transparent_max_bounces = 2
c.device = "CPU"
c.caustics_reflective = False
vl = sc.view_layers[0]
vl.use_pass_diffuse_color = True
vl.use_pass_z = False
r.use_persistent_data = False
r.image_settings.media_type = "MULTI_LAYER_IMAGE" if hasattr(r.image_settings, "media_type") else None
r.image_settings.file_format = "OPEN_EXR_MULTILAYER"
r.image_settings.color_depth = "16"
r.filepath = os.path.abspath(out)
print("setup", time.time() - T0, flush=True)
bpy.ops.render.render(write_still=True)
print("done", time.time() - T0)
