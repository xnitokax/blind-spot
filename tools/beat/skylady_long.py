# =========================================================
#  三部の曲「Sky Lady の流れ」長い版（3分弱）：MIDI（Studio One 用）と、本物のローズのステムを書き出す
#    2026/12/24 nitoka「オシャレさが足りてもナイトい思う。これを繰り返しなのもね。繰り返しはいいんだけど、
#                     キラーフレーズとして、繰りかえすとかならまだしも、続けて繰り返すんでしょ？」
#                    「もっと長くしてもいいけどね。ループして何回も聞くフレーズじゃないようなさ感じする」
#                    「音なくなって、かんかんかんの音だけ響いて、次に進むとかいいよね」
#                    「3分弱ぐらいで作ってみる？」
#  形（前奏4小節は最初の1回だけ。そのあと 66 小節＝約2分40秒を回す。2026/12/24 の聞き直しで作り直した。くわしくは SECTIONS）
#    前奏 4   ローズとハイハット（仕上げで、こもった音から晴れる）
#    A1   8   キラーフレーズ（A2「てっ、てれって…」）→ こたえ → キラーフレーズ → こたえ
#    A2   8   キラーフレーズの頭（て・・てれ・て）を和音に合わせて動かす。トランペットとローズのかけ合い、16分の駆け上がり
#    ブレイク 1  音が消えて「かん、かん、かん」→ スネアとベースで、すぐ戻る
#    B1   8   和音が変わる（1小節に1つ）。ビブラフォンが刻む別の節
#    B2   8   ビブラフォンとトランペットが2拍ずつ投げ合う
#    A3   8   キラーフレーズがもどる
#    D    8   キラーフレーズの頭を投げ合う → ハモりでキラーフレーズ
#    ブレイク 2  「かん、かん、…かん」→ すぐ戻る
#    B3   8   ビブラフォンの節に、トランペットがハモる
#    A4   8   キラーフレーズをハモりで。最後は低くおさまって A1 へ
#  キラーフレーズは続けては鳴らさない（間にこたえが入る）。節は長くても 3 こま未満。どれも、その時の和音とぶつからない音だけ（下で確かめる）
#
#  使い方：python3 -I tools/beat/skylady_long.py [jRhodes3c の flac のフォルダ]
#    → 素材/曲/skylady-long/skylady-long.mid（Studio One で開く）
#    → フォルダを渡すと、本物のローズのステム（skylady-long - Rhodes2.wav）も書き出す
# =========================================================
import os, sys, random
import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
import skylady_flow as F  # 和音・刻み・本物のローズの読み込みを使い回す

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "素材", "曲", "skylady-long")
BPM, PPQ, SWING = 99, 480, 0.2
SPB = 60 / BPM / 4  # 16分1こまの秒
random.seed(24)

# ---------- 和音 ----------
# A：もとの2小節の輪（2拍ずつ）。F.CHORDS = (名前, ベース, 声部A, 声部B)
A_CH = [(n, b, va, vb, pc) for (n, b, va, vb), pc in zip(F.CHORDS, F.OK_PC)]
# B：1小節に1つ。(名前, ベース, ローズの声部, 節で使ってよい音)
B_CH = [
    ("G♯m9", 44, [59, 63, 66, 70], {8, 11, 3, 6, 10}),
    ("C♯13", 37, [53, 59, 63, 70], {1, 5, 8, 11, 3, 10}),
    ("F♯maj9", 42, [58, 61, 65, 68], {6, 10, 1, 5, 8}),
    ("Bmaj9♯11", 35, [58, 61, 63, 65], {11, 3, 5, 6, 10, 1}),
    ("D♯m9", 39, [54, 58, 61, 65], {3, 6, 10, 1, 5}),
    ("G♯13", 44, [54, 60, 65, 70], {8, 0, 3, 6, 10, 5}),
    ("Cm7♭5", 36, [54, 58, 60, 63], {0, 3, 6, 10, 8}),
    ("F7♭9", 41, [57, 63, 66, 72], {5, 9, 0, 3, 6}),
]

