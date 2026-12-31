# 写しを取り出す音（koe.js の wake。山は HIT = 1.94 秒）
#   2026/12/31 nitoka「うーん、まだ、できるよ。効果音込みで変える？オシャレな感じ。潜る音みたいな感じの優しい、アンニュイなオシャレな感じ？が好き。」「オシャレさかな」「先進的さも大事かな？」
#   どれも、細い光が集まってくるあいだは息のように静か → 山で、打つ瞬間のない低い響きがふくらんで、少し低くなりながら沈む（選んだ潜る音 press-2 と同じ形）
#   打つ音・太鼓・シンバル・砂嵐は使わない。素材は jRhodes3c（CC BY 4.0）と VCSL（CC0）だけ。どの人の曲ともぶつからないように、明るい・暗いを決める音（3度）は入れない
#   使い方：python3 -I tools/beat/extract_sfx.py <jRhodes3c のフォルダ> <VCSL のフォルダ> → docs/sfx/extract-6〜8.mp3 と、sfx-list.js
import glob, json, os, subprocess, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sfx_design as D
from sfx_design import SR, bp, fade, hp, load, lp, noise, pitch, reverb, rhodes, sine, sweep
import pyloudnorm, soundfile as sf

HIT, LEN = 1.94, 6.2
R = np.random.default_rng(5)
two = lambda x: x if x.ndim == 2 else np.repeat(x[:, None], 2, 1)
norm = lambda x: x / max(1e-9, np.abs(x).max())
NOTE = {"D#4": 63, "F#4": 66, "A#4": 70, "D5": 74}
G_ = {n: glob.glob(f"{D.VCSL}/Idiophones/Friction Idiophones/Wine Glasses/Sustains/Slow/*_{n}_Slow_1_Main.wav") or glob.glob(f"{D.VCSL}/Idiophones/Friction Idiophones/Wine Glasses/Sustains/Slow/*_{n}_Slow_2_Main.wav") for n in NOTE}


def add(m, x, at, g=1.0, pan=0.0):
    x = two(x); i = int(at * SR); n = min(len(x), len(m) - i)
    if n > 0: m[i:i + n] += x[:n] * g * np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)]) * 1.414


def hill(n, atk, rel, hold=0.0):  # ふくらんで、沈む
    t = np.arange(n) / SR
    return (np.sin(np.clip(t / atk, 0, 1) * np.pi / 2) ** 2 * np.exp(-np.clip(t - atk - hold, 0, None) / rel))[:, None]


def gather(n, k=3.0):  # 画面の線と同じ加速（二次曲線より、少し急）
    return (np.linspace(0, 1, n) ** k)[:, None]


def glass(m, sec):
    """こすったワイングラス。打つ音がなく、もともと息のようにふくらむ"""
    k = min(NOTE, key=lambda q: abs(NOTE[q] - 12 - m)); x = load(G_[k][0]); x = pitch(x, m - NOTE[k])
    a = np.abs(x).max(1); on = int(np.argmax(a > 0.25)); x = x[on:]  # こすり始めの雑音は使わない
    while len(x) < sec * SR:  # 足りなければ、重ねてつなぐ
        c = int(0.35 * SR); w = np.linspace(0, 1, c)[:, None]; x = np.concatenate([x[:-c], x[-c:] * (1 - w) + x[c:2 * c] * w, x[2 * c:]])
    return norm(x[:int(sec * SR)])


def sink(x, semis=-0.7, sec=2.6, wow=0.10):
    """少しずつ低くなりながら、テープのようにゆっくり揺れる"""
    n = len(x); t = np.arange(n) / SR; u = np.clip(t / sec, 0, 1)
    r = 2 ** ((semis * u * u * (3 - 2 * u) + wow * np.sin(2 * np.pi * 0.62 * t) * np.clip(t / 0.8, 0, 1)) / 12); p = np.cumsum(r); p = p[p < n - 2]
    return np.stack([np.interp(p, np.arange(n), x[:, c]) for c in (0, 1)], 1)


