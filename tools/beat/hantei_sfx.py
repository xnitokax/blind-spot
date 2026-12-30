# 章の終わりの「シロ」「クロ」の表紙の音（docs/js/hantei.js の T とそろえる。2026/12/30 nitoka「おしゃれな演出入れるところじゃないの？笑笑」）
#   shiro … 光の線が下から走りあがって（逆回しのローズと息が、最後に急に近づく）、1.15 秒で画面が白くなり、ローズの和音がふわっとひらく
#   kuro  … 上から黒が落ちて（和音が、だんだん低くこもって落ちていく）、1.35 秒で着く。低い響きだけが残る
#   sen   … 言い分に線を引く。紙の上を、すっと
#   打つ音（アタック）は使わない。シンバル・太鼓も使わない。楽器は jRhodes3c・VCSL（CC0）だけ
#   使い方：python3 -I tools/beat/hantei_sfx.py <jRhodes3c のフォルダ> <VCSL のフォルダ> → docs/sfx/shiro-1・kuro-1・sen-1.mp3 と、sfx-list.js
import json, os, re, subprocess, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sfx_design as D
from sfx_design import SR, bp, fade, hp, lp, noise, resample, reverb, rhodes, sine
import pyloudnorm, soundfile as sf

T = {k: float(v) for k, v in re.findall(r"(\w+): ([\d.]+)", re.search(r"const T = {(.*?)}", open("docs/js/hantei.js", encoding="utf-8").read()).group(1))}
two = lambda x: x if x.ndim == 2 else np.repeat(x[:, None], 2, 1)


def add(m, x, at, g=1.0, pan=0.0):
    x = two(x); i = int(at * SR); n = min(len(x), len(m) - i)
    if n > 0: m[i:i + n] += x[:n] * g * np.array([1 - max(0, pan), 1 + min(0, pan)])


def swell(n, k=5.0):  # 画面の線と同じ加速（hantei.js の accel）
    u = np.linspace(0, 1, n); return ((np.exp(k * u) - 1) / (np.exp(k) - 1))[:, None]


def notes(ms, vel, dur, rel, roll, atk):
    """ローズの和音。頭の打つ音を消して、ふわっと入る"""
    m = np.zeros((int((dur + rel + 1) * SR), 2))
    for i, n in enumerate(ms):
        x = two(rhodes(n, vel, dur, rel)); k = int(atk * SR); x = x.copy(); x[:k] *= np.linspace(0, 1, k)[:, None] ** 1.5
        add(m, x, i * roll, 1 / (1 + 0.12 * i), (-1) ** i * 0.10 * i)
    return m


def shiro():
    L = T["up"]; m = np.zeros((int(4.6 * SR), 2)); n = int(L * SR)
    back = notes((56, 63, 70), 70, 1.6, 0.4, 0, 0.002)[:n][::-1]; add(m, lp(back / np.abs(back).max(), 2600) * swell(n, 3.2), 0, 0.70)
    air = bp(two(noise(L)), 380, 2400)[:n]; add(m, air / np.abs(air).max() * swell(n, 4.2), 0, 0.46)
    m[:n] *= np.clip((n - np.arange(n)) / (0.03 * SR), 0, 1)[:, None]
    c = notes((44, 51, 58, 63, 67, 70), 74, 2.6, 0.9, 0.018, 0.05); add(m, c / np.abs(c).max(), L - 0.02, 0.9)  # A♭ の、明るくひらいた和音
    s = two(sine(52, 1.6)); s = s * (np.clip(np.arange(len(s)) / SR / 0.06, 0, 1) * np.exp(-np.arange(len(s)) / SR / 0.45))[:, None]; add(m, s, L - 0.02, 0.32)
    a = bp(two(noise(1.4)), 500, 2200); a = a / np.abs(a).max() * (np.clip(np.arange(len(a)) / SR / 0.05, 0, 1) * np.exp(-np.arange(len(a)) / SR / 0.28))[:, None]; add(m, a, L - 0.02, 0.13)
    return fade(lp(reverb(m, 2.4, 0.36, 3200), 5200)[:int(4.6 * SR)], 3, 1100), -19.5