# ---------- 節（[こま, 音, 長さ]。2小節＝32こまひと組。A は和音が8こまごと、B は16こまごと） ----------
#   2026/12/24 nitoka（長い版の1回目を聞いて）「かんかんかんの後で、すぐ音もどってきよ。ここら辺空白取りすぎ。B1MIDIっぽすぎ。
#     ってか、A2手抜き感ある。なんか違うんだよね。」「とにかく、一音が長かったりしすぎなのかも？」
#     「楽しくおしゃれを。キラーフレーズも。後半一回落ち着きすぎかな？」
#   → 長い音をやめて、1〜2こまで刻む。裏に入る音・合いの手を足して、止まらずに動く形にした
HOOK0 = F.MELODIES["tere"]["phrases"][0]
HOOK1 = F.MELODIES["tere"]["phrases"][1]
ANS1 = [(2, 66, 1), (3, 68, 1), (4, 70, 1), (6, 70, 1), (7, 68, 1), (10, 70, 1), (11, 68, 1), (12, 65, 1), (14, 68, 2),
        (18, 68, 1), (19, 70, 1), (20, 73, 1), (22, 73, 1), (23, 70, 1), (24, 72, 1), (26, 70, 1), (27, 68, 1), (28, 70, 2)]
ANS2 = [(0, 75, 1), (2, 73, 1), (3, 70, 1), (6, 68, 1), (7, 70, 1), (8, 72, 1), (10, 70, 1), (11, 72, 1), (12, 73, 2),
        (16, 73, 1), (18, 70, 1), (19, 68, 1), (20, 66, 2), (23, 68, 1), (24, 70, 1), (26, 72, 1), (27, 70, 1), (28, 72, 2)]
ANS3 = [(0, 75, 1), (2, 73, 1), (3, 70, 1), (6, 68, 1), (8, 70, 1), (10, 68, 1), (11, 65, 2),
        (16, 66, 1), (18, 65, 1), (19, 63, 1), (20, 65, 2), (24, 68, 1), (26, 65, 1), (27, 63, 1), (28, 65, 2)]  # 低くおさまって頭へ
# A2：キラーフレーズの頭（て・・てれ・て）を和音に合わせて動かす。トランペットとローズのかけ合い
A2_T = [
    [(0, 73, .8), (3, 70, 1), (4, 73, .8), (6, 75, .8), (10, 72, 1), (12, 70, 1), (13, 68, 2),
     (16, 70, .8), (19, 66, 1), (20, 70, .8), (22, 73, .8), (24, 72, 1), (26, 70, 1), (27, 68, 2)],
    [(16, 73, 1), (17, 75, 1), (18, 73, 1), (20, 70, 2)],
    [(0, 73, .5), (1, 75, .5), (2, 73, .5), (3, 70, 1), (5, 73, .5), (6, 75, 1), (8, 72, .5), (9, 73, .5), (10, 72, .5),
     (11, 70, 1), (13, 68, 1), (14, 70, 1), (16, 73, 1), (18, 70, 1), (19, 68, 1), (20, 66, 1), (22, 65, 1),
     (24, 68, 1), (25, 70, 1), (26, 72, 2)],
    [(8, 72, 1), (10, 73, 1), (11, 72, 1), (12, 70, 2), (24, 72, 1), (26, 70, 1), (27, 68, 1), (28, 70, 1), (30, 72, 1)],
]
A2_R = [  # ローズの合いの手（1音ずつ）
    [],
    [(1, 70, 1), (2, 73, 1), (3, 75, 1), (5, 73, 1), (6, 70, 1), (9, 72, 1), (10, 70, 1), (11, 68, 1), (13, 65, 2),
     (25, 72, 1), (26, 70, 1), (27, 68, 1), (29, 70, 2)],
    [],
    [(0, 73, 1), (1, 75, 1), (3, 73, 1), (4, 70, 1), (6, 68, 1), (16, 66, 1), (17, 68, 1), (18, 70, 1), (20, 73, 1), (22, 70, 1)],
]
# B1：ビブラフォン。刻んで、裏に入る
B_MEL = [
    [(0, 70, 1), (2, 68, 1), (3, 66, 1), (6, 68, 1), (7, 70, 2), (10, 71, 1), (12, 70, 1), (14, 68, 1),
     (16, 65, 1), (18, 68, 1), (19, 70, 1), (22, 71, 1), (23, 70, 1), (26, 68, 1), (28, 65, 1), (30, 63, 1)],
    [(0, 73, 1), (2, 70, 1), (3, 68, 1), (6, 66, 1), (7, 68, 1), (10, 70, 2), (13, 73, 1), (14, 68, 1),
     (16, 70, 1), (18, 66, 1), (19, 65, 1), (22, 63, 1), (23, 65, 1), (26, 66, 2), (29, 70, 1), (30, 73, 1)],
    [(0, 73, 1), (2, 70, 1), (3, 66, 1), (6, 65, 1), (7, 66, 1), (10, 70, 1), (11, 73, 1), (14, 70, 1),
     (16, 72, 1), (18, 70, 1), (19, 68, 1), (22, 66, 1), (23, 65, 1), (26, 63, 1), (28, 65, 1), (30, 66, 1)],
    [(0, 70, 1), (2, 66, 1), (3, 63, 1), (6, 66, 1), (7, 68, 1), (10, 70, 2), (13, 72, 1), (14, 70, 1),
     (16, 69, 1), (18, 66, 1), (19, 65, 1), (22, 63, 1), (23, 66, 1), (26, 69, 2), (29, 72, 2)],
]
# D：キラーフレーズの頭を、トランペットとビブラフォンで投げ合う
D_T = [
    [(0, 73, .8), (3, 70, 1), (4, 73, .8), (6, 75, .8), (16, 70, .8), (19, 66, 1), (20, 70, .8), (22, 73, .8)],
    [(8, 72, 1), (10, 70, 1), (11, 68, 1), (12, 70, 1), (24, 68, 1), (26, 70, 1), (27, 72, 2)],
    None, None,
]
D_V = [
    [(10, 72, 1), (12, 73, 1), (13, 70, 2), (26, 72, 1), (27, 70, 1), (28, 68, 2)],
    [(0, 75, 1), (2, 73, 1), (3, 70, 1), (4, 73, .8), (6, 75, .8), (16, 73, .8), (19, 70, 1), (20, 73, .8), (22, 75, .8)],
    None, None,
]


