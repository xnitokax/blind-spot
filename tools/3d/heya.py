# ホテルの部屋の写真を作る（三部・安藤の二幕「ホテルの写真」。常務が、ベッドの上から撮った一枚）
#   使い方：bpy の入った python で  python -I tools/3d/heya.py <ara3d-data の assets> <mpfb2 の src/mpfb/data> <書き出し先.png> [幅] [細かさ]
#     python3 -m venv v && v/bin/pip install bpy numpy pillow（bpy 5.3.1 で確かめた）
#   常務のズボン・上着・くつは MakeHuman のデータ（CC0。ara3d-data 1.4.0・mpfb2）。部屋・ベッド・グラスは、ここで形から作る
#   このあと tools/3d/heya_print.py で、写真らしくして docs/img/heya.webp にする
import bpy, bmesh, gzip, json, math, random, struct, sys
import numpy as np
from mathutils import Matrix, Vector, noise

A, MP, OUT = sys.argv[1:4]
WIDTH, SAMPLES = int(sys.argv[4]) if len(sys.argv) > 4 else 1176, int(sys.argv[5]) if len(sys.argv) > 5 else 96
random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


def mat(name, color, rough=0.6, metal=0.0, emit=0.0, glass=0.0, sheen=0.0, bump=0.0, scale=60):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if glass:
        b.inputs["Transmission Weight"].default_value = glass
        b.inputs["IOR"].default_value = 1.45
    if sheen:
        b.inputs["Sheen Weight"].default_value = sheen
    if emit:
        b.inputs["Emission Color"].default_value = (*color, 1)
        b.inputs["Emission Strength"].default_value = emit
    if bump:  # 布や壁の、細かいざらつき
        n, t = m.node_tree.nodes, m.node_tree.links
        x, p = n.new("ShaderNodeTexNoise"), n.new("ShaderNodeBump")
        x.inputs["Scale"].default_value, x.inputs["Detail"].default_value = scale, 6
        p.inputs["Strength"].default_value = bump
        t.new(x.outputs[0], p.inputs["Height"])
        t.new(p.outputs[0], b.inputs["Normal"])
    return m


def mesh(name, vs, fs, m, smooth=True, loc=(0, 0, 0)):
    d = bpy.data.meshes.new(name)
    d.from_pydata([tuple(map(float, v)) for v in vs], [], [tuple(map(int, f)) for f in fs])
    d.update()
    o = bpy.data.objects.new(name, d)
    sc.collection.objects.link(o)
    o.location = loc
    d.materials.append(m)
    if smooth:
        d.polygons.foreach_set("use_smooth", [True] * len(d.polygons))
    return o


def box(name, a, b, m, bevel=0.0):
    x0, y0, z0 = a
    x1, y1, z1 = b
    o = mesh(name, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)],
             [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m, False)
    if bevel:
        k = o.modifiers.new("b", "BEVEL")
        k.width, k.segments = bevel, 4
    return o


def lathe(name, prof, m, loc, n=64):  # 輪郭を回して、グラスやびんを作る
    vs, fs = [], []
    for r, z in prof:
        for k in range(n):
            g = 2 * math.pi * k / n
            vs.append((r * math.cos(g), r * math.sin(g), z))
    for j in range(len(prof) - 1):
        for k in range(n):
            a, b = j * n + k, j * n + (k + 1) % n
            fs.append((a, b, b + n, a + n))
    return mesh(name, vs, fs, m, True, loc)


def grid(name, x0, x1, y0, y1, nx, ny, fn, m):
    vs = [fn(x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny) for j in range(ny + 1) for i in range(nx + 1)]
    fs = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
    return mesh(name, vs, fs, m)


