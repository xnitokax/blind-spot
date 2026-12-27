# =========================================================
#  三部・安藤 樹里の曲（オリジナル）。本物の楽器の録音だけで組み立てる
#    2026/12/27 nitoka「音楽さ、変えるんじゃなかった？」「BGMはキャラに合ったやつで作りたい」→「いや、嘘」
#      →「お花畑じゃないね。ピンクの裏に力強さ、出世欲と、お母さんみたいな愛がある感じかな？」
#      →「ごめん、言葉むずいわ。このきゃらを君がどう思うのか、それに合うように作って」
#    読み：甘い顔も涙も道具にして平気なふりをしている。本当は、部下のために一人で自分をすり減らしている
#      ・どの層も、同じ節（ソ・シ♭・ド）からできている
#      ・base ＝甘くて余裕（ローズ・コントラバス・ビブラフォン）→ drums ＝強がって進む → climb ＝駆け上がるピアノ（出世欲）
#        → lead ＝テナーサックス。うそが全部消えると bare ＝飾りが取れて、同じ節がピアノ一本の子守唄になる
#    好み：柔らかく・低め。高い音・鋭い頭は苦手。シンバルは使わない
#  形：92BPM・変ホ長調／ハ短調。前奏4小節＋56小節の輪（約2分26秒）
#    A 8（甘い）→ A 8 → B 8（ベースが一段ずつ上がる）→ C 8（子守唄。音が減る）→ A 8 → B 8 → A 8
#  素材（どれもゲームに使ってよい。Studio One の音は使っていない）
#    ローズ jRhodes3c（Jeffrey Learman。CC BY 4.0）／コントラバス Meatbass（Karoryfer Samples。CC0）／ほか VCSL（CC0）
#  使い方：python3 -I tools/beat/ando.py [--quick]  → docs/bgm/ando-{base,drums,climb,lead,bare}.mp3 と ando-full.mp3（聞きくらべ用）
# =========================================================
import importlib.util
import json
import os
import re
import subprocess
import sys

from multiprocessing import Pool

import numpy as np
import pyloudnorm
import soundfile as sf

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "docs", "bgm")
TMP = os.environ.get("TMP_WAV", "/tmp")
_argv, sys.argv = sys.argv, sys.argv[:1]
spec = importlib.util.spec_from_file_location("sfxd", os.path.join(ROOT, "tools", "beat", "sfx_design.py"))
src = open(spec.origin, encoding="utf-8").read().split("\ndef whoosh(")[0]  # 道具と楽器だけ使う（効果音は作らない）
X = {"__file__": spec.origin, "__name__": "sfxd"}
exec(compile(src, spec.origin, "exec"), X)
sys.argv = _argv
SR, load, pitch, lp, hp, bp, pad, ir, fade, sat, panw, midi, VCSL, rhodes_regions, RHODES_DIR = (X[k] for k in "SR load pitch lp hp bp pad ir fade sat panw midi VCSL _rhodes_regions RHODES_DIR".split())
from scipy.signal import fftconvolve

rng = np.random.default_rng(23)
MB = "/home/user/sfzinstruments/karoryfer.meatbass/Samples/pizz"
BPM = 92
BEAT = 60 / BPM
S16 = BEAT / 4
BAR = BEAT * 4
SWING = 0.17
INTRO, LOOP = 4, 56
TOTAL = INTRO + LOOP + 2  # 輪の継ぎ目が切れないよう、頭の2小節をもう一度
N = int((TOTAL * BAR + 4) * SR)


def at(bar, k, late=0.0, hum=0.005):
    """小節・16分のこま → 秒。裏の16分は少し後ろ（はねる）、時間はほんの少し揺らす"""
    sw = SWING * S16 if int(round(k)) % 2 else 0
    return max(0.0, bar * BAR + k * S16 + sw + late + rng.normal(0, hum))


