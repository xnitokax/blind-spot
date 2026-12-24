# =========================================================
#  三部の効果音：本物の楽器の録音を組み合わせて、雰囲気で作る（2 回目の作り方）
#    2026/12/24 nitoka「Breakもうちょい頑張ってほしい」「ローズが全体的に小さく聞こえるんかな」
#      「人に近づいたときの音とか、スキャン系の音がいいのにない。使う楽器をいっぱい変えたりしたり、もっと全部雰囲気重視で作ってほしい」
#      「シンバルはでかすぎ。耳痛いかなぁ」「ゲームの雰囲気に合ったやつ作って！」
#    好み：柔らかく・ふんわり・低め。高い音・ピコピコ・コミカル・鋭いアタックは苦手
#    方針：
#      ・シンバルは使わない。どの音も高いほうを丸める（耳が痛くならないように）
#      ・ローズは、スマホのスピーカーでも聞こえる中くらいの高さで鳴らす（低すぎると小さく聞こえる）
#      ・曲と同じ A♯マイナー。夜の街・端末・ジャズの雰囲気
#    素材：
#      ・ローズ：jRhodes3c（Jeffrey Learman。CC BY 4.0。曲と同じ）
#      ・ほか：VCSL（Versilian Community Sample Library。CC0）https://github.com/sgossner/VCSL
#    使い方：python3 -I tools/beat/sfx_design.py <jRhodes3c-looped-flac-sfz のフォルダ> <VCSL のフォルダ>
#      → docs/sfx/<効果音>-<候補>.mp3 と docs/js/sfx-list.js
# =========================================================
import json
import os
import re
import subprocess
import sys
import time

import numpy as np
import pyloudnorm
import soundfile as sf
from scipy.signal import butter, fftconvolve, sosfilt

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "docs", "sfx")
LIST = os.path.join(ROOT, "docs", "js", "sfx-list.js")
SR = 44100
VER = time.strftime("%Y%m%d%H%M")
RHODES_DIR = sys.argv[1] if len(sys.argv) > 1 else "/home/user/sfzinstruments/jlearman.jrhodes3c/jRhodes3c-looped-flac-sfz"
VCSL = sys.argv[2] if len(sys.argv) > 2 else "/home/user/sgossner/vcsl"
rng = np.random.default_rng(11)
NAMES12 = "C C# D D# E F F# G G# A A# B".split()


def midi(name):
    m = re.match(r"([A-G]#?)(-?\d)", name)
    return NAMES12.index(m.group(1)) + (int(m.group(2)) + 1) * 12


# ---------------------------------------------------------
#  道具：読みこみ・高さを変える・フィルター・響き
# ---------------------------------------------------------
_cache = {}


def load(path):
    if path not in _cache:
        try:
            x, sr = sf.read(path, dtype="float64", always_2d=True)
        except Exception:
            raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"], capture_output=True).stdout
            x, sr = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64), SR
        if x.shape[1] == 1:
            x = np.repeat(x, 2, 1)
        if sr != SR:
            x = resample(x, sr / SR)
        x = x / max(1e-9, np.max(np.abs(x)))
        x = fade(x, 0, 25)  # 録音の終わりが切れていても、ぷつっとならないように
        _cache[path] = x
    return _cache[path]


def resample(x, ratio):
    """ratio > 1 で高く・短く"""
    n = int(len(x) / ratio)
    pos = np.arange(n) * ratio
    return np.stack([np.interp(pos, np.arange(len(x)), x[:, c]) for c in range(x.shape[1])], 1)


def pitch(x, semis):
    return x if semis == 0 else resample(x, 2 ** (semis / 12))


def sos(kind, f, order=2):
    return butter(order, f, kind, fs=SR, output="sos")


def lp(x, f, o=2):
    return sosfilt(sos("low", f, o), x, axis=0)


def hp(x, f, o=2):
    return sosfilt(sos("high", f, o), x, axis=0)


def bp(x, f0, f1, o=2):
    return sosfilt(sos("band", [f0, f1], o), x, axis=0)


def pad(x, sec):
    return np.concatenate([x, np.zeros((int(sec * SR), 2))])


def ir(sec, damp=4500, pre=0.015, seed=3):
    r = np.random.default_rng(seed)
    n = int(sec * SR)
    t = np.arange(n) / SR
    out = []
    for _ in range(2):
        z = r.standard_normal(n) * np.exp(-6.9 * t / sec)
        z = lp(z[:, None], damp)[:, 0] * 0.6 + lp(z[:, None], damp * 0.35)[:, 0] * 0.4
        z = np.concatenate([np.zeros(int(pre * SR)), z])
        out.append(z / np.sqrt(np.sum(z ** 2)))
    return np.stack(out, 1)


def reverb(x, sec=1.8, wet=0.25, damp=4500):
    h = ir(sec, damp)
    y = pad(x, sec + 0.05)
    w = np.stack([fftconvolve(y[:, c], h[:, c])[: len(y)] for c in range(2)], 1)
    w = hp(w, 150)
    return y * (1 - wet * 0.4) + w * wet


