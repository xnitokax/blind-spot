# =========================================================
#  三部の、師匠と自分の吹き出しの音（送られたときに1回だけ鳴る）
#    2026/12/27 nitoka「師匠と自分がテキストで話してるときの音がないと、淡々と進んでいくから、よくないかな」「studio oneの素材で作って」
#      → 文字が並ぶあいだも鳴る版に「変かな。送られた時に、音が鳴る感じでいいんだけど。色々出してみて。案を。
#         ラインっぽくだったり、ついったの更新音だったり、なんか癖になる音だったり。」
#    「っぽい」は雰囲気だけ。本物のアプリの音は使わない・写さない
#    好み：柔らかく・低め。高い音・ピコピコ・鋭いアタックは苦手。一幕で130回くらい鳴るので、短く
#    高さは、安藤の曲（変ホ長調）の和音の中の音にそろえる
#    素材：Studio One 5 の効果音（素のままは配れないので、加工したものだけを docs/sfx/text に出す）
#    使い方：python3 -I tools/beat/text_sfx.py <sfx-src-1 を開いたフォルダ> <sfx-src-2 を開いたフォルダ>
#      → docs/sfx/text/<番号>-s.wav（師匠から届く）・-m.wav（自分が送る）。名前は docs/js/sfx.js の TEXT
#        （mp3 は頭に短い無音がつくので、短い音は wav）
# =========================================================
import os
import subprocess
import sys

import numpy as np
import soundfile as sf
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt

SR, OUT_SR = 44100, 32000
OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "docs", "sfx", "text"))
_c = {}

# 高さのはっきりした素材と、その高さ（MIDI）
C5 = ("VES2 Synth Shot 166 - C", 72.0)  # 丸い発振音。0.45秒のびる
F5 = ("VES2 Synth Shot 047 - F", 72.1)  # 短くて、くすんだ音
E6 = ("VES2 Synth Shot 060 - E", 88.1)  # 鐘のように澄んだ短い音
AS = ("VES2 Synth Shot 143 - A#", 69.4)  # 少しざらっとした音
TI = ("Fx Ting", 78.6)  # 鐘
Eb4, F4, G4, Bb3, Bb4, C4_, Eb5, F5_, G5, Bb5, Eb3 = 63, 65, 67, 58, 70, 60, 75, 77, 79, 82, 51


