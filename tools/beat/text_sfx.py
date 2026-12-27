# =========================================================
#  三部の、師匠と自分の「文字の音」（吹き出しが出る音・文字が並ぶ音）
#    2026/12/27 nitoka「師匠と自分がテキストで話してるときの音がないと、淡々と進んでいくから、よくないかな」「studio oneの素材で作って」
#    好み：柔らかく・ふんわり・低め。ピコピコ・鋭いアタックは苦手
#    師匠＝低くて丸い／自分＝少し高くて軽い。3組作って、docs/sfx-test.html で聞きくらべる
#    素材：Studio One 5 の効果音（素のままは配れないので、加工したものだけを docs/sfx/text に出す）
#    使い方：python3 -I tools/beat/text_sfx.py <sfx-src-1 を開いたフォルダ> <sfx-src-2 を開いたフォルダ>
#      → docs/sfx/text/<組>-<音>.wav（mp3 は頭に短い無音がつくので、短い音は wav）
#         sb・mb＝師匠・自分の吹き出し、s1〜s3・m1〜m3＝師匠・自分の文字
# =========================================================
import os
import subprocess
import sys

import numpy as np
import soundfile as sf
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt

SR, OUT_SR = 44100, 22050
OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "docs", "sfx", "text"))
_c = {}


def src(name, semis=0.0, sec=0.5):
    if name not in _c:
        p = next(q for q in (os.path.join(d, name + ".mp3") for d in sys.argv[1:3]) if os.path.exists(q))
        raw = subprocess.run(["ffmpeg", "-v", "quiet", "-i", p, "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True).stdout
        x = np.frombuffer(raw, np.float32).astype(float)
        a = np.abs(x)
        _c[name] = x[np.argmax(a > a.max() * 0.02):] / a.max()
    x = _c[name]
    r = 2 ** (semis / 12)
    n = min(int(sec * SR), int(len(x) / r) - 1)
    return np.interp(np.arange(n) * r, np.arange(len(x)), x)


def lp(x, f, o=2):
    return sosfilt(butter(o, f, "low", fs=SR, output="sos"), x)


def hp(x, f, o=2):
    return sosfilt(butter(o, f, "high", fs=SR, output="sos"), x)


def shape(x, a_ms, tail):
    """当たりを丸める（a_ms）・tail 秒で消える"""
    n = len(x)
    e = np.exp(-4.2 * np.arange(n) / SR / tail)
    a = int(a_ms * SR / 1000)
    e[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    r = min(n, int(0.012 * SR))
    e[-r:] *= np.linspace(1, 0, r)
    return x * e


def room(x, sec, wet):
    r = np.random.default_rng(5)
    n = int(sec * SR)
    h = lp(r.standard_normal(n), 1400) * np.exp(-6.9 * np.arange(n) / n)
    h /= np.sqrt((h ** 2).sum())
    y = np.concatenate([x, np.zeros(n)])
    y = y + hp(fftconvolve(y, h)[: len(y)], 160) * wet
    y[-2000:] *= np.linspace(1, 0, 2000)
    return y


def mix(*xs):
    y = np.zeros(max(len(x) for x in xs))
    for x in xs:
        y[: len(x)] += x
    return y


def out(name, x, db):
    """低すぎる所を削り（スマホで鳴らない）、いちばん大きい 50ms の平均を db にそろえる"""
    x = hp(x, 170, 3)
    if name[3] != "b":  # 文字の音は短く
        x = x[: int(0.17 * SR)]
        x[-700:] *= np.linspace(1, 0, 700)
    x = np.concatenate([x, np.zeros(400)])
    w = min(len(x), int(0.05 * SR))
    lvl = np.sqrt(np.convolve(x ** 2, np.ones(w) / w, "same").max())
    y = resample_poly(x * 10 ** (db / 20) / lvl, 1, 2)
    os.makedirs(OUT, exist_ok=True)
    sf.write(os.path.join(OUT, name + ".wav"), y, OUT_SR, subtype="PCM_16")
    F = np.abs(np.fft.rfft(y, 1 << 16))
    f = np.fft.rfftfreq(1 << 16, 1 / OUT_SR)
    print("%-5s %3dms 山%5.1fdB いちばん強い高さ%4.0fHz 2kHzより上%4.1f%%" % (name, len(y) / OUT_SR * 1000, 20 * np.log10(np.abs(y).max()), f[F.argmax()], 100 * (F[f > 2000] ** 2).sum() / (F ** 2).sum()))


B, L = -20, -27  # 吹き出し・文字の大きさ

# a：打音。指で机を軽くたたくような丸い音
out("a-sb", room(mix(shape(lp(src("FX Perc 051"), 1100), 4, 0.16), shape(src("FX Perc 095", 0.6), 4, 0.2) * 0.5), 0.5, 0.35), B)
out("a-mb", room(mix(shape(lp(src("FX Perc 025"), 1700), 3, 0.12), shape(lp(src("FX Perc 049"), 900), 3, 0.12) * 0.5), 0.4, 0.3), B - 1)
for i, (n, s) in enumerate([("FX Perc 049", 0), ("FX Perc 060", 0), ("FX Perc 040", 0)]):
    out(f"a-s{i + 1}", shape(lp(src(n, s), 1000), 4, 0.09), L)
for i, (n, s) in enumerate([("FX Perc 059", -0.4), ("FX Perc 025", 0), ("FX Perc 028", 0)]):
    out(f"a-m{i + 1}", shape(hp(lp(src(n, s), 1700), 150), 3, 0.07), L - 1)

# b：シンセの丸い粒。会話アプリに近い
SY = "VES2 Synth Shot 143 - A#"
out("b-sb", room(mix(shape(lp(src(SY, -12), 800), 8, 0.22), shape(lp(src(SY, -5), 800), 8, 0.2) * 0.4), 0.6, 0.4), B)
out("b-mb", room(shape(lp(src(SY, -5), 1200), 6, 0.18), 0.5, 0.35), B - 1)
for i, s in enumerate([-12, -11, -14]):
    out(f"b-s{i + 1}", shape(lp(src(SY, s), 800), 5, 0.08), L)
for i, s in enumerate([-5, -3, -7]):
    out(f"b-m{i + 1}", shape(lp(src(SY, s), 1200), 5, 0.07), L - 1)

# c：こもった鐘と、低い打音。静かで、夜の感じ
out("c-sb", room(mix(shape(lp(src("Fx Ting", -19, 1.0), 900), 10, 0.45), shape(lp(src("FX Perc 095", 0.6), 500), 4, 0.2) * 0.7), 0.8, 0.4), B)
out("c-mb", room(mix(shape(lp(src("Fx Ting", -12, 0.8), 1300), 8, 0.35), shape(lp(src("FX Perc 049"), 700), 4, 0.1) * 0.6), 0.7, 0.35), B - 1)
for i, n in enumerate(["FX Perc 058", "FX Perc 041", "FX Perc 071"]):
    out(f"c-s{i + 1}", shape(hp(lp(src(n, 5), 900), 110), 4, 0.1), L)
for i, n in enumerate(["FX Perc 061", "FX Perc 106", "FX Perc 042"]):
    out(f"c-m{i + 1}", shape(hp(lp(src(n, 5), 1200), 140), 3, 0.07), L - 1)
