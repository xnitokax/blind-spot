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


CL = ("FX Perc 012", 0.02)  # 乾いた小さな打音
VC = "Fx Vinylcrackle"

# 07 無線：ザッと開いて、切れる ／ 送信ボタンを押す
sq = air("Noize Hit 03  C", 0.1, 0.11, 350, 2600, 0.12)
out("07-s", mix((chop(sq, [(0, 0.075, 1), (0.088, 0.1, 0.45)]), 0, 1, -0.1), (hit(*CL, 0.02, 500, 3500), 0, 0.5), (hit(VC, 2.39, 0.03, 300, 3000), 0.105, 0.4, 0.2)), 0.28, 0.22, 0.22, 1800)
out("07-m", mix((hit(*CL, 0.018, 300, 3800, 0.85), 0, 0.9), (hit("FX Perc 056", 0.02, 0.03, 120, 1200), 0, 0.4), (hit(*CL, 0.012, 700, 4500, 1.1), 0.052, 0.4)), 0.12)

# 02 レコードの針：盤に落ちる ／ 針が溝をはねる
out("02-s", mix((hit("090_Glitch_FX_Pass Impact 3", 0.215, 0.07, 130, 1500), 0, 0.75), (hit(VC, 2.39, 0.05, 250, 4500), 0.004, 0.8, 0.1), (hit(VC, 3.153, 0.04, 400, 5000), 0.085, 0.5, -0.35), (hit(VC, 3.048, 0.03, 500, 5000), 0.16, 0.32, 0.4), (air(VC, 2.2, 0.3, 500, 4200, 0.2), 0.01, 0.14)), 0.4, 0.14, 0.2, 2200)
out("02-m", mix((hit(VC, 2.39, 0.03, 250, 4200, 0.9), 0, 1), (hit(VC, 3.048, 0.02, 600, 5000), 0.045, 0.35, 0.3)), 0.12)

# 03 鉄の錠：かんぬきが、重く入る ／ 小さな掛け金
out("03-s", mix((hit(*CL, 0.02, 400, 4200, 0.8), 0, 0.5), (hit("090_Glitch_FX_Metal Impact 6", 1.686, 0.1, 160, 3200, 0.9), 0.055, 1), (hit("090_Glitch_FX_Iron Drum 5", 1.876, 0.05, 250, 4000), 0.055, 0.6, 0.15)), 0.45, 0.42, 0.42, 1700)
out("03-m", mix((hit("090_Glitch_FX_Iron Drum 5", 1.876, 0.035, 220, 4200, 1.05), 0, 1), (hit(*CL, 0.015, 500, 4500), 0.03, 0.55)), 0.14, 0.06, 0.12)

# 04 シャッター：古いカメラが1枚撮る ／ ダイヤルをひとつ回す
out("04-s", mix((hit(*CL, 0.02, 350, 4500), 0, 0.8), (hit("Fx Scratch1(4)", 0.254, 0.035, 300, 4800), 0.028, 0.65, -0.15), (hit("Fx Scratch3(2)", 0.105, 0.04, 200, 3600), 0.075, 1, 0.1), (hit("FX Perc 056", 0.02, 0.04, 120, 900), 0.075, 0.5)), 0.3, 0.2, 0.24, 2400)
out("04-m", mix((hit("Fx Scratch1(4)", 0.254, 0.02, 300, 3600, 0.85), 0, 0.8), (hit(*CL, 0.014, 300, 3200, 0.9), 0.012, 0.7)), 0.1)

# 05 蒸気：弁が一瞬あいて、息がもれる ／ 弁を閉める
out("05-s", mix((hit("fs_tex_steam", 1.262, 0.06, 150, 2600), 0, 0.6), (air("fs_tex_steam", 2.205, 0.24, 450, 3800, 0.14), 0, 1, 0.1)), 0.36, 0.25, 0.3, 2000)
out("05-m", mix((air("fs_tex_steam", 0.419, 0.06, 400, 3200, 0.3), 0, 0.7), (hit("fs_tex_steam", 1.262, 0.04, 150, 1800, 0.85), 0.035, 1)), 0.13)

