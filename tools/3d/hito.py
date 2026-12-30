# 写しの、最後の姿（人の形）を作る。体・服・髪は MakeHuman のデータ（CC0：クレジットなしで、ゲームにも商用にも使える）
#   使い方：python3 -I tools/3d/hito.py <だれ> <ara3d-data の assets> <mpfb2 の src/mpfb/data> <白い人形 docs/3d/mannequin.glb> <書き出し先.glb>
#     だれ：ando・mochizuki・yamaguchi・shiori（下の PEOPLE）・hitobito（1億2千万人の群れ。hitobito.py から使う）
#     ara3d-data：npm の ara3d-data 1.4.0（CC0-1.0）。服・髪・目と、素の体のデータだけを読む（プログラムは使わない）
#     mpfb2：https://github.com/makehumancommunity/mpfb2 の data（CC0）。体つき・顔立ちの調整と、Mixamo の骨の場所・皮ふの動き方
#   骨の向きを白い人形とそろえるので、docs/3d/motion/ の動きが、そのまま使える
#   このあと node pack.mjs で軽くして docs/3d/<だれ>.glb にする
import gzip, json, struct, sys
import numpy as np

WHO, A, MP, MANN, OUT = sys.argv[1:6]
FACE = json.loads(sys.argv[6]) if len(sys.argv) > 6 else {}  # 試すとき用：形と部品（parts）の差しかえ
SWAP = FACE.pop("parts", {})
M_ = "macrodetails/"


def body(sex, race, old, build):  # 性別・若さ・体つき
    y = 1 - old
    d = {f"{M_}asian-{sex}-young": race * y, f"{M_}asian-{sex}-old": race * old}
    for k, w in build.items():
        d[f"{M_}universal-{sex}-young-{k}"], d[f"{M_}universal-{sex}-old-{k}"] = w * y, w * old
    return d


