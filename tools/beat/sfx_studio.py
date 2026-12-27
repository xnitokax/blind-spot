# =========================================================
#  三部の効果音：Studio One の効果音の素材を芯にして、楽器の録音と重ねる（3 回目の作り方）
#    2026/12/24 nitoka「もっと面白い音の素材いっぱいあったと思うんだけど。stdioone探してみてよ。今まで使ったやつを使ってない？？？」
#      「ごめん、コマンドいっぱい出してもいいから、いいやつ作ってくれ！！！」「数多く取ろうよ」
#    前の nitoka の言葉（2 回目から引きつぐ）：「Breakもうちょい頑張ってほしい」「人に近づいたときの音とか、スキャン系の音がいいのにない」
#      「使う楽器をいっぱい変えたりしたり、もっと全部雰囲気重視で作ってほしい」「シンバルはでかすぎ。耳痛いかなぁ」
#    好み：柔らかく・ふんわり・低め。高い音・ピコピコ・コミカル・鋭いアタックは苦手
#    素材：
#      ・Studio One 5 のループの中の効果音（FX Sounds・Effects・Atmo）。nitoka の PC で、全部を 1 つの曲に並べて
#        トラックごとに書き出し、mp3 にしたもの（sfx-src-1.zip・sfx-src-2.zip、520 個）。作品の中で使うのはよいが、
#        素のままは配れないので、リポジトリには入れない。ここで加工した効果音だけを docs/sfx に出す
#      ・楽器：jRhodes3c（CC BY 4.0）・VCSL（CC0）。道具（フィルター・響きなど）は sfx_design.py のものを使う
#    使い方：python3 -I tools/beat/sfx_studio.py <sfx-src-1 を開いたフォルダ> <sfx-src-2 を開いたフォルダ> [jRhodes3c のフォルダ] [VCSL のフォルダ]
#      → docs/sfx/<効果音>-<候補>.mp3 と docs/js/sfx-list.js
# =========================================================
import json
import os
import subprocess
import sys

import numpy as np

_args = sys.argv[1:]
SRC_DIRS = _args[:2]
sys.argv = [sys.argv[0]] + _args[2:4]  # sfx_design は、楽器のフォルダを sys.argv から読む
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sfx_design as D  # noqa: E402
from sfx_design import (SR, Mix, chord, cut, env, fade, hp, lp, pad, pitch, reverb, rhodes, sub,  # noqa: E402
                        sumx, sweep, tape_stop)

import pyloudnorm  # noqa: E402
import soundfile as sf  # noqa: E402

# ---------------------------------------------------------
#  Studio One の素材を読む：前後の無音を切る（書き出しの下にうっすらノイズが残っているので、-62 dB までを無音とみなす）
# ---------------------------------------------------------
_src = {}


