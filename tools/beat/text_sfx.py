# =========================================================
#  三部の、師匠と自分の吹き出しの音（送られたときに1回だけ鳴る）
#    2026/12/27 nitoka「師匠と自分がテキストで話してるときの音がないと、淡々と進んでいくから、よくないかな」「studio oneの素材で作って」
#      → 1回目（文字が並ぶあいだも鳴る）「変かな。送られた時に、音が鳴る感じでいいんだけど。…」
#      → 2回目（ポポン・ポコッ など、アプリっぽい12案）「ごめん、音が全部馬鹿っぽいんだよね。かっこいいかおしゃれな感じで頼む。」
#    3回目の決まり：
#      ・上へ跳ねる音（高さがのぼる）・裸の電子音・明るくのぼる並びは使わない（馬鹿っぽくなる）
#      ・一音ずつ、当たり（短い打音）・胴（低い和音や鐘）・響き（暗い部屋）を重ねる。左右にも少し広げる
#      ・高さは、安藤の曲（変ホ長調）に混ざる ソ・レ・シ♭・ファ のあたり。明るいドミソにしない
#      ・選ばれた効果音（低い風 → 鐘がこもる・せり上がって和音・シンギングボウル）と同じ仲間にする
#      ・一幕で130回くらい鳴るので、0.5 秒くらいで静かになる
#    素材：Studio One 5 の効果音（素のままは配れないので、加工したものだけを出す）＋ローズ jRhodes3c（CC BY 4.0）・Meatbass・VCSL（CC0）
#    使い方：python3 -I tools/beat/text_sfx.py <sfx-src-1 を開いたフォルダ> <sfx-src-2 を開いたフォルダ>
#      → docs/sfx/text/<番号>-s.wav（師匠から届く）・-m.wav（自分が送る）。名前は docs/js/sfx.js の TEXT
# =========================================================
import os
import sys

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sfx_studio as T  # noqa: E402
from sfx_studio import S, cutf  # noqa: E402
from sfx_design import SR, Mix, bp, chord, env, fade, hp, lp, pad, reverb, rhodes, sat, sweep  # noqa: E402

# コントラバスとピアノは、安藤の曲の楽器を使う（曲を作る所より前だけを読む）
_a = {"__file__": os.path.join(HERE, "ando.py"), "__name__": "ando"}
exec(compile(open(_a["__file__"], encoding="utf-8").read().split("#  和音：小節ごとに")[0], "ando.py", "exec"), _a)
bass, piano = _a["bass"], _a["piano"]

OUT_SR = 32000
OUT = os.path.join(HERE, "..", "..", "docs", "sfx", "text")
G2, D3, G3, Bb3, C4, D4, F4, G4 = 43, 50, 55, 58, 60, 62, 65, 67


def tone(name, semis, sec, tail, lpf=3000, a=3, start=0.0):
    """素材を高さを変えて読み、tail 秒で消す"""
    x = S(name, semis, lpf, start, None)[: int(sec * SR)]
    e = np.exp(-4.6 * np.arange(len(x)) / SR / tail)
    k = int(a * SR / 1000)
    e[:k] *= np.sin(np.linspace(0, np.pi / 2, k)) ** 2
    return fade(x * e[:, None], 0, 30)


def tick(name="FX Perc 049", semis=0, f=1800, tail=0.05):
    """当たり。指先くらいの、短い打音"""
    return tone(name, semis, 0.12, tail, f, 1.5)


def touch(g=0.05, f0=1400, f1=5200, ms=22):
    """指がふれる音。息のような、ごく薄い輪郭（ピッとした高い音にはしない）"""
    x = bp(S("Noize Hit 01  C", 5, None, 0.05, 0.2), f0, f1)[: int(0.12 * SR)]
    return fade(norm(x) * np.exp(-np.arange(len(x)) / SR / (ms / 1000))[:, None], 1.5, 40) * g


def wide(x, ms=9, g=0.5):
    """左右に少し広げる（片側だけ、ほんの少し遅らせる）"""
    n = int(ms * SR / 1000)
    y = pad(x, ms / 1000 + 0.01)
    d = np.zeros_like(y)
    d[n:] = lp(y, 1600)[:-n]
    y[:, 0] += d[:, 1] * g
    y[:, 1] -= d[:, 0] * g
    return y


