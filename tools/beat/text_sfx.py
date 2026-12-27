# =========================================================
#  三部の、師匠と自分の吹き出しの音（送られたときに1回だけ鳴る）
#    2026/12/27 nitoka「師匠と自分がテキストで話してるときの音がないと、淡々と進んでいくから、よくないかな」「studio oneの素材で作って」
#      → 2回目（アプリっぽい音）「音が全部馬鹿っぽいんだよね。かっこいいかおしゃれな感じで頼む。」
#      → 3回目（ローズ・鐘・ベースなど、低い和音）「なんか、曲聞いてる感じ。うんうん。別の音にしてもいいし。音の高さは止めた方がいいかもね」
#    4回目の決まり：
#      ・音程のある音を使わない（鐘・和音・ベース・ソナーは、曲の一部に聞こえる）。物が動く・触れる・擦れる音だけ
#      ・師匠と自分は、高さではなく、鳴っている物の違いで分ける。師匠＝届く（少し部屋が鳴る）／自分＝送る（短く、乾いている）
#      ・上へ跳ねない。高いほうは丸める
#    素材：Studio One 5 の効果音だけ（素のままは配れないので、加工したものだけを出す）
#    使い方：python3 -I tools/beat/text_sfx.py <sfx-src-1 を開いたフォルダ> <sfx-src-2 を開いたフォルダ>
#      → docs/sfx/text/<番号>-s.wav（師匠から届く）・-m.wav（自分が送る）。名前は docs/js/sfx.js の TEXT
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