def sweep(x, f0, f1, sec, kind="low", q=1.0, curve=1.0):
    """時間とともにフィルターの位置を動かす（low：こもらせる・晴らす、band：うなりが動く）"""
    hop, win = 512, 2048
    n = len(x)
    y = np.zeros_like(x)
    ws = np.zeros(n)
    w = np.hanning(win)
    fr = np.fft.rfftfreq(win, 1 / SR)
    for s in range(0, n, hop):
        seg = x[s: s + win]
        if len(seg) < 8:
            break
        k = min(1.0, (s / SR) / max(sec, 1e-3)) ** curve
        f = f0 * (f1 / f0) ** k
        buf = np.zeros((win, 2))
        buf[: len(seg)] = seg
        F = np.fft.rfft(buf * w[:, None], axis=0)
        if kind == "low":
            g = 1 / np.sqrt(1 + (fr / f) ** 4)
        else:
            g = np.exp(-0.5 * (np.log2(np.maximum(fr, 1) / f) / (0.35 / q)) ** 2)
        F *= g[:, None]
        z = np.fft.irfft(F, n=win, axis=0)
        e = min(win, n - s)
        y[s: s + e] += z[:e]
        ws[s: s + e] += w[:e]
    return y / np.maximum(ws, 1e-3)[:, None]


def tape_stop(x, sec, end=0.35, curve=1.4):
    n = len(x)
    rate = np.ones(n * 3)
    k = int(sec * SR)
    rate[:k] = 1 + (end - 1) * (np.linspace(0, 1, k) ** curve)
    rate[k:] = end
    pos = np.cumsum(rate)
    pos = pos[pos < n - 1]
    y = np.stack([np.interp(pos, np.arange(n), x[:, c]) for c in range(2)], 1)
    return fade(y, 0, 80)


def fade(x, a_ms, r_ms):
    x = x.copy()
    a, r = int(a_ms * SR / 1000), int(r_ms * SR / 1000)
    if a:
        x[:a] *= (np.linspace(0, 1, a) ** 2)[:, None]
    if r and r < len(x):
        x[-r:] *= (np.cos(np.linspace(0, np.pi / 2, r)) ** 2)[:, None]
    return x


def env(x, pts):
    """[(秒, 大きさ), ...] で大きさを描く"""
    t = np.arange(len(x)) / SR
    ts, vs = zip(*pts)
    return x * np.interp(t, ts, vs)[:, None]


def sumx(*xs):
    """長さの違う音を足す"""
    n = max(len(x) for x in xs)
    out = np.zeros((n, 2))
    for x in xs:
        out[: len(x)] += x
    return out


def cut(x, sec):
    return x[: int(sec * SR)]


def sat(x, drive=1.5):
    return np.tanh(x * drive) / np.tanh(drive)


def panw(x, p):
    """p：-1 左 〜 1 右"""
    a = (p + 1) * np.pi / 4
    return x * np.array([np.cos(a), np.sin(a)]) * 1.414


def noise(sec, color="pink"):
    n = int(sec * SR)
    w = rng.standard_normal((n, 2))
    if color == "pink":
        F = np.fft.rfft(w, axis=0)
        f = np.fft.rfftfreq(n, 1 / SR)
        F /= np.sqrt(np.maximum(f, 20))[:, None]
        w = np.fft.irfft(F, n=n, axis=0)
    return w / np.max(np.abs(w))


def sine(f, sec, f1=None, curve=1.0):
    n = int(sec * SR)
    t = np.linspace(0, 1, n)
    fr = f if f1 is None else f * (f1 / f) ** (t ** curve)
    y = np.sin(2 * np.pi * np.cumsum(np.full(n, fr) if np.isscalar(fr) else fr) / SR)
    return np.stack([y, y], 1)


class Mix:
    def __init__(self, sec):
        self.x = np.zeros((int(sec * SR), 2))

    def add(self, y, t=0.0, g=1.0, p=0.0):
        """足す。入れ物が足りなければ伸ばす（途中で切れて「ぷつっ」とならないように）"""
        if p:
            y = panw(y, p)
        i = int(t * SR)
        if i < 0:
            y, i = y[-i:], 0
        if i + len(y) > len(self.x):
            self.x = np.concatenate([self.x, np.zeros((i + len(y) - len(self.x), 2))])
        self.x[i: i + len(y)] += y * g
        return self


# ---------------------------------------------------------
#  楽器
# ---------------------------------------------------------
def _rhodes_regions():
    sfz = open(os.path.join(RHODES_DIR, "_jRhodes-stereo-looped.sfz"), encoding="utf-8", errors="ignore").read()
    out = []
    names = "c c# d d# e f f# g g# a a# b".split()

    def key(s):
        m = re.match(r"([a-g]#?)(-?\d+)", s.lower())
        return names.index(m.group(1)) + (int(m.group(2)) + 1) * 12

    for block in sfz.split("<region>")[1:]:
        d = dict(re.findall(r"(\w+)=(\S+)", block))
        if "sample" in d:
            out.append((key(d["lokey"]), key(d["hikey"]), int(d.get("lovel", 1)), int(d.get("hivel", 127)), key(d["pitch_keycenter"]), d["sample"]))
    return out


RH = None


