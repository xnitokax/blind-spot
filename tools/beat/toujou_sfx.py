# 案内の登場の音（docs/js/annai.js の UP とそろえる。2026/12/30 nitoka「AIの登場の時もうちょいなんかあったらいいかもね」）
#   0.25 一粒の光が灯る → 0.8 左・1.1 右をきょろきょろ → 1.55 こちらに気づく → 1.72 線が加速して走る → 2.42 板が開く → 3.05 薄目・3.4 びっくり
#   楽器：VCSL（CC0）の皮と木、ここで作った風だけ。音程のある音・高い音・電子音は使わない
#   使い方：python3 -I tools/beat/toujou_sfx.py <jRhodes3c のフォルダ> <VCSL のフォルダ> → docs/sfx/toujou-1.mp3 と、sfx-list.js の toujou
import json, os, re, subprocess, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sfx_design as D
from sfx_design import SR, bp, fade, lp, noise, reverb, sub, vc
import pyloudnorm, soundfile as sf

UP = dict((k, float(v)) for k, v in re.findall(r"(\w+): ([\d.]+)", re.search(r"const UP = {(.*?)}", open("docs/js/annai.js", encoding="utf-8").read()).group(1)))
R = np.random.default_rng(5)
END = 5.0
m, wet = np.zeros((int(END * SR), 2)), np.zeros((int(END * SR), 2))
norm = lambda x: x / max(1e-9, np.abs(x).max())
skin = norm(lp(vc("Membranophones/Struck Membranophones/Frame Drum", "HDrumL_Hit_v3"), 1500))
big = norm(lp(vc("Membranophones/Struck Membranophones/Bass Drum 2", "hit_mf1", None, 0), 1300))
src = norm(bp(noise(4), 350, 2200))


def add(buf, x, at, g, pan=0.0):
    i = int(at * SR); n = min(len(x), len(buf) - i)
    buf[i:i + n] += x[:n] * g * np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)]) * 1.414


def grain(sec, at, g, pan):  # 小さな、かわいた粒
    n = int(sec * SR); a = int(R.integers(0, len(src) - n)); add(m, fade(src[a:a + n].copy(), 4, 14), at, g, pan)


# 一粒：灯る・左を見る・右を見る・気づく
tap = lambda ms: fade(skin[:int(0.4 * SR)].copy(), 5, ms)
add(m, tap(260), UP["spot"] + 0.06, 0.30)
for at, pan, g in ((0.80, -0.55, 0.13), (1.12, 0.55, 0.13), (1.56, 0, 0.20)):
    add(m, tap(110), at, g, pan)
    for k in range(5):
        grain(0.02, at - 0.07 + k * 0.018, 0.035, pan * k / 4)
# 線：粒の間が詰まって、風が持ちあがる。板が開く直前で、ふっと切れる
n = int((UP["open"] - 0.03 - UP["line"] + 0.25) * SR); u = np.linspace(0, 1, n)
add(m, norm(bp(noise(n / SR), 180, 1300)[:n]) * (u ** 3.4)[:, None] * np.clip((1 - u) * 26, 0, 1)[:, None], UP["line"] - 0.25, 0.42)
for k in range(150):
    w = 1 - (1 - R.random()) ** 2.6 if k % 3 else R.random() ** 0.35
    at = UP["line"] + (UP["open"] - UP["line"] - 0.05) * w; p = (1 if k % 2 else -1) * w ** 3
    grain(R.uniform(0.01, 0.03), at, 0.03 + 0.10 * w ** 3, p * 0.9)
# 開く：大きな皮を、やわらかく。粒が、まわりへ散って消える
hit = np.zeros((int(2.2 * SR), 2))
for x, g in ((big, 0.62), (skin, 0.42), (norm(sub(62, 44, 1.0)), 0.24)):
    x = x[:len(hit)]; hit[:len(x)] += x * g
hit += fade(norm(bp(np.tanh(norm(hit) * 4), 280, 1500)), 8, 0) * 0.24
add(wet, norm(hit), UP["open"], 0.62)
for k in range(110):
    w = R.random() ** 1.8; grain(R.uniform(0.012, 0.04), UP["open"] + 0.02 + w * 0.7, 0.10 * (1 - w) ** 1.6, float(R.uniform(-1, 1)))
# 目がひらく
add(m, tap(160), UP["eye"], 0.12); add(m, tap(200), UP["wide"], 0.24)
m = reverb(m, 1.1, 0.24, 2200)[:len(m)] + reverb(wet, 2.2, 0.42, 1500)[:len(m)]
m = fade(m[:int(END * SR)], 3, 700)
meter = pyloudnorm.Meter(SR); m *= 10 ** ((-20.5 - meter.integrated_loudness(m)) / 20)
m = np.where(np.abs(m) > 0.7, np.sign(m) * (0.7 + 0.25 * np.tanh((np.abs(m) - 0.7) / 0.25)), m)
wav = os.path.join(D.OUT, "_t.wav"); sf.write(wav, m.astype(np.float32), SR, subtype="PCM_16")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-c:a", "libmp3lame", "-b:a", "112k", os.path.join(D.OUT, "toujou-1.mp3")], check=True); os.remove(wav)
txt = open(D.LIST, encoding="utf-8").read(); head, rest = txt.split("window.SFX_LIST = ", 1); meta = json.loads(rest.rstrip().rstrip(";"))
meta["toujou"] = [{"n": "1", "name": "一粒の光が灯って、板が開く", "file": f"sfx/toujou-1.mp3?v={D.VER}", "sec": END}]
open(D.LIST, "w", encoding="utf-8").write(head + "window.SFX_LIST = " + json.dumps(meta, ensure_ascii=False, indent=1) + ";\n")
F = np.abs(np.fft.rfft(m.mean(1))) ** 2; f = np.fft.rfftfreq(len(m), 1 / SR); db = lambda a: round(10 * np.log10(a), 1)
print("LUFS", round(meter.integrated_loudness(m), 1), "山", round(20 * np.log10(np.abs(m).max()), 1), "250Hzより上", db(F[f > 250].sum() / F.sum()), "2kHzより上", db(F[f > 2000].sum() / F.sum()))
print(" ".join(f"{a:.2f}:{20 * np.log10(np.sqrt(np.mean(bp(m, 250, 4000)[int(a * SR):int((a + .25) * SR)] ** 2)) + 1e-9):.0f}" for a in np.arange(0, END - .2, .25)))
