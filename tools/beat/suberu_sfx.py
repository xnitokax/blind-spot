# はじまりの「終わらない名前」が、左から右へすべる音（docs/js/oku.js の slide。パソコンだけ）
#   2027/1/1 nitoka「ここ、真ん中から始まるの気持ち悪いから、左に出てて、右にSE込みでスライドして、左にチャットかな」
#   画面と同じ速さの山で鳴る：だんだん速くなって（音もふくらんで、左から右へ動いて）、やわらかく止まる → 着いた所で、低い響きがふくらんで沈む。打つ音なし
#   速さの形（u^2.4 × (1-u)^0.9・1.5秒・下の行ほど 0.24秒まで遅れる）は、oku.js の CURVE・T_S・LAG と同じ。どちらかを変えたら、もう片方も
#   素材は、ここで計算した音と jRhodes3c（CC BY 4.0）・VCSL（CC0）だけ
#   使い方：tools/oto.sh python -I tools/beat/suberu_sfx.py → docs/sfx/suberu-1〜3.mp3 と、sfx-list.js
import json, os, subprocess, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sfx_design as D
from sfx_design import SR, bp, fade, hp, lp, noise, reverb, rhodes, sine, sweep
from denki import tone, hz
import pyloudnorm, soundfile as sf

T, LAG, LEN = 1.5, 0.24, 4.6
R = np.random.default_rng(27)
two = lambda x: x if x.ndim == 2 else np.repeat(x[:, None], 2, 1)
norm = lambda x: x / max(1e-9, np.abs(x).max())
N = int(LEN * SR); t = np.arange(N) / SR


def vel(lag=0.0):
    u = np.clip((t - lag) / T, 0, 1); return u ** 2.4 * (1 - u) ** 0.9


V = np.mean([vel(LAG * i / 11) for i in range(12)], 0); V /= V.max()   # 画面ぜんぶの速さ（0〜1）
X = np.cumsum(V); X /= X[-1]                                            # 画面ぜんぶの場所（0 左 〜 1 右）
PEAK = np.argmax(V) / SR


def pan(x, wide=0.75):
    a = ((X * 2 - 1) * wide + 1) * np.pi / 4; m = two(x)[:N].mean(1); return np.stack([m * np.cos(a), m * np.sin(a)], 1) * 1.414


def air(lo, hi, k=1.5):
    """すれる空気。速いほど、明るく・大きい"""
    x = two(noise(LEN + 0.1))[:N]; a, b = bp(x, lo, hi), bp(x, lo * 0.55, hi * 0.5); w = (V ** 1.3)[:, None]
    return pan((a * w + b * (1 - w)) * (V ** k)[:, None])


def names(count=150, g=1.0):
    """名前が、行ごとに通りすぎる、さらさら"""
    m = np.zeros((N, 2)); c = np.cumsum(V ** 1.2); c /= c[-1]
    for _ in range(count):
        i = int(np.searchsorted(c, R.random())); f = R.uniform(420, 1350); n = int(0.09 * SR); q = np.arange(n) / SR
        x = bp(noise(0.14), f * 0.8, f * 1.3)[:n]; x = x[:, 0] if x.ndim == 2 else x; x = norm(x) * np.clip(q / 0.012, 0, 1) * np.exp(-q / 0.022)
        p = (np.clip(X[i] * 2 - 1 + R.uniform(-0.3, 0.3), -1, 1) + 1) * np.pi / 4; j = min(n, N - i); m[i:i + j] += x[:j, None] * np.array([np.cos(p), np.sin(p)]) * R.uniform(0.2, 1) ** 1.5
    return norm(m) * g


def hill(n, atk, rel, hold=0.0):
    q = np.arange(n) / SR; return (np.sin(np.clip(q / atk, 0, 1) * np.pi / 2) ** 2 * np.exp(-np.clip(q - atk - hold, 0, None) / rel))[:, None]


def put(m, x, at, g, p=0.0):
    x = two(x); i = int(at * SR); n = min(len(x), N - i); m[i:i + n] += x[:n] * g * np.array([np.cos((p + 1) * np.pi / 4), np.sin((p + 1) * np.pi / 4)]) * 1.414