PEOPLE = {
    # ---- 安藤 樹里（30代後半。目は切れ長、あごは細め、背すじがのびている） ----
    "ando": ({
        "macrodetails/asian-female-young": 0.86, "macrodetails/asian-female-old": 0.14,
        "macrodetails/universal-female-young-averagemuscle-averageweight": 0.36, "macrodetails/universal-female-young-averagemuscle-minweight": 0.5,
        "macrodetails/universal-female-old-averagemuscle-averageweight": 0.14,
        "macrodetails/proportions/female-young-averagemuscle-averageweight-idealproportions": 0.55,
        "macrodetails/height/female-young-averagemuscle-averageweight-maxheight": 0.12,
        # 顔：左右ある所は l- だけ書く
        "eyes/l-eye-corner2-up": 0.35, "eyes/l-eye-height2-incr": 0.25, "eyes/l-eye-bag-decr": 0.7, "eyes/l-eye-scale-incr": 0.22, "eyebrows/eyebrows-trans-up": 0.35, "expression/units/asian/eyebrows-left-inner-up": 0.6,
        "nose/nose-scale-horiz-decr": 0.4, "nose/nose-point-width-decr": 0.45, "nose/nose-nostrils-width-decr": 0.4, "nose/nose-hump-decr": 0.4, "nose/nose-scale-vert-decr": 0.15,
        "mouth/mouth-scale-horiz-decr": 0.18, "mouth/mouth-lowerlip-height-incr": 0.3, "mouth/mouth-upperlip-height-incr": 0.2, "mouth/mouth-angles-up": 0.15,
        "chin/chin-width-decr": 0.45, "chin/chin-bones-decr": 0.4, "chin/chin-height-decr": 0.15, "cheek/l-cheek-volume-decr": 0.3, "cheek/l-cheek-bones-incr": 0.2,
        "head/head-oval": 0.45, "head/head-fat-decr": 0.25, "neck/neck-scale-horiz-decr": 0.25, "neck/neck-scale-vert-incr": 0.2, "torso/torso-scale-horiz-decr": 0.2,
    }, {"suit": "outfit_toigo_female_suit", "hair": "hair_toigo_curled_under_bob", "brow": "eyebrows_eyebrow003", "lash": "eyelashes_eyelashes01"}),
    # ---- 望月 透（写しだけ、やけに男前。本人は寝ぐせにめがね、のはず） ----
    "mochizuki": ({
        **body("male", 1, 0, {"averagemuscle-averageweight": 0.35, "maxmuscle-averageweight": 0.1, "averagemuscle-minweight": 0.55}),
        M_ + "proportions/male-young-averagemuscle-averageweight-idealproportions": 0.9, "torso/measure-shoulder-dist-decr": 0.6, "torso/measure-hips-circ-decr": 0.5, "torso/measure-waist-circ-decr": 0.25,
        "head/head-scale-horiz-decr": 0.15, "head/head-scale-vert-decr": 0.12, "neck/neck-scale-vert-incr": 0.15,
        "eyes/l-eye-scale-incr": 0.35, "eyes/l-eye-corner2-up": 0.2, "eyes/l-eye-height2-incr": 0.2, "eyes/l-eye-bag-decr": 0.9, "eyebrows/eyebrows-trans-down": 0.3, "eyebrows/eyebrows-angle-up": 0.2,
        "nose/nose-scale-horiz-decr": 0.5, "nose/nose-point-width-decr": 0.5, "nose/nose-nostrils-width-decr": 0.5, "nose/nose-greek-incr": 0.35, "nose/nose-scale-depth-incr": 0.2, "nose/nose-scale-vert-incr": 0.1,
        "mouth/mouth-angles-up": 0.25, "expression/units/asian/mouth-corner-puller": 0.2, "chin/chin-width-decr": 0.35, "chin/chin-prominent-incr": 0.2, "chin/chin-triangle": 0.2, "cheek/l-cheek-volume-decr": 0.4, "cheek/l-cheek-bones-incr": 0.25,
        "head/head-oval": 0.6, "head/head-fat-decr": 0.4,
    }, {"suit": "outfit_male_casualsuit01", "hair": "hair_culturalibre_hair_05", "brow": "eyebrows_eyebrow004", "lash": "eyelashes_eyelashes03"}),
    # ---- 山口 史郎（58歳。日に焼けて、がっしり。作業着に、首から社員証） ----
    "yamaguchi": ({
        **body("male", 1, 0.62, {"averagemuscle-averageweight": 0.8, "averagemuscle-maxweight": 0.2}),
        "eyes/l-eye-corner2-down": 0.4, "eyes/l-eye-bag-incr": 0.5, "eyes/l-eye-scale-decr": 0.15, "eyebrows/eyebrows-trans-down": 0.1,
        "expression/units/asian/eyebrows-left-inner-up": 0.6, "expression/units/asian/mouth-corner-puller": 0.18, "nose/nose-scale-horiz-incr": 0.1, "mouth/mouth-laugh-lines-in": 0.5, "chin/chin-width-incr": 0.2, "head/head-square": 0.3, "head/head-age-incr": 0.35,
        "neck/neck-scale-horiz-incr": 0.2,
    }, {"suit": "outfit_male_casualsuit05", "hair": "hair_short04", "brow": "eyebrows_eyebrow001", "lash": "eyelashes_eyelashes03", "himo": "社員証のひも"}),
    # ---- 真壁 しおり（24歳。まっすぐな長い黒髪。docs/img/shiori.jpg に寄せる） ----
    "shiori": ({
        **body("female", 1, 0, {"averagemuscle-averageweight": 0.3, "averagemuscle-minweight": 0.7}),
        M_ + "proportions/female-young-averagemuscle-averageweight-idealproportions": 0.45, "breast/female-young-averagemuscle-averageweight-mincup-averagefirmness": 0.8,
        "eyes/l-eye-corner2-down": 0.15, "eyes/l-eye-height2-incr": 0.35, "eyes/l-eye-bag-decr": 0.5, "eyes/l-eye-scale-incr": 0.3, "eyebrows/eyebrows-trans-up": 0.25, "expression/units/asian/eyebrows-left-inner-up": 0.5,
        "nose/nose-scale-horiz-decr": 0.5, "nose/nose-point-width-decr": 0.5, "nose/nose-nostrils-width-decr": 0.45, "nose/nose-hump-decr": 0.4, "nose/nose-scale-vert-decr": 0.2,
        "mouth/mouth-scale-horiz-decr": 0.25, "chin/chin-width-decr": 0.5, "chin/chin-bones-decr": 0.5, "chin/chin-height-decr": 0.2, "cheek/l-cheek-volume-decr": 0.2,
        "head/head-oval": 0.4, "head/head-fat-decr": 0.15, "neck/neck-scale-horiz-decr": 0.3, "torso/torso-scale-horiz-decr": 0.25,
    }, {"suit": "outfit_toigo_female_double-breasted_suit", "hair": "hair_long01", "bang": "hair_toigo_blunt_bob_with_bangs", "brow": "eyebrows_eyebrow001", "lash": "eyelashes_eyelashes01"}),
    "hitobito": ({}, {}),  # 群れの一人（形と部品は hitobito.py が渡す）
}
SHAPE, parts = PEOPLE[WHO]
SHAPE = {**SHAPE, **FACE}
parts = {**parts, "eyes": "eyes_high-poly", **SWAP}
PARTS = [(k, parts[k]) for k in ("suit", "hair", "hat", "bang", "eyes", "brow", "lash") if parts.get(k)]  # くつは画面に写らないので、なし