def rhodes(m, vel=90, dur=1.0, rel=0.4):
    """本物のローズ一音。少しだけ歪ませて倍音を足す（スマホでも聞こえるように）"""
    global RH
    RH = RH or _rhodes_regions()
    r = next(r for r in RH if r[0] <= m <= r[1] and r[2] <= vel <= r[3])
    x = load(os.path.join(RHODES_DIR, r[5]))
    y = pitch(x, m - r[4])
    y = cut(y, dur + rel)
    y = pad(y, max(0, dur + rel - len(y) / SR))
    e = np.ones(len(y))
    s = int(dur * SR)
    e[s:] = np.linspace(1, 0, len(y) - s) ** 2
    y = y * e[:, None] * (0.3 + 0.7 * (vel / 127) ** 1.4)
    return sat(y, 1.3)


def chord(ms, vel=90, dur=1.2, roll=0.012, rel=0.5):
    m = Mix(dur + rel + roll * len(ms) + 0.1)
    for i, n in enumerate(ms):
        m.add(rhodes(n, vel - i * 3, dur, rel), i * roll, 1 / np.sqrt(len(ms)), p=(i / max(1, len(ms) - 1) - 0.5) * 0.5)
    return m.x


def vc(rel_dir, pattern, note=None, pick=0):
    """VCSL の録音を探す。note があれば、いちばん近い高さの録音を選んで、その高さに直す"""
    d = os.path.join(VCSL, rel_dir)
    files = sorted(f for f in os.listdir(d) if re.search(pattern, f))
    if not files:
        raise FileNotFoundError(rel_dir + " " + pattern)
    if note is None:
        return load(os.path.join(d, files[min(pick, len(files) - 1)]))
    best = None
    for f in files:
        m = re.search(r"_([A-G]#?\d)_", f)
        if not m:
            continue
        k = midi(m.group(1))
        if best is None or abs(k - note) < abs(best[0] - note):
            best = (k, f)
    return pitch(load(os.path.join(d, best[1])), note - best[0])


V = "Idiophones/Struck Idiophones/"
M = "Membranophones/Struck Membranophones/"
vib = lambda n, v=1: vc(V + "Vibraphone/Soft Mallets", f"_v{v}_", n)
vib_bow = lambda n: vc(V + "Vibraphone/Bowed", r"\.wav", n)
marimba = lambda n, v="med": vc(V + "Marimba", f"_{v}_", n)
# カリンバ（ムビラ）は共鳴板のビビりがじりじり鳴るので、高いほうを丸める
kalimba = lambda n: lp(vc("Idiophones/Plucked Idiophones/Kalimba, Tanzania", r"\.wav", n), 3000, 2)
glass = lambda n: vc("Idiophones/Friction Idiophones/Wine Glasses/Sustains/Slow", r"\.wav", n)
chime = lambda n: vc(V + "Hand Chimes", r"\.wav", n)
tbell = lambda n: vc(V + "Tubular Bells 2", "_v2_", n)
harp = lambda n, v="mf": vc("Chordophones/Composite Chordophones/Concert Harp", f"_{v}", n)
fmpiano = lambda n, v=2: vc("Electrophones/TX81Z/FM Piano", f"_vl{v}", n)
gong = lambda name: vc(V + "Gong 1", name)
timp = lambda v=3, k=1: vc(M + "Timpani 1/Hit", f"Timpani{k}_Hit_v{v}")
timp_roll = lambda k=3: vc(M + "Timpani 1/Roll", f"Timpani{k}_Roll_v5")
bdrum = lambda name: vc(M + "Bass Drum 2", name)
slit = lambda lo=True, v=2: vc(V + "Slit Drum", f"LogDrum{'Lo' if lo else 'Hi'}_MedM_v{v}")
frame = lambda name="HDrumL_Hit_v3_rr1": vc(M + "Frame Drum", name)
ocean = lambda k=1: vc("Membranophones/Other Membranophones/Ocean Drum", f"Sus_{k}")

# A♯マイナー。中くらいの高さの和音（スマホでも聞こえる）
Am9 = [58, 61, 65, 68, 72]  # A♯3 C♯4 F4 G♯4 C5
Am9_lo = [46, 56, 60, 61, 65]  # A♯2 G♯3 C4 C♯4 F4
Bmaj9 = [59, 63, 66, 70, 73]  # B3 D♯4 F♯4 A♯4 C♯5
F7sus = [53, 58, 63, 66]  # F3 A♯3 D♯4 F♯4
SCALE = [58, 60, 61, 63, 65, 66, 68, 70, 72, 73]


def whoosh(sec, f0, f1, curve=1.0, q=0.8, src=None):
    """風・波の音を帯で動かす（オーシャンドラムの録音か、ピンクノイズ）"""
    x = src if src is not None else noise(sec + 0.2)
    x = cut(x, sec + 0.2)
    x = pad(x, max(0, sec + 0.2 - len(x) / SR))
    y = sweep(x, f0, f1, sec, "band", q, curve)
    return env(y, [(0, 0), (sec * 0.6, 1), (sec, 0.6), (sec + 0.2, 0)])