# ---------------- 材料 ----------------
SHEET = mat("sheet", (0.80, 0.78, 0.74), 0.85, sheen=0.3, bump=0.05, scale=300)
COVER = mat("cover", (0.33, 0.085, 0.05), 0.8, sheen=0.5, bump=0.12, scale=220)
WALL = mat("wall", (0.36, 0.25, 0.20), 0.9, bump=0.08, scale=90)
WOOD = mat("wood", (0.12, 0.055, 0.03), 0.35)
FLOOR = mat("floor", (0.10, 0.05, 0.045), 0.95, bump=0.3, scale=200)
CURT = mat("curtain", (0.22, 0.10, 0.07), 0.9, sheen=0.4)
LACE = mat("lace", (0.9, 0.86, 0.8), 0.9)
SUIT = mat("suit", (0.007, 0.009, 0.017), 0.85, sheen=0.02, bump=0.06, scale=400)
SHIRT = mat("shirt", (0.72, 0.74, 0.78), 0.8)
TIE = mat("tie", (0.35, 0.05, 0.04), 0.5, sheen=0.3)
SHOE = mat("shoe", (0.050, 0.020, 0.012), 0.13)
LACES = mat("laces", (0.05, 0.035, 0.03), 0.7)
SOLE = mat("sole", (0.05, 0.035, 0.025), 0.6)
GLASS = mat("glass", (1, 1, 1), 0.02, glass=1)
BRANDY = mat("brandy", (0.55, 0.17, 0.03), 0.05, glass=0.85)
BOTTLE = mat("bottle", (0.35, 0.13, 0.04), 0.06, glass=0.8)
LABEL = mat("label", (0.75, 0.66, 0.5), 0.7)
LIP = mat("lip", (0.55, 0.02, 0.03), 0.5)
METAL = mat("metal", (0.6, 0.5, 0.35), 0.3, 1.0)

# ---------------- 部屋 ----------------
Z = 0.56  # マットレスの上
box("floor", (-3, -0.4, -0.05), (2.6, 4.2, 0), FLOOR)
WY = 3.75
# 正面の壁（左に、窓）
wx0, wx1, wz0, wz1 = -1.95, -0.55, 0.75, 2.15
for a, b in (((-3, WY, 0), (wx0, WY + 0.1, 2.7)), ((wx1, WY, 0), (2.6, WY + 0.1, 2.7)), ((wx0, WY, 0), (wx1, WY + 0.1, wz0)), ((wx0, WY, wz1), (wx1, WY + 0.1, 2.7))):
    box("wall", a, b, WALL)
box("sill", (wx0 - 0.04, WY - 0.06, wz0 - 0.04), (wx1 + 0.04, WY + 0.02, wz0), WOOD, 0.006)
box("wallL", (-3.05, -0.4, 0), (-3, 4.2, 2.7), WALL)
box("wallR", (2.6, -0.4, 0), (2.65, 4.2, 2.7), WALL)
box("ceil", (-3, -0.4, 2.7), (2.6, 4.2, 2.75), mat("ceil", (0.5, 0.44, 0.4), 0.95))
box("dado", (-3, WY - 0.015, 0), (2.6, WY, 0.12), WOOD)
# 窓の外：朝の空と、ビルと、消えたネオン
sky = mat("sky", (1, 1, 1), emit=1)
nt = sky.node_tree
g, r, c = nt.nodes.new("ShaderNodeTexCoord"), nt.nodes.new("ShaderNodeValToRGB"), nt.nodes.new("ShaderNodeSeparateXYZ")
nt.links.new(g.outputs["Generated"], c.inputs[0])
nt.links.new(c.outputs["Z"], r.inputs[0])
r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = (1.0, 0.55, 0.30, 1), (0.55, 0.66, 0.85, 1)
r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = 0.15, 0.7
nt.links.new(r.outputs[0], nt.nodes["Principled BSDF"].inputs["Emission Color"])
nt.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 0.62
mesh("sky", [(-9, 9, -2), (5, 9, -2), (5, 9, 7), (-9, 9, 7)], [(0, 1, 2, 3)], sky, False)
BLD = mat("bld", (0.10, 0.085, 0.09), 0.9)
for x, w, h in ((-4.6, 0.9, 2.1), (-3.6, 0.8, 2.6), (-2.7, 0.7, 1.7), (-1.9, 0.9, 2.25), (-0.9, 0.9, 1.5), (0.1, 1.2, 2.0)):
    box("bld", (x, 8, -2), (x + w, 8.5, h), BLD)