def threads(count=46, notes=(58, 65, 70, 72, 77), g=1.0):
    """細い光の一本ずつ：とても小さな、澄んだ音の糸。広い左右から、真ん中へ集まる。山に近づくほど、つまる"""
    m = np.zeros((int(LEN * SR), 2))
    for i in range(count):
        u = (i + R.random()) / count; at = HIT * (1 - (1 - u) ** 0.52) * 0.93; sec = 0.5; n = int(sec * SR); t = np.arange(n) / SR
        f = 440 * 2 ** ((R.choice(notes) - 69) / 12) * (1 + 0.002 * R.standard_normal()); x = np.sin(2 * np.pi * f * t + 0.5 * np.sin(2 * np.pi * f * 2.003 * t))[:, None] * hill(n, 0.14, 0.12)
        add(m, x, at, (0.12 + 0.88 * u ** 1.6) * g, (1 if R.random() < 0.5 else -1) * (0.9 * (1 - u) + 0.08))
    return m


def breath(g=1.0, f0=260, f1=1500):  # 息。山で、すっと引く
    n = int((HIT + 0.05) * SR); x = norm(bp(two(noise(HIT + 0.1)), f0, f1)[:n]) * gather(n, 3.4) * np.clip((n - np.arange(n)) / (0.12 * SR), 0, 1)[:, None]
    m = np.zeros((int(LEN * SR), 2)); add(m, x, 0, g); return m


def low(f=58.27, atk=0.16, rel=0.7):
    n = int(3.0 * SR); return fade(two(sine(f, 3.0))[:n] * hill(n, atk, rel), 2, 900)


def e6():
    """グラスの糸が集まって、ローズがふわっとひらいて沈む"""
    m = threads(g=0.075) + breath(0.16)
    n = int(HIT * SR)
    for k, p in ((58, -0.35), (65, 0.35), (70, 0)): add(m, lp(glass(k, HIT), 2200) * gather(n, 2.4) * np.clip((n - np.arange(n)) / (0.10 * SR), 0, 1)[:, None], 0, 0.20, p)
    c = np.zeros((int(4.2 * SR), 2))
    for i, k in enumerate((46, 53, 60, 65, 68)): add(c, rhodes(k, 74, 3.0, 1.0), 0.012 * i, 1 / (1 + 0.14 * i), (-1) ** i * 0.13 * i)
    c = sink(sweep(norm(c), 3000, 420, 2.0)) ; c = c * hill(len(c), 0.13, 1.5, 0.25); add(m, c, HIT - 0.05, 0.95)
    for k, p in ((53, -0.5), (60, 0.5)): g = glass(k, 3.4); add(m, sink(lp(g, 1500)) [: int(3.2 * SR)] * hill(int(3.2 * SR), 0.35, 1.1, 0.2)[: len(sink(lp(g, 1500))[: int(3.2 * SR)])], HIT - 0.05, 0.22, p)
    add(m, low(), HIT - 0.04, 0.34)
    return m, 3.0, 0.42, 3000, -19.0


def e7():
    """潜る音のなかま。ゴングの響きだけが、二回、ゆっくり寄せてくる"""
    m = breath(0.20, 200, 1100)
    g = norm(load(f"{D.VCSL}/Idiophones/Struck Idiophones/Gong 1/gong_p.wav")); g = g[int(0.42 * SR):]  # 打つ瞬間は使わない
    n = int(HIT * SR); r = g[:n][::-1]; add(m, lp(r, 900) * gather(n, 2.2) * np.clip((n - np.arange(n)) / (0.12 * SR), 0, 1)[:, None], 0, 0.42)
    for at, st, a, amp, p in ((HIT - 0.06, 0, 0.17, 1.0, -0.12), (HIT + 0.92, -5, 0.45, 0.55, 0.22)):
        x = sink(sweep(pitch(g, st), 2600, 330, 1.7), -0.8, 2.2); x = norm(x[:int(4.0 * SR)]); add(m, x * hill(len(x), a, 1.25, 0.2), at, amp, p)
    c = np.zeros((int(4.0 * SR), 2))
    for i, k in enumerate((46, 53, 60)): add(c, rhodes(k, 66, 2.6, 1.0), 0, 1 / (1 + 0.2 * i))
    c = sink(sweep(norm(c), 1500, 380, 1.5)); add(m, c * hill(len(c), 0.22, 1.2), HIT - 0.05, 0.42)
    add(m, low(), HIT - 0.04, 0.30)
    m = m + hp(m, 300) * 1.4  # スマホのスピーカーでも聞こえるように、入っている高めの成分だけ持ち上げる（潜る音と同じ）
    return m, 3.4, 0.40, 2400, -19.0


