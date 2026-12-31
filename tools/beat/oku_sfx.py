# はじまりの「終わらない」画面の音（docs/js/oku.js・koe.js の SND.oku）
#   2026/12/31 nitoka「早くなくてもいい。ゆっくり、異常さがあってもいいかなって。終わらないとか。」
#   回し続ける音が3つ（つなぎ目が分からないように、ぐるっと一周する形で作る。8秒）
#     soko … 底の、低いうなり　sara … 名前が流れる、さらさら　zawa … 流れの奥の、人のざわめき（何を言っているかは、分からない）
#   tsubu … 名前が一つ出るときの、小さな「とっ」（8通りを 0.25 秒おきに並べた）
#   kazu … 件数の字になる音（一度だけ。3.0 秒で、打つ音なしに、低くひらく）→ 聞きくらべに出す
#   声のもとは、三部の声（docs/voice/koe。VOICEVOX。クレジットは画面に出ている）。ほかは、ここで作った音だけ
#   使い方：python3 -I tools/beat/oku_sfx.py <jRhodes3c のフォルダ> <VCSL のフォルダ>
import glob, json, os, subprocess, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sfx_design as D
from sfx_design import SR, bp, fade, hp, lp, noise, reverb, sine
from denki import tone, hz
import pyloudnorm, soundfile as sf
from scipy.signal import resample_poly

P = 8 * SR
R = np.random.default_rng(31)
two = lambda x: x if x.ndim == 2 else np.repeat(x[:, None], 2, 1)
rms = lambda x: np.sqrt(np.mean(x ** 2)) + 1e-12


def ring(m, x, at, g=1.0, pan=0.0):  # 終わりまで来たら、頭に戻って足す
    x = two(x) * g * np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)]) * 1.414
    i = (int(at * SR) + np.arange(len(x))) % len(m); np.add.at(m, i, x)


def around(f, m, **k):  # 効果を、一周ぶん余分にかけてから切り出す
    return f(np.concatenate([m, m, m]))[len(m):2 * len(m)]


def soko():
    t = np.arange(P) / SR; m = np.zeros((P, 2)); q = lambda f: round(f * 8) / 8  # 8秒でぴったり回る高さだけ
    for f, g, w in ((58.25, 1.0, 1), (58.5, 0.7, 2), (87.25, 0.55, 1), (116.5, 0.42, 3), (117.0, 0.34, 2), (174.75, 0.22, 1), (233.0, 0.14, 2), (247.0, 0.05, 1)):
        for c in (0, 1): m[:, c] += g * np.sin(2 * np.pi * q(f) * t + c * 0.9 + f) * (0.72 + 0.28 * np.sin(2 * np.pi * w * t / 8 + c * 2.1 + f))
    a = np.zeros((P, 2))
    for i in range(16): n = int(1.6 * SR); ring(a, bp(two(noise(1.6)), 180, 620)[:n] * np.hanning(n)[:, None], i * 0.5, 0.6 + 0.4 * R.random(), R.uniform(-0.7, 0.7))
    return m / np.abs(m).max() + 0.55 * a / np.abs(a).max(), -27


def grain(sec, lo, hi, dec):
    n = int(sec * SR); t = np.arange(n) / SR; x = bp(noise(sec + 0.05), lo, hi)[:n]; x = x[:, 0] if x.ndim == 2 else x
    return x / np.abs(x).max() * np.clip(t / 0.004, 0, 1) * np.exp(-t / dec)


def sara():
    m = np.zeros((P, 2))
    for _ in range(1500): f = R.uniform(420, 1500); ring(m, grain(0.07, f * 0.75, f * 1.35, 0.014), R.uniform(0, 8), R.uniform(0.15, 1) ** 2, R.uniform(-0.9, 0.9))
    a = np.zeros((P, 2))
    for i in range(32): n = int(0.9 * SR); ring(a, bp(two(noise(0.9)), 300, 1300)[:n] * np.hanning(n)[:, None], i * 0.25, R.uniform(0.5, 1), R.uniform(-0.8, 0.8))
    m = m / np.abs(m).max() + 0.30 * a / np.abs(a).max()
    return around(lambda x: lp(x, 2600), m), -28


def voices(k=26):
    F = sorted(glob.glob("docs/voice/koe/*.mp3")); R.shuffle(F); out = []
    for f in F[:k]:
        x = np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", f, "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True).stdout, np.float32)
        if len(x) > SR: out.append(x / rms(x))
    return out


def zawa():
    V = voices(); m = np.zeros((P, 2))
    for _ in range(420):  # 短く切って、低くして、逆さも混ぜて、重ねる。言葉には聞こえない
        x = V[R.integers(len(V))]; n = int(R.uniform(0.22, 0.55) * SR); i = R.integers(0, max(1, len(x) - n)); g = x[i:i + n]; r = 2 ** (R.uniform(-7, -2) / 12)
        g = np.interp(np.arange(0, len(g) - 1, r), np.arange(len(g)), g); g = (g[::-1] if R.random() < 0.4 else g) * np.hanning(len(g)); ring(m, g, R.uniform(0, 8), R.uniform(0.3, 1), R.uniform(-1, 1))
    m = around(lambda x: hp(lp(x, 1500), 160), m); m = around(lambda x: reverb(x, 2.2, 0.55, 1600)[:len(x)], m)
    return m / np.abs(m).max(), -29