def pack(p):
    b = gzip.decompress(open(p, "rb").read())
    k = struct.unpack("<I", b[4:8])[0]
    h = json.loads(b[8:8 + k])
    ty = {"Uint32Array": "<u4", "Float32Array": "<f4", "Uint8Array": "u1", "Uint16Array": "<u2", "Int16Array": "<i2"}
    base = (8 + k + 3) & ~3
    return h["meta"], {a["name"]: np.frombuffer(b, ty[a["type"]], a["length"], base + a["offset"]) for a in h["arrays"]}


meta, base = pack(f"{A}/base.pack")
V = base["positions"].reshape(-1, 3).astype(np.float64).copy()


def shape(names):  # 形の調整を足し合わせた、点ごとの動き
    D = np.zeros_like(V)
    for k, w in names.items():
        for name in [k, k.replace("/l-", "/r-").replace("-left-", "-right-")] if "/l-" in k or "-left-" in k else [k]:
            for ln in gzip.open(f"{MP}/targets/{name}.target.gz", "rt"):
                c = ln.split()
                if len(c) == 4 and c[0] != "#":
                    D[int(c[0])] += np.array(c[1:], float) * w
    return D


V += shape(SHAPE)
# 表情：動かす量だけを、点ごとに持たせる（slice.src.js で、時間に合わせて足す）
U = "expression/units/asian/"
MOVE = {
    "_BLINK": shape({U + "eye-left-closure": 1}),
    "_TALK": shape({U + "mouth-open": 0.42, U + "mouth-eversion": 0.15}),
    "_SAD": shape({U + "eyebrows-left-inner-up": 1, U + "eye-left-slit": 0.35, U + "mouth-depression": 0.55, U + "mouth-compression": 0.25}),
    "_SLY": shape({U + "mouth-corner-puller": 0.35, U + "eye-left-slit": 0.3, U + "eyebrows-left-extern-up": 0.12}),
}

# ---- 骨：場所は体から、向きは白い人形から ----
rig = json.load(open(f"{MP}/rigs/standard/rig.mixamo.json"))["bones"]
W = json.load(open(f"{MP}/rigs/standard/weights.mixamo.json"))["weights"]
g = open(MANN, "rb").read()
gn = struct.unpack("<I", g[12:16])[0]
nodes = json.loads(g[20:20 + gn])["nodes"]
parent = {c: i for i, n in enumerate(nodes) for c in n.get("children", [])}
name = lambda i: nodes[i]["name"]


def qm(q):
    x, y, z, w = np.array(q) / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def arc(a, b):  # a を b へ向ける、いちばん小さい回転
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v, c = np.cross(a, b), a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


bones = [i for i, n in enumerate(nodes) if n["name"].startswith("mixamorig")]
G = json.load(open(f"{MP}/mesh_metadata/basemesh_vertex_groups.json"))


def joint(s, k):
    x = rig[s][k]
    if x["strategy"] == "CUBE":
        return V[[v for a, b in G[x["cube_name"]] for v in range(a, b + 1)]].mean(0)
    return V[x["vertex_indices"]].mean(0)