def ticks(sec, rate, note=48, decay=True, src="fm"):
    """スキャンの粒：低く、こもった「とっ、とっ」（ピコピコにならないよう、低い音・短い・丸める）"""
    m = Mix(sec + 0.5)
    k = 0
    t = 0.0
    while t < sec:
        g = (1 - t / sec) ** 0.7 if decay else 1
        n = note + [0, 7, 3, 12, 5][k % 5]
        y = cut(fmpiano(n, 1) if src == "fm" else kalimba(n), 0.08)
        m.add(fade(y, 5, 45), t, 0.5 * g, p=np.sin(k * 1.7) * 0.5)
        k += 1
        t += 1 / rate
    return lp(m.x, 1500)


def grains(src, sec, rate, gl=0.05, pitches=(0,), spread=0.6):
    """録音を細かい粒にして、まく（データを読むような音）"""
    m = Mix(sec + gl + 0.1)
    n = int(sec * rate)
    for i in range(n):
        st = rng.integers(0, max(1, len(src) - int(gl * SR * 2)))
        g = src[st: st + int(gl * SR)]
        g = pitch(g, rng.choice(pitches))
        g = g * np.hanning(len(g))[:, None]
        m.add(g, i / rate + rng.uniform(0, 0.4 / rate), 0.5, p=rng.uniform(-spread, spread))
    return m.x


def heartbeat(t0=0.0, gap=0.28, g=1.0):
    """心臓の音：大太鼓をこもらせた二つ打ち"""
    m = Mix(t0 + gap + 1.0)
    h = lp(bdrum("hit_mp1"), 220, 2)
    m.add(h, t0, g)
    m.add(h, t0 + gap, g * 0.7)
    return m.x


def sub(f0, f1, sec):
    return env(sine(f0, sec, f1, 0.6), [(0, 0), (0.01, 1), (sec, 0)])


# ---------------------------------------------------------
#  効果音（名前は聞きくらべのページに出る）
# ---------------------------------------------------------
def press_1():
    m = Mix(1.6)
    m.add(whoosh(0.45, 1400, 260, src=ocean(1)), 0, 0.5)
    m.add(sweep(rhodes(58, 92, 0.5, 0.6), 3500, 380, 0.5), 0.03, 0.9)
    m.add(sub(110, 55, 0.35), 0.03, 0.25)
    return reverb(m.x, 1.2, 0.2)


def press_2():
    m = Mix(1.4)
    m.add(slit(True, 2), 0, 0.9)
    m.add(rhodes(65, 80, 0.25, 0.4), 0.0, 0.45, p=0.2)
    m.add(sub(90, 60, 0.25), 0, 0.2)
    return reverb(m.x, 1.0, 0.18)


def press_3():
    c = chord([58, 65, 68, 72], 92, 0.55, 0.01, 0.5)
    c = sweep(c, 5000, 420, 0.6)
    return reverb(c, 1.5, 0.22)


def press_4():
    m = Mix(1.4)
    m.add(tape_stop(cut(fmpiano(58, 2), 0.7), 0.55, 0.5), 0, 0.7)
    m.add(whoosh(0.4, 900, 200), 0, 0.35)
    return reverb(lp(m.x, 3000), 1.2, 0.2)


def show_1():
    m = Mix(2.4)
    rev = reverb(chord(Am9, 80, 0.4, 0.008, 0.3), 1.0, 0.5)[::-1]
    rev = rev[-int(0.32 * SR):]
    m.add(fade(rev, 150, 0), 0, 0.5)
    t = 0.32
    m.add(chord(Am9, 112, 0.6, 0.006, 0.6), t, 1.0)
    m.add(frame(), t, 0.6)
    m.add(bdrum("hit_mf1"), t, 0.4)
    return reverb(m.x, 1.6, 0.22)


def show_2():
    m = Mix(2.4)
    sw = reverb(sumx(vib(70) * 0.8, vib(65) * 0.6), 1.4, 0.6)[::-1]
    sw = sw[-int(0.45 * SR):]
    m.add(fade(sw, 200, 0), 0, 0.6)
    t = 0.45
    for i, n in enumerate([58, 65, 70]):
        m.add(marimba(n, "loud"), t + i * 0.008, 0.5, p=(i - 1) * 0.4)
    m.add(kalimba(73), t + 0.02, 0.35, p=0.5)
    m.add(rhodes(46, 100, 0.6), t, 0.6)
    return reverb(m.x, 1.6, 0.25)


def show_3():
    m = Mix(2.6)
    notes = [46, 49, 53, 56, 58, 61, 65, 68]
    for i, n in enumerate(notes):
        m.add(harp(n, "mf"), i * 0.035, 0.32, p=(i / 7 - 0.5) * 0.8)
    t = len(notes) * 0.035
    m.add(chord(Am9, 104, 0.7, 0.006, 0.6), t, 0.85)
    return reverb(lp(m.x, 7000), 1.8, 0.25)


def show_4():
    # スクラッチ風：ローズの和音を、レコードを前後に動かすように
    c = chord(Am9, 108, 0.6, 0.004, 0.4)
    n = len(c)
    t = np.arange(int(0.42 * SR)) / SR
    pos = (0.06 + 0.05 * np.sin(2 * np.pi * 5.2 * t) * np.exp(-t * 2)) * SR
    pos = np.clip(pos, 0, n - 2)
    scr = np.stack([np.interp(pos, np.arange(n), c[:, ch]) for ch in range(2)], 1)
    scr = lp(fade(scr, 5, 30), 2500)
    m = Mix(2.2)
    m.add(scr, 0, 0.7)
    m.add(c, 0.42, 1.0)
    m.add(frame("HDrumL_HitMuted_v3_rr1"), 0.42, 0.6)
    return reverb(m.x, 1.3, 0.2)