NEON = mat("neon", (0.5, 0.06, 0.05), 0.5, emit=0.25)
box("neon", (-3.46, 7.9, 1.0), (-3.10, 7.98, 2.42), NEON)
for i, ch in enumerate("HOTEL"):  # ネオンの看板（朝なので、消えかけ）
    t = bpy.data.curves.new("t", "FONT")
    t.body, t.size, t.align_x, t.extrude = ch, 0.30, "CENTER", 0.005
    t.materials.append(mat("neonji", (1.0, 0.75, 0.6), 0.5, emit=0.9))
    o = bpy.data.objects.new("t", t)
    o.location, o.rotation_euler = (-3.28, 7.88, 2.14 - i * 0.265), (math.radians(90), 0, 0)
    sc.collection.objects.link(o)


def curtain(x0, x1, amp, m, y):
    def fn(x, z):
        u = (x - x0) / (x1 - x0)
        return (x, y + amp * math.sin(u * 2 * math.pi * (x1 - x0) / 0.11 + 0.7 * math.sin(z * 2)) * (0.75 + 0.25 * math.sin(z * 3 + x * 7)), z)
    grid("curtain", x0, x1, 0.06, 2.42, 120, 24, fn, m)


curtain(-2.45, -1.72, 0.035, CURT, WY - 0.12)
curtain(-0.78, -0.22, 0.035, CURT, WY - 0.12)
box("rail", (-2.5, WY - 0.16, 2.42), (-0.16, WY - 0.08, 2.47), WOOD, 0.008)

# ---------------- ベッド ----------------
BX0, BX1, BY1 = -0.98, 0.98, 2.08
box("base", (BX0 + 0.03, -0.1, 0.1), (BX1 - 0.03, BY1 - 0.03, 0.34), WOOD, 0.02)


def wr(x, y, s, a, k=0):
    return a * noise.noise(Vector((x * s, y * s, k)))


HIS = 0.47  # 常務が寝ている側


def bed(x, y):  # 白いシーツ。ふちは丸く落ちる
    ex = max(0, abs(x) - (BX1 - 0.06))
    ey = max(0, y - (BY1 - 0.06))
    d = math.hypot(ex, ey)
    z = Z - (0 if d < 1e-6 else min(0.3, 0.06 - math.sqrt(max(0, 0.0036 - min(d, 0.06) ** 2)) + max(0, d - 0.06) * 8))
    px, py = (math.copysign(min(abs(x), BX1), x), min(y, BY1))
    z += wr(x, y, 3.2, 0.012) + wr(x * 2.4 + y, y * 0.8, 5, 0.010, 3) + 0.006 * math.sin(14 * x + 5 * y + 3 * noise.noise(Vector((x * 2, y * 2, 9))))
    z -= 0.045 * math.exp(-((x - HIS) / 0.27) ** 2) * (1 if y < 1.2 else math.exp(-((y - 1.2) / 0.3) ** 2))  # 重みで沈む
    z -= 0.030 * math.exp(-((x + 0.46) / 0.22) ** 2 - ((y - 1.0) / 0.42) ** 2)  # となりの、寝たあと（に見える）
    return (px, py, z)


grid("sheet", -1.34, 1.34, -0.1, 2.4, 240, 220, bed, SHEET)


def cover(x, y):  # えんじのカバー。常務の側は敷いたまま、となりは、はいで斜めに折ってある
    p = bed(x, y)
    lift = 0.02 + 0.016 * noise.noise(Vector((x * 4, y * 4, 5))) + 0.008 * math.sin(20 * y + 6 * x)
    return (p[0] * 1.012, p[1] * 1.006, p[2] + lift)