MR, MP_ = {}, {}
for i in bones:  # 人形の、T の姿勢での向きと場所（親が先に並んでいる）
    p = parent.get(i)
    r, t = qm(nodes[i].get("rotation", [0, 0, 0, 1])), np.array(nodes[i].get("translation", [0, 0, 0]))
    MR[i], MP_[i] = (MR[p] @ r, MP_[p] + MR[p] @ t) if p in MR else (r, t)
HA = {i: joint(name(i), "head") * 0.1 for i in bones if name(i) in rig}  # 体の、今の姿勢（腕を斜めに下ろした形）での骨の場所
bones = [i for i in bones if i in HA]
foot = V[base["faceVerts"].reshape(-1, 4)[(base["faceVerts"].reshape(-1, 4) < 13380).all(1)].ravel()][:, 1].min() * 0.1
HA = {i: h - [0, foot, 0] for i, h in HA.items()}
R, TP = {}, {}  # R：今の姿勢 → T の姿勢の回転
follow = ("Hand", "Foot", "Toe")
for i in bones:
    p, nm = parent.get(i), name(i).split(":")[1]
    pr = R.get(p, np.eye(3))
    TP[i] = TP[p] + R[p] @ (HA[i] - HA[p]) if p in TP else HA[i]
    kid = next((c for c in nodes[i].get("children", []) if c in HA), None)
    if any(k in nm for k in ("Arm", "Leg")) and kid:
        R[i] = arc(pr @ (HA[kid] - HA[i]), MP_[kid] - MP_[i]) @ pr
    elif nm in ("LeftHand", "RightHand"):
        c = next(c for c in nodes[i]["children"] if "Middle1" in name(c))
        R[i] = arc(pr @ (HA[c] - HA[i]), MP_[c] - MP_[i]) @ pr
    elif "Hand" in nm or "Shoulder" in nm:
        R[i] = pr
    else:
        R[i] = np.eye(3)  # 背骨・頭・足は、体の形のまま
order = {i: k for k, i in enumerate(bones)}
# 今の姿勢のまま皮ふをつける：bind = 今の姿勢での骨の行列の逆
IBM = []
for i in bones:
    M = np.eye(4)
    M[:3, :3], M[:3, 3] = R[i].T @ MR[i], HA[i]
    IBM.append(np.linalg.inv(M))
sw = np.zeros((len(V), len(bones)))
for i in bones:
    for v, w in W.get(name(i), []):
        sw[v, order[i]] += w
sw /= np.maximum(sw.sum(1, keepdims=True), 1e-9)

# ---- 部品 ----
P = V * 0.1 - [0, foot, 0]
prims = []


def tri(sizes, verts, uvs):
    f, u, o = [], [], 0
    for s in map(int, sizes):
        for k in range(1, s - 1):
            f.append((verts[o], verts[o + k], verts[o + k + 1]))
            u.append((uvs[o], uvs[o + k], uvs[o + k + 1]))
        o += s
    return np.array(f), np.array(u)


def add(nm, pos, w, f, u, uv, move=None):
    # なめらかな面の向き（同じ場所の点はまとめる）
    fn = np.cross(pos[f[:, 1]] - pos[f[:, 0]], pos[f[:, 2]] - pos[f[:, 0]])
    nr = np.zeros_like(pos)
    for k in range(3):
        np.add.at(nr, f[:, k], fn)
    nr /= np.maximum(np.linalg.norm(nr, axis=1, keepdims=True), 1e-12)
    key = f.ravel().astype(np.int64) * (len(uv) + 1) + u.ravel()
    k, first, inv = np.unique(key, return_index=True, return_inverse=True)
    vi, ti = f.ravel()[first], u.ravel()[first]
    top = np.argsort(-w[vi], 1)[:, :4]
    tw = np.take_along_axis(w[vi], top, 1)
    tw /= np.maximum(tw.sum(1, keepdims=True), 1e-9)
    t = uv[ti].copy()
    t[:, 1] = 1 - t[:, 1]
    prims.append((nm, pos[vi], nr[vi], t, top, tw, inv.reshape(-1), {k: d[vi] for k, d in (move or {}).items()}))
    print(f"{nm}: 点 {len(k)} 面 {len(f)}")