def e8():
    """グラスだけ。声のない合唱のように、澄んだ響きが重なって沈む"""
    m = threads(34, (65, 70, 77), 0.05) + breath(0.12)
    n = int(HIT * SR)
    for k, p in ((53, -0.4), (60, 0.4)): add(m, lp(glass(k, HIT), 1600) * gather(n, 2.0) * np.clip((n - np.arange(n)) / (0.14 * SR), 0, 1)[:, None], 0, 0.26, p)
    for i, (k, a, amp, p) in enumerate(((46, 0.15, 1.0, 0), (53, 0.17, 0.85, -0.35), (60, 0.20, 0.7, 0.35), (65, 0.28, 0.42, -0.6), (68, 0.42, 0.28, 0.6))):
        x = sink(sweep(glass(k, 4.2), 2400, 480, 2.4), -0.6, 3.0, 0.14); add(m, x * hill(len(x), a, 1.35, 0.3), HIT - 0.07, amp * 0.6, p)
    add(m, low(rel=0.9), HIT - 0.04, 0.42)
    return m, 3.4, 0.44, 2800, -19.0


meta = []
for k, f in (("6", e6), ("7", e7), ("8", e8)):
    m, rv, wet, damp, lufs = f()
    m = fade(lp(reverb(m, rv, wet, damp), 4200)[:int(LEN * SR)], 4, 1900)
    m *= 10 ** ((lufs - pyloudnorm.Meter(SR).integrated_loudness(m)) / 20)
    m = np.where(np.abs(m) > 0.7, np.sign(m) * (0.7 + 0.25 * np.tanh((np.abs(m) - 0.7) / 0.25)), m)
    wav = os.path.join(D.OUT, "_e.wav"); sf.write(wav, m.astype(np.float32), SR, subtype="PCM_16")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-c:a", "libmp3lame", "-b:a", "112k", os.path.join(D.OUT, f"extract-{k}.mp3")], check=True); os.remove(wav)
    meta.append({"n": k, "name": f.__doc__.strip(), "file": f"sfx/extract-{k}.mp3?v={D.VER}", "sec": round(len(m) / SR, 2)})
    F = np.abs(np.fft.rfft(m.mean(1))) ** 2; q = np.fft.rfftfreq(len(m), 1 / SR); db = lambda a: round(10 * np.log10(a + 1e-12), 1)
    e = lambda x, w=0.1: [np.sqrt(np.mean(x[int(a * SR):int((a + w) * SR)] ** 2)) for a in np.arange(0, len(m) / SR - w, w)]
    v = e(m); print(k, "いちばん大きい所", round(int(np.argmax(v)) * 0.1 + 0.05, 2), "秒  山", round(20 * np.log10(np.abs(m).max()), 1), " 250Hzより上", db(F[q > 250].sum() / F.sum()), " 1kHzより上", db(F[q > 1000].sum() / F.sum()), " 2kHzより上", db(F[q > 2000].sum() / F.sum()))
    print("   0.2秒ごと", " ".join(f"{20 * np.log10(a + 1e-9):.0f}" for a in e(m, 0.2)[::2]))
txt = open(D.LIST, encoding="utf-8").read(); head, rest = txt.split("window.SFX_LIST = ", 1); L = json.loads(rest.rstrip().rstrip(";"))
L["extract"] = [x for x in L["extract"] if x["n"] not in "678"] + meta
open(D.LIST, "w", encoding="utf-8").write(head + "window.SFX_LIST = " + json.dumps(L, ensure_ascii=False, indent=1) + ";\n")