def tsubu():
    m = np.zeros((2 * SR, 2))
    for i in range(8):
        f = 620 + 60 * ((i * 5) % 8); x = grain(0.12, f * 0.8, f * 1.3, 0.016); n = len(x); t = np.arange(n) / SR
        b = np.sin(2 * np.pi * (150 + 8 * (i % 3)) * t) * np.clip(t / 0.006, 0, 1) * np.exp(-t / 0.026); a = int((0.25 * i + 0.01) * SR); m[a:a + n] += (0.55 * x + 0.6 * b)[:, None]
    return lp(m, 2400) / np.abs(m).max(), None


def kazu():
    """名前の流れが高まって、低い響きがゆっくりひらく。どこか落ちつかない"""
    HIT, L = 3.0, 8.5; m = np.zeros((int(L * SR), 2)); n = int(HIT * SR); u = np.linspace(0, 1, n)[:, None]
    up = u ** 2.6 * np.clip((n - np.arange(n)) / (0.30 * SR), 0, 1)[:, None]
    s, z = [two(f()[0]) for f in (sara, zawa)]
    m[:n] += s[:n] / rms(s) * 0.050 * up + z[:n] / rms(z) * 0.075 * up
    a = bp(two(noise(HIT + 0.1)), 200, 1300)[:n]; m[:n] += a / np.abs(a).max() * 0.20 * up
    k = int(5.4 * SR); t = np.arange(k) / SR
    for i, (p, atk, g) in enumerate(((34, 0.30, 1.0), (41, 0.36, 0.8), (46, 0.45, 0.62), (53, 0.60, 0.5), (60, 0.8, 0.34), (59, 1.7, 0.13))):  # 最後の一つだけ、遅れて、半音ずれて重なる
        x = tone(hz(p), 5.4, "koe" if p > 40 else "kikai")[:k]; e = np.sin(np.clip(t / atk, 0, 1) * np.pi / 2) ** 2 * np.exp(-np.clip(t - atk - 0.5, 0, None) / 1.5)
        x = lp(x, 1700) * e[:, None] * g * np.array([1 - 0.12 * (-1) ** i * i, 1 + 0.12 * (-1) ** i * i]) * 0.34; j = int((HIT - 0.18) * SR); w = min(k, len(m) - j); m[j:j + w] += x[:w]
    b = two(sine(58.27, 4.0)); tb = np.arange(len(b)) / SR; b = b * (np.sin(np.clip(tb / 0.25, 0, 1) * np.pi / 2) ** 2 * np.exp(-np.clip(tb - 0.5, 0, None) / 0.9))[:, None] * 0.26; j = int((HIT - 0.12) * SR); m[j:j + len(b)] += b[:len(m) - j]
    return fade(lp(reverb(m, 3.6, 0.36, 2000), 3600)[:len(m)], 30, 2200), -20.5


def save(name, m, lufs, loop):
    if loop: m = np.concatenate([m, m[:int(1.2 * SR)]])
    if lufs is None: m = m / np.abs(m).max() * 0.5
    else: m = m * 10 ** ((lufs - pyloudnorm.Meter(SR).integrated_loudness(m)) / 20)
    wav = os.path.join(D.OUT, "_o.wav"); sf.write(wav, np.clip(m, -0.98, 0.98).astype(np.float32), SR, subtype="PCM_16")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-c:a", "libmp3lame", "-b:a", "96k", os.path.join(D.OUT, f"{name}.mp3")], check=True); os.remove(wav)
    F = np.abs(np.fft.rfft(m.mean(1))) ** 2; q = np.fft.rfftfreq(len(m), 1 / SR); db = lambda a: round(10 * np.log10(a + 1e-12), 1)
    print(name, round(len(m) / SR, 2), "秒 山", round(20 * np.log10(np.abs(m).max()), 1), " 250Hzより上", db(F[q > 250].sum() / F.sum()), " 1kHzより上", db(F[q > 1000].sum() / F.sum()), " 0.5秒ごと", " ".join(f"{20 * np.log10(rms(m[int(a * SR):int((a + 0.5) * SR)])):.0f}" for a in np.arange(0, len(m) / SR - 0.5, 0.5)))
    return round(len(m) / SR, 2)


for f in (soko, sara, zawa): save(f"oku-{f.__name__}", *f(), True)
save("oku-tsubu", *tsubu(), False)
sec = save("kazu-1", *kazu(), False)
txt = open(D.LIST, encoding="utf-8").read(); head, rest = txt.split("window.SFX_LIST = ", 1); L = json.loads(rest.rstrip().rstrip(";"))
L["kazu"] = [{"n": "1", "name": kazu.__doc__.strip(), "file": f"sfx/kazu-1.mp3?v={D.VER}", "sec": sec}]
open(D.LIST, "w", encoding="utf-8").write(head + "window.SFX_LIST = " + json.dumps(L, ensure_ascii=False, indent=1) + ";\n")