def edge(x):  # カバーの上のふち（y）。左ほど、足もとへはいである
    return 0.62 + 0.80 / (1 + math.exp((x - 0.07) / 0.06)) + 0.03 * math.sin(7 * x)


def cov(u, v):
    x = u
    y = edge(x) + (2.42 - edge(x)) * v
    return cover(x, y)


grid("cover", -1.36, 1.36, 0, 1, 260, 160, cov, COVER)


def roll(u, v):  # 折り返し：白い裏が見える、ふくらんだふち
    x = -1.0 + 2.0 * u
    y = edge(x)
    a = -0.5 + 1.25 * math.pi * v
    fat = 0.045 + 0.03 / (1 + math.exp((x + 0.1) / 0.12)) + 0.012 * noise.noise(Vector((x * 6, v * 3, 2)))
    b = bed(x, y)
    return (x * 1.01, y + 0.10 * (1 if x < 0 else 0.5) - fat * 1.7 * math.sin(a), b[2] + 0.02 + fat * (1 - math.cos(a)) * 0.9 + 0.008 * noise.noise(Vector((x * 13, v * 5, 1))))


grid("roll", 0, 1, 0, 1, 220, 40, roll, SHEET)


def pillow(cx, cy, w, d, h, dent, rz, tilt, k):
    vs, fs, n = [], [], 90
    for s in (1, -1):
        for j in range(n + 1):
            for i in range(n + 1):
                u, v = -1 + 2 * i / n, -1 + 2 * j / n
                e = (max(0, 1 - abs(u) ** 3.2) * max(0, 1 - abs(v) ** 3.2)) ** 0.42
                z = s * h * e
                pin = 1 - 0.07 * (abs(u) ** 2) * (1 - v * v) - 0.0
                if s > 0:
                    z -= dent * math.exp(-((u - 0.25) / 0.34) ** 2 - ((v + 0.02) / 0.42) ** 2)
                    a = math.atan2(v, u)
                    q = math.hypot(u, v)
                    z += 0.010 * math.sin(a * 11 + 3 * noise.noise(Vector((u * 2, v * 2, k)))) * max(0, q - 0.35) * e
                    z += 0.014 * noise.noise(Vector((u * 3, v * 3, k + 4))) * e
                vs.append((u * w * (1 - 0.06 * (1 - u * u) * 0), v * d * pin, z))
        o = 0 if s > 0 else (n + 1) ** 2
        for j in range(n):
            for i in range(n):
                q = (o + j * (n + 1) + i, o + j * (n + 1) + i + 1, o + (j + 1) * (n + 1) + i + 1, o + (j + 1) * (n + 1) + i)
                fs.append(q if s > 0 else q[::-1])
    o = mesh("pillow", vs, fs, SHEET)
    o.location, o.rotation_euler = (cx, cy, Z + h * 0.8), (tilt, 0, rz)
    return o


pillow(-0.36, 0.98, 0.33, 0.215, 0.125, 0.105, 0.16, 0.10, 1)


# ---------------- 常務 ----------------
def pack(p):
    b = gzip.decompress(open(p, "rb").read())
    k = struct.unpack("<I", b[4:8])[0]
    h = json.loads(b[8:8 + k])
    ty = {"Uint32Array": "<u4", "Float32Array": "<f4", "Uint8Array": "u1", "Uint16Array": "<u2", "Int16Array": "<i2"}
    base = (8 + k + 3) & ~3
    return h["meta"], {a["name"]: np.frombuffer(b, ty[a["type"]], a["length"], base + a["offset"]) for a in h["arrays"]}


V = pack(f"{A}/base.pack")[1]["positions"].reshape(-1, 3).astype(float).copy()
for t, w in {"macrodetails/asian-male-old": 1, "macrodetails/universal-male-old-averagemuscle-averageweight": 0.6, "macrodetails/universal-male-old-averagemuscle-maxweight": 0.4}.items():
    for ln in gzip.open(f"{MP}/targets/{t}.target.gz", "rt"):
        c_ = ln.split()
        if len(c_) == 4 and c_[0] != "#":
            V[int(c_[0])] += np.array(c_[1:], float) * w