def raw(name):
    if name not in _c:
        p = next(q for q in (os.path.join(d, name + ".mp3") for d in sys.argv[1:3]) if os.path.exists(q))
        b = subprocess.run(["ffmpeg", "-v", "quiet", "-i", p, "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True).stdout
        x = np.frombuffer(b, np.float32).astype(float)
        a = np.abs(x)
        _c[name] = x[np.argmax(a > a.max() * 0.02):] / a.max()
    return _c[name]


def play(name, semis, sec, bend=0.0, bsec=0.05, start=0.0):
    """素材を読む。bend：はじめを何半音ずらし、bsec 秒でもとの高さへ動かすか（「ポコッ」のしくみ）"""
    x = raw(name)[int(start * SR):]
    n = int(sec * SR)
    t = np.arange(n) / SR
    r = 2 ** ((semis + bend * np.exp(-t / (bsec / 3))) / 12)
    pos = np.cumsum(r) - r[0]
    pos = pos[pos < len(x) - 1]
    return np.interp(pos, np.arange(len(x)), x)


def note(s, m, sec, tail, a=4, cut=2500, bend=0.0, bsec=0.05):
    """s の素材を、高さ m（MIDI）で鳴らす"""
    return shape(lp(play(s[0], m - s[1], sec, bend, bsec), cut), a, tail)


def lp(x, f, o=2):
    return sosfilt(butter(o, f, "low", fs=SR, output="sos"), x)


def hp(x, f, o=2):
    return sosfilt(butter(o, f, "high", fs=SR, output="sos"), x)


def bp(x, f0, f1):
    return sosfilt(butter(2, [f0, f1], "band", fs=SR, output="sos"), x)


def shape(x, a_ms, tail):
    """当たりを丸める（a_ms）・tail 秒で消える"""
    n = len(x)
    e = np.exp(-4.2 * np.arange(n) / SR / tail)
    a = int(a_ms * SR / 1000)
    e[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    r = min(n, int(0.012 * SR))
    e[-r:] *= np.linspace(1, 0, r)
    return x * e


def breath(name, sec, f0, f1, peak=0.6, start=0.0, semis=0):
    """風やノイズの素材を、ひと息ぶん。peak：いちばん大きくなる所（0〜1）"""
    x = bp(play(name, semis, sec, start=start), f0, f1)
    t = np.linspace(0, 1, len(x))
    e = np.where(t < peak, (t / peak) ** 1.6, np.cos((t - peak) / (1 - peak) * np.pi / 2) ** 2)
    x = x * e
    return x / max(1e-9, np.abs(x).max())


def room(x, sec, wet, damp=2200):
    r = np.random.default_rng(5)
    n = int(sec * SR)
    h = lp(r.standard_normal(n), damp) * np.exp(-6.9 * np.arange(n) / n)
    h /= np.sqrt((h ** 2).sum())
    y = np.concatenate([x, np.zeros(n)])
    y = y + hp(fftconvolve(y, h)[: len(y)], 200) * wet
    y[-2000:] *= np.linspace(1, 0, 2000)
    return y


def mix(*xs):
    """(音, 秒, 大きさ) を重ねる"""
    y = np.zeros(max(int(t * SR) + len(x) for x, t, _ in xs))
    for x, t, g in xs:
        i = int(t * SR)
        y[i: i + len(x)] += x / max(1e-9, np.abs(x).max()) * g
    return y


def out(name, x, db):
    """低すぎる所を削り（スマホで鳴らない）、いちばん大きい 60ms の平均を db にそろえる"""
    x = hp(x, 150, 3)
    w = int(0.06 * SR)
    lvl = np.sqrt(np.convolve(x ** 2, np.ones(w) / w, "same").max())
    x = x * 10 ** (db / 20) / lvl
    # 終わりの静かな所を切る
    on = np.where(np.abs(x) > 10 ** (-62 / 20))[0]
    x = x[: on[-1] + 1]
    x[-600:] *= np.linspace(1, 0, 600)
    y = resample_poly(x, 320, 441)
    y = np.tanh(y / 0.7) * 0.7
    os.makedirs(OUT, exist_ok=True)
    sf.write(os.path.join(OUT, name + ".wav"), y, OUT_SR, subtype="PCM_16")
    F = np.abs(np.fft.rfft(y, 1 << 16)) ** 2
    f = np.fft.rfftfreq(1 << 16, 1 / OUT_SR)
    k = OUT_SR // 100
    e = np.sqrt((y[: len(y) // k * k].reshape(-1, k) ** 2).mean(1))
    print("%-5s 長さ%4dms 山%3dms 20dB下がるまで%4dms 山%5.1fdB 強い高さ%4.0fHz 重心%4.0fHz 4kHzより上%4.1f%%" % (
        name, len(y) / OUT_SR * 1000, e.argmax() * 10, np.where(e > e.max() * 0.1)[0][-1] * 10, 20 * np.log10(np.abs(y).max()), f[F.argmax()], (F * f).sum() / F.sum(), 100 * F[f > 4000].sum() / F.sum()))


B = -18  # 大きさ

# 01 ポポン：2つの丸い音が、軽くのぼる（LINE っぽい）。自分は「シュポッ」
out("01-s", room(mix((note(C5, Bb4, 0.25, 0.16), 0, 0.8), (note(C5, Eb5, 0.4, 0.3), 0.085, 1)), 0.35, 0.18), B)
out("01-m", room(mix((breath("120_Atmo_FX_Whoosh 1", 0.1, 500, 3000, 0.8, 0.3), 0, 0.22), (note(C5, Bb4, 0.25, 0.16, 3, 2500, -9, 0.06), 0.045, 1)), 0.25, 0.14), B)

# 02 シュッ、ポン：引っぱって離したときの更新音っぽい
out("02-s", room(mix((breath("128_Ether_FX_Whoosh 1", 0.16, 500, 3200, 0.75, 0.3), 0, 0.34), (note(C5, G4, 0.3, 0.17, 2, 2600, -12, 0.045), 0.12, 1), (shape(lp(play("FX Perc 025", 0, 0.1), 2200), 1, 0.05), 0.12, 0.4)), 0.25, 0.14), B)
out("02-m", room(mix((note(C5, Bb4, 0.22, 0.12, 2, 2800, -12, 0.04), 0, 1), (shape(lp(play("FX Perc 025", 2, 0.1), 2400), 1, 0.05), 0, 0.4)), 0.25, 0.14), B)

# 03 ポコッ：泡がはじける。くちびるで鳴らすような、のぼる短い音
out("03-s", room(note(C5, F4, 0.2, 0.11, 3, 1800, -14, 0.07), 0.2, 0.12), B)
out("03-m", room(note(C5, C4_ + 12, 0.17, 0.09, 3, 2400, -14, 0.06), 0.2, 0.12), B)

# 04 ぴちょん：水滴。落ちて、少し響く
out("04-s", room(mix((note(C5, Bb4, 0.12, 0.05, 2, 2600, 8, 0.03), 0, 0.5), (note(C5, Eb5, 0.35, 0.16, 3, 2600, -10, 0.09), 0.055, 1)), 0.9, 0.42), B)
out("04-m", room(mix((note(C5, C4_ + 12, 0.1, 0.045, 2, 2800, 8, 0.03), 0, 0.5), (note(C5, G5, 0.3, 0.13, 3, 2800, -10, 0.08), 0.05, 1)), 0.8, 0.38), B - 1)

# 05 トゥクン：低い音が2つ、はずむ。胸に来る感じ
out("05-s", room(mix((note(AS, Eb4, 0.13, 0.08, 4, 1100, -4, 0.03), 0, 0.75), (note(AS, Bb4, 0.35, 0.2, 5, 1300, -5, 0.05), 0.105, 1), (shape(play("FX Perc 095", 0.6, 0.2), 3, 0.14), 0.105, 0.5)), 0.3, 0.16), B)
out("05-m", room(mix((note(AS, Bb4, 0.12, 0.07, 4, 1500, -4, 0.03), 0, 0.75), (note(AS, Eb5, 0.28, 0.15, 4, 1700, -5, 0.05), 0.09, 1)), 0.3, 0.16), B)

# 06 コトッ：木の駒を置く。音程はほとんどなし
out("06-s", room(mix((shape(lp(play("FX Perc 049", 0, 0.12), 2200), 1.5, 0.06), 0, 1), (shape(lp(play("FX Perc 051", 1, 0.12), 1500), 1.5, 0.07), 0.062, 0.55)), 0.18, 0.16), B)
out("06-m", room(shape(lp(play("FX Perc 028", 0, 0.12), 2600), 1.5, 0.06), 0.18, 0.16), B)

# 07 ポーン：遠くへ届くソナー。静かに長くのびる
out("07-s", room(mix((note(TI, Eb4 + 12, 0.9, 0.5, 8, 1300), 0, 1), (note(C5, Eb4, 0.45, 0.35, 10, 900), 0, 0.5)), 1.2, 0.4), B - 1)
out("07-m", room(mix((note(TI, Bb4, 0.6, 0.32, 6, 1700), 0, 1), (note(C5, Bb4, 0.35, 0.22, 8, 1300), 0, 0.4)), 0.9, 0.3), B - 1)

# 08 ザッ、ポ：無線が開く。本編の師匠の無線に近い
out("08-s", mix((breath("Noize Hit 01  C", 0.085, 450, 2300, 0.25), 0, 0.8), (note(F5, Eb4 + 12, 0.14, 0.08, 4, 1500), 0.075, 0.9), (breath("Noize Hit 01  C", 0.05, 450, 1900, 0.3, 0.1), 0.17, 0.3)), B)
out("08-m", mix((note(F5, Bb4, 0.1, 0.06, 4, 1700), 0, 0.9), (breath("Noize Hit 01  C", 0.07, 450, 2300, 0.2, 0.05), 0.06, 0.6)), B)

# 09 タッ、ターン：キーを打って送る。端末っぽい
out("09-s", room(mix((shape(lp(play("FX Perc 017", 4, 0.08), 3000), 1, 0.035), 0, 0.55), (shape(lp(play("FX Perc 059", -3, 0.12), 2600), 1, 0.06), 0.08, 1), (note(F5, Eb4, 0.14, 0.09, 4, 900), 0.08, 0.45)), 0.16, 0.14), B)
out("09-m", room(mix((shape(lp(play("FX Perc 024", 5, 0.07), 3400), 1, 0.03), 0, 0.5), (shape(lp(play("FX Perc 025", 0, 0.12), 3000), 1, 0.055), 0.065, 1)), 0.16, 0.14), B)


# 10 ゥワッ：声のような、口の開く音。癖になる
def wah(m, sec, tail, f0, f1):
    x = play(AS[0], m - AS[1], 0.3)
    x = np.concatenate([x[: int(0.06 * SR)]] * 1 + [x[int(0.06 * SR):]])
    n = len(x)
    y, k, h = np.zeros(n), 0, 220
    win = np.hanning(h * 2)
    for i in range(0, n - h * 2, h):
        t = i / SR
        f = f0 * (f1 / f0) ** (np.sin(np.pi * min(1, t / sec)) ** 1.2)
        seg = np.zeros(h * 2 + 600)
        seg[: h * 2] = x[i: i + h * 2] * win
        z = bp(seg, f * 0.55, min(f * 1.6, 9000))
        e = min(len(z), n - i)
        y[i: i + e] += z[:e]
    return shape(y, 10, tail)


out("10-s", room(wah(Bb3, 0.2, 0.26, 330, 1300), 0.22, 0.14), B)
out("10-m", room(wah(F4, 0.16, 0.2, 450, 1700), 0.22, 0.14), B)

# 11 コロロッ：3つの音が、すばやく転がる
out("11-s", room(mix(*[(note(F5, m, 0.2, 0.1, 3, 1900), i * 0.048, g) for i, (m, g) in enumerate([(Eb4 + 0, 0.7), (Bb4, 0.8), (G4 + 0, 1)])]), 0.4, 0.22), B)
out("11-m", room(mix(*[(note(F5, m, 0.18, 0.09, 3, 2300), i * 0.045, g) for i, (m, g) in enumerate([(G4, 0.7), (Bb4, 0.85), (Eb5, 1)])]), 0.4, 0.22), B)

# 12 ドゥン：低い音が、ずんと落ちて止まる。重めで、癖になる
out("12-s", room(mix((note(AS, Eb4 - 5, 0.3, 0.2, 4, 1000, 14, 0.09), 0, 1), (shape(lp(play("FX Perc 058", 0, 0.2), 900), 2, 0.12), 0, 0.5)), 0.25, 0.14), B + 1)
out("12-m", room(mix((note(AS, Bb4, 0.22, 0.13, 4, 1700, 12, 0.07), 0, 1), (shape(lp(play("FX Perc 061", 0, 0.12), 1200), 2, 0.07), 0, 0.4)), 0.25, 0.14), B)