class Bus:
    def __init__(self):
        self.x = np.zeros((N, 2))

    def add(self, y, t, g=1.0, p=0.0):
        y = panw(y, p) if p else y
        i = int(t * SR)
        n = min(len(y), N - i)
        if n > 0:
            self.x[i: i + n] += y[:n] * g


# ---------------------------------------------------------
#  楽器
# ---------------------------------------------------------
def f0(x, lo, hi):
    """録音の高さを測る（音の真ん中あたり、自己相関）"""
    m = x.mean(1)
    a = np.argmax(np.abs(m) > 0.1 * np.abs(m).max()) + int(0.12 * SR)
    m = m[a: a + int(0.35 * SR)]
    m = m - m.mean()
    F = np.fft.rfft(m, 2 * len(m))
    r = np.fft.irfft(np.abs(F) ** 2)[: len(m)]
    r = r / (np.arange(len(m), 0, -1))
    i0, i1 = int(SR / hi), int(SR / lo)
    k = i0 + int(np.argmax(r[i0:i1]))
    if 0 < k < len(r) - 1:
        d = (r[k - 1] - r[k + 1]) / (2 * (r[k - 1] - 2 * r[k] + r[k + 1]) + 1e-12)
        k = k + float(np.clip(d, -1, 1))
    return SR / k


_tune, OFF = {}, []


def tuned(path, note):
    """録音ごとの、名前の高さとのずれ（半音）。1 半音より大きく外れたら測りまちがいとみなす"""
    if path not in _tune:
        hz = 440 * 2 ** ((note - 69) / 12)
        c = 12 * np.log2(f0(load(path), hz * 0.8, hz * 1.25) / hz)
        OFF.append((os.path.basename(path), round(c, 2)))
        _tune[path] = c if abs(c) < 0.8 else 0.0
    return _tune[path]


def shape(y, dur, a=0.004, r=0.12):
    n = int((dur + r) * SR)
    y = y[:n].copy() if len(y) >= n else np.concatenate([y, np.zeros((n - len(y), 2))])
    e = np.ones(n)
    k = int(a * SR)
    e[:k] = np.linspace(0, 1, k)
    j = int(dur * SR)
    e[j:] = np.cos(np.linspace(0, np.pi / 2, n - j)) ** 2
    return y * e[:, None]


def onset(x, th=0.03):
    """録音の頭の無音を切る"""
    a = np.argmax(np.abs(x).max(1) > th)
    return x[max(0, a - int(0.003 * SR)):]


_f = {}


def files(d, pat):
    k = (d, pat)
    if k not in _f:
        _f[k] = [(f, re.search(pat, f)) for f in sorted(os.listdir(d))]
        _f[k] = [(f, m) for f, m in _f[k] if m]
    return _f[k]


# VCSL の楽器は、名前が1オクターブ低くついている（測って確かめた）
def near(d, pat, note, notename=lambda s: midi(s) + 12):
    fs = files(d, pat)
    ks = [notename(m.group(1)) for _, m in fs]
    best = min(abs(k - note) for k in ks)
    c = [(f, k) for (f, _), k in zip(fs, ks) if abs(k - note) == best]
    f, k = c[int(rng.integers(len(c)))]
    path = os.path.join(d, f)
    return pitch(onset(load(path)), note - k - tuned(path, k))


RH = rhodes_regions()


def rhodes(n, vel, dur):
    r = next(r for r in RH if r[0] <= n <= r[1] and r[2] <= vel <= r[3])
    y = pitch(load(os.path.join(RHODES_DIR, r[5])), n - r[4])
    return sat(shape(y, dur, 0.003, 0.28), 1.25) * (0.35 + 0.65 * (vel / 127) ** 1.3)


def flatname(s):
    s = s.lower()
    base = {"c": 0, "d": 2, "e": 4, "f": 5, "g": 7, "a": 9, "b": 11}[s[0]] - (1 if "b" in s[1:-1] else 0)
    return base + (int(s[-1]) + 1) * 12