def cloth(n):  # 服の点（体に合わせた場所。m）・面・島
    m, a = pack(f"{A}/proxies/{n}.pack")
    s = [1 if q is None else abs(V[q[0]][x] - V[q[1]][x]) / q[2] for x, q in enumerate(m["scale"])]
    p = ((V[a["refs"].reshape(-1, 3)] * a["weights"].reshape(-1, 3)[..., None]).sum(1) + a["offsets"].reshape(-1, 3) * s) * 0.1
    fs, o, par = [], 0, list(range(len(p)))

    def top(x):
        while par[x] != x:
            par[x] = par[par[x]]
            x = par[x]
        return x
    for q in map(int, a["faceSizes"]):
        f = [int(x) for x in a["faceVerts"][o:o + q]]
        fs.append(f)
        for x in f[1:]:
            par[top(x)] = top(f[0])
        o += q
    return p, fs, np.array([top(i) for i in range(len(p))])


def part(name, p, fs, keep, m, sub=1):
    used = sorted({v for f in fs if all(keep[v] for v in f) for v in f})
    ix = {v: i for i, v in enumerate(used)}
    o = mesh(name, p[used], [[ix[v] for v in f] for f in fs if all(keep[v] for v in f)], m)
    b = bmesh.new()
    b.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    b.to_mesh(o.data)
    b.free()
    if sub:
        k = o.modifiers.new("s", "SUBSURF")
        k.levels = k.render_levels = sub
    return o


P, F, I = cloth("outfit_toigo_male_double-breasted_suit")
S, SF, SI = cloth("shoes_shoes03")
size = {k: (I == k).sum() for k in set(I)}
trousers = max((k for k in size if P[I == k][:, 1].min() < -0.6), key=size.get)
foot = S[:, 1].min()
hang = P.copy()


FEET = 1.52


def lie(p):  # あおむけ：頭は手前、足は奥。足先は、力がぬけて外へ開く
    q = p.copy()
    for s in (1, -1):
        k = np.sign(p[:, 0]) == s
        t = np.clip((0.55 - (p[:, 1] - foot)) / 0.45, 0, 1) * (0.42 if s > 0 else 0.30) * s
        ax, az = 0.205 * s, 0.0
        x, z = p[k, 0] - ax, p[k, 2] - az
        q[k, 0], q[k, 2] = ax + x * np.cos(t[k]) + z * np.sin(t[k]), az - x * np.sin(t[k]) + z * np.cos(t[k])
    h = q[:, 1] - foot
    return np.stack([-q[:, 0] * 0.86 + HIS, FEET - h, q[:, 2]], 1)


L, LS = lie(P), lie(S)
k_ = I == trousers
back = min(L[k_ & (L[:, 1] > 0.8)][:, 2].min(), LS[:, 2].min())
L[:, 2] += Z + 0.005 - back
LS[:, 2] += Z + 0.005 - back
part("trousers", L, F, k_, SUIT)
# くつ：本体・ひも・足首（くつ下）
for k in set(SI):
    q = SI == k
    n, lo, hi = q.sum(), S[q].min(0), S[q].max(0)
    part("shoe", LS, SF, q, SHOE if n > 300 else LACES if n < 100 else SUIT, 2)

# 上着とネクタイ：壁のフックに、ハンガーでかけてある（うでは、まっすぐ下ろす）
sh = 0.165
for s in (1, -1):
    k = hang[:, 0] * s > sh
    px, py = sh * s, 0.50
    a = math.radians(33) * s * np.clip((hang[k, 0] * s - sh) / 0.05, 0, 1)
    x, y = hang[k, 0] - px, hang[k, 1] - py
    hang[k, 0], hang[k, 1] = px + x * np.cos(a) + y * np.sin(a), py - x * np.sin(a) + y * np.cos(a)