def kuro():
    L = T["down"]; m = np.zeros((int(5.0 * SR), 2)); n = int(L * SR)
    # 和音が、落ちながらこもっていく。落ちるほど速く
    c = notes((58, 65, 68, 73), 72, 2.6, 0.5, 0.0, 0.12); u = np.linspace(0, 1, n); r = 2 ** (-9 * swell(n, 4)[:, 0] / 12); pos = np.cumsum(r); pos = pos[pos < len(c) - 2]
    f = np.stack([np.interp(pos, np.arange(len(c)), c[:, k]) for k in (0, 1)], 1); f /= np.abs(f).max(); w = np.linspace(0, 1, len(f))[:, None] ** 1.5
    add(m, (lp(f, 2400) * (1 - w) + lp(f, 480) * w) * np.clip((len(f) - np.arange(len(f))) / (0.12 * SR), 0, 1)[:, None], 0, 0.6)
    air = bp(two(noise(L)), 160, 900)[:n]; add(m, air / np.abs(air).max() * swell(n, 4.6) * np.clip((n - np.arange(n)) / (0.05 * SR), 0, 1)[:, None], 0, 0.34)
    # 着いたあとは、低い響きだけ
    d = notes((34, 41, 46, 53), 78, 3.0, 1.0, 0.0, 0.07); add(m, lp(d / np.abs(d).max(), 1500), L - 0.03, 0.95)
    s = two(sine(58.3, 2.2)); s = s * (np.clip(np.arange(len(s)) / SR / 0.08, 0, 1) * np.exp(-np.arange(len(s)) / SR / 0.6))[:, None]; add(m, s, L - 0.03, 0.42)
    return fade(lp(reverb(m, 3.0, 0.40, 1800), 3200)[:int(5.0 * SR)], 3, 1300), -20.0


def sen():
    n = int(0.26 * SR); u = np.linspace(0, 1, n)
    x = bp(two(noise(0.3)), 520, 2300)[:n]; x = x / np.abs(x).max() * (np.clip(u / 0.7, 0, 1) ** 2.2 * np.clip((1 - u) / 0.10, 0, 1))[:, None]
    m = np.zeros((int(0.7 * SR), 2)); add(m, x, 0.0)
    return fade(lp(reverb(m, 0.5, 0.2, 2600), 3600)[:int(0.7 * SR)], 4, 200), None


meta = {}
for k, f, name in (("shiro", shiro, "光が走りあがって、和音がふわっとひらく"), ("kuro", kuro, "和音が落ちながらこもって、低い響きが残る"), ("sen", sen, "紙の上を、すっと")):
    m, lufs = f()
    m *= 10 ** ((lufs - pyloudnorm.Meter(SR).integrated_loudness(m)) / 20) if lufs else 10 ** (-23 / 20) / np.abs(m).max()
    m = np.where(np.abs(m) > 0.7, np.sign(m) * (0.7 + 0.25 * np.tanh((np.abs(m) - 0.7) / 0.25)), m)
    wav = os.path.join(D.OUT, "_h.wav"); sf.write(wav, m.astype(np.float32), SR, subtype="PCM_16")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-c:a", "libmp3lame", "-b:a", "112k", os.path.join(D.OUT, f"{k}-1.mp3")], check=True); os.remove(wav)
    meta[k] = [{"n": "1", "name": name, "file": f"sfx/{k}-1.mp3?v={D.VER}", "sec": round(len(m) / SR, 2)}]
    F = np.abs(np.fft.rfft(m.mean(1))) ** 2; q = np.fft.rfftfreq(len(m), 1 / SR); db = lambda a: round(10 * np.log10(a), 1)
    print(k, "山", round(20 * np.log10(np.abs(m).max()), 1), "250Hzより上", db(F[q > 250].sum() / F.sum()), "1kHzより上", db(F[q > 1000].sum() / F.sum()), "2kHzより上", db(F[q > 2000].sum() / F.sum()))
    print("  ", " ".join(f"{a:.2f}:{20 * np.log10(np.sqrt(np.mean(bp(m, 250, 4000)[int(a * SR):int((a + .15) * SR)] ** 2)) + 1e-9):.0f}" for a in np.arange(0, len(m) / SR - .15, .15)))
txt = open(D.LIST, encoding="utf-8").read(); head, rest = txt.split("window.SFX_LIST = ", 1); L = json.loads(rest.rstrip().rstrip(";")); L.update(meta)
open(D.LIST, "w", encoding="utf-8").write(head + "window.SFX_LIST = " + json.dumps(L, ensure_ascii=False, indent=1) + ";\n")