def norm(x):
    return x / max(1e-9, np.abs(x).max())


def inhale(x, sec, dark=2600):
    """響きを逆回しにした、短い吸いこみ"""
    r = reverb(x, 1.0, 0.8, 3000)[::-1]
    return norm(fade(lp(r[-int(sec * SR):], dark), int(sec * 850), 2))


def out(name, x, db=-20, room=(0.9, 0.24, 2600), tail=0.75):
    x = reverb(x, *room)
    x = hp(x, 90)
    n = int(tail * SR)
    x = fade(x[:n], 0, int(tail * 550))  # 響きは、次の台詞にかからないように閉じる
    mono = x.mean(1)
    w = int(0.08 * SR)
    # 小さいスピーカーでも同じくらいに聞こえるよう、150Hz より上の大きさでそろえる
    m = hp(np.stack([mono, mono], 1), 150)[:, 0]
    lvl = np.sqrt(np.convolve(m ** 2, np.ones(w) / w, "same").max())
    x = x * 10 ** (db / 20) / lvl
    x = np.tanh(x / 0.6) * 0.6
    y = resample_poly(x, 320, 441, axis=0)
    os.makedirs(OUT, exist_ok=True)
    sf.write(os.path.join(OUT, name + ".wav"), y, OUT_SR, subtype="PCM_16")
    z = y.mean(1)
    F = np.abs(np.fft.rfft(z, 1 << 16)) ** 2
    f = np.fft.rfftfreq(1 << 16, 1 / OUT_SR)
    k = OUT_SR // 100
    e = np.sqrt((z[: len(z) // k * k].reshape(-1, k) ** 2).mean(1))
    top = []
    G = F.copy()
    for _ in range(3):
        i = G.argmax()
        top.append("%.0f" % f[i])
        G[np.abs(f - f[i]) < f[i] * 0.05] = 0
    e5 = np.sqrt(np.convolve(z ** 2, np.ones(160) / 160, "same"))
    print("%-5s 立ち上がり%3dms 山%3dms 10dB%4dms 20dB%4dms 頭%5.1fdB 強い高さ %-14s 重心%4.0f 150Hzより下%3.0f%% 3kHzより上%4.1f%%" % (
        name, np.argmax(e5 > e5.max() * 0.5) / OUT_SR * 1000, e.argmax() * 10, np.where(e > e.max() * 0.316)[0][-1] * 10, np.where(e > e.max() * 0.1)[0][-1] * 10, 20 * np.log10(np.abs(y).max()),
        " ".join(top), (F * f).sum() / F.sum(), 100 * F[f < 150].sum() / F.sum(), 100 * F[f > 3000].sum() / F.sum()))


# 01 夜のローズ：曲と同じローズを、5度の2音で短く。灯りがひとつ点くくらい
m = Mix(0.6).add(lp(chord([G3, D4], 92, 0.14, 0.004, 0.32), 5000), 0, 1).add(norm(tick(f=3000)), 0, 0.12).add(touch(0.05), 0, 1)
out("01-s", m.x)
m = Mix(0.5).add(lp(chord([Bb3, F4], 84, 0.1, 0.003, 0.24), 5200), 0, 1).add(norm(tick("FX Perc 025", f=3000)), 0, 0.08).add(touch(0.045), 0, 1)
out("01-m", m.x, tail=0.6)


# 02 ダブ：短く切った和音が、暗くなりながら2回こだまする（間は、曲の16分）
def dub(ms, vel, n, f):
    c = chord(ms, vel, 0.07, 0.0, 0.11)
    s = sum(tone("VES2 Synth Shot 166 - C", k - 72, 0.2, 0.13, 1800)[: int(0.18 * SR)] for k in ms) / len(ms)
    c[: len(s)] += norm(s) * np.abs(c).max() * 0.55
    c = sat(sweep(c, f, f * 0.35, 0.14), 1.5)
    m = Mix(0.8)
    for i in range(n):
        m.add(lp(c, 2800 * 0.5 ** i) if i else c + 0, i * 0.163, 0.42 ** i, p=[0, 0.55, -0.55][i])
    return m.x


out("02-s", dub([Bb3 - 12 + 0, G3, Bb3, D4], 104, 3, 5200), room=(0.8, 0.2, 2000), tail=0.85)
out("02-m", dub([D4, F4], 98, 2, 5600), room=(0.8, 0.18, 2000), tail=0.6)

# 03 黒い鐘：布をかけた鐘を、低く打つ
g = lambda st, f0, f1, tail, low=190: hp(sweep(tone("Melodic 140 Calmgong C#", st, 0.9, tail, 6000, 3, 0.026), f0, f1, 0.35), low, 3)
m = Mix(0.9).add(norm(g(-11.5, 5200, 800, 0.6)), 0, 1).add(norm(lp(tone("Fx Thud", -3, 0.2, 0.1), 420)), 0, 0.3).add(norm(tick(f=2600)), 0, 0.25).add(touch(0.07), 0, 1)
out("03-s", wide(m.x), room=(1.2, 0.28, 1900), tail=0.9)
m = Mix(0.6).add(norm(g(-4.5, 5200, 1000, 0.32, 290)), 0, 1).add(norm(tick("FX Perc 025", f=2800)), 0, 0.22).add(touch(0.06), 0, 1)
out("03-m", wide(m.x), room=(1.0, 0.24, 2100), tail=0.65)

# 04 ライターの蓋：金属の蓋が開く／閉まる。小さく鋭くではなく、重みのある金属
m = Mix(0.5).add(norm(tick("FX Perc 006", -2, 3600, 0.03)), 0, 0.5).add(norm(tone("090_Glitch_FX_Metal Impact 4", 3, 0.14, 0.09, 5200, 1)), 0.028, 0.8)
m.add(norm(tone("Fx Ting", -9.6, 0.4, 0.2, 4200, 3)), 0.03, 0.34).add(norm(lp(tick("FX Perc 095", 4), 500)), 0.028, 0.35)
out("04-s", wide(m.x, 6, 0.35), room=(0.6, 0.22, 2800), tail=0.55)
m = Mix(0.4).add(norm(tone("090_Glitch_FX_Metal Impact 4", -1, 0.1, 0.055, 4200, 1)), 0, 0.9).add(norm(tick("FX Perc 012", -3, 3200, 0.03)), 0.045, 0.4).add(norm(lp(tick("FX Perc 095", 2), 480)), 0, 0.5)
out("04-m", wide(m.x, 6, 0.35), room=(0.5, 0.2, 2400), tail=0.4)

# 05 吸って、止まる：ひと息吸いこんで、低い和音で止まる。選ばれた「重ねる」の音の、ごく小さい版
c = lp(chord([G3, D4], 100, 0.09, 0.0, 0.16), 3600)
m = Mix(0.6).add(inhale(chord([G3, C4, D4], 90, 0.4), 0.15), 0, 0.5).add(norm(c), 0.15, 1).add(norm(lp(tone("Fx Thud", -4, 0.22, 0.12), 450)), 0.15, 0.4)
out("05-s", wide(m.x), room=(0.7, 0.2, 2000), tail=0.7)
c = lp(chord([Bb3, F4], 92, 0.06, 0.0, 0.12), 4000)
m = Mix(0.4).add(inhale(chord([Bb3, F4], 90, 0.4), 0.08, 3000), 0, 0.4).add(norm(c), 0.08, 1).add(norm(tick(f=1300)), 0.08, 0.2)
out("05-m", wide(m.x), room=(0.6, 0.17, 2200), tail=0.5)


# 06 低い圧：音というより、手に伝わる一押し。飾りなし
def press(k, sec, drive):
    t = np.arange(int(sec * SR)) / SR
    x = tone("VES2 Synth Shot 166 - C", k - 72, sec, sec * 0.5, 2000, 3, 0.05)
    x = np.concatenate([x, np.zeros((max(0, len(t) - len(x)), 2))])
    return lp(sat(norm(x) * 1.2, drive), 1800)


m = Mix(0.4).add(norm(press(46, 0.2, 2.6)), 0, 1).add(norm(lp(tone("FX Perc 044", 5.6, 0.2, 0.1), 600)), 0, 0.6).add(norm(tick("FX Perc 049", f=3200, tail=0.03)), 0, 0.22)
out("06-s", m.x, room=(0.4, 0.12, 1500), tail=0.38)
m = Mix(0.3).add(norm(press(53, 0.13, 2.4)), 0, 1).add(norm(tick("FX Perc 025", f=3600, tail=0.03)), 0, 0.22)
out("06-m", m.x, room=(0.4, 0.1, 1700), tail=0.3)


# 07 ノイズの切れはし：回線の乱れを、短く切って、低い音で受ける
def shred(name, start, cuts, f0, f1):
    x = bp(S(name, -7, None, start, 0.4), f0, f1)
    e = np.zeros(len(x))
    for a, b, v in cuts:
        i, j = int(a * SR), int(b * SR)
        e[i:j] = v
    k = int(0.0015 * SR)
    e = np.convolve(e, np.hanning(k) / np.hanning(k).sum(), "same")
    return norm(x * e[:, None])


m = Mix(0.5).add(shred("Multi Glitch 02  C", 0.4, [(0, 0.022, 1), (0.034, 0.046, 0.6), (0.07, 0.1, 0.85)], 350, 4200), 0, 0.6, p=-0.25)
m.add(norm(lp(rhodes(G3, 96, 0.09, 0.2), 3200)), 0.07, 0.9).add(norm(lp(tone("Fx Thud", -3, 0.2, 0.1), 450)), 0.07, 0.35)
out("07-s", m.x, room=(0.6, 0.18, 2200), tail=0.5)
m = Mix(0.4).add(norm(lp(rhodes(D4, 90, 0.05, 0.13), 3600)), 0, 0.9).add(shred("Multi Glitch 02  C", 0.55, [(0, 0.018, 0.8), (0.03, 0.05, 1), (0.062, 0.07, 0.5)], 400, 4500), 0.03, 0.5, p=0.25)
out("07-m", m.x, room=(0.5, 0.15, 2300), tail=0.4)

# 08 コントラバス：指で1本はじく。夜のジャズ
m = Mix(0.7).add(sat(norm(bass(G2, 92, 0.3)) * 1.1, 1.9), 0, 1).add(norm(tick(f=1200)), 0, 0.08)
out("08-s", lp(m.x, 5000), room=(0.8, 0.2, 2000), tail=0.7)
m = Mix(0.5).add(sat(norm(bass(D3, 80, 0.15)) * 1.1, 1.9), 0, 1)
out("08-m", lp(m.x, 5000), room=(0.8, 0.18, 2200), tail=0.5)

# 09 暗いピアノ：布を挟んだピアノの、低い5度。部屋が鳴る
m = Mix(0.8).add(lp(piano(G3 - 12, 60, 0.4), 3000), 0, 0.7).add(lp(piano(D4 - 12 + 12, 58, 0.35), 3400), 0.006, 0.8).add(norm(tick(f=1000)), 0, 0.05)
out("09-s", wide(m.x, 7, 0.3), room=(1.3, 0.32, 1900), tail=0.95)
m = Mix(0.6).add(lp(piano(F4, 56, 0.2), 3600), 0, 1)
out("09-m", wide(m.x, 7, 0.3), room=(1.1, 0.26, 2100), tail=0.65)

# 10 遠いソナー：2オクターブ以上落として、暗い水の中で鳴らす
so = lambda k, sec, tail, f: tone("140_9mm_FX_Sonar_Gm", k - 91.2, sec, tail, f, 5, 0.022)
m = Mix(0.9).add(norm(so(Bb3, 0.8, 0.42, 2200)), 0, 1).add(norm(lp(rhodes(Bb3 - 12, 80, 0.2, 0.3), 1500)), 0, 0.4).add(norm(tick(f=2200)), 0, 0.12)
out("10-s", wide(m.x, 11), room=(1.5, 0.36, 1500), tail=0.95)
m = Mix(0.6).add(norm(so(F4, 0.4, 0.22, 2600)), 0, 1).add(norm(tick("FX Perc 025", f=2600)), 0, 0.12)
out("10-m", wide(m.x, 11), room=(1.2, 0.28, 1700), tail=0.6)