hidden = np.zeros(len(V), bool)
for nm, file in PARTS:
    m, a = pack(f"{A}/proxies/{file}.pack")
    sc = [1 if s is None else abs(V[s[0]][x] - V[s[1]][x]) / s[2] for x, s in enumerate(m["scale"])]
    ref, w = a["refs"].reshape(-1, 3), a["weights"].reshape(-1, 3).astype(float)
    pos = (V[ref] * w[..., None]).sum(1) + a["offsets"].reshape(-1, 3) * sc
    ww = np.clip((sw[ref] * w[..., None]).sum(1), 0, None)
    if nm in ("hair", "hat", "bang", "eyes", "brow", "lash", "teeth"):  # 頭についている物は、頭だけで動く
        ww[:] = 0
        ww[:, order[next(i for i in bones if name(i).endswith(":Head"))]] = 1
    f, u = tri(a["faceSizes"], a["faceVerts"], a["faceUVs"])
    if nm == "bang":  # 前髪だけ使う（うしろと横は、長い髪のほう）
        c = pos[f].mean(1) * 0.1
        eye = HA[next(i for i in bones if name(i).endswith(":Head"))] + [0, foot, 0]
        k = (c[:, 2] > eye[2] + 0.055) & (np.abs(c[:, 0]) < 0.062) & (c[:, 1] > eye[1] + 0.075)
        f, u = f[k], u[k]
    move = {k: (d[ref] * w[..., None]).sum(1) * 0.1 for k, d in MOVE.items()} if nm in ("brow", "lash", "teeth") else None
    add(nm, pos * 0.1 - [0, foot, 0], ww, f, u, a["uvs"].reshape(-1, 2), move)
    if nm in ("suit", "shoes"):
        hidden[a["deleteVerts"]] = True
fv, fu = base["faceVerts"].reshape(-1, 4), base["faceUVs"].reshape(-1, 4)
ok = (fv < 13380).all(1) & ~hidden[fv].any(1) & (P[fv][:, :, 1] > 0.3).all(1)  # ひざから下は写らないので、入れない
# 表情で動くところ（face）と、動かないところ（skin）に分ける。面の向きは、つなぎ目が出ないように、いっしょに計算する
f, u = tri([4] * ok.sum(), fv[ok].ravel(), fu[ok].ravel())
add("skin", P, sw, f, u, base["uvs"].reshape(-1, 2), {k: d * 0.1 for k, d in MOVE.items()})
nm, pos, nr, uv, j, w, idx, mv = prims.pop()
F = idx.reshape(-1, 3)
on = np.any([np.abs(d).max(1) > 1e-5 for d in mv.values()], 0)[F].any(1)
for nm, G2, m in (("face", F[on], mv), ("skin", F[~on], {})):
    k, inv = np.unique(G2, return_inverse=True)
    prims.append((nm, pos[k], nr[k], uv[k], j[k], w[k], inv.reshape(-1), {a: d[k] for a, d in m.items()}))
    print(nm, "点", len(k))

# ---- めがね：目の場所に合わせて、細いふちを作る ----
if parts.get("glass"):
    e = next(p for p in prims if p[0] == "eyes")[1]
    eye = [e[e[:, 0] > 0].mean(0), e[e[:, 0] < 0].mean(0)]
    front = e[:, 2].max() + 0.013
    vs, fs = [], []

    def tube(path, r=0.0013, close=False, n=7):
        path = np.array(path)
        o = len(vs)
        m = len(path)
        for k in range(m):
            a, b = path[(k - 1) % m if close else max(k - 1, 0)], path[(k + 1) % m if close else min(k + 1, m - 1)]
            t = (b - a) / np.linalg.norm(b - a)
            u = np.cross(t, [0.13, 0.97, 0.2])
            u /= np.linalg.norm(u)
            v = np.cross(t, u)
            for q in range(n):
                g = 2 * np.pi * q / n
                vs.append(path[k] + r * (np.cos(g) * u + np.sin(g) * v))
        for k in range(m if close else m - 1):
            for q in range(n):
                a, b, c, d = o + k * n + q, o + k * n + (q + 1) % n, o + (k + 1) % m * n + q, o + (k + 1) % m * n + (q + 1) % n
                fs.extend([(a, c, b), (b, c, d)])

    W2, H2 = 0.0235, 0.0165
    for s_, c in zip((1, -1), eye):
        cx, cy = c[0] + s_ * 0.001, c[1] - 0.002
        ring = []
        for k in range(40):
            g = 2 * np.pi * k / 40
            x, y = np.sign(np.cos(g)) * abs(np.cos(g)) ** 0.62 * W2, np.sign(np.sin(g)) * abs(np.sin(g)) ** 0.62 * H2
            ring.append([cx + x, cy + y, front - 0.35 * max(0, s_ * x) ** 1.2])
        tube(ring, close=True)
        ear = [cx + s_ * 0.036, cy + 0.006, front - 0.105]
        tube([[cx + s_ * W2, cy + 0.006, front - 0.35 * W2 ** 1.2], [cx + s_ * 0.0335, cy + 0.008, front - 0.018], [cx + s_ * 0.0375, cy + 0.007, front - 0.06], ear], r=0.0012)
    l_, r_ = eye[0][0] + 0.001 - W2, eye[1][0] - 0.001 + W2
    yb = eye[0][1] + 0.003
    tube([[l_, yb, front], [(l_ + r_) / 2 + 0.004, yb + 0.003, front + 0.001], [(l_ + r_) / 2 - 0.004, yb + 0.003, front + 0.001], [r_, yb, front]])
    vs, fs = np.array(vs), np.array(fs)
    ww = np.zeros((len(vs), len(bones)))
    ww[:, order[next(i for i in bones if name(i).endswith(":Head"))]] = 1
    add("glass", vs, ww, fs, fs, np.zeros((len(vs), 2)))