def add_1():
    m = Mix(1.8)
    m.add(kalimba(65), 0, 0.8, p=-0.2)
    m.add(kalimba(70), 0.11, 0.7, p=0.2)
    return reverb(m.x, 1.4, 0.25)


def add_2():
    m = Mix(2.0)
    m.add(marimba(65, "med"), 0, 0.6, p=-0.2)
    m.add(vib(65), 0, 0.4, p=-0.2)
    m.add(marimba(72, "med"), 0.1, 0.5, p=0.2)
    m.add(vib(72), 0.1, 0.35, p=0.2)
    return reverb(m.x, 1.6, 0.25)


def add_3():
    m = Mix(1.8)
    for i, n in enumerate([61, 65, 70]):
        m.add(rhodes(n, 84 - i * 4, 0.35, 0.4), i * 0.07, 0.6, p=(i - 1) * 0.35)
    return reverb(m.x, 1.4, 0.24)


def add_4():
    m = Mix(2.6)
    m.add(whoosh(0.3, 400, 1600), 0, 0.25)
    m.add(chime(61), 0.18, 0.7)
    m.add(rhodes(49, 70, 0.4, 0.6), 0.18, 0.35)
    return reverb(lp(m.x, 6000), 1.8, 0.25)


def break_1():
    # 吸いこむ → どん（大太鼓・ティンパニ・低い和音）→ ゴングの余韻
    m = Mix(4.6)
    pre = 0.32
    sw = reverb(chord(Am9_lo, 90, 0.5, 0.01, 0.4), 1.6, 0.7)[::-1]
    m.add(fade(sw[-int(pre * SR):], 180, 0), 0, 0.55)
    m.add(whoosh(pre, 300, 1800, curve=2), 0, 0.3)
    m.add(bdrum("hit_ff"), pre, 0.9)
    m.add(timp(4, 2), pre, 0.7)
    m.add(chord(Am9_lo, 118, 1.6, 0.004, 1.0), pre, 0.9)
    m.add(sub(70, 38, 1.2), pre, 0.45)
    m.add(lp(pitch(gong("gong_mf"), -5), 1800), pre + 0.05, 0.35)
    return reverb(m.x, 2.4, 0.22, 3500)


def break_2():
    # 崩れる：和音がどん → 細かく途切れて、テープが止まるように落ちていく
    m = Mix(4.0)
    hit = chord(Am9_lo, 120, 1.4, 0.004, 0.5)
    m.add(hit, 0, 0.9)
    m.add(bdrum("hit_f"), 0, 0.8)
    m.add(frame(), 0, 0.5)
    tail = tape_stop(cut(chord(F7sus, 100, 1.6, 0.004, 0.4), 1.8), 1.4, 0.3)
    gate = np.ones(len(tail))
    t = np.arange(len(tail)) / SR
    rate = 14 - 10 * np.minimum(1, t / 1.4)
    gate *= (np.sin(2 * np.pi * np.cumsum(rate) / SR) > -0.2) * 0.85 + 0.15
    gate = np.convolve(gate, np.ones(200) / 200, "same")
    m.add(lp(tail * gate[:, None], 2600), 0.35, 0.6)
    m.add(sub(80, 35, 1.6), 0, 0.4)
    return reverb(m.x, 2.0, 0.2, 3500)


def break_3():
    # バンドの決め「ジャン、ジャーン」＋ティンパニ
    m = Mix(4.2)
    for t0, c, v, g in [(0, [59, 63, 66, 70], 104, 0.7), (0.28, Am9_lo, 122, 1.0)]:
        m.add(chord(c, v, 0.18 if t0 == 0 else 1.6, 0.004, 0.3 if t0 == 0 else 1.0), t0, g)
        m.add(bdrum("hit_f" if t0 else "hit_mf1"), t0, 0.7 * g)
        m.add(frame("HDrumL_HitMuted_v3_rr1" if t0 == 0 else "HDrumL_Hit_v3_rr1"), t0, 0.5)
    m.add(timp(4, 1), 0.28, 0.6)
    m.add(sub(62, 40, 1.0), 0.28, 0.35)
    m.add(lp(vib_bow(58), 2500), 0.6, 0.25)
    return reverb(m.x, 2.2, 0.22, 3800)


def break_4():
    # ティンパニの連打がふくらんで → ゴング（低く下げて、こもらせる）
    m = Mix(5.0)
    roll = cut(timp_roll(3), 0.45)
    m.add(env(roll, [(0, 0.1), (0.45, 1)]), 0, 0.5)
    t = 0.45
    m.add(lp(pitch(gong("gong_fff"), -7), 1500), t, 0.8)
    m.add(bdrum("hit_ff"), t, 0.8)
    m.add(chord([46, 53, 58, 61], 120, 2.0, 0.004, 1.2), t, 0.7)
    m.add(sub(58, 36, 1.5), t, 0.45)
    return reverb(m.x, 2.6, 0.2, 3000)