def raw(name):
    if name not in _c:
        p = next(q for q in (os.path.join(d, name + ".mp3") for d in sys.argv[1:3]) if os.path.exists(q))
        b = subprocess.run(["ffmpeg", "-v", "quiet", "-i", p, "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True).stdout
        x = np.frombuffer(b, np.float32).astype(float)
        a = np.abs(x)
        _c[name] = x[np.argmax(a > a.max() * 0.02):] / a.max()
    return _c[name]


def flt(x, f0=None, f1=None, o=2):
    if f0:
        x = sosfilt(butter(o, f0, "high", fs=SR, output="sos"), x)
    if f1:
        x = sosfilt(butter(o, f1, "low", fs=SR, output="sos"), x)
    return x


def hit(name, at, tail, f0=120, f1=5000, rate=1.0, a=1.0, pre=0.004):
    """素材の at 秒にある当たりを切り出す。tail 秒で消える。rate：速さ（1 より小さいと重くなる）"""
    x = raw(name)
    n = int(tail * 1.7 * SR)
    pos = (at - pre) * SR + np.arange(n) * rate
    x = np.interp(np.clip(pos, 0, len(x) - 1), np.arange(len(x)), x)
    x = flt(x, f0, f1)
    k = max(2, int(a * SR / 1000))
    e = np.exp(-4.6 * np.maximum(0, np.arange(n) / SR - pre) / tail)
    e[:k] *= np.sin(np.linspace(0, np.pi / 2, k)) ** 2
    e[-int(n * 0.2):] *= np.linspace(1, 0, int(n * 0.2))
    x = x * e
    return x / max(1e-9, np.abs(x).max())


def air(name, at, sec, f0, f1, peak=0.4, rate=1.0):
    """息・擦れ：peak（0〜1）でいちばん大きくなる、なめらかなひと息"""
    x = raw(name)
    n = int(sec * SR)
    x = np.interp(np.clip(at * SR + np.arange(n) * rate, 0, len(x) - 1), np.arange(len(x)), x)
    # 素材の大小をならして、質感だけ使う
    w = int(0.012 * SR)
    x = x / (np.sqrt(np.convolve(x ** 2, np.ones(w) / w, "same")) + 0.02)
    x = flt(x, f0, f1)
    t = np.linspace(0, 1, n)
    e = np.where(t < peak, np.sin(t / peak * np.pi / 2) ** 2, np.cos((t - peak) / (1 - peak) * np.pi / 2) ** 2)
    x = x * e
    return x / max(1e-9, np.abs(x).max())


def chop(x, cuts):
    e = np.zeros(len(x))
    for a, b, v in cuts:
        e[int(a * SR): int(b * SR)] = v
    k = int(0.002 * SR)
    return x * np.convolve(e, np.hanning(k) / np.hanning(k).sum(), "same")


def mix(*xs):
    """(音, 秒, 大きさ[, 左右 -1〜1]) を重ねる → 2チャンネル"""
    y = np.zeros((max(int(q[1] * SR) + len(q[0]) for q in xs), 2))
    for q in xs:
        x, t, g, p = (*q, 0)[:4]
        i, a = int(t * SR), (p + 1) * np.pi / 4
        y[i: i + len(x)] += x[:, None] * g * np.array([np.cos(a), np.sin(a)]) * 1.414
    return y


def out(name, x, sec, room=0.0, rs=0.35, damp=2200, db=-21):
    """room：部屋の響きの量、rs：長さ、damp：響きの暗さ"""
    y = np.concatenate([x, np.zeros((int((rs + 0.05) * SR), 2))])
    if room:
        r = np.random.default_rng(9)
        n = int(rs * SR)
        for c in range(2):
            h = flt(r.standard_normal(n), 180, damp) * np.exp(-6.9 * np.arange(n) / n)
            h = np.concatenate([np.zeros(int(0.007 * SR) + c * 90), h / np.sqrt((h ** 2).sum())])
            y[:, c] += fftconvolve(np.concatenate([x.mean(1), np.zeros(len(y) - len(x))]), h)[: len(y)] * room
    y = np.stack([flt(y[:, c], 110, 7000) for c in range(2)], 1)[: int(sec * SR)]
    k = int(sec * 0.45 * SR)
    y[-k:] *= (np.cos(np.linspace(0, np.pi / 2, k)) ** 2)[:, None]
    # 聞こえの大きさ：200Hz より上の、いちばん大きい 50ms でそろえる
    m = flt(y.mean(1), 200)
    w = int(0.05 * SR)
    y *= 10 ** (db / 20) / np.sqrt(np.convolve(m ** 2, np.ones(w) / w, "same").max())
    y = np.tanh(y / 0.5) * 0.5
    z = resample_poly(y, 320, 441, axis=0)
    os.makedirs(OUT, exist_ok=True)
    sf.write(os.path.join(OUT, name + ".wav"), z, OUT_SR, subtype="PCM_16")
    # 音程が残っていないか：半音ごとに分けて、いちばん強い所にどれだけ寄っているか（はっきりした音程は 0.5 以上）
    v = y.mean(1)
    e5 = np.sqrt(np.convolve(v ** 2, np.ones(220) / 220, "same"))
    F = np.abs(np.fft.rfft(v, 1 << 16)) ** 2
    f = np.fft.rfftfreq(1 << 16, 1 / SR)
    q = f > 110
    E = np.bincount(np.floor(np.log2(f[q] / 110) * 12).astype(int), F[q])
    print("%-5s 立ち上がり%3dms 10dB%4dms 20dB%4dms 頭%5.1fdB 重心%5.0f 音程の寄り%.2f（%4.0fHz） 5kHzより上%4.1f%%" % (
        name, np.argmax(e5 > e5.max() * 0.5) / SR * 1000, np.where(e5 > e5.max() * 0.316)[0][-1] / SR * 1000, np.where(e5 > e5.max() * 0.1)[0][-1] / SR * 1000,
        20 * np.log10(np.abs(z).max()), (F * f).sum() / F.sum(), E.max() / E.sum(), 110 * 2 ** ((E.argmax() + 0.5) / 12), 100 * F[f > 5000].sum() / F.sum()))


# 物の音だけの10案から、8「封筒」に決まった（2026/12/27 nitoka「８で！！！」）。ほかの9案の作り方は、コミット 5bf6058 に残っている
# 08 紙：封筒が、机の上をすべってくる ／ 紙を1枚、指ではじく
out("08-s", mix((air("fs_tex_noise1", 2.285, 0.15, 900, 5200, 0.7, 1.3), 0, 0.75, -0.3), (hit("fs_tex_noise1", 0.18, 0.05, 180, 2600), 0.12, 1, 0.1)), 0.32, 0.16, 0.2, 2400)
out("08-m", mix((air("fs_tex_noise1", 2.794, 0.05, 900, 5200, 0.6, 1.3), 0, 0.6, 0.2), (hit("fs_tex_noise1", 0.18, 0.025, 260, 3400, 1.15), 0.036, 1)), 0.12)


# =========================================================
#  8「封筒」の仕上げ直し（2026/12/27 nitoka「うーん、もっとクリアに、そして、綺麗な音にできない？気にならないぐらいの音量がいいし。」）
#    元の素材はざらざらしていて、低い所に寄っていた。そこで
#      ・素材の音色（どの高さがどれだけあるか）だけを取り出して、粒のない、なめらかな息に組み直す
#      ・紙がふれる瞬間は、高いほうほど早く消えるようにして、輪郭をはっきりさせる
#      ・低いにごり（300Hz より下）をほとんど切る。師匠は左から真ん中へ、自分は真ん中から右へ動く
#      ・大きさは、耳の感じ方（A 特性）でそろえる
# =========================================================
_rng = np.random.default_rng(4)


def clean(name, at, sec, dur, tilt=0.0):
    """素材の音色をならして写しとった、粒のないなめらかな音。tilt：高いほうを 1 オクターブごとに何 dB 足すか"""
    x = raw(name)[int(at * SR): int((at + sec) * SR)]
    F = np.abs(np.fft.rfft(x * np.hanning(len(x)), 1 << 15)) ** 2
    f = np.fft.rfftfreq(1 << 15, 1 / SR)
    c = np.concatenate([[0], np.cumsum(F)])
    lo, hi = (np.clip((f * k / SR * (1 << 15)).astype(int), 0, len(F) - 1) for k in (0.75, 1.33))
    P = np.sqrt((c[hi + 1] - c[lo]) / (hi + 1 - lo))
    P *= (np.maximum(f, 100) / 1000) ** (tilt / 6.02)
    n = int(dur * SR)
    m = 1 << int(np.ceil(np.log2(n)))
    g = np.fft.rfftfreq(m, 1 / SR)
    y = np.fft.irfft(np.interp(g, f, P) * np.exp(2j * np.pi * _rng.random(len(g))), m)[:n]
    return y / np.sqrt((y ** 2).mean())


def slide(src, dur, f0, f1, lo, peak, grain=0.25, tilt=3.0):
    """紙がすべる：なめらかな息の、上の端が f0 から f1 へ動く。grain：紙の目の、ゆるい揺れ"""
    x = flt(clean(*src, dur, tilt), lo, None, 2)
    n = len(x)
    t = np.linspace(0, 1, n)
    k = 6
    bands = [flt(x, None, f0 * (f1 / f0) ** (i / (k - 1)), 2) for i in range(k)]
    y = np.zeros(n)
    for i, b in enumerate(bands):
        y += b * np.clip(1 - np.abs(t * (k - 1) - i), 0, 1)
    w = int(0.007 * SR)
    m = np.convolve(_rng.standard_normal(n + w), np.hanning(w), "valid")[:n]
    y *= 1 + grain * m / np.abs(m).max()
    e = np.where(t < peak, np.sin(t / peak * np.pi / 2) ** 2, np.cos((t - peak) / (1 - peak) * np.pi / 2) ** 2)
    return y * e / np.abs(y).max()


def touch(src, lows=0.35, bright=1.0, scale=1.0, tilt=3.0):
    """紙がふれる：高いほうほど早く消える、ひと当たり"""
    x = clean(*src, 0.12, tilt)
    n = np.arange(len(x)) / SR
    y = flt(x, 320, 900) * np.exp(-n / (0.016 * scale)) * lows
    y += flt(x, 900, 2600) * np.exp(-n / (0.009 * scale))
    y += flt(x, 2600, 6200) * np.exp(-n / (0.0045 * scale)) * bright
    a = int(0.0012 * SR)
    y[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    return y / np.abs(y).max()


def move(x, p0, p1):
    """左右の位置を、なめらかに動かす"""
    a = (np.linspace(p0, p1, len(x)) + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.414


def aw(x):
    F = np.fft.rfft(x)
    f = np.maximum(np.fft.rfftfreq(len(x), 1 / SR), 1)
    A = 12194 ** 2 * f ** 4 / ((f ** 2 + 20.6 ** 2) * np.sqrt((f ** 2 + 107.7 ** 2) * (f ** 2 + 737.9 ** 2)) * (f ** 2 + 12194 ** 2)) * 1.2589
    return np.fft.irfft(F * A, len(x))


def loud(v):
    w = int(0.08 * SR)
    v = np.concatenate([np.zeros(w), v, np.zeros(w)])
    return 10 * np.log10(np.convolve(aw(v) ** 2, np.ones(w) / w, "same").max() + 1e-12)


def paper(name, parts, sec, db, room=0.05):
    """parts：(2チャンネルの音, 秒, 大きさ)"""
    y = np.zeros((int(sec * SR), 2))
    for x, t, g in parts:
        i = int(t * SR)
        n = min(len(x), len(y) - i)
        y[i: i + n] += x[:n] * g
    r = np.random.default_rng(2)
    n = int(0.16 * SR)
    for c in range(2):  # ごく小さい、明るい部屋。響きは付けるというより、角を取るくらい
        h = flt(r.standard_normal(n), 700, 5500) * np.exp(-6.9 * np.arange(n) / n)
        y[:, c] += fftconvolve(y.mean(1), np.concatenate([np.zeros(200 + 70 * c), h / np.sqrt((h ** 2).sum())]))[: len(y)] * room
    y = np.stack([flt(y[:, c], 260, 9000) for c in range(2)], 1)
    k = int(0.3 * len(y))
    y[-k:] *= (np.cos(np.linspace(0, np.pi / 2, k)) ** 2)[:, None]
    y *= 10 ** ((db - loud(y.mean(1))) / 20)
    z = resample_poly(np.concatenate([y, np.zeros((441, 2))]), 1, 1, axis=0)
    sf.write(os.path.join(OUT, name + ".wav"), z, SR, subtype="PCM_16")
    v = y.mean(1)
    F = np.abs(np.fft.rfft(v, 1 << 16)) ** 2
    f = np.fft.rfftfreq(1 << 16, 1 / SR)
    q = f > 200
    E = np.bincount(np.floor(np.log2(f[q] / 200) * 12).astype(int), F[q])
    e5 = np.sqrt(np.convolve(v ** 2, np.ones(220) / 220, "same"))
    print("%-5s 山%3dms 20dB%4dms 頭%5.1fdB 耳の大きさ%5.1f 重心%5.0f 300Hzより下%4.1f%% 6kHzより上%4.1f%% 音程の寄り%.2f" % (
        name, e5.argmax() / SR * 1000, np.where(e5 > e5.max() * 0.1)[0][-1] / SR * 1000, 20 * np.log10(np.abs(z).max()), loud(v), (F * f).sum() / F.sum(),
        100 * F[f < 300].sum() / F.sum(), 100 * F[f > 6000].sum() / F.sum(), E.max() / E.sum()))


N2 = ("Noize Hit 03  C", 0.05, 0.6)
DB = -27  # 試作では sfx.js がさらに半分にして鳴らす（-33）。前の版は -30 くらいだったので、約3dB 小さい

# 11 便せん：薄くて、なめらか。はっきりしているのに、やわらかい
paper("11-s", [(move(slide(N2, 0.17, 5200, 3000, 1100, 0.62, 0.15, 0), -0.45, 0.0), 0, 0.5), (move(touch(N2, 0.5, 0.55, 1.0, 0), 0, 0), 0.125, 1)], 0.3, DB)
paper("11-m", [(move(touch(N2, 0.6, 0.42, 0.95, 0), 0.05, 0.05), 0, 1), (move(slide(N2, 0.09, 3200, 5200, 1300, 0.25, 0.15, 0), 0.1, 0.5), 0.004, 0.35)], 0.18, DB)
# 12 厚い封筒：置いた手ごたえがある。すべる音はひかえめ
paper("12-s", [(move(slide(N2, 0.13, 4200, 2400, 800, 0.65, 0.15, -1.5), -0.35, 0.0), 0, 0.3), (move(touch(N2, 1.5, 0.35, 1.4, 0), 0, 0), 0.095, 1)], 0.28, DB)
paper("12-m", [(move(touch(N2, 1.2, 0.4, 1.15, 0), 0.05, 0.05), 0, 1), (move(slide(N2, 0.07, 3000, 4400, 1000, 0.25, 0.15, -1.5), 0.1, 0.45), 0.004, 0.22)], 0.17, DB)
# 13 すべるだけ：当たる音なし。絹のように、すっと来て消える
paper("13-s", [(move(slide(N2, 0.24, 5600, 2600, 1000, 0.45, 0.12, 0), -0.5, 0.1), 0, 1)], 0.3, DB - 1)
paper("13-m", [(move(slide(N2, 0.13, 3200, 5600, 1200, 0.35, 0.12, 0), 0.0, 0.55), 0, 1)], 0.2, DB - 1)
# 14 ひとふれ：いちばん短い。紙の角が、机にふれるだけ
paper("14-s", [(move(touch(N2, 0.9, 0.35, 1.15, 0), -0.12, -0.12), 0, 1), (move(touch(N2, 0.5, 0.4, 0.8, 0), 0.08, 0.08), 0.05, 0.4)], 0.18, DB)
paper("14-m", [(move(touch(N2, 0.8, 0.38, 1.0, 0), 0.15, 0.15), 0, 1)], 0.12, DB)