def bass(n, vel, dur):
    v = 1 + min(3, int(vel / 32))
    return shape(near(MB, rf"^([a-g]b?\d)_vl{v}_rr\d\.wav", n, flatname), dur, 0.003, 0.09) * (vel / 110)


W = os.path.join(VCSL, "Aerophones/Reed Aerophones/Tenor Saxophone")


def sax(n, vel, dur, vib=None):
    vib = dur > 0.75 if vib is None else vib
    y = near(W + "/Vibrato", r"Main_([A-G]#?\d)_var", n) if vib else near(W + "/Non-Vibrato", r"Main_([A-G]#?\d)_vl2", n)
    y = shape(y, dur, 0.03, 0.14)
    n1 = len(y)
    sw = np.linspace(0, 1, n1)
    g = (0.82 + 0.18 * np.sin(np.pi * sw)) if dur > 0.6 else np.ones(n1)
    return y * g[:, None] * (vel / 100)


vibes = lambda n, vel, dur: shape(near(VCSL + "/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets", rf"soft_([A-G]#?\d)_v{2 if vel > 70 else 1}_", n), dur, 0.003, 0.9) * (vel / 100)
KN = VCSL + "/Chordophones/Zithers/Upright Piano, Knight/Sustains"
piano = lambda n, vel, dur, rel=0.25: shape(near(KN, rf"Player_vl{2 if vel > 62 else 1}_rr1_([A-G]#?-?\d)\.wav", n), dur, 0.003, rel) * (vel / 100)


def one(d, pat, k=0):
    fs = files(VCSL + "/" + d, pat)
    return onset(load(os.path.join(VCSL, d, fs[k % len(fs)][0])), 0.02)


D = "Membranophones/Struck Membranophones/"
I = "Idiophones/Struck Idiophones/"


def kick(vel):
    n = int(0.34 * SR)
    t = np.arange(n) / SR
    f = 47 + 78 * np.exp(-t * 34)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 11.5)
    y = np.stack([y, y], 1) + lp(one(D + "Bass Drum 1", r"_v5_rr1")[:n], 900)[:n] * np.exp(-t * 16)[:, None] * 0.5
    return fade(sat(y, 1.7), 1, 40) * (vel / 110)


def snare(vel, k=0):
    y = one(D + "Snare Drum, Modern 1", r"HitSN_v6", k)[: int(0.26 * SR)]
    b = one(I + "Shaker, Small", r"Slap", k)[: int(0.2 * SR)]
    z = np.zeros((int(0.3 * SR), 2))
    z[: len(y)] += y
    z[: len(b)] += b * 0.25
    return fade(sat(lp(z, 8500), 1.5), 0, 110) * (vel / 110)