def blind_1():
    # 時間が止まる：和音ごとテープが止まり → 弓でこすったビブラフォンが低く残る → 心臓が一つ
    m = Mix(5.5)
    c = sumx(chord(Am9, 100, 1.4, 0.006, 0.4), vib(70) * 0.3)
    m.add(tape_stop(cut(c, 1.6), 1.1, 0.25), 0, 0.9)
    m.add(env(lp(pitch(vib_bow(58), -12), 1600), [(0, 0), (0.6, 1), (3.5, 0.6), (4.8, 0)]), 0.6, 0.5)
    m.add(heartbeat(1.6, 0.3), 0, 0.55)
    return reverb(m.x, 3.0, 0.35, 3000)


def blind_2():
    # 吸いこまれる：ゴングとワイングラスの逆回し → 無音 → 低い「とん」
    m = Mix(4.8)
    g = reverb(lp(pitch(gong("gong_mf"), -3), 3000), 2.0, 0.5)
    gl = reverb(lp(pitch(glass(66), -12), 2500), 2.0, 0.6)
    sw = sumx(cut(g, 2.4) * 0.7, cut(gl, 2.4) * 0.8)
    sw = fade(sw[::-1], 600, 40)
    m.add(sw, 0, 0.8)
    m.add(lp(slit(True, 3), 900), 2.75, 0.8)
    m.add(sub(70, 45, 0.6), 2.75, 0.3)
    return reverb(m.x, 2.2, 0.25, 2500)


def blind_3():
    # 水の中：和音がこもって沈み、低いうなりが脈打つ
    m = Mix(5.0)
    c = chord(Bmaj9, 96, 2.6, 0.01, 1.0)
    m.add(sweep(c, 6000, 160, 2.0, curve=0.6), 0, 1.0)
    pulse = sine(58.27, 3.2)
    pulse = pulse * (0.5 + 0.5 * np.sin(2 * np.pi * 1.4 * np.arange(len(pulse)) / SR) ** 2)[:, None]
    m.add(env(pulse, [(0, 0), (0.5, 1), (2.6, 0.8), (3.2, 0)]), 0.2, 0.35)
    m.add(sweep(cut(ocean(2), 3.0), 900, 120, 2.2, curve=0.6), 0, 0.3)
    return reverb(m.x, 2.8, 0.3, 2500)


def blind_4():
    # かん一つ（チューブラーベルを低く）、響きがゆっくり下がっていく
    m = Mix(5.5)
    b = lp(pitch(tbell(70), -12), 3500)
    b = reverb(b, 3.2, 0.55, 3000)
    b = tape_stop(cut(b, 5.0), 4.5, 0.7, 2.0)
    m.add(b, 0, 1.0)
    m.add(lp(timp(2, 3), 600), 0, 0.4)
    return m.x


def miss_1():
    m = Mix(1.4)
    m.add(rhodes(58, 78, 0.35, 0.3), 0, 0.6, p=-0.2)
    m.add(rhodes(59, 70, 0.35, 0.3), 0.015, 0.55, p=0.2)
    return reverb(lp(m.x, 2200), 1.0, 0.15)


def miss_2():
    m = Mix(1.4)
    m.add(slit(True, 2), 0, 0.7)
    m.add(pitch(slit(True, 1), -3), 0.16, 0.6)
    return reverb(lp(m.x, 2500), 1.0, 0.15)


def miss_3():
    m = Mix(1.6)
    m.add(marimba(64, "soft"), 0, 0.7, p=-0.2)
    m.add(marimba(58, "soft"), 0.13, 0.7, p=0.2)
    return reverb(m.x, 1.2, 0.2)


def miss_4():
    m = Mix(1.4)
    m.add(frame("HDrumL_HitMuted_v2_rr1"), 0, 0.7)
    m.add(env(sine(73.4, 0.45, 61.7, 0.7), [(0, 0), (0.01, 1), (0.45, 0)]), 0, 0.35)
    m.add(lp(fmpiano(46, 1), 900), 0, 0.4)
    return reverb(m.x, 1.0, 0.15)


def human_1():
    # 心臓の音 → あたたかい和音（弓でこするビブラフォン＋ローズ）がふくらむ
    m = Mix(5.0)
    m.add(heartbeat(0, 0.3), 0, 0.8)
    for i, n in enumerate([58, 65, 68]):
        m.add(env(vib_bow(n), [(0, 0), (1.2, 1), (3.0, 0.7), (3.8, 0)]), 0.5 + i * 0.08, 0.35, p=(i - 1) * 0.4)
    m.add(chord([46, 56, 60, 61, 65], 70, 2.2, 0.06, 1.0), 0.9, 0.5)
    return reverb(m.x, 2.6, 0.3, 3500)


def human_2():
    # ワイングラスの和音（1 オクターブ下げる）がゆっくりふくらむ
    m = Mix(5.0)
    for i, n in enumerate([58, 61, 65, 68]):
        g = lp(pitch(glass(n + 12), -12), 3000)
        m.add(env(cut(g, 4.0), [(0, 0), (1.4, 1), (3.0, 0.8), (4.0, 0)]), i * 0.12, 0.35, p=(i / 3 - 0.5) * 0.7)
    m.add(rhodes(46, 64, 2.5, 1.0), 0.6, 0.4)
    return reverb(m.x, 2.8, 0.3, 3500)