def S(name, semis=0, lpf=None, start=0.0, dur=None, rev=False):
    if name not in _src:
        path = next((os.path.join(d, name + ".mp3") for d in SRC_DIRS if os.path.exists(os.path.join(d, name + ".mp3"))), None)
        if path is None:
            raise FileNotFoundError(name)
        raw = subprocess.run(["ffmpeg", "-v", "quiet", "-i", path, "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True).stdout
        x = np.frombuffer(raw, np.float32).astype(np.float64)
        w = SR // 20
        n = len(x) // w
        db = 20 * np.log10(np.sqrt((x[: n * w].reshape(n, w) ** 2).mean(1)) + 1e-9)
        on = np.where(db > max(-62, db.max() - 58))[0]
        x = x[max(0, on[0] * w - 256): (on[-1] + 1) * w]
        x = x / max(1e-9, np.abs(x).max())
        _src[name] = np.stack([x, x], 1)
    x = _src[name]
    x = x[int(start * SR):]
    if dur is not None:
        x = x[: int(dur * SR)]
    x = fade(x, 3, 40 if dur is None else 250)  # 途中で切ったときは、なめらかに消す
    if semis:
        x = pitch(x, semis)
    if lpf:
        x = lp(x, lpf, 2)
    if rev:
        x = x[::-1]
    return x.copy()


def cutf(x, sec, r=0.3):
    """途中で切る。終わりの r 秒で、なめらかに消す（「ぷつっ」とならないように）"""
    return fade(cut(x, sec), 0, int(r * 1000))


def tstop(x, sec, end=0.35, curve=1.4):
    """テープが止まるように下がる。最後はゆっくり消す"""
    return fade(tape_stop(x, sec, end, curve), 0, 500)


def peak_t(x):
    """いちばん大きいところ（秒）"""
    e = np.abs(x).max(1)
    k = 512
    n = len(e) // k
    return int(np.argmax(e[: n * k].reshape(n, k).max(1))) * k / SR


def swell(x, sec):
    """響きをつけて逆回しにした「吸いこみ」の、最後の sec 秒"""
    r = reverb(x, 1.6, 0.7)[::-1]
    return fade(r[-int(sec * SR):], int(sec * 600), 0)


Am9, Am9_lo, Bmaj9, F7sus = D.Am9, D.Am9_lo, D.Bmaj9, D.F7sus
vib, vib_bow, kalimba, glass, slit, frame, bdrum, timp, gong, heartbeat = (
    D.vib, D.vib_bow, D.kalimba, D.glass, D.slit, D.frame, D.bdrum, D.timp, D.gong, D.heartbeat)


# ---------------------------------------------------------
#  潜る（DIVE）：一文の中へ沈む。短く、低く
# ---------------------------------------------------------
def press_1():
    m = Mix(1.6)
    w = S("Fx Whooshdown", lpf=4000, dur=1.3)
    m.add(env(sweep(w, 4000, 280, 1.0), [(0, 0), (0.08, 1), (0.9, 0.5), (1.3, 0)]), 0, 0.55)
    m.add(sweep(rhodes(58, 90, 0.5, 0.6), 3500, 350, 0.5), 0.05, 0.8)
    m.add(lp(cutf(S("Fx Thud", -5), 1.2), 380), 0.05, 0.55)
    return reverb(m.x, 1.2, 0.2)


def press_2():
    """2026/12/28 nitoka「潜る時の音、もうちょい潜る感つよくてもいいね。」
    選んだ音（press_2b）を芯に残して、水面へ落ちる → 当たる → 光が届かなくなるように、こもりながら沈む、を足した。
    前の音は 250Hz より上がほとんど無く、スマホのスピーカーでは鳴っていなかったので、沈む動きは 250〜2000Hz でも聞こえるようにする"""
    m = Mix(2.6)
    t = 0.42  # 水面に着くところ
    m.add(press_2b(), t - 0.34, 0.8)
    # 落ちていく風：だんだん速く、低く
    w = S("pa_fx128_dwn_downwards", lpf=3800, dur=0.75)
    m.add(env(sweep(w, 3600, 420, 0.6, curve=1.6), [(0, 0), (0.05, 0.6), (t - 0.05, 1), (t + 0.05, 0.5), (0.75, 0)]), 0, 1.5)
    # 水面：とがらせず、「どぷん」の重さだけ
    m.add(lp(cutf(S("Fx Thud", -5), 0.9), 520), t, 0.55)
    a = S("Fx Water", lpf=1900, dur=1.5)
    m.add(env(sweep(a, 1900, 260, 1.1), [(0, 0), (0.05, 1), (0.5, 0.45), (1.5, 0)]), t, 0.5)
    # 水の中：ローズの低い和音が、下がりながらこもっていく
    c = tape_stop(chord([46, 53, 58, 65], 100, 1.7, 0.012, 0.5), 1.7, 0.72, 1.2)
    m.add(env(sweep(c, 2100, 240, 1.25, curve=0.8), [(0, 0), (0.03, 1), (1.0, 0.6), (1.9, 0)]), t, 0.95)
    m.add(sub(125, 44, 1.2), t, 0.3)
    return reverb(m.x, 1.7, 0.28, 1800)


def press_2b():
    m = Mix(1.8)
    w = cutf(S("128_Ether_FX_Whoosh 2", lpf=2500), 1.1)
    m.add(env(w, [(0, 0), (0.12, 1), (0.8, 0.6), (1.1, 0)]), 0, 0.6)
    g = cutf(S("Melodic 140 Calmgong C#", -12), 1.5)
    m.add(sweep(g, 2500, 300, 0.8), 0.06, 0.8)
    return reverb(m.x, 1.3, 0.22)


def press_3():
    m = Mix(1.6)
    w = cutf(S("Fx Spacewind", lpf=3200), 1.3)
    m.add(env(w, [(0, 0), (0.04, 1), (1.3, 0)]), 0, 0.6)
    m.add(slit(True, 2), 0.02, 0.8)
    m.add(sub(95, 55, 0.4), 0.02, 0.25)
    return reverb(m.x, 1.2, 0.2)


def press_4():
    m = Mix(1.6)
    t = 0.38
    m.add(swell(cutf(S("Texture Arctic", lpf=3000), 0.6), t), 0, 0.6)
    m.add(lp(chord([46, 58, 61, 65], 96, 0.5, 0.006, 0.6), 900), t, 1.0)
    m.add(lp(cutf(S("Fx Thud", -7), 1.0), 300), t, 0.4)
    return reverb(m.x, 1.3, 0.22)


def press_5():
    m = Mix(1.8)
    s = S("VES2 Synth Shot 143 - A#", -12, lpf=2200)
    m.add(reverb(s, 1.4, 0.45), 0, 0.9)
    m.add(env(cutf(S("090_Glitch_FX_Whoosh 2", lpf=1600), 1.0), [(0, 0), (0.1, 1), (1.0, 0)]), 0, 0.45)
    return reverb(m.x, 1.0, 0.15)


# ---------------------------------------------------------
#  重ねる（OVERLAY のカットイン）・解析開始：吸いこんで、決める
# ---------------------------------------------------------
def show_1():
    m = Mix(2.6)
    r = S("sp_fx100_reversehit3", lpf=5000)
    t = peak_t(r)
    m.add(r, 0, 0.8)
    m.add(chord(Am9, 110, 0.6, 0.006, 0.6), t, 0.9)
    m.add(frame(), t, 0.5)
    return reverb(m.x, 1.6, 0.2)


def show_2():
    m = Mix(2.6)
    u = S("Uplifter Effect 09 C", lpf=5000, start=1.3, dur=2.0)
    t = peak_t(u)
    m.add(env(u, [(0, 0), (0.3, 1), (t, 1), (t + 0.6, 0.3), (2.0, 0)]), 0, 0.6)
    m.add(chord(Am9, 112, 0.6, 0.006, 0.6), t, 0.9)
    m.add(lp(cutf(S("Fx Thud", -4), 1.2), 500), t, 0.5)
    return reverb(m.x, 1.6, 0.22)


def show_3():
    m = Mix(2.4)
    h = S("120_Atmo_FX_Hit 3_D", lpf=4500)
    t = peak_t(h)
    m.add(h, 0, 0.7)
    m.add(cutf(S("Melodic 140 Calmgong C#"), 2.0), t, 0.55)
    m.add(rhodes(46, 104, 0.6, 0.6), t, 0.6)
    return reverb(m.x, 1.6, 0.22)


def show_4():
    m = Mix(2.6)
    m.add(env(cutf(S("Noize Hit Delay 05  C", lpf=3000), 2.4), [(0, 1), (1.6, 0.4), (2.4, 0)]), 0, 0.55)
    m.add(chord(Am9, 114, 0.35, 0.004, 0.5), 0, 0.9)
    m.add(bdrum("hit_mf1"), 0, 0.5)
    m.add(lp(chord(Am9, 80, 0.3, 0.004, 0.4), 1500), 0.36, 0.3)  # こだま
    m.add(lp(chord(Am9, 70, 0.3, 0.004, 0.4), 900), 0.72, 0.2)
    return reverb(m.x, 1.5, 0.2)


def show_5():
    m = Mix(2.6)
    p = S("128_Ether_FX_Pass Impact 2", lpf=4500)
    t = peak_t(p)
    m.add(p, 0, 0.7)
    m.add(chord([59, 63, 66, 70], 96, 0.15, 0.004, 0.2), max(0, t - 0.18), 0.5)
    m.add(chord(Am9, 112, 0.7, 0.006, 0.6), t, 0.9)
    return reverb(m.x, 1.6, 0.22)


# ---------------------------------------------------------
#  記録が増えた：やさしく、短く
# ---------------------------------------------------------
def add_1():
    m = Mix(2.0)
    m.add(env(cutf(S("Melodic 140 Calmgong C#"), 1.6), [(0, 1), (1.0, 0.6), (1.6, 0)]), 0, 0.6)
    m.add(kalimba(65), 0.1, 0.5, p=0.25)
    return reverb(m.x, 1.4, 0.22)


def add_2():
    m = Mix(2.0)
    m.add(S("VES2 Synth Shot 143 - A#", lpf=3000), 0, 0.7, p=-0.2)
    m.add(S("VES2 Synth Shot 143 - A#", 7, lpf=3000), 0.11, 0.6, p=0.2)
    return reverb(m.x, 1.5, 0.3)


def add_3():
    m = Mix(2.0)
    m.add(env(cutf(S("Noize Hit Delay 01 C", lpf=1800), 1.8), [(0, 1), (1.2, 0.5), (1.8, 0)]), 0, 0.5)
    m.add(vib(65), 0.02, 0.6)
    return reverb(m.x, 1.4, 0.22)


def add_4():
    m = Mix(2.0)
    m.add(env(cutf(S("Fx Ting", -5, lpf=3000), 1.8), [(0, 1), (1.8, 0)]), 0, 0.6)
    m.add(rhodes(61, 76, 0.4, 0.6), 0, 0.45)
    return reverb(m.x, 1.4, 0.22)


def add_5():
    m = Mix(2.0)
    b = cutf(S("Melodic 140 Bowedbowl Dm", 3, lpf=3500), 1.8)
    m.add(env(b, [(0, 0), (0.05, 1), (1.0, 0.7), (1.8, 0)]), 0, 0.8)
    return reverb(m.x, 1.4, 0.2)


# ---------------------------------------------------------
#  崩した（BREAK）：いちばん大きく。吸いこんで、低く重く落ちる
# ---------------------------------------------------------
def break_1():
    m = Mix(4.6)
    r = S("sp_fx100_reversehit3", lpf=4500)
    t = peak_t(r)
    m.add(r[: int(t * SR)], 0, 0.7)
    m.add(lp(cutf(S("Fx Thud", -3), 2.5), 600), t, 1.0)
    m.add(env(S("Fx Ache", lpf=3000), [(0, 1), (3.0, 0.3), (4.0, 0)]), t, 0.7)
    m.add(chord(Am9_lo, 118, 1.6, 0.004, 1.0), t, 0.8)
    m.add(lp(pitch(gong("gong_mf"), -5), 1800), t + 0.05, 0.3)
    return reverb(m.x, 2.4, 0.2, 3500)


def break_2():
    m = Mix(4.6)
    u = S("Uplifter Effect 09 C", lpf=4500, start=1.0, dur=1.2)
    t = peak_t(u)
    m.add(env(u[: int(t * SR)], [(0, 0), (t, 1)]), 0, 0.6)
    m.add(env(S("Fx Broken", lpf=3500), [(0, 1), (3.0, 0.3), (3.8, 0)]), t, 0.9)
    m.add(timp(4, 2), t, 0.6)
    m.add(chord(Am9_lo, 120, 1.4, 0.004, 1.0), t, 0.8)
    m.add(lp(cutf(S("Fx Thud", -5), 2.0), 450), t, 0.7)
    return reverb(m.x, 2.2, 0.2, 3500)


def break_3():
    m = Mix(4.6)
    m.add(S("090_Glitch_FX_Metal Impact 1", lpf=4000), 0, 0.8)
    m.add(env(S("Fx Abyss", lpf=3000), [(0, 1), (3.5, 0.3), (4.2, 0)]), 0, 0.6)
    m.add(chord(Am9_lo, 118, 0.5, 0.004, 0.3), 0, 0.7)
    m.add(lp(tstop(cutf(chord(F7sus, 100, 1.6, 0.004, 0.4), 1.8), 1.4, 0.3), 2600), 0.3, 0.55)
    m.add(sub(80, 35, 1.6), 0, 0.35)
    return reverb(m.x, 2.2, 0.2, 3500)


def break_4():
    m = Mix(4.6)
    m.add(S("Fx 130 Nightofthekomet", lpf=3500), 0, 0.9)
    m.add(lp(cutf(S("Fx Thud", -4), 2.4), 500), 0, 0.7)
    m.add(env(S("Fx Spacewind", lpf=2400), [(0, 0), (0.05, 1), (2.4, 0)]), 0.05, 0.45)
    m.add(chord(Am9_lo, 120, 1.8, 0.004, 1.0), 0, 0.75)
    return reverb(m.x, 2.4, 0.2, 3500)


def break_5():
    m = Mix(4.6)
    p = S("090_Glitch_FX_Pass Impact 1", lpf=4000)
    t = peak_t(p)
    m.add(p, 0, 0.8)
    m.add(lp(cutf(S("Fx Thud", -3), 2.2), 550), t, 0.8)
    tr = S("128_Ether_FX_Transform 3", lpf=3000, dur=3.2)
    m.add(env(tr, [(0, 0), (0.3, 1), (2.4, 0.5), (3.2, 0)]), t + 0.25, 0.45)
    m.add(chord(Am9_lo, 116, 1.4, 0.004, 1.0), t, 0.7)
    return reverb(m.x, 2.2, 0.2, 3500)


# ---------------------------------------------------------
#  予測の外（BLIND//SPOT）：時間が止まる。あやしく、低く、長め
# ---------------------------------------------------------
def blind_1():
    m = Mix(5.5)
    c = chord(Am9, 100, 1.4, 0.006, 0.4)
    m.add(tstop(cutf(c, 1.6), 1.1, 0.25), 0, 0.8)
    h = S("Atmos 125 Haunted G", 3, lpf=3000, start=3.0, dur=4.0)
    m.add(env(h, [(0, 0), (1.5, 0.7), (3.2, 1), (4.0, 0)]), 0.6, 0.6)
    m.add(heartbeat(1.6, 0.3), 0, 0.5)
    return reverb(m.x, 3.0, 0.3, 3000)


def blind_2():
    m = Mix(5.5)
    b = S("Melodic 140 Bowedbowl Dm", -4, lpf=3000)
    m.add(swell(cut(b, 0.6), 0.8), 0, 0.6)
    m.add(reverb(env(b, [(0, 0), (0.1, 1), (len(b) / SR, 0.8)]), 3.0, 0.5, 2500), 0.8, 0.7)
    w = S("Texture Whole", lpf=1500, dur=4.5)
    m.add(env(w, [(0, 0), (1.5, 1), (3.5, 0.7), (4.5, 0)]), 0.6, 0.45)
    return m.x


def blind_3():
    m = Mix(5.5)
    d = S("Fx Distopyia", lpf=3000, start=1.0, dur=4.6)
    m.add(env(sweep(d, 3000, 260, 4.0, curve=0.7), [(0, 0), (0.3, 1), (4.6, 0)]), 0, 0.8)
    m.add(slit(True, 3), 0, 0.7)
    m.add(sub(70, 40, 1.5), 0, 0.3)
    return reverb(m.x, 2.8, 0.3, 2800)


def blind_4():
    m = Mix(5.5)
    s = S("140_9mm_FX_Sonar_Gm", -5, lpf=2500, dur=1.6)
    m.add(reverb(s, 3.2, 0.55, 2500), 0, 0.9)
    o = S("Atmos 125 Orbiter D#", lpf=1200, dur=5.0)
    m.add(env(o, [(0, 0), (1.0, 1), (3.5, 0.6), (5.0, 0)]), 0, 0.6)
    return m.x


def blind_5():
    m = Mix(5.5)
    mt = S("sp_fx100_melt", lpf=2500, dur=4.6)
    m.add(env(mt, [(0, 0), (0.4, 1), (3.5, 0.6), (4.6, 0)]), 0, 0.55)
    c = sumx(chord(Am9, 100, 2.6, 0.01, 0.6), vib(70) * 0.3)
    m.add(tstop(cutf(c, 3.2), 3.2, 0.4, 1.0), 0, 0.8)
    return reverb(m.x, 2.8, 0.3, 2800)


# ---------------------------------------------------------
#  外れ：控えめに、しぼむ
# ---------------------------------------------------------
def miss_1():
    m = Mix(1.6)
    m.add(env(cutf(S("Fx Detunedrop", lpf=1500), 1.3), [(0, 1), (1.3, 0)]), 0, 0.8)
    return reverb(m.x, 1.0, 0.15)


def miss_2():
    m = Mix(1.6)
    m.add(S("Fx Blurt", lpf=1500), 0, 0.6)
    m.add(rhodes(58, 74, 0.35, 0.3), 0.02, 0.45, p=-0.2)
    m.add(rhodes(59, 66, 0.35, 0.3), 0.035, 0.4, p=0.2)
    return reverb(lp(m.x, 2400), 1.0, 0.15)


def miss_3():
    m = Mix(1.6)
    s = pad(S("VES2 Synth Shot 143 - A#", lpf=2400), 0.6)
    m.add(tstop(reverb(s, 0.8, 0.3), 0.5, 0.55), 0, 0.9)
    return m.x


def miss_4():
    m = Mix(1.6)
    m.add(env(cutf(S("Fx Impact Clunk", lpf=1800), 1.4), [(0, 1), (1.4, 0)]), 0, 0.8)
    return reverb(m.x, 1.0, 0.15)


def miss_5():
    m = Mix(1.6)
    m.add(lp(cutf(S("Fx Thud", -7), 0.9), 380), 0, 0.9)
    m.add(frame("HDrumL_HitMuted_v2_rr1"), 0, 0.5)
    return reverb(m.x, 1.0, 0.15)


# ---------------------------------------------------------
#  人に近づいた：ふくらむ・ぬくもる・気配が近づく
# ---------------------------------------------------------
def human_1():
    m = Mix(5.0)
    r = S("Fx Riser Carriage", lpf=3500)
    m.add(r, 0, 0.7)
    m.add(heartbeat(0, 0.3), 0, 0.6)
    t = peak_t(r)
    m.add(chord([46, 56, 60, 61, 65], 74, 1.8, 0.05, 1.0), max(0.4, t - 0.6), 0.55)
    return reverb(m.x, 2.6, 0.28, 3500)


def human_2():
    m = Mix(5.0)
    s = S("Sweep 03", lpf=2800, dur=4.6)
    m.add(env(s, [(0, 0), (2.5, 0.8), (3.8, 1), (4.6, 0)]), 0, 0.55)
    for i, n in enumerate([58, 65, 68]):
        m.add(env(vib_bow(n), [(0, 0), (1.2, 1), (3.0, 0.7), (3.8, 0)]), 0.8 + i * 0.1, 0.3, p=(i - 1) * 0.4)
    return reverb(m.x, 2.6, 0.28, 3500)


def human_3():
    m = Mix(5.0)
    a = S("Texture Air", lpf=1200, dur=2.6)
    m.add(env(a, [(0, 0), (0.9, 1), (1.1, 0.8), (2.4, 0)]), 0, 0.5)  # 息を吸って、吐く
    m.add(cutf(S("Melodic 140 Calmgong C#"), 3.0), 1.0, 0.5)
    for i, n in enumerate([58, 61, 65]):
        g = lp(pitch(glass(n + 12), -12), 3000)
        m.add(env(cut(g, 3.0), [(0, 0), (1.0, 1), (2.2, 0.8), (3.0, 0)]), 1.0 + i * 0.1, 0.25, p=(i - 1) * 0.5)
    return reverb(m.x, 2.6, 0.28, 3500)


def human_4():
    m = Mix(5.0)
    h = S("Atmos 125 Haunted G", 3, lpf=3000, start=3.4, dur=3.4)
    m.add(env(h, [(0, 0), (2.8, 1), (3.4, 0)]), 0, 0.65)
    m.add(heartbeat(2.0, 0.3), 0, 0.55)
    m.add(rhodes(58, 78, 2.0, 1.0), 2.4, 0.5)
    return reverb(m.x, 2.6, 0.28, 3500)


def human_5():
    m = Mix(5.0)
    pd = S("ic_pad90_nebule_Ebm", lpf=3000, dur=3.2)
    m.add(env(pd, [(0, 0), (1.8, 1), (2.4, 0.6), (3.2, 0)]), 0, 0.6)
    m.add(chord([46, 56, 60, 61, 65], 80, 2.0, 0.04, 1.0), 1.8, 0.6)
    return reverb(m.x, 2.6, 0.28, 3500)


# ---------------------------------------------------------
#  写しを取り出す・出力開始：スキャン・データを読む
# ---------------------------------------------------------
def extract_1():
    m = Mix(3.8)
    s = S("140_9mm_FX_Sonar_Gm", -3, lpf=3500, dur=3.4)
    m.add(s, 0, 0.7)
    n = D.noise(2.6)
    m.add(env(sweep(n, 220, 1600, 2.4, "band", 1.6), [(0, 0), (0.3, 1), (2.2, 1), (2.6, 0)]), 0, 0.25)
    m.add(rhodes(58, 84, 0.6, 0.8), 2.6, 0.55)
    return reverb(m.x, 1.6, 0.2)


def extract_2():
    m = Mix(3.8)
    s = S("Synth Fx  03", lpf=3500, dur=2.4)
    m.add(env(s, [(0, 0), (0.4, 1), (2.1, 1), (2.4, 0)]), 0, 0.55)
    m.add(D.ticks(2.0, 10, 48), 0.1, 0.6)
    m.add(chord([58, 65, 68, 72], 88, 0.7, 0.02, 0.8), 2.35, 0.6)
    return reverb(m.x, 1.6, 0.22)


def extract_3():
    m = Mix(3.8)
    w = S("Fx Whooshup", lpf=3500, start=3.0, dur=3.0)
    m.add(env(w, [(0, 0), (2.6, 1), (3.0, 0)]), 0, 0.55)
    g = S("Multi Glitch 04  C", lpf=2200, dur=2.0)
    m.add(env(g, [(0, 0), (0.4, 1), (2.0, 0)]), 0.4, 0.3)
    m.add(chord([58, 65, 68, 72], 92, 0.7, 0.02, 0.8), 2.9, 0.7)
    return reverb(m.x, 1.6, 0.22)


def extract_4():
    m = Mix(3.8)
    s = S("Texture Sonars", lpf=3000, dur=3.0)
    m.add(env(sweep(s, 300, 2400, 2.6, "band", 1.3), [(0, 0), (0.3, 1), (2.6, 1), (3.0, 0)]), 0, 0.8)
    m.add(slit(False, 2), 2.75, 0.5)
    m.add(rhodes(65, 84, 0.5, 0.8), 2.75, 0.45)
    return reverb(m.x, 1.6, 0.22)


def extract_5():
    m = Mix(3.8)
    r = S("sm101_tfx_rising_1bar_04", lpf=3500)
    m.add(env(r, [(0, 0.3), (len(r) / SR - 0.1, 1), (len(r) / SR, 0)]), 0, 0.5)
    t = len(r) / SR
    m.add(reverb(S("VES2 Synth Shot 143 - A#", lpf=3000), 1.2, 0.3), t, 0.7)
    m.add(rhodes(58, 82, 0.6, 0.8), t, 0.45)
    return reverb(m.x, 1.5, 0.2)


SFX = [
    ("press", "1", "吹きおろす風と、沈むローズ", press_1),
    ("press", "2", "低い風 → 水面に落ちて、鐘がこもりながら沈む", press_2),
    ("press", "3", "宇宙の風が落ちて「とん」", press_3),
    ("press", "4", "吸いこまれて、こもった和音", press_4),
    ("press", "5", "シンセの一打が沈む", press_5),
    ("press", "6", "前の「2」（低い風 → 鐘がこもる）", press_2b),
    ("show", "1", "逆回しの一撃 → ローズの和音でキメ", show_1),
    ("show", "2", "せり上がって、和音でキメ", show_2),
    ("show", "3", "空気の一撃と鐘", show_3),
    ("show", "4", "一打がこだまする", show_4),
    ("show", "5", "すれちがう一撃 → 和音", show_5),
    ("add", "1", "鐘とカリンバ", add_1),
    ("add", "2", "シンセの2音", add_2),
    ("add", "3", "こだまする響き＋ビブラフォン", add_3),
    ("add", "4", "低い「ちん」とローズ", add_4),
    ("add", "5", "シンギングボウル", add_5),
    ("break", "1", "逆回しで吸いこんで、重く落ちる", break_1),
    ("break", "2", "せり上がって、崩れ落ちる", break_2),
    ("break", "3", "金属の一撃 → 深みへ沈む", break_3),
    ("break", "4", "夜の衝撃（風が落ちていく）", break_4),
    ("break", "5", "崩れて、形が変わっていく", break_5),
    ("blind", "1", "時間が止まる（気配がふくらむ）", blind_1),
    ("blind", "2", "シンギングボウルの響きに包まれる", blind_2),
    ("blind", "3", "ゆがんだ空間に沈む", blind_3),
    ("blind", "4", "深い海のソナー", blind_4),
    ("blind", "5", "和音ごと溶けていく", blind_5),
    ("miss", "1", "低い音がずり落ちる", miss_1),
    ("miss", "2", "「ぶっ」とずれる", miss_2),
    ("miss", "3", "シンセがしぼむ", miss_3),
    ("miss", "4", "鈍い「ごとっ」", miss_4),
    ("miss", "5", "低い空振り", miss_5),
    ("human", "1", "ふくらんで、ぬくもる（心臓の音）", human_1),
    ("human", "2", "形が浮かびあがる", human_2),
    ("human", "3", "息をして、鐘とグラスの和音", human_3),
    ("human", "4", "遠くから気配が近づく", human_4),
    ("human", "5", "あたたかいパッドが満ちる", human_5),
    ("extract", "1", "ソナーで探る", extract_1),
    ("extract", "2", "走査の線が昇る", extract_2),
    ("extract", "3", "データを吸い上げる", extract_3),
    ("extract", "4", "ソナーの霧を走査", extract_4),
    ("extract", "5", "立ち上がって、着地", extract_5),
]


MAXSEC = {"press-2": 2.4}  # 潜る音は、沈みきるまで


def main():
    os.makedirs(D.OUT, exist_ok=True)
    meter = pyloudnorm.Meter(SR)
    only = os.environ.get("ONLY")  # 例：ONLY=press-2,press-6（その音だけ作り直す。ほかは、そのまま残す）
    meta = {}
    if only:
        only = only.split(",")
        with open(D.LIST, encoding="utf-8") as f:
            meta = json.loads(f.read().split("window.SFX_LIST = ", 1)[1].rstrip().rstrip(";"))
    else:
        for f in os.listdir(D.OUT):
            if f.endswith(".mp3"):
                os.remove(os.path.join(D.OUT, f))
    for key, cand, name, fn in SFX:
        if only and f"{key}-{cand}" not in only:
            continue
        x = D.finish(fn(), MAXSEC.get(f"{key}-{cand}", D.MAXSEC[key]))
        loud = meter.integrated_loudness(pad(x, 0.4))
        x = x * 10 ** ((D.LUFS[key] - loud) / 20)
        if np.max(np.abs(x)) > 0.89:  # 頭の山だけ、やわらかく抑える
            x = 0.89 * np.tanh(x / 0.89)
        tag = f"{key}-{cand}"
        wav = os.path.join(D.OUT, f"_{tag}.wav")
        sf.write(wav, x.astype(np.float32), SR, subtype="PCM_16")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-c:a", "libmp3lame", "-b:a", "128k", os.path.join(D.OUT, f"{tag}.mp3")], check=True)
        os.remove(wav)
        sec = len(x) / SR
        meta[key] = [e for e in meta.get(key, []) if e["n"] != cand]
        meta[key].append({"n": cand, "name": name, "file": f"sfx/{tag}.mp3?v={D.VER}", "sec": round(sec, 2)})
        print(f"{tag:10s} {sec:5.2f}s  {meter.integrated_loudness(pad(x, 0.4)):6.1f} LUFS  peak {20 * np.log10(np.max(np.abs(x))):5.1f} dB  {name}")
    for v in meta.values():
        v.sort(key=lambda e: e["n"])
    with open(D.LIST, "w", encoding="utf-8") as f:
        f.write("// 三部の効果音の候補（tools/beat/sfx_studio.py が書き出す。手で直さない）\n")
        f.write("window.SFX_LIST = " + json.dumps(meta, ensure_ascii=False, indent=1) + ";\n")
    print(D.LIST)


if __name__ == "__main__":
    main()