def harm(ph, pcs_at, low=56):
    """節の下に、和音の中で3〜4つ下の音を重ねる（ハモり）"""
    out = []
    for k, m, ln in ph:
        pcs = pcs_at(k)
        h = next((x for x in range(m - 3, m - 6, -1) if x % 12 in pcs), None)
        if h and h >= low:
            out.append((k, h, ln))
    return out


A_PCS = lambda k: A_CH[(k // 8) % 4][4]
B_PCS = lambda u: (lambda k: B_CH[(u * 2 + k // 16) % 8][3])
# B2・B3：かけ合いの型（同じリズムで、ビブラフォンが聞いて、トランペットが返す）
CALL = [(0, 1), (2, 1), (3, 1), (6, 2)]


def trade(u, first="vib"):
    """2小節の中で、8こまずつ交互に。和音の音から近い音を選んで、上がる／下がる"""
    pcs_at = B_PCS(u)
    tv, tt, m = [], [], 70
    for q in range(4):
        who = (first if q % 2 == 0 else ("lead" if first == "vib" else "vib"))
        step = 1 if q % 2 == 0 else -1
        for k, ln in CALL:
            kk = q * 8 + k
            pcs = pcs_at(kk)
            while m % 12 not in pcs:
                m += step
            if m > 75: m -= 5
            if m < 63: m += 5
            while m % 12 not in pcs:
                m += 1
            (tv if who == "vib" else tt).append((kk, m, ln))
            m += step * 2
    return tv, tt


B2_V, B2_T = zip(*[trade(u, "vib" if u % 2 == 0 else "lead") for u in range(4)])

# ---------- 形 ----------
# (名前, 和音の種類, 2小節の数, ローズ, ベース, 太鼓, 節の並び)
#   節の並び：2小節ごとに [(トラック, 節), ...]。ブレイクは1小節
SECTIONS = [
    ("前奏", "A", 2, "A", None, "intro", [[], []]),
    ("A1", "A", 4, "A", "on", "full", [[("lead", HOOK0)], [("lead", ANS1)], [("lead", HOOK1)], [("lead", ANS2)]]),
    ("A2", "A", 4, "B", "on", "ride", [[("lead", t)] + ([("rlick", r)] if r else []) for t, r in zip(A2_T, A2_R)]),
    ("ブレイク1", "-", 1, None, None, "break", [[]]),
    ("B1", "B", 4, "B", "on", "full2", [[("vib", m)] for m in B_MEL]),
    ("B2", "B", 4, "B", "on", "ride", [[("vib", v), ("lead", t)] for v, t in zip(B2_V, B2_T)]),
    ("A3", "A", 4, "A", "on", "full", [[("lead", HOOK0)], [("lead", ANS1)], [("lead", HOOK1)], [("lead", ANS2)]]),
    ("D", "A", 4, "B", "on", "full2", [[("lead", D_T[0]), ("vib", D_V[0])], [("lead", D_T[1]), ("vib", D_V[1])],
                                     [("lead", HOOK0), ("vib", harm(HOOK0, A_PCS))], [("lead", ANS1), ("rlick", A2_R[1])]]),
    ("ブレイク2", "-", 1, None, None, "break2", [[]]),
    ("B3", "B", 4, "B", "on", "ride", [[("vib", m), ("lead", harm(m, B_PCS(u)))] for u, m in enumerate(B_MEL)]),
    ("A4", "A", 4, "A", "on", "full", [[("lead", HOOK0), ("vib", harm(HOOK0, A_PCS))], [("lead", ANS2), ("rlick", A2_R[3])],
                                     [("lead", HOOK1), ("vib", harm(HOOK1, A_PCS))], [("lead", ANS3)]]),
]
INTRO_BARS = 4
BREAKS = []  # 「かん」の小節（1 から数える）


def at(k):
    return k * SPB + (SPB * SWING if k % 2 == 1 else 0)


def hum(ms):
    return random.uniform(-ms, ms) / 1000


def vel_of(base, k, pos):
    """強弱：2小節の山（なかほどが強い）＋裏の音を少し立てる＋ばらつき"""
    import math
    return int(max(28, min(124, base + 9 * math.sin(math.pi * pos) + (5 if k % 4 == 2 else 0) - (6 if k % 2 == 1 else 0) + random.randint(-7, 5))))


# ローズの刻みの型（同じ型が続かないように、小節ごとに変える）
A_HITS = [F.RHODES_HITS, [(0, 2, 90), (3, 2, 70), (6, 2, 62)], F.RHODES_HITS, [(0, 3, 88), (5, 3, 72)]]
B_HITS = [[(0, 3, 88), (3, 2, 66), (6, 2, 60), (10, 3, 80)], [(0, 2, 86), (4, 3, 72), (8, 2, 64), (11, 3, 78)],
          [(2, 3, 82), (6, 2, 62), (8, 3, 78), (14, 2, 70)], [(0, 3, 90), (3, 3, 70), (10, 2, 66), (13, 2, 74)]]


def build():
    ev, bad = [], []
    unit, base = 0, 0
    for name, kind, n, rv, bv, dv, mel in SECTIONS:
        for u in range(n):
            ulen = 16 if dv.startswith("break") else 32
            if dv.startswith("break"):
                BREAKS.append(base // 16 + 1)
            if kind == "A":
                chs = [(i * 8, 8, c[1], (c[2] if rv == "A" else c[3]), c[4]) for i, c in enumerate(A_CH)]
            elif kind == "B":
                b0 = B_CH[(u * 2) % 8], B_CH[(u * 2 + 1) % 8]
                chs = [(0, 16, b0[0][1], b0[0][2], b0[0][3]), (16, 16, b0[1][1], b0[1][2], b0[1][3])]
            else:
                chs = []
            last = (u == n - 1)
            # ローズ（和音を少し崩して弾く・いちばん上の音を立てる）
            for ci, (k0, ln, root, voice, pc) in enumerate(chs):
                hits = A_HITS[(unit * 4 + ci) % 4] if ln == 8 else B_HITS[(unit * 2 + ci) % 4]
                roll = random.uniform(0.008, 0.022)
                for k, l, vel in hits:
                    t = at(base + k0 + k) + hum(6) + 0.006
                    for j, m in enumerate(voice):
                        v = vel + random.randint(-6, 6) - (10 if dv == "intro" else 0) + (6 if j == len(voice) - 1 else -3)
                        ev.append((t + j * roll, l * SPB * 0.9, "rhodes", m, max(30, min(120, v))))
            # ベース
            if bv == "on":
                if kind == "A":
                    for k, spec, ln, vel in F.BASS:
                        ci = (k // 8) % 4
                        m = F.bass_note(ci, spec, A_CH[ci][1])
                        ev.append((at(base + k) + hum(4), ln * SPB, "bass", m, vel + random.randint(-5, 5)))
                    if last:  # 区切りの前に、上の音へはねる
                        ev.append((at(base + 29) + hum(3), SPB, "bass", A_CH[3][1] + 12, 72))
                else:
                    for ci, (k0, ln, root, voice, pc) in enumerate(chs):
                        nxt = chs[ci + 1][2] if ci + 1 < len(chs) else B_CH[(u * 2 + 2) % 8][1]
                        for k, spec, l, vel in [(0, "r", 3, 100), (3, "r", 1, 60), (6, "5", 1, 72), (8, "r", 2, 90),
                                                (11, "o", 1, 74), (12, "r", 1, 64), (14, "a", 1.6, 82)]:
                            m = {"r": root, "5": root + 7, "o": root + 12}.get(spec) or (nxt - 1 if nxt > root else nxt + 1)
                            ev.append((at(base + k0 + k) + hum(4), l * SPB, "bass", m, vel + random.randint(-6, 4)))
            elif dv.startswith("break"):
                # ブレイクのあと、すぐ戻る：最後に次の和音（G♯）へベースが半音で入る
                ev.append((at(base + 14) + hum(3), 2 * SPB, "bass", 43, 84))
            drums(ev, base, dv, last)
            # 節
            for trk, ph in mel[u]:
                for k, m, ln in ph:
                    pcs = next((c[4] for c in chs if c[0] <= k < c[0] + c[1]), None)
                    if pcs is not None and m % 12 not in pcs:
                        bad.append((name, u, trk, k, m))
                    pos = k / 32
                    if trk == "rlick":
                        ev.append((at(base + k) + hum(8) + 0.008, ln * SPB * 0.85, "rhodes", m, vel_of(78, k, pos)))
                        continue
                    acc = (6 if k % 2 == 0 else -8) if ph in (HOOK0, HOOK1) else 0
                    v = vel_of({"lead": 82, "vib": 78}[trk], k, pos) + acc
                    ln2 = ln * random.uniform(0.78, 0.95)  # 少し短めに切る（止めの「っ」）
                    ev.append((at(base + k) + hum(9) + 0.005, ln2 * SPB, trk, m, max(28, min(124, v))))
            base += ulen
            unit += 1
    if bad:
        raise SystemExit(f"節の音が和音とぶつかる: {bad}")
    return sorted(ev), base * SPB


def drums(ev, base, dv, last):
    def hit(k, m, v, ln=1, dt=0.0):
        ev.append((at(base + k) + hum(4) + dt, ln * SPB, "drums", m, max(1, min(127, v + random.randint(-7, 5)))))
    if dv.startswith("break"):
        # かん、かん、かん（Studio One では GM の 115 が竹のマリンバ。A♯3 でやわらかく）→ すぐ戻る
        for k, v in ([(0, 92), (4, 86), (8, 98)] if dv == "break" else [(0, 92), (3, 80), (8, 98)]):
            ev.append((at(base + k) + hum(2), SPB * 2, "kan", 58, v))
        for k, v in [(12, 46), (13, 58), (14, 72), (15, 88)]:  # スネアで次へ
            hit(k, 38, v)
        return
    fill = last
    KICK2 = [(0, 108), (3, 66), (7, 80), (10, 92), (16, 108), (19, 66), (22, 84), (26, 70)]
    for k in range(32):
        if dv in ("full", "full2", "intro"):
            hv = (64 if k % 4 == 0 else 78) if k % 2 == 0 else (38 if dv != "full2" else 50)
            if dv == "intro":
                hv = int(hv * 0.8)
            if k not in F.OPEN or dv == "intro":
                hit(k, 42, hv, 0.5)
        if dv == "ride":
            if k % 4 in (0, 3) or (k % 8 == 6):
                hit(k, 51, 72 if k % 4 == 0 else 50, 2)
            if k % 8 == 4:
                hit(k, 44 if 44 else 42, 50, 0.5)
        if dv in ("full", "full2", "ride"):
            if dv != "ride" and k in F.OPEN:
                hit(k, 46, 62, 2)
            for x, v in (KICK2 if dv == "full2" else F.KICK):
                if x == k and not (fill and k >= 24):
                    hit(k, 36, v)
            for x, v in F.SNARE:
                if x == k:
                    hit(k, 38, v, dt=0.008)
            for x, v in F.GHOST + [(10, 30), (26, 32)]:
                if x == k:
                    hit(k, 38, v)
        if fill and k in (24, 26, 27, 29, 30, 31) and dv != "intro":
            hit(k, 38, 50 + (k - 24) * 8)


def write_midi(ev, total):
    import mido
    os.makedirs(OUT, exist_ok=True)
    tick = lambda sec: int(round(sec / (60 / BPM) * PPQ))
    tracks = [("rhodes", "Rhodes (E.Piano)", 0, 4), ("bass", "Bass", 1, 33), ("drums", "Drums (GM)", 9, None),
              ("lead", "Lead (Muted Trumpet)", 2, 59), ("vib", "Vib (Vibraphone)", 3, 11), ("kan", "Kan (Bamboo Marimba)", 4, 115)]
    f = mido.MidiFile(type=1, ticks_per_beat=PPQ)
    h = mido.MidiTrack()
    h.append(mido.MetaMessage("track_name", name="Sky Lady no nagare long", time=0))
    h.append(mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(BPM), time=0))
    h.append(mido.MetaMessage("time_signature", numerator=4, denominator=4, time=0))
    h.append(mido.MetaMessage("marker", text="end", time=tick(total + 4 * 4 * 4 * SPB)))  # 残り音のため、2小節あとまで
    f.tracks.append(h)
    for key, name, ch, prog in tracks:
        tr = mido.MidiTrack()
        tr.append(mido.MetaMessage("track_name", name=name, time=0))
        if prog is not None:
            tr.append(mido.Message("program_change", channel=ch, program=prog, time=0))
        msgs = []
        for t, d, i, m, v in ev:
            if i != key:
                continue
            a = max(0, tick(t))
            msgs.append((a, 1, mido.Message("note_on", channel=ch, note=m, velocity=int(v))))
            msgs.append((a + max(1, tick(d)), 0, mido.Message("note_off", channel=ch, note=m, velocity=0)))
        msgs.sort(key=lambda x: (x[0], x[1]))
        last = 0
        for a, _, msg in msgs:
            msg.time = a - last
            last = a
            tr.append(msg)
        f.tracks.append(tr)
    p = os.path.join(OUT, "skylady-long.mid")
    f.save(p)
    return p


def render_rhodes(ev, total, folder, path):
    """本物のローズ（jRhodes3c）だけのステム。仕上げで Studio One のローズに重ねる"""
    import soundfile as sf
    from scipy.signal import butter, lfilter, fftconvolve
    SR = F.SR
    regs = F.load_rhodes(folder)
    L = int((total + 5) * SR)
    r = np.zeros((L, 2), np.float32)
    for t, d, inst, m, v in ev:
        if inst != "rhodes":
            continue
        y = F.rhodes_note(regs, m, v, d)
        i0 = int(max(0, t) * SR)
        n = min(len(y), L - i0)
        r[i0:i0 + n] += y[:n]
    tt = np.arange(L) / SR
    pan = 0.5 + 0.18 * np.sin(2 * np.pi * 3.2 * tt)
    r[:, 0] *= (1.15 - pan * 0.3); r[:, 1] *= (0.85 + pan * 0.3)
    r = np.tanh(r * 1.8) / 1.8
    b, a = butter(2, 6000 / (SR / 2)); r = lfilter(b, a, r, axis=0)
    b, a = butter(1, 140 / (SR / 2), "high"); r = lfilter(b, a, r, axis=0)
    b, a = butter(2, 800 / (SR / 2), "high"); r = r + 0.9 * lfilter(b, a, r, axis=0)
    sf.write(path, r.astype(np.float32) * 0.5, SR, subtype="PCM_16")


def main():
    ev, total = build()
    p = write_midi(ev, total)
    bars = round(total / (16 * SPB))
    print("MIDI:", p, f"{total:.1f} 秒（前奏 {INTRO_BARS} 小節＋輪 {bars - INTRO_BARS} 小節）", "ブレイク:", BREAKS)
    if len(sys.argv) > 1:
        out = os.path.join(sys.argv[2] if len(sys.argv) > 2 else OUT, "skylady-long - Rhodes2.wav")
        render_rhodes(ev, total, sys.argv[1], out)
        print("本物のローズ:", out)


if __name__ == "__main__":
    main()