# 06 スクラッチ：盤を、指でひとこすり ／ 指で止める
out("06-s", mix((hit("Fx Scratch3(2)", 0.105, 0.07, 220, 4200, 0.85), 0, 0.8, -0.2), (hit("Fx Scratch3(2)", 0.239, 0.09, 220, 4000, 0.8), 0.085, 1, 0.2)), 0.3, 0.16, 0.22, 2200)
out("06-m", mix((hit("Fx Scratch1", 0.165, 0.04, 300, 3800, 0.8), 0, 1), (hit("FX Perc 056", 0.02, 0.03, 120, 1000), 0.02, 0.4)), 0.12)

# 01 端末のキー：遠くで打つ音が3つ届く ／ エンターを深く押しこむ
key = lambda r, g=1: hit(*CL, 0.02, 260, 3600, r)
out("01-s", mix((key(1.0), 0, 0.75, -0.35), (key(1.12), 0.052, 0.6, 0.3), (key(0.82), 0.108, 1, 0), (hit("FX Perc 056", 0.02, 0.05, 120, 900), 0.108, 0.5)), 0.38, 0.3, 0.26, 1900)
out("01-m", mix((key(0.75), 0, 1), (hit("FX Perc 056", 0.02, 0.05, 120, 1000), 0.002, 0.75), (hit("090_West Coast_FX_Scratch_C", 0.688, 0.014, 600, 4000, 0.8), 0.06, 0.28)), 0.14, 0.05, 0.1)

# 08 紙：封筒が、机の上をすべってくる ／ 紙を1枚、指ではじく
out("08-s", mix((air("fs_tex_noise1", 2.285, 0.15, 900, 5200, 0.7, 1.3), 0, 0.75, -0.3), (hit("fs_tex_noise1", 0.18, 0.05, 180, 2600), 0.12, 1, 0.1)), 0.32, 0.16, 0.2, 2400)
out("08-m", mix((air("fs_tex_noise1", 2.794, 0.05, 900, 5200, 0.6, 1.3), 0, 0.6, 0.2), (hit("fs_tex_noise1", 0.18, 0.025, 260, 3400, 1.15), 0.036, 1)), 0.12)

# 09 遠い扉：廊下の奥で、重い扉が閉まる ／ 手もとの取っ手
out("09-s", mix((hit("120_Atmo_FX_Hit 1_D", 1.287, 0.12, 140, 1700, 0.85), 0, 1), (hit("090_Glitch_FX_Metal Impact 1", 1.337, 0.08, 200, 2200), 0.012, 0.6, 0.2)), 0.6, 0.7, 0.6, 1300)
out("09-m", mix((hit("090_Glitch_FX_Metal Impact 1", 1.337, 0.035, 220, 3000, 1.1), 0, 1), (hit(*CL, 0.014, 400, 3600), 0.026, 0.45)), 0.13)

# 10 乱れ：回線が一瞬こわれて、つながる ／ 一コマだけ欠ける
gl = air("090_Glitch_FX_Whoosh 3", 1.35, 0.13, 260, 4200, 0.2)
out("10-s", mix((chop(gl, [(0, 0.018, 1), (0.026, 0.034, 0.7), (0.052, 0.08, 0.9), (0.094, 0.1, 0.5)]), 0, 1, -0.3), (chop(air("Noize Hit 03  C", 0.3, 0.13, 500, 3400, 0.3), [(0.018, 0.026, 0.8), (0.08, 0.094, 1), (0.11, 0.125, 0.5)]), 0, 0.7, 0.3)), 0.24, 0.15, 0.18, 2000)
out("10-m", mix((chop(gl, [(0, 0.014, 1), (0.024, 0.032, 0.6)]), 0, 1), (hit(*CL, 0.014, 300, 3000), 0, 0.4)), 0.09)