# ---- 社員証のひも：服の上に、平たいひもと札をのせる ----
if parts.get("himo"):
    sp = next(p for p in prims if p[0] == "suit")
    body_, top_, tw_ = sp[1], sp[4], sp[5]
    neck = HA[next(i for i in bones if name(i).endswith(":Neck"))]

    def surf(x, y, r=0.022):
        d = np.hypot(body_[:, 0] - x, body_[:, 1] - y)
        k = (d < r) & (body_[:, 2] > neck[2] - 0.05)
        return body_[k][:, 2].max() if k.any() else np.nan

    vs, fs, uv = [], [], []
    y0, y1 = neck[1] + 0.004, neck[1] - 0.235
    side = []
    for k in range(26):  # 胸の片側（下 → 上）
        t = 1 - k / 25
        x, y = 0.066 * (1 - t) ** 0.8 + 0.004, y0 + (y1 - y0) * t
        side.append([x, y, surf(x, y) + 0.004])
    side = np.array(side)
    ok_ = ~np.isnan(side[:, 2])
    side[:, 2] = np.interp(np.arange(26), np.arange(26)[ok_], side[ok_, 2])
    side[:, 2] = np.convolve(np.pad(side[:, 2], 2, "edge"), np.ones(5) / 5, "valid") + 0.001
    ex, ey, ez = side[-1]
    # 首のうしろへ、えりの上を回す
    arc_ = [[np.cos(g) * (ex + 0.004), ey + 0.016 * np.sin(g) ** 0.7, neck[2] - 0.012 - np.sin(g) * 0.056] for g in np.linspace(0, np.pi, 17)]
    join = [[ex + 0.004, ey + 0.004, ez + (arc_[0][2] - ez) * t] for t in (0.3, 0.6)]
    flip = lambda p: [-p[0], p[1], p[2]]
    pts = np.array([*side.tolist(), *join, *arc_, *[flip(p) for p in join[::-1]], *[flip(p) for p in side[::-1].tolist()]])
    mid_ = np.array([0, 0, neck[2]])
    for k, p in enumerate(pts):
        d = pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)]
        out_ = np.array([p[0] * 0.6, 0.0, p[2] - neck[2] + 0.03]) if p[2] > neck[2] else np.array([p[0], 0.5 * 0.06, p[2] - neck[2]])
        w = np.cross(d / np.linalg.norm(d), out_ / np.linalg.norm(out_))
        w *= 0.0052 / np.linalg.norm(w)
        vs += [p - w, p + w]
        uv += [[0.02, 0.5], [0.48, 0.5]]
        if k:
            a = 2 * k
            fs += [(a - 2, a - 1, a), (a - 1, a + 1, a)]
    c = np.array([0, y1, surf(0, y1) + 0.007])
    o = len(vs)
    z2 = surf(0, y1 - 0.075) + 0.009
    vs += [c + [-0.027, 0, 0], c + [0.027, 0, 0], [-0.027, y1 - 0.076, z2], [0.027, y1 - 0.076, z2]]
    uv += [[0.52, 1], [1, 1], [0.52, 0], [1, 0]]
    fs += [(o, o + 2, o + 1), (o + 1, o + 2, o + 3)]
    vs, fs = np.array(vs), np.array(fs)
    ww = np.zeros((len(vs), len(bones)))
    ww[:, order[next(i for i in bones if name(i).endswith(":Spine2"))]] = 1
    add("himo", vs, ww, fs, fs, np.array(uv))

