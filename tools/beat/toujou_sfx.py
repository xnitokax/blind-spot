# 案内の登場の音（docs/js/annai.js の UP とそろえる。2026/12/30 nitoka「AIの登場の時もうちょいなんかあったらいいかもね」）
#   0.25 一粒の光が灯る → 0.8 左・1.1 右をきょろきょろ → 1.55 こちらに気づく → 1.72 線が加速して走る → 2.42 板が開く → 3.05 薄目・3.4 びっくり・3.95 にこっ
#   はじめは太鼓で作って「太鼓の音、AIっぽくないんだけど…笑」（同じ日 nitoka）→ 電子の音だけで作り直した（音のもとは denki.py）。高い音・ピコピコは使わない
#   使い方：python3 -I tools/beat/toujou_sfx.py <jRhodes3c のフォルダ> <VCSL のフォルダ> → docs/sfx/toujou-1〜3.mp3 と、sfx-list.js の toujou
import json, os, re, subprocess, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sfx_design as D
from sfx_design import SR, bp, fade, lp, noise, reverb
from denki import add, bloom, dust, env, hz, rise, tone
import pyloudnorm, soundfile as sf

UP = dict((k, float(v)) for k, v in re.findall(r"(\w+): ([\d.]+)", re.search(r"const UP = {(.*?)}", open("docs/js/annai.js", encoding="utf-8").read()).group(1)))
END = 5.4
soft = lambda x, atk, rel, hold=0.0: x * env(len(x), atk, rel, hold)[:, None]


def make(kind):
    m, wet = np.zeros((int(END * SR), 2)), np.zeros((int(END * SR), 2))
    # 一粒：灯る。電気が通う、かすかなうなりが、ずっと下に
    hum = lp(tone(hz(32), UP["open"], "kikai"), 420); add(m, hum * np.linspace(0, 1, len(hum))[:, None] ** 0.7, UP["spot"], 0.10)
    add(wet, soft(tone(hz(58), 0.9, kind), 0.07, 0.22), UP["spot"], 0.24)
    # きょろきょろ：目が動くぶんだけ、音もすべる（左・右・こちら）
    for at, pan, a, b, g in ((0.78, -0.6, 58, 56, 0.15), (1.10, 0.6, 56, 60, 0.15), (1.53, 0, 60, 58, 0.22)):
        add(wet, soft(tone(hz(a), 0.42, kind, hz(b)), 0.05, 0.10), at, g, pan)
    # 線：うなりが起きあがる。情報の粒が詰まっていく。板が開く直前に、ふっと切れる
    add(m, rise(UP["open"] - UP["line"] + 0.27, kind), UP["line"] - 0.30, 0.55)
    add(m, dust(UP["open"] - UP["line"] - 0.05, 90, kind, 2.4), UP["line"], 0.10)
    # 開く：和音が、ふわっとひらく。粒が散って消える
    add(wet, bloom(kind, END - UP["open"] - 0.05), UP["open"], 0.95)
    add(m, dust(1.0, 60, kind, -1.8, 0.8), UP["open"] + 0.05, 0.07)
    # 目：薄目 → ひらく → にこっ
    for at, n, g, r in ((UP["eye"], 63, 0.10, 0.20), (UP["wide"], 65, 0.17, 0.30), (UP["smile"], 70, 0.09, 0.40)): add(wet, soft(tone(hz(n), 1.3, kind), 0.06, r), at, g)
    m = m + reverb(wet, 2.0, 0.34, 2000)[:len(m)]
    m = fade(lp(m, 4200)[:int(END * SR)], 3, 800)
    m *= 10 ** ((-20.5 - pyloudnorm.Meter(SR).integrated_loudness(m)) / 20)
    return np.where(np.abs(m) > 0.7, np.sign(m) * (0.7 + 0.25 * np.tanh((np.abs(m) - 0.7) / 0.25)), m)


meta = []
for i, (kind, name) in enumerate((("koe", "声のような電子音が、うなりから和音へひらく"), ("kikai", "機械のうなりが起きあがって、低くひらく"), ("garasu", "ガラスのような澄んだ音で、静かにひらく")), 1):
    m = make(kind); wav = os.path.join(D.OUT, "_t.wav"); sf.write(wav, m.astype(np.float32), SR, subtype="PCM_16")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-c:a", "libmp3lame", "-b:a", "112k", os.path.join(D.OUT, f"toujou-{i}.mp3")], check=True); os.remove(wav)
    meta.append({"n": str(i), "name": name, "file": f"sfx/toujou-{i}.mp3?v={D.VER}", "sec": END})
    F = np.abs(np.fft.rfft(m.mean(1))) ** 2; f = np.fft.rfftfreq(len(m), 1 / SR); db = lambda a: round(10 * np.log10(a), 1)
    print(i, kind, "山", round(20 * np.log10(np.abs(m).max()), 1), "250Hzより上", db(F[f > 250].sum() / F.sum()), "1kHzより上", db(F[f > 1000].sum() / F.sum()), "2kHzより上", db(F[f > 2000].sum() / F.sum()))
    print("  ", " ".join(f"{a:.2f}:{20 * np.log10(np.sqrt(np.mean(bp(m, 250, 4000)[int(a * SR):int((a + .25) * SR)] ** 2)) + 1e-9):.0f}" for a in np.arange(0, END - .3, .25)))
txt = open(D.LIST, encoding="utf-8").read(); head, rest = txt.split("window.SFX_LIST = ", 1); L = json.loads(rest.rstrip().rstrip(";")); L["toujou"] = meta
open(D.LIST, "w", encoding="utf-8").write(head + "window.SFX_LIST = " + json.dumps(L, ensure_ascii=False, indent=1) + ";\n")
