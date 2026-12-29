# =========================================================
#  三部の「章の初め」（幕の題が出るとき）の音
#    2026/12/29 nitoka「潜るのSE、章の初めのSEが本当にダサいです。」… それまでは、潜る音を使い回していた（専用の音が無かった）
#    ねらい：映画の題が出るときの、低い一打。人ごとに曲の調がちがうので、音程のはっきりした音は使わない
#    どれも、0.35 秒の気配のあとに一打が来る。題の字も、その一打といっしょに出る（koe.css の #card）
#    音：VCSL（CC0）・コントラバス Meatbass（CC0）と、ここで作った風だけ。Studio One の音は使わない（使用許可の心配がない）
#    使い方：python3 -I tools/beat/card_sfx.py <jRhodes3c のフォルダ> <VCSL のフォルダ> <Meatbass のフォルダ> → docs/sfx/card-*.mp3 と、sfx-list.js の card
# =========================================================
import json, os, re, subprocess, sys
import numpy as np

MEAT = sys.argv.pop(3)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sfx_design as D
from sfx_design import SR, Mix, bp, cut, env, fade, hp, lp, load, noise, pad, pitch, reverb, sat, sub, sweep, tape_stop, vc
import pyloudnorm, soundfile as sf

HIT = 0.35
BD = lambda pat, k=0: vc("Membranophones/Struck Membranophones/Bass Drum 2", pat, None, k)
FR = lambda pat="HDrumL_Hit_v3": vc("Membranophones/Struck Membranophones/Frame Drum", pat)


def air(sec, lo, hi, g=1.0):
    """息のような風。ふくらんで、一打の手前ですっと引く"""
    w = bp(noise(sec), lo, hi)
    n = len(w)
    t = np.linspace(0, 1, n)
    return w * (t ** 2.6 * np.clip((1 - t) * 14, 0, 1))[:, None] * g / max(1e-9, np.abs(w).max())


def norm(x):
    return x / max(1e-9, np.abs(x).max())


def body(x, lo=280, hi=1500, g=0.5):
    """スマホの小さいスピーカーでも一打が聞こえるように、倍音を足す（とがらないように、立ち上がりは少し丸める）"""
    h = bp(np.tanh(norm(x) * 4.5), lo, hi)
    return norm(x) + fade(norm(h), 9, 0) * g


def one():  # 深い太鼓ひとつ：遠くの広い部屋で、一度だけ
    m = Mix(3.0)
    m.add(air(HIT, 180, 900), 0, 0.10)
    m.add(body(lp(BD("hit_mf1"), 1400)), HIT, 0.7)
    m.add(body(lp(FR(), 1500)), HIT + 0.004, 0.42)
    m.add(sub(62, 41, 1.4), HIT, 0.30)
    return reverb(m.x, 3.2, 0.42, 1500)


def two():  # 二つ打ち：ドッ、……ドン
    m = Mix(3.0)
    a = body(lp(FR(), 1600))
    m.add(a, HIT - 0.27, 0.34)
    m.add(body(lp(BD("hit_mf1"), 1300)), HIT, 0.7)
    m.add(a, HIT, 0.36)
    m.add(sub(58, 40, 1.2), HIT, 0.26)
    return reverb(m.x, 2.4, 0.34, 1600)


def bass_low():
    f = next(os.path.join(r, y) for n in ("f1", "e1", "gb1", "g1", "a1") for r, _, x in os.walk(MEAT) for y in sorted(x) if re.match(rf"^{n}_vl[23]_rr1\.wav$", y.lower()))
    return load(f)


def slide():  # コントラバス：低い弦を一つはじいて、指ですべり落とす
    m = Mix(2.6)
    b = norm(cut(bass_low(), 2.2))
    b = tape_stop(b, 2.0, 0.62, 0.9)
    m.add(air(HIT, 250, 1200), 0, 0.05)
    m.add(sat(env(b, [(0, 1), (0.9, 0.7), (1.9, 0)]), 1.6) , HIT, 0.62)
    m.add(env(fade(bp(np.tanh(b * 5), 280, 1300), 8, 0), [(0, 1), (0.8, 0.5), (1.7, 0)]), HIT, 0.3)
    m.add(norm(lp(FR(), 700)), HIT, 0.22)
    return reverb(m.x, 1.9, 0.26, 2200)