def human_3():
    # ハープがゆっくり上がって、ローズが包む
    m = Mix(5.0)
    for i, n in enumerate([46, 53, 58, 61, 65, 68, 72]):
        m.add(harp(n, "mf"), i * 0.16, 0.38, p=(i / 6 - 0.5) * 0.8)
    m.add(chord([58, 61, 65, 68], 72, 2.0, 0.05, 1.2), 0.5, 0.55)
    return reverb(lp(m.x, 6500), 2.6, 0.3, 3500)


def human_4():
    # 息をする：波の音を、息を吸って吐くように → ローズとビブラフォン
    m = Mix(5.0)
    br = bp(cut(ocean(3), 2.6), 250, 1600)
    m.add(env(br, [(0, 0), (0.9, 1), (1.1, 0.8), (2.4, 0)]), 0, 0.45)
    m.add(rhodes(58, 76, 2.0, 1.0), 1.0, 0.5)
    m.add(vib(65), 1.05, 0.35, p=0.3)
    m.add(vib(70), 1.25, 0.25, p=-0.3)
    return reverb(m.x, 2.6, 0.3, 3500)


def extract_1():
    # スキャン：低いうなりが帯ごと上下に走り、こもった粒が刻む
    m = Mix(3.0)
    n = noise(2.4)
    sc = sweep(n, 220, 1800, 1.0, "band", 1.6)
    sc2 = sweep(sc[::-1].copy(), 1800, 220, 1.0, "band", 1.6)
    m.add(env(sc, [(0, 0), (0.2, 1), (1.0, 1), (1.2, 0)]), 0, 0.35)
    m.add(env(sc2, [(0, 0), (0.2, 1), (1.0, 1), (1.2, 0)]), 1.0, 0.3)
    m.add(ticks(1.8, 12, 48), 0.05, 0.8)
    m.add(rhodes(58, 84, 0.6, 0.8), 1.9, 0.6)
    return reverb(lp(m.x, 5000), 1.6, 0.22)


def extract_2():
    # データを読む：カリンバとマリンバの細かい粒がまかれて → 和音にまとまる
    m = Mix(3.2)
    src = np.concatenate([kalimba(n) [: int(0.3 * SR)] for n in [58, 61, 65, 68]])
    gr = grains(src, 1.4, 26, 0.04, pitches=(0, 3, 7, 12), spread=0.7)
    m.add(env(gr, [(0, 0), (0.3, 1), (1.2, 0.8), (1.5, 0)]), 0, 0.7)
    m.add(chord([58, 65, 68, 72], 92, 0.8, 0.02, 0.8), 1.35, 0.75)
    return reverb(lp(m.x, 6000), 1.8, 0.25)


def extract_3():
    # 光の線が走る：波の音が上がっていき、弓でこすったビブラフォンが上がる → 「とん」
    m = Mix(3.2)
    m.add(whoosh(1.2, 200, 2200, curve=1.6, src=ocean(1)), 0, 0.5)
    bow = vib_bow(58)
    bow = cut(resample(bow, 1.0), 1.3)
    t = np.arange(len(bow)) / SR
    pos = np.cumsum(2 ** (np.minimum(t / 1.2, 1) * 7 / 12)) - 1
    pos = pos[pos < len(vib_bow(58)) - 1]
    up = np.stack([np.interp(pos, np.arange(len(vib_bow(58))), vib_bow(58)[:, c]) for c in range(2)], 1)
    m.add(env(lp(up, 3000), [(0, 0), (0.6, 1), (1.2, 1), (1.3, 0)]), 0, 0.4)
    m.add(slit(False, 2), 1.25, 0.5)
    m.add(rhodes(65, 86, 0.5, 0.8), 1.25, 0.5)
    return reverb(m.x, 1.8, 0.25)


def extract_4():
    # 走査線：ローズの和音がふるえながら速くなり、ぴたっと止まる
    c = chord(Am9, 90, 1.6, 0.01, 0.3)
    t = np.arange(len(c)) / SR
    rate = 3 + 14 * np.minimum(1, t / 1.4) ** 1.5
    tr = 0.55 + 0.45 * np.sin(2 * np.pi * np.cumsum(rate) / SR)
    c = c * tr[:, None]
    c = env(c, [(0, 0.3), (1.4, 1), (1.5, 1), (1.62, 0)])
    m = Mix(3.0)
    m.add(c, 0, 0.9)
    m.add(sweep(noise(1.5), 300, 1500, 1.4, "band", 1.2) * 0.25, 0, 1)
    m.add(frame("HDrumL_HitMuted_v3_rr1"), 1.55, 0.6)
    m.add(rhodes(58, 90, 0.3, 0.5), 1.55, 0.5)
    return reverb(m.x, 1.5, 0.22)