def low(m, g, f=58.27, at=PEAK):  # いちばん下。奥のうなり（oku-soko）と同じ高さ
    x = two(sine(f, 2.6)); put(m, fade(x * hill(len(x), 0.30, 0.6), 2, 700), at, g, 0.2)


def s1():
    """さらさらと通りすぎて、低いローズがふくらんで沈む"""
    m = norm(air(260, 1500)) * 0.50 + names(g=0.34); c = np.zeros((int(3.0 * SR), 2))
    for i, k in enumerate((46, 53, 58, 65)): x = two(rhodes(k, 62, 2.8, 1.0)); n = min(len(x), len(c)); c[:n] += x[:n] / (1 + 0.25 * i)
    c = sweep(norm(c), 1700, 380, 1.5); put(m, c * hill(len(c), 0.26, 0.85, 0.1), PEAK + 0.10, 0.60, 0.30); low(m, 0.30)
    return m, 2.4, 0.30, 2200


def s2():
    """空気だけ。すーっと抜けて、奥で低くふくらむ"""
    m = norm(air(200, 1150, 1.25)) * 0.62; low(m, 0.55); low(m, 0.30, 87.4, PEAK + 0.08); x = tone(hz(53), 2.6, "koe"); put(m, lp(x, 900) * hill(len(x), 0.34, 0.6), PEAK + 0.05, 0.16, 0.35)
    return m, 2.8, 0.34, 1700


def s3():
    """低いうなりが、画面といっしょに動いて、和音にひらく"""
    f = 58.27 * 2 ** ((V * 5) / 12); ph = 2 * np.pi * np.cumsum(f) / SR
    u = sum(np.sin(ph * h + h) * a for h, a in ((1, 1), (2, 0.7), (3, 0.5), (4, 0.34), (6, 0.16), (8, 0.07))) * V ** 0.8
    m = norm(pan(lp(two(u), 1100))) * 0.52 + norm(air(240, 1200)) * 0.26
    for i, k in enumerate((46, 53, 60, 65)): x = tone(hz(k), 2.6, "koe"); put(m, lp(x, 1300) * hill(len(x), 0.28 + 0.05 * i, 0.7), PEAK + 0.08, 0.24 / (1 + 0.3 * i), 0.2 + 0.1 * (-1) ** i * i)
    return m, 2.6, 0.32, 1900


meta = []
for k, f in (("1", s1), ("2", s2), ("3", s3)):
    m, rv, wet, damp = f(); m = m + hp(m, 300) * 0.5  # ノートパソコンの小さいスピーカーでも聞こえるように、入っている高めの成分を持ち上げる
    m = fade(lp(reverb(m, rv, wet, damp), 3600)[:N], 20, 1500); m *= 10 ** ((-20.5 - pyloudnorm.Meter(SR).integrated_loudness(m)) / 20)
    wav = os.path.join(D.OUT, "_s.wav"); sf.write(wav, np.clip(m, -0.95, 0.95).astype(np.float32), SR, subtype="PCM_16")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-c:a", "libmp3lame", "-b:a", "112k", os.path.join(D.OUT, f"suberu-{k}.mp3")], check=True); os.remove(wav)
    meta.append({"n": k, "name": f.__doc__.strip(), "file": f"sfx/suberu-{k}.mp3?v={D.VER}", "sec": round(LEN, 2)})
    e = lambda c: " ".join(f"{20 * np.log10(np.sqrt(np.mean(c[int(a * SR):int((a + 0.2) * SR)] ** 2)) + 1e-9):.0f}" for a in np.arange(0, 3.4, 0.2))
    print(k, "速さの山", round(PEAK, 2), "秒　山", round(20 * np.log10(np.abs(m).max()), 1), "\n  左", e(m[:, 0]), "\n  右", e(m[:, 1]))
txt = open(D.LIST, encoding="utf-8").read(); head, rest = txt.split("window.SFX_LIST = ", 1); L = json.loads(rest.rstrip().rstrip(";")); L["suberu"] = meta
open(D.LIST, "w", encoding="utf-8").write(head + "window.SFX_LIST = " + json.dumps(L, ensure_ascii=False, indent=1) + ";\n")