rim = lambda vel, k=0: fade(lp(one(D + "Snare Drum, Modern 1", r"stick_v1", k)[: int(0.16 * SR)], 4200), 0, 60) * (vel / 100)
hat = lambda vel, k=0: fade(lp(one(I + "Hi-Hat Cymbal", r"HitC_v2" if vel > 60 else r"HitC_v1", k)[: int(0.09 * SR)], 9000), 0, 50) * (vel / 100)
shk = lambda vel, k=0: fade(lp(one(I + "Shaker, Small", r"LowFaster_" + ("Down" if k % 2 == 0 else "Up"), k // 2)[: int(0.13 * SR)], 6000), 0, 40) * (vel / 100)

# ---------------------------------------------------------
#  和音：小節ごとに [(こま, ベース, ローズの声部)]
# ---------------------------------------------------------
Ab, G7, Cm, BbmEb, FmBb = (
    [(0, 32, [60, 63, 67, 70])],
    [(0, 31, [59, 63, 65, 68])],
    [(0, 36, [58, 62, 63, 67])],
    [(0, 34, [56, 60, 61, 65]), (8, 39, [55, 60, 61, 65])],
    [(0, 41, [56, 60, 63, 67]), (8, 34, [56, 60, 63, 65])],
)
SEC_A = [Ab, G7, Cm, BbmEb, Ab, G7, Cm, FmBb]
# 一段ずつ上がっていく（出世欲）：ラ♭・シ♭・ド・レ・ミ♭・ファ・ファ♯・ソ
SEC_B = [
    [(0, 32, [60, 63, 67, 70])], [(0, 34, [56, 60, 62, 67])], [(0, 36, [58, 62, 63, 67])], [(0, 38, [60, 65, 68, 72])],
    [(0, 39, [62, 65, 67, 70])], [(0, 41, [63, 67, 68, 72])], [(0, 42, [63, 66, 69, 72])], [(0, 43, [60, 65, 67, 72]), (8, 31, [59, 65, 68, 71])],
]
# 子守唄：4小節目で短調の和音（ラ♭m6）が一度だけ混ざる
SEC_C = [
    [(0, 39, [62, 65, 67, 70])], [(0, 31, [58, 62, 65, 70])], [(0, 32, [60, 63, 67, 70])], [(0, 32, [59, 63, 65, 70])],
    [(0, 31, [58, 62, 65, 67])], [(0, 36, [58, 62, 63, 67])], [(0, 41, [56, 60, 63, 67])], [(0, 34, [56, 60, 63, 65])],
]
FORM = [("A", 1), ("A", 2), ("B", 1), ("C", 1), ("A", 3), ("B", 2), ("A", 4)]
SECS = {"A": SEC_A, "B": SEC_B, "C": SEC_C}
bars = [("I", 1, i, SEC_A[i]) for i in range(4)]
for name, k in FORM:
    bars += [(name, k, i, c) for i, c in enumerate(SECS[name])]
bars += [("A", 1, i, SEC_A[i]) for i in range(2)]
assert len(bars) == TOTAL

# ---------------------------------------------------------
#  節（ソ・シ♭・ド からできている）。{小節: [(こま, 音, 長さ, 強さ)]}
# ---------------------------------------------------------
# 甘い節（2小節）と、そのこたえ
PINK = {0: [(2, 67, 1, 70), (3, 70, 2, 78), (6, 72, 4, 84), (11, 70, 1, 66), (12, 67, 4, 74)], 1: [(2, 68, 2, 72), (4, 67, 1.5, 66), (6, 65, 2, 70), (8, 63, 6, 78)]}
ANS1 = {2: [(3, 62, 1, 64), (4, 63, 1, 68), (5, 67, 3, 80), (9, 65, 1.5, 66), (11, 63, 1, 62), (12, 62, 4, 72)], 3: [(3, 60, 2, 66), (6, 65, 2, 74), (8, 67, 2, 72), (10, 65, 5, 76)]}
# 大人っぽい、間の多いこたえ
ANS2 = {6: [(4, 67, 2, 76), (7, 70, 1, 72), (8, 67, 3, 80), (13, 63, 2, 66)], 7: [(0, 60, 5, 74), (8, 63, 2, 70), (10, 65, 5, 78)]}
# 駆け上がる：一段ずつ。長く吹いて、最後の小節で止まる
RISE = {0: [(0, 55, 6, 78), (8, 58, 6, 80)], 1: [(0, 60, 10, 84)], 2: [(0, 58, 4, 78), (5, 62, 2, 80), (8, 63, 7, 84)], 3: [(0, 65, 10, 88)], 4: [(0, 67, 6, 90), (8, 70, 6, 92)], 5: [(0, 72, 11, 96)], 6: [(0, 72, 3, 92), (4, 69, 3, 88), (8, 72, 7, 94)], 7: [(0, 72, 4, 92), (5, 70, 1, 84), (6, 68, 5, 88)]}
# 子守唄：同じ ソ・シ♭・ド を、ゆっくり
LULLABY = {0: [(0, 67, 6, 74), (6, 70, 6, 78), (12, 72, 4, 76)], 1: [(0, 70, 10, 78), (10, 65, 6, 66)], 2: [(0, 67, 6, 72), (6, 63, 6, 68), (12, 60, 4, 64)], 3: [(0, 63, 8, 70), (8, 65, 8, 68)], 4: [(0, 67, 6, 76), (6, 70, 6, 80), (12, 75, 4, 82)], 5: [(0, 74, 10, 80), (10, 70, 6, 70)], 6: [(0, 72, 6, 76), (6, 68, 6, 70), (12, 67, 4, 66)], 7: [(0, 65, 13, 70)]}
octv = lambda ph, d, v=0: {b: [(k, n + d, l, x + v) for k, n, l, x in ns] for b, ns in ph.items()}


def rhodes_part(B):
    for b, (sec, k, i, chords) in enumerate(bars):
        for ci, (st, _, v) in enumerate(chords):
            ln = (chords[ci + 1][0] if ci + 1 < len(chords) else 16) - st
            if sec == "C":
                hits = [(0, ln - 0.5, 62)]
            elif sec == "I":
                hits = [(0, ln - 0.5, 70)]
            elif ln == 8:
                hits = [(0, 3, 80), (3, 4.4, 66)]
            elif sec == "B":
                hits = [(0, 3, 82), (3, 6, 70), (10, 5, 74)]
            else:
                hits = [(0, 3, 80), (3, 6.4, 66), (10, 5.4, 72)] if i % 2 == 0 else [(0, 6.4, 78), (10, 5.4, 70)]
            for h, d, vel in hits:
                roll = 0.022 if sec in "CI" and h == 0 else 0.006
                for j, n in enumerate(v):
                    y = rhodes(n, int(np.clip(vel + 10 + 3 * (j == 3) + rng.normal(0, 3), 30, 118)), d * S16)
                    B.add(y, at(b, st + h) + roll * j, 0.5, (j / 3 - 0.5) * 0.5)


def bass_part(B):
    for b, (sec, k, i, chords) in enumerate(bars):
        nxt = bars[b + 1][3][0][1] if b + 1 < len(bars) else 32
        if sec == "I" and i < 2:
            continue
        for ci, (st, r, _) in enumerate(chords):
            tgt = chords[ci + 1][1] if ci + 1 < len(chords) else nxt
            ln = (chords[ci + 1][0] if ci + 1 < len(chords) else 16) - st
            app = tgt - 1 if tgt > r or r - tgt > 6 else tgt + 1
            up = r + 12 if r < 35 else r + 7 if r < 40 else r - 5
            if sec in "CI":
                ns = [(0, r, ln - 1, 78)]
            elif ln == 8:
                ns = [(0, r, 4, 92), (6, app, 1.7, 74)]
            elif sec == "B":
                ns = [(0, r, 2.4, 98), (3, r, 2, 80), (6, up, 1.6, 84), (8, r, 2.4, 92), (11, r, 1.4, 76), (14, app, 1.8, 84)]
            else:
                ns = [(0, r, 4.6, 94), (6, r, 1, 58), (7, up, 2, 76), (10, r, 3, 84), (14, app, 1.8, 74)]
            for h, n, d, vel in ns:
                B.add(bass(n, float(np.clip(vel + rng.normal(0, 4), 30, 125)), d * S16), at(b, st + h, 0.004), 0.8)


def drum_part(B):
    for b, (sec, k, i, _) in enumerate(bars):
        if sec == "I":
            continue
        stop = sec == "B" and i == 7
        if sec == "C":
            B.add(kick(70), at(b, 0), 0.8)
            B.add(rim(60, b), at(b, 8, 0.008), 0.55, 0.15)
            for h in (4, 12):
                B.add(shk(46, h // 4), at(b, h), 0.4, -0.3)
            if i == 7:
                for h, v in ((12, 46), (13, 54), (14, 66), (15, 78)):
                    B.add(snare(v, h), at(b, h), 0.55)
            continue
        ks = [(0, 108), (7, 72), (10, 98)] if i % 2 == 0 else [(0, 108), (3, 66), (10, 98), (15, 62)]
        if sec == "B":
            ks = [(0, 110), (3, 76), (8, 84), (10, 100), (14, 70)]
        for h, v in ks:
            if stop and h > 4:
                continue
            B.add(kick(v + rng.normal(0, 3)), at(b, h), 0.95)
        for h, v in ((4, 100), (12, 104)):
            if stop and h == 12:
                continue
            B.add(snare(v + rng.normal(0, 3), b), at(b, h, 0.011), 0.72)
        for h, v in ((9, 28), (15, 32)) if i % 2 else ((6, 26),):
            if not stop:
                B.add(snare(v, b + h), at(b, h), 0.6)
        for h in range(0, 16, 2):
            if stop and h > 4:
                break
            B.add(hat((66 if h % 4 == 0 else 48) + rng.normal(0, 5), h // 2 + b), at(b, h), 0.42, 0.28)
        for h in range(16):
            if stop and h > 4:
                break
            B.add(shk((52 if h % 4 == 2 else 34) + rng.normal(0, 4), h), at(b, h), 0.3 if sec == "A" else 0.4, -0.34)


def play(B, ph, b0, ins, g=1.0, pan=0.0, late=0.0, **kw):
    for b, ns in ph.items():
        for k, n, l, v in ns:
            B.add(ins(n, float(np.clip(v + rng.normal(0, 3), 20, 120)), l * S16 * 1.02, **kw), at(b0 + b, k, late, 0.007), g, pan)


starts = {}
b0 = INTRO
for name, k in FORM:
    starts[name, k] = b0
    b0 += 8


def vibes_part(B):  # 甘い顔。base に入る（はじめから聞こえる）
    play(B, {1: PINK[0], 2: [(0, 67, 6, 60)]}, 0, vibes, 0.7, 0.2)
    for s, ph in ((("A", 1), {**PINK, **ANS2}), (("A", 3), PINK), (("A", 4), {**PINK, **ANS1}), (("A", 1, "end"), PINK)):
        play(B, ph, starts[s] if len(s) == 2 else INTRO + LOOP, vibes, 0.7, 0.2)
    play(B, LULLABY, starts["C", 1], vibes, 0.62, 0.15)


def climb_part(B):
    """駆け上がるピアノ：低い8分の連打が、一段ずつ上がる。A では、左手の短い合いの手だけ"""
    for b, (sec, k, i, chords) in enumerate(bars):
        if sec == "B":
            for ci, (st, r, v) in enumerate(chords):
                ln = (chords[ci + 1][0] if ci + 1 < len(chords) else 16) - st
                if i == 7 and st == 8:
                    continue
                for h in range(0, ln, 2):
                    if i == 7 and h > 4:
                        break
                    vel = 60 + i * 3 + (12 if h % 8 == 0 else 6 if h % 8 == 6 else 0)
                    n = v[(0, 1, 2, 1)[(h // 2) % 4]]
                    B.add(piano(n, vel, 1.7 * S16), at(b, st + h), 0.62, -0.12)
                    if h % 8 == 0:
                        B.add(piano(r + 12, vel + 4, 6 * S16), at(b, st + h), 0.55, -0.2)
                        B.add(piano(v[3], vel, 5 * S16), at(b, st + h), 0.5, 0.15)
        elif sec == "A" and k >= 2:
            _, r, v = chords[-1]
            if i % 4 in (1, 3):  # 節の切れ目に、短く下からのぼる
                for h, n in zip((11, 12, 13, 14), (v[0], v[1], v[2], v[3])):
                    B.add(piano(n, 58 + h, (3.4 if h == 14 else 1.2) * S16), at(b, h), 0.55, -0.1)
            elif i % 4 == 0:
                for n in (chords[0][1] + 12, chords[0][1] + 24):
                    B.add(piano(n, 62, 7 * S16), at(b, 0), 0.4, -0.15)
        elif sec == "C":
            for n in (chords[0][1] + 12, chords[0][2][1]):
                B.add(piano(n, 46, 12 * S16, 0.5), at(b, 0), 0.4, -0.1)


def lead_part(B):
    low = lambda ph, v=0: octv(ph, -12, v)
    g = 0.8
    play(B, low(ANS1, 6), starts["A", 1], sax, g, -0.04, 0.012)
    play(B, low({**PINK, **ANS2}, 8), starts["A", 2], sax, g, -0.04, 0.012)
    play(B, RISE, starts["B", 1], sax, g * 0.9, -0.04, 0.012)
    play(B, {4: [(0, 55, 6, 56), (6, 58, 6, 60), (12, 63, 4, 60)], 5: [(0, 62, 10, 62), (10, 58, 6, 54)], 6: [(0, 60, 6, 58), (6, 56, 6, 54), (12, 55, 4, 50)], 7: [(0, 53, 11, 54)]}, starts["C", 1], sax, g * 0.8, -0.04, 0.012)
    play(B, {**low(ANS1, 8), **ANS2}, starts["A", 3], sax, g * 0.92, -0.04, 0.012)
    play(B, RISE, starts["B", 2], sax, g * 0.95, -0.04, 0.012)
    play(B, {**low(PINK, 10), **low(ANS1, 4), 4: PINK[0], 5: PINK[1], 6: [(3, 62, 1, 80), (4, 63, 1, 82), (5, 67, 6, 90)], 7: [(0, 65, 3, 80), (4, 60, 2, 74), (8, 58, 6, 72)]}, starts["A", 4], sax, g * 0.88, -0.04, 0.012)


def bare_part():
    """うそが全部消えたあと。ピアノ一本。子守唄を、ゆっくり（72BPM）。最後は間をあけて、頭へ戻る"""
    s16 = 60 / 72 / 4
    bar = s16 * 16
    n = 17
    x = np.zeros((int((n * bar + 5) * SR), 2))

    def put(y, t, g, p=0):
        i = int(max(0, t) * SR)
        m = min(len(y), len(x) - i)
        x[i: i + m] += (panw(y, p) if p else y)[:m] * g

    for rep in range(2):
        for i, ch in enumerate(SEC_C):
            b = rep * 8 + i
            slow = 0.12 * bar if (rep, i) == (1, 7) else 0
            _, r, v = ch[0]
            arp = [(0, r + 12, 46), (4, v[0], 38), (8, v[1], 40), (12, v[2] if v[2] < 66 else v[0], 36)] if rep else [(0, r + 12, 46), (8, v[1], 38)]
            for h, nn, vel in arp:
                put(piano(nn, vel + rng.normal(0, 2), (16 - h) * s16 * 1.05, 0.6), b * bar + h * s16 + rng.normal(0, 0.012), 0.7, -0.15)
            for h, nn, l, vel in LULLABY[i]:
                put(piano(nn, vel - 12 + rng.normal(0, 2), l * s16 * 1.08, 0.6), b * bar + h * s16 + 0.018 + slow * (h / 16) + rng.normal(0, 0.012), 1.0, 0.1)
    return x, n * bar


# ---------------------------------------------------------
#  仕上げ
# ---------------------------------------------------------
def room(x, sec, wet, damp, seed):
    h = ir(sec, damp, 0.018, seed)
    w = np.stack([fftconvolve(x[:, c], h[:, c])[: len(x)] for c in range(2)], 1)
    return x + hp(w, 180) * wet


meter = pyloudnorm.Meter(SR)
lufs = meter.integrated_loudness
to = lambda x, l: x * 10 ** ((l - lufs(x)) / 20)


def shelf(x, f, db):
    """f より上を db だけ上げ下げする"""
    lo = lp(x, f, 1)
    return lo + (x - lo) * 10 ** (db / 20)


def render(name):
    global rng
    rng = np.random.default_rng(sum(map(ord, name)))
    B = Bus()
    dict(rhodes=rhodes_part, bass=bass_part, vibes=vibes_part, drums=drum_part, climb=climb_part, lead=lead_part)[name](B)
    off = [o for o in OFF if abs(o[1]) > 0.25]
    if off:
        print(name, "高さを直した録音:", off[:8])
    return B.x


def main():
    names = ["rhodes", "bass", "vibes", "drums", "climb", "lead"]
    with Pool(4) as pool:  # パートごとに、手分けして鳴らす
        parts = dict(zip(names, pool.map(render, names)))
    # 音色と響き（柔らかく。高いほうは丸める）
    P = parts
    trem = 1 + 0.10 * np.sin(2 * np.pi * np.arange(N) / SR / (BEAT * 2))[:, None] * np.array([1, -1])
    P["rhodes"] = room(shelf(shelf(hp(P["rhodes"], 120), 900, 6.0), 2600, 6.0) * trem, 1.3, 0.16, 4200, 3)
    P["bass"] = sat(shelf(hp(P["bass"], 48), 500, 6.0) * 1.1, 1.7)
    P["vibes"] = room(shelf(hp(P["vibes"], 200), 1200, 5.0), 2.4, 0.42, 5000, 5)
    P["drums"] = room(shelf(shelf(hp(P["drums"], 42), 220, 7.0), 2000, 4.0), 0.5, 0.12, 6500, 7)
    P["climb"] = room(shelf(shelf(hp(P["climb"], 90), 900, 6.0), 2500, 4.0), 1.2, 0.18, 5500, 9)
    P["lead"] = room(shelf(lp(hp(P["lead"], 140), 9500, 1), 1300, 4.0), 2.0, 0.30, 5000, 11)
    goal = dict(rhodes=-21.5, bass=-26.5, vibes=-28.0, drums=-23.0, climb=-25.5, lead=-21.5)
    for k in P:
        P[k] = to(P[k], goal[k])
    # 同じ基準でそろえる：全部足した曲が -17.5 LUFS、山は -1.2dB まで（層ごとに同じ倍率）
    full = sum(P.values())
    g = 10 ** ((-17.5 - lufs(full)) / 20)
    peak = np.abs(full * g).max()
    L = dict(base=P["rhodes"] + P["bass"] + P["vibes"], drums=P["drums"], climb=P["climb"], lead=P["lead"])
    # 全部鳴ったときの山をなめらかに抑える倍率を、どの層にも同じにかける
    e = np.abs(full * g).max(1)
    w = int(0.004 * SR)
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    lim = 10 ** (-1.5 / 20)
    gr = np.minimum(1, lim / np.maximum(uniform_filter1d(maximum_filter1d(e, w * 2), w), 1e-9))
    gr = uniform_filter1d(np.minimum.accumulate(gr[::-1])[::-1] * 0 + gr, w)
    end = int((TOTAL * BAR) * SR)
    first = None
    for k, x in {**L, "full": full}.items():
        y = (x * g * gr[:, None])[:end]
        if k == "base":
            a = np.argmax(np.abs(y).max(1) >= 0.002)
            first = a / SR
        write(k, fade(y, 0, 60))
    bx, blen = bare_part()
    bx = room(shelf(hp(bx, 70), 900, 6.0), 2.6, 0.4, 4200, 13)
    m = int(blen * SR)
    bx[: len(bx) - m] += bx[m:]  # 余韻は、輪の頭へ
    write("bare", to(bx[:m], -23.5))
    print(json.dumps(dict(bpm=BPM, introSec=(INTRO + 1) * BAR, loopSec=LOOP * BAR, leadSec=round(first, 5), peak_dB=round(20 * np.log10(peak), 1), bareSec=blen)))
    for k, x in {**P}.items():
        print(k, "LUFS", round(lufs(x * g), 1))


def write(name, y):
    p = os.path.join(TMP, f"ando-{name}.wav")
    sf.write(p, y, SR)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", p, *([] if name in ("base", "full") else ["-ac", "1"]), "-b:a", "128k" if name in ("base", "full") else "80k", os.path.join(OUT, f"ando-{name}.mp3")], check=True)


if __name__ == "__main__":
    main()
