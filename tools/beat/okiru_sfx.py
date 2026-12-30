# 案内が起きる音（docs/js/annai.js の wake とそろえる）：ドットが、さらさらと集まる → 1.25 秒 目がひらく。電子の音（denki.py）と風だけ
#   使い方：python3 -I tools/beat/okiru_sfx.py <jRhodes3c のフォルダ> <VCSL のフォルダ> → docs/sfx/okiru-1.mp3 と、sfx-list.js の okiru
import json, os, subprocess, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sfx_design as D
from sfx_design import SR, bp, fade, lp, noise, reverb
from denki import add, env, hz, tone
import pyloudnorm, soundfile as sf

R = np.random.default_rng(3)
m = np.zeros((int(2.4 * SR), 2))
src = bp(noise(3), 350, 2200); src /= np.abs(src).max()
for k in range(260):  # 小さな粒。集まりきる手前で、いちばん濃い
    at = 1.02 * (1 - R.random() ** 1.7); n = int(R.uniform(0.012, 0.045) * SR); a = int(R.integers(0, len(src) - n)); p = R.uniform(-0.9, 0.9)
    g = fade(src[a:a + n].copy(), 4, 12) * (0.05 + 0.16 * at ** 2); i = int(at * SR)
    m[i:i + n] += g * [np.cos((p + 1) * np.pi / 4), np.sin((p + 1) * np.pi / 4)]
hum = lp(tone(hz(32), 1.25, "kikai"), 420); m[:len(hum)] += hum * np.linspace(0, 1, len(hum))[:, None] ** 2 * 0.12
for at, n, g, r in ((1.22, 58, 0.42, 0.30), (1.24, 65, 0.24, 0.26), (1.78, 70, 0.14, 0.24)):  # 目がひらく（太鼓だったのを、電子の音に。2026/12/30）
    x = tone(hz(n), 1.1, "koe"); add(m, x * env(len(x), 0.04, r)[:, None], at, g)
m = fade(reverb(m, 1.1, 0.26, 2200)[:int(2.4 * SR)], 3, 300)
meter = pyloudnorm.Meter(SR); m *= 10 ** ((-24 - meter.integrated_loudness(m)) / 20)
wav = os.path.join(D.OUT, "_o.wav"); sf.write(wav, m.astype(np.float32), SR, subtype="PCM_16")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-c:a", "libmp3lame", "-b:a", "112k", os.path.join(D.OUT, "okiru-1.mp3")], check=True); os.remove(wav)
txt = open(D.LIST, encoding="utf-8").read(); head, rest = txt.split("window.SFX_LIST = ", 1); meta = json.loads(rest.rstrip().rstrip(";"))
meta["okiru"] = [{"n": "1", "name": "ドットが集まって、目がひらく", "file": f"sfx/okiru-1.mp3?v={D.VER}", "sec": 2.4}]
open(D.LIST, "w", encoding="utf-8").write(head + "window.SFX_LIST = " + json.dumps(meta, ensure_ascii=False, indent=1) + ";\n")
F = np.abs(np.fft.rfft(m.mean(1))) ** 2; f = np.fft.rfftfreq(len(m), 1 / SR)
print("山", round(20 * np.log10(np.abs(m).max()), 1), "250Hzより上", round(10 * np.log10(F[f > 250].sum() / F.sum()), 1), "2kHzより上", round(10 * np.log10(F[f > 2000].sum() / F.sum()), 1))