HX, HZ = 1.02, 1.78
H = np.stack([HX + hang[:, 0] * 0.95, WY - 0.05 - (hang[:, 2] + 0.12) * 0.55, HZ + hang[:, 1] - 0.56], 1)
for k in size:
    if k == trousers:
        continue
    q = I == k
    lo, hi = P[q].min(0), P[q].max(0)
    tie = size[k] == 480
    part("jacket", H, F, q, TIE if tie else SHIRT if 100 < size[k] < 200 or size[k] == 530 else SUIT, 1)
lathe("hook", [(0.006, 0), (0.006, 0.07), (0.016, 0.075), (0.0, 0.08)], METAL, (HX, WY - 0.08, HZ + 0.07))

# ---------------- テーブル：グラスが二つと、ブランデー ----------------
TX, TY, TZ = -0.42, 2.58, 0.66
lathe("table", [(0, TZ - 0.03), (0.34, TZ - 0.03), (0.35, TZ - 0.015), (0.34, TZ), (0, TZ)], WOOD, (TX, TY, 0))
lathe("leg", [(0.03, 0.02), (0.03, TZ - 0.03)], METAL, (TX, TY, 0))
lathe("foot", [(0, 0.0), (0.2, 0.0), (0.2, 0.02), (0.03, 0.03)], METAL, (TX, TY, 0))


def snifter(x, y, fill, lip=False):
    out = [(0.0, 0.0), (0.036, 0.0), (0.037, 0.003), (0.008, 0.009), (0.006, 0.02), (0.006, 0.045), (0.02, 0.055), (0.040, 0.075), (0.047, 0.10), (0.043, 0.125), (0.034, 0.15), (0.0325, 0.15), (0.0415, 0.125), (0.0455, 0.10), (0.0385, 0.077), (0.018, 0.058), (0, 0.055)]
    lathe("glass", [(r * 1.45, z * 1.45) for r, z in out], GLASS, (x, y, TZ))
    if fill:
        lathe("brandy", [(0, 0.0575 * 1.45), (0.017 * 1.45, 0.0595 * 1.45), (0.037 * 1.45, 0.078 * 1.45), (0.0395 * 1.45, fill * 1.45), (0, fill * 1.45)], BRANDY, (x, y, TZ))
    if lip:  # 口紅のあと（こちらを向いた、ふちのところ）
        vs, fs = [], []
        for j in range(7):
            for i in range(15):
                g = -math.pi / 2 + (i / 14 - 0.5) * 0.95
                z = 0.150 - 0.019 * j / 6 * (1 - 0.55 * ((i / 14 - 0.5) * 2) ** 2)
                r = (0.0345 + (0.150 - z) * 0.35) * 1.45 + 0.0006
                vs.append((r * math.cos(g), r * math.sin(g), z * 1.45))
        for j in range(6):
            for i in range(14):
                a = j * 15 + i
                fs.append((a, a + 1, a + 16, a + 15))
        mesh("lip", vs, fs, LIP, True, (x, y, TZ))


snifter(TX - 0.16, TY - 0.14, 0.082, True)
snifter(TX + 0.03, TY - 0.17, 0)
lathe("bottle", [(0, 0), (0.05, 0), (0.054, 0.01), (0.056, 0.10), (0.05, 0.15), (0.02, 0.19), (0.016, 0.20), (0.016, 0.26), (0.019, 0.262), (0.019, 0.272), (0.013, 0.272), (0.013, 0.2), (0.045, 0.145), (0.051, 0.1), (0.049, 0.012), (0, 0.012)], BOTTLE, (TX + 0.17, TY + 0.02, TZ))
lathe("liquid", [(0, 0.013), (0.048, 0.013), (0.0495, 0.035), (0, 0.035)], BRANDY, (TX + 0.17, TY + 0.02, TZ))
lab = lathe("label", [(0.0572, 0.04), (0.0578, 0.105)], LABEL, (TX + 0.17, TY + 0.02, TZ))
lathe("cork", [(0, 0), (0.014, 0), (0.016, 0.02), (0.02, 0.022), (0.02, 0.045), (0, 0.045)], WOOD, (TX + 0.1, TY - 0.2, TZ))