# ---- GLB に書く ----
buf, views, acc = bytearray(), [], []


def put(x, ct, ty, target=None, mm=False):
    x = np.ascontiguousarray(x)
    while len(buf) % 4:
        buf.append(0)
    views.append({"buffer": 0, "byteOffset": len(buf), "byteLength": x.nbytes, **({"target": target} if target else {})})
    buf.extend(x.tobytes())
    acc.append({"bufferView": len(views) - 1, "componentType": ct, "count": len(x) if ty != "SCALAR" else x.size, "type": ty, **({"min": x.min(0).tolist(), "max": x.max(0).tolist()} if mm else {})})
    return len(acc) - 1


def mq(m):
    w = np.sqrt(max(0, 1 + m[0, 0] + m[1, 1] + m[2, 2])) / 2
    if w > 1e-4:
        q = [(m[2, 1] - m[1, 2]) / (4 * w), (m[0, 2] - m[2, 0]) / (4 * w), (m[1, 0] - m[0, 1]) / (4 * w), w]
    else:
        e, v = np.linalg.eigh((m + m.T) / 2)
        q = [*v[:, -1], 0]
    q = np.array(q)
    return (q / np.linalg.norm(q)).tolist()


out = []
for i in bones:
    p = parent.get(i)
    root = p not in TP
    r = MR[i] if root else MR[p].T @ MR[i]
    t = TP[i] if root else MR[p].T @ (TP[i] - TP[p])
    out.append({"name": name(i), "rotation": mq(r), "translation": t.tolist(), "children": [order[c] for c in nodes[i].get("children", []) if c in order]})
    if not out[-1]["children"]:
        del out[-1]["children"]
meshes = []
for nm, pos, nr, uv, j, w, idx, mv in prims:
    at = {"POSITION": put(pos.astype("<f4"), 5126, "VEC3", 34962, True), "NORMAL": put(nr.astype("<f4"), 5126, "VEC3", 34962), "TEXCOORD_0": put(uv.astype("<f4"), 5126, "VEC2", 34962), "JOINTS_0": put(j.astype("u1"), 5121, "VEC4", 34962), "WEIGHTS_0": put(w.astype("<f4"), 5126, "VEC4", 34962)}
    for k, d in mv.items():
        at[k] = put(d.astype("<f4"), 5126, "VEC3", 34962)
    meshes.append({"name": nm, "primitives": [{"attributes": at, "indices": put(idx.astype("<u4"), 5125, "SCALAR", 34963)}]})
    out.append({"name": nm, "mesh": len(meshes) - 1, "skin": 0})
ib = put(np.array([m.T.ravel() for m in IBM]).astype("<f4"), 5126, "MAT4")
n = len(bones)
roots = [k for k, i in enumerate(bones) if parent.get(i) not in order]
js = {"asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": roots + list(range(n, len(out)))}], "nodes": out, "meshes": meshes, "skins": [{"joints": list(range(n)), "inverseBindMatrices": ib, "skeleton": roots[0]}], "accessors": acc, "bufferViews": views, "buffers": [{"byteLength": len(buf)}]}
j = json.dumps(js).encode()
j += b" " * (-len(j) % 4)
buf += b"\0" * (-len(buf) % 4)
open(OUT, "wb").write(struct.pack("<4sII", b"glTF", 2, 28 + len(j) + len(buf)) + struct.pack("<I4s", len(j), b"JSON") + j + struct.pack("<I4s", len(buf), b"BIN\0") + buf)
print("書き出し", OUT, len(buf) // 1024, "KB　背の高さ", round(float(P[f.ravel()][:, 1].max()), 3), "腰", round(float(TP[bones[0]][1]), 3))