SFX = [
    ("press", "1", "水に潜る（ローズがこもって沈む）", press_1),
    ("press", "2", "スリットドラムの「とん」", press_2),
    ("press", "3", "ローズの和音が沈む", press_3),
    ("press", "4", "FM ピアノのテープが止まる", press_4),
    ("show", "1", "吸いこんで、ローズの和音でキメ", show_1),
    ("show", "2", "ビブラフォンの逆回し → マリンバの和音", show_2),
    ("show", "3", "ハープのグリッサンド → ローズ", show_3),
    ("show", "4", "スクラッチ → ローズの和音", show_4),
    ("add", "1", "カリンバ2音", add_1),
    ("add", "2", "マリンバ＋ビブラフォン2音", add_2),
    ("add", "3", "ローズの3音", add_3),
    ("add", "4", "ハンドチャイムが書きこまれる", add_4),
    ("break", "1", "吸いこんで どん（大太鼓・ティンパニ・ゴング）", break_1),
    ("break", "2", "どん → 途切れながら崩れ落ちる", break_2),
    ("break", "3", "バンドの決め「ジャン、ジャーン」", break_3),
    ("break", "4", "ティンパニの連打 → 低いゴング", break_4),
    ("blind", "1", "時間が止まる（テープが止まり、心臓が一つ）", blind_1),
    ("blind", "2", "ゴングとグラスの逆回しに吸いこまれる", blind_2),
    ("blind", "3", "水の中に沈む", blind_3),
    ("blind", "4", "低い鐘の響きが、ゆっくり下がる", blind_4),
    ("miss", "1", "ローズの半音ずれ", miss_1),
    ("miss", "2", "スリットドラムが下がる", miss_2),
    ("miss", "3", "マリンバが下がる", miss_3),
    ("miss", "4", "こもった太鼓と低いうなり", miss_4),
    ("human", "1", "心臓の音 → あたたかい和音", human_1),
    ("human", "2", "ワイングラスの和音がふくらむ", human_2),
    ("human", "3", "ハープが上がって、ローズが包む", human_3),
    ("human", "4", "息をする → ローズとビブラフォン", human_4),
    ("extract", "1", "スキャン（うなりが上下に走る）", extract_1),
    ("extract", "2", "データを読む（粒がまとまる）", extract_2),
    ("extract", "3", "光の線が走る", extract_3),
    ("extract", "4", "走査線（ふるえて、ぴたっと止まる）", extract_4),
]

# そろえる大きさ（LUFS。人の耳の感じ方に近い測り方）。崩した・予測の外は大きく、外れ・記録が増えたは控えめ
# 長さの上限（秒）。録音の響きが長く残りすぎないよう、ここまでに自然に消す
MAXSEC = {"press": 1.8, "show": 2.8, "add": 2.2, "break": 4.5, "blind": 5.5, "miss": 1.8, "human": 5.0, "extract": 3.8}
LUFS = {"press": -17, "show": -16, "add": -19, "break": -13, "blind": -15, "miss": -20, "human": -17, "extract": -17}


def finish(x, maxsec):
    """高いほうを丸めて（耳が痛くならないように）、うしろの響きが消えたところで切る。長すぎる響きは maxsec までに消す"""
    x = lp(x, 8500, 2)
    x = x - lp(hp(x, 4000), 12000) * 0.35  # 4k より上を少し下げる
    x = hp(x, 35, 2)
    e = np.max(np.abs(x), 1)
    th = e.max() * 10 ** (-54 / 20)
    k = 512
    last = max(i for i in range(0, len(e), k) if e[i: i + k].max() > th)
    x = x[: min(len(x), last + 2 * k)]
    n = int(maxsec * SR)
    if len(x) > n:
        x = x[:n].copy()
        a = int(n * 0.55)
        x[a:] *= (np.cos(np.linspace(0, np.pi / 2, n - a)) ** 2)[:, None]
    return fade(x, 2, 120)


def main():
    os.makedirs(OUT, exist_ok=True)
    meter = pyloudnorm.Meter(SR)
    for f in os.listdir(OUT):
        if f.endswith(".mp3"):
            os.remove(os.path.join(OUT, f))
    meta = {}
    for key, cand, name, fn in SFX:
        x = finish(fn(), MAXSEC[key])
        loud = meter.integrated_loudness(pad(x, 0.4))
        x = x * 10 ** ((LUFS[key] - loud) / 20)
        pk = np.max(np.abs(x))
        if pk > 0.89:  # 頭の山だけ、やわらかく抑える
            x = 0.89 * np.tanh(x / 0.89)
        tag = f"{key}-{cand}"
        wav = os.path.join(OUT, f"_{tag}.wav")
        sf.write(wav, x.astype(np.float32), SR, subtype="PCM_16")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-c:a", "libmp3lame", "-b:a", "128k", os.path.join(OUT, f"{tag}.mp3")], check=True)
        os.remove(wav)
        sec = len(x) / SR
        meta.setdefault(key, []).append({"n": cand, "name": name, "file": f"sfx/{tag}.mp3?v={VER}", "sec": round(sec, 2)})
        print(f"{tag:10s} {sec:5.2f}s  {meter.integrated_loudness(pad(x, 0.4)):6.1f} LUFS  peak {20 * np.log10(np.max(np.abs(x))):5.1f} dB  {name}")
    with open(LIST, "w", encoding="utf-8") as f:
        f.write("// 三部の効果音の候補（tools/beat/sfx_design.py が書き出す。手で直さない）\n")
        f.write("window.SFX_LIST = " + json.dumps(meta, ensure_ascii=False, indent=1) + ";\n")
    print(LIST)


if __name__ == "__main__":
    main()