# 壁の絵
box("frame", (0.06, WY - 0.03, 1.42), (0.56, WY, 1.80), WOOD, 0.006)
box("art", (0.10, WY - 0.034, 1.46), (0.52, WY - 0.029, 1.76), mat("art", (0.45, 0.30, 0.18), 0.8, bump=0.4, scale=8))
# 枕もとの明かり（写らない所にある。つけっぱなし）


def light(kind, loc, power, color, size=0.5, rot=(0, 0, 0)):
    d = bpy.data.lights.new("l", kind)
    d.energy, d.color = power, color
    if kind == "AREA":
        d.size = size
    else:
        d.shadow_soft_size = size
    o = bpy.data.objects.new("l", d)
    o.location, o.rotation_euler = loc, rot
    sc.collection.objects.link(o)
    return o


light("POINT", (1.45, 0.15, 1.25), 34, (1.0, 0.56, 0.26), 0.12)
light("AREA", ((wx0 + wx1) / 2, WY - 0.02, 1.5), 60, (1.0, 0.78, 0.62), 1.2, (math.radians(-90), 0, 0))
light("SPOT", (1.0, WY - 0.75, 2.6), 26, (1.0, 0.7, 0.42), 0.1)
light("AREA", (0.2, 0.2, 2.5), 7, (1.0, 0.82, 0.7), 2.2)
w = bpy.data.worlds.new("w")
sc.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.05, 0.045, 0.05, 1)

# ---------------- カメラ：枕もとで、スマホを持ち上げて撮っている ----------------
cam = bpy.data.cameras.new("c")
cam.sensor_fit = "VERTICAL"
cam.lens, cam.sensor_height = 24, 36
cam.dof.use_dof = False
co = bpy.data.objects.new("c", cam)
sc.collection.objects.link(co)
co.location = (0.33, 0.24, 1.36)
co.rotation_euler = (Vector((0.03, 1.95, 0.74)) - co.location).to_track_quat("-Z", "Y").to_euler()
co.rotation_euler.rotate_axis("Z", math.radians(-3.2))  # 片手で撮ったので、少し傾いている
sc.camera = co
sc.render.engine = "CYCLES"
sc.cycles.samples = SAMPLES
sc.cycles.use_denoising = True
sc.cycles.max_bounces = 7
sc.cycles.caustics_refractive = sc.cycles.caustics_reflective = False
sc.render.resolution_x, sc.render.resolution_y = WIDTH, round(WIDTH * 4 / 3)
sc.view_settings.view_transform = "AgX"
sc.view_settings.exposure = 0.35
sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
# さわる所（画面の中の場所）を、0〜1 で書き出す
from bpy_extras.object_utils import world_to_camera_view as wv


def spot(pts):
    q = [wv(sc, co, Vector(p)) for p in pts]
    return [round(min(a.x for a in q), 3), round(1 - max(a.y for a in q), 3), round(max(a.x for a in q), 3), round(1 - min(a.y for a in q), 3)]


print("SPOT", json.dumps({
    "kutsu": spot(LS), "lip": spot([(TX - 0.16 + a, TY - 0.14, TZ + b) for a in (-0.06, 0.06) for b in (0, 0.19)]), "kara": spot([(TX + 0.03 + a, TY - 0.17, TZ + b) for a in (-0.06, 0.06) for b in (0, 0.19)]),
    "bin": spot([(TX + 0.17 + a, TY, TZ + b) for a in (-0.056, 0.056) for b in (0, 0.27)]), "uwagi": spot(H[I != trousers]), "mado": spot([(wx0, WY, wz0), (wx1, WY, wz1)]),
    "makura": spot([(-0.36 + a, 0.98 + b, Z + c) for a in (-0.1, 0.33) for b in (-0.2, 0.2) for c in (0, 0.14)]),
}))