def brush():  # ブラシ：ひと払いして、やわらかい一打
    m = Mix(2.4)
    n = int(0.42 * SR)
    t = np.linspace(0, 1, n)
    w = norm(bp(noise(0.42), 700, 3200))
    m.add(w * (np.sin(np.pi * t ** 1.5) ** 1.6)[:, None], HIT - 0.33, 0.16)
    m.add(body(lp(BD("hit_mp1"), 1100), g=0.55), HIT, 0.62)
    s = norm(bp(noise(0.5), 500, 2400))
    m.add(env(s, [(0, 0), (0.006, 1), (0.09, 0.28), (0.5, 0)]), HIT, 0.12)
    return reverb(m.x, 1.5, 0.24, 2600)


def hush():  # 息をのむ：ふくらんだ響きが、ふっと切れて、低い「とん」
    m = Mix(2.6)
    r = reverb(pad(norm(lp(BD("hit_f"), 1600)), 1.0), 2.2, 0.8, 1800)[::-1]
    k = int((HIT + 0.35) * SR)
    s = norm(r[-(k + int(0.5 * SR)): -int(0.5 * SR)])
    s = s * (np.linspace(0, 1, len(s)) ** 1.8)[:, None]
    m.add(fade(s, 5, 14), 0, 0.42)
    m.add(body(lp(FR(), 1500), g=0.45), HIT + 0.35 + 0.13, 0.7)
    m.add(sub(66, 46, 0.7), HIT + 0.35 + 0.13, 0.32)
    return reverb(m.x, 1.3, 0.16, 1700)


SET = [("1", "深い太鼓ひとつ（広い部屋に、一度だけ）", one, HIT), ("2", "二つ打ち（ドッ、……ドン）", two, HIT), ("3", "コントラバスが、すべり落ちる", slide, HIT), ("4", "ブラシのひと払い → やわらかい一打", brush, HIT), ("5", "息をのんで、低い「とん」", hush, HIT + 0.48)]
meter = pyloudnorm.Meter(SR)
txt = open(D.LIST, encoding="utf-8").read()
head, rest = txt.split("window.SFX_LIST = ", 1)
meta = json.loads(rest.rstrip().rstrip(";"))
meta["card"] = []
for n, name, fn, hit in SET:
    x = D.finish(fn(), 3.0)
    x = x * 10 ** ((-19 - meter.integrated_loudness(pad(x, 0.4))) / 20)
    if np.abs(x).max() > 0.89:
        x = 0.89 * np.tanh(x / 0.89)
    wav = os.path.join(D.OUT, f"_card-{n}.wav")
    sf.write(wav, x.astype(np.float32), SR, subtype="PCM_16")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-c:a", "libmp3lame", "-b:a", "128k", os.path.join(D.OUT, f"card-{n}.mp3")], check=True)
    os.remove(wav)
    F = np.abs(np.fft.rfft(x.mean(1))) ** 2
    f = np.fft.rfftfreq(len(x), 1 / SR)
    e = np.abs(x).max(1)
    pk = np.argmax(e) / SR
    hi = 10 * np.log10(F[f > 250].sum() / F.sum())
    print(f"card-{n} {len(x) / SR:4.2f}秒 {meter.integrated_loudness(pad(x, 0.4)):6.1f} LUFS 山 {20 * np.log10(e.max()):5.1f}dB（{pk:4.2f}秒） 250Hzより上 {hi:5.1f}dB 2kHzより上 {10 * np.log10(F[f > 2000].sum() / F.sum()):5.1f}dB  {name}")
    meta["card"].append({"n": n, "name": name, "file": f"sfx/card-{n}.mp3?v={D.VER}", "sec": round(len(x) / SR, 2), "hit": round(hit, 2)})
open(D.LIST, "w", encoding="utf-8").write(head + "window.SFX_LIST = " + json.dumps(meta, ensure_ascii=False, indent=1) + ";\n")
