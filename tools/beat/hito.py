# =========================================================
#  三部の曲：山口（yama）・四人目（shiori）・最後（saigo）。安藤の曲（ando.py）と同じ道具・同じ録音で組み立てる。中身は Claude の叩き台
#    yama   … 8分の6の、遅い仕事歌。ハープを短く弾いてギターのように → 木の太鼓とこすれる音 → ローズと木琴 → 古いピアノの節。bare はギターだけ
#    shiori … 同じ節が、少し遅れてもう一度鳴る（時刻がずれている、の形）。指ピアノとローズ → 心臓の音 → 時計と、ずれた節 → ピアノの節
#    saigo  … 32こまで一回りするはずの拍子から、1こまだけ抜けている（31）。つまずくように進む。冷たいピアノ → 太鼓 → 木琴 → 鐘と鉄琴
#             bare（結末）は、しおり・山口・安藤の節が、ピアノ一本で順に戻ってくる
#    shinobi … 二部の試作。しのび足のコントラバス
#  素材：jRhodes3c（CC BY 4.0）・Meatbass（CC0）・VCSL（CC0）だけ。Studio One の音は使わない
#  使い方：python3 -I tools/beat/hito.py yama|shiori|saigo|shinobi|bare  → docs/bgm/<名前>-{base,drums,climb,lead,full}.mp3・*-bare.mp3
# =========================================================
import json
import os
import subprocess
import sys
from multiprocessing import Pool

import numpy as np
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
NAME = sys.argv[1] if len(sys.argv) > 1 else ""
sys.argv = sys.argv[:1]
_s = open(os.path.join(HERE, "ando.py"), encoding="utf-8").read()
A = {"__file__": os.path.join(HERE, "ando.py"), "__name__": "ando_tools"}
_t = _s.split("# ---------------------------------------------------------\n#  和音：")[0]  # 楽器のところまで
exec(compile(_t, "ando.py", "exec"), A)
exec(compile("# 仕上げ\ndef room(" + _s.split("\ndef room(")[1].split("\ndef render(")[0], "ando.py", "exec"), A)
SR, VCSL, near, shape, sat, lp, hp, panw, fade, load, onset, one, rhodes, bass, piano, vibes, sax, kick, snare, rim, hat, shk, room, shelf, to, lufs = (
    A[k] for k in "SR VCSL near shape sat lp hp panw fade load onset one rhodes bass piano vibes sax kick snare rim hat shk room shelf to lufs".split())
midi, D, I = A["midi"], A["D"], A["I"]
TMP = os.environ.get("TMP_WAV", "/tmp")
OUT = os.path.join(HERE, "..", "..", "docs", "bgm")

HARP, FM = VCSL + "/Chordophones/Composite Chordophones/Concert Harp", VCSL + "/Electrophones/TX81Z/FM Piano"
same = lambda s: midi(s)
v3 = lambda v: 1 if v < 60 else 2 if v < 92 else 3
harp = lambda n, vel, dur, rel=0.35: shape(near(HARP, r"KSHarp_([A-G]#?\d)_", n, same), dur, 0.003, rel) * (vel / 100)
gut = lambda n, vel, dur: lp(harp(n, vel, dur, 0.16), 3000)  # 短く弾いて、ギターのように
fm = lambda n, vel, dur, rel=0.3: shape(near(FM, rf"FMPiano_([A-G]#?\d)_vl{v3(vel)}", n, same), dur, 0.004, rel) * (vel / 100)
kal = lambda n, vel, dur: lp(shape(near(VCSL + "/Idiophones/Plucked Idiophones/Kalimba, Tanzania", r"pluck_Main_([A-G]#?\d)_", n), dur, 0.002, 0.5), 4200) * (vel / 100)
mar = lambda n, vel, dur: shape(near(VCSL + "/Idiophones/Struck Idiophones/Marimba", rf"Outrigger_([A-G]#?\d)_{'soft' if vel < 60 else 'med' if vel < 90 else 'loud'}", n), dur, 0.002, 0.3) * (vel / 100)
chime = lambda n, vel, dur: shape(near(VCSL + "/Idiophones/Struck Idiophones/Hand Chimes", r"sus_([A-G]#?\d)_", n), dur, 0.006, 1.2) * (vel / 100)
bell = lambda n, vel, dur: lp(shape(near(VCSL + "/Idiophones/Struck Idiophones/Tubular Bells 2", r"TB_hit_([A-G]#?\d)_v2", n), dur, 0.004, 1.6), 3600) * (vel / 100)
glass = lambda n, vel, dur: lp(shape(near(VCSL + "/Idiophones/Friction Idiophones/Wine Glasses/Sustains/Slow", r"glass\d_([A-G]#?\d)_Slow_1_Main", n), dur, 0.9, 1.4), 2600) * (vel / 100)
wood = lambda vel, k=0: fade(lp(one(I + "Slit Drum", r"\.wav$", k)[: int(0.3 * SR)], 3200), 0, 120) * (vel / 100)
frame = lambda vel, k=0: fade(lp(one(D + "Frame Drum", r"HDrumL_Hit_v2", k)[: int(0.7 * SR)], 1800), 0, 200) * (vel / 100)


class Song:
    """小節（bar）× こま（step）で並べる。BARS 小節の輪＋前奏＋継ぎ目の2小節"""

    def __init__(s, name, step, per, intro, loop, swing=0.0, seed=1):
        s.name, s.step, s.per, s.intro, s.loop, s.swing = name, step, per, intro, loop, swing
        s.bar, s.total = step * per, intro + loop + 2
        s.n = int((s.total * s.bar + 5) * SR)
        s.rng = np.random.default_rng(seed)

    def at(s, bar, k, late=0.0, hum=0.005):
        sw = s.swing * s.step if s.swing and int(round(k)) % 2 else 0
        return max(0.0, bar * s.bar + k * s.step + sw + late + s.rng.normal(0, hum))

    def bus(s):
        return np.zeros((s.n, 2))

    def add(s, x, y, t, g=1.0, p=0.0):
        y = panw(y, p) if p else y
        i = int(t * SR)
        m = min(len(y), s.n - i)
        if m > 0:
            x[i: i + m] += y[:m] * g

    def line(s, x, ph, b0, ins, g=1.0, p=0.0, up=0, v=0, late=0.0, shift=0):
        """節：{小節: [(こま, 音, 長さ, 強さ)]}。up … 半音で上げ下げ、shift … こまを遅らせる"""
        for b, ns in ph.items():
            for k, n, l, vel in ns:
                s.add(x, ins(n + up, float(np.clip(vel + v + s.rng.normal(0, 3), 20, 122)), l * s.step * 1.02), s.at(b0 + b, k + shift, late, 0.007), g, p)


# =========================================================
#  山口：ニ短調・12こま（3つずつ4拍）。遅い仕事歌
# =========================================================
def yama():
    S = Song("yama", 60 / 57 / 3, 12, 2, 32, seed=11)
    # (ベース, 和音の声部)。1小節に2つのときは、7こま目で変わる
    dm, gm, c9, fm7, bbm, ea, asus = [(38, [53, 57, 60, 64])], [(43, [53, 58, 62, 65])], [(36, [52, 58, 62, 67])], [(41, [52, 57, 60, 64])], [(34, [53, 57, 62, 65])], [(40, [55, 58, 62, 64]), (33, [55, 61, 64, 67])], [(33, [55, 62, 64, 69]), (33, [55, 61, 64, 67])]
    SA = [dm, gm, c9, fm7, bbm, ea, dm, asus]
    SB = [bbm, [(36, [52, 55, 60, 67])], [(33, [55, 60, 64, 67])], dm, gm, c9, fm7, [(33, [55, 58, 61, 64])]]
    SC = [dm, [(36, [53, 57, 62, 64])], [(35, [53, 57, 62, 65])], bbm, [(33, [53, 57, 62, 65])], [(43, [52, 58, 62, 65])], bbm, [(33, [55, 61, 64, 67])]]
    bars = [("I", 0, dm), ("I", 1, asus)] + [(n, i, c) for n, q in (("A", SA), ("B", SB), ("R", SA), ("C", SC)) for i, c in enumerate(q)] + [("A", 0, dm), ("A", 1, gm)]
    a, b, r, c = 2, 10, 18, 26
    # 節（歌）。順番に一段ずつ下りていく
    T = {0: [(0, 69, 2, 74), (2, 69, 1, 62), (3, 74, 5, 84), (9, 72, 2, 74), (11, 69, 1, 64)], 1: [(0, 70, 5, 80), (6, 67, 2, 72), (8, 69, 1, 64), (9, 70, 3, 72)],
         2: [(0, 67, 2, 72), (2, 67, 1, 60), (3, 72, 5, 82), (9, 70, 2, 72), (11, 67, 1, 62)], 3: [(0, 69, 9, 78)],
         4: [(0, 65, 2, 70), (2, 67, 1, 62), (3, 69, 5, 80), (9, 67, 2, 70), (11, 65, 1, 62)], 5: [(0, 64, 5, 74), (6, 64, 2, 66), (8, 65, 1, 60), (9, 67, 3, 70)],
         6: [(0, 65, 3, 72), (3, 64, 3, 66), (6, 62, 6, 72)], 7: [(9, 64, 2, 58), (11, 65, 1, 58)]}
    U = {0: [(0, 74, 6, 84), (6, 72, 3, 76), (9, 70, 3, 72)], 1: [(0, 72, 6, 80), (6, 67, 6, 70)], 2: [(0, 72, 6, 80), (6, 69, 3, 72), (9, 67, 3, 68)], 3: [(0, 69, 9, 76)],
         4: [(0, 70, 6, 80), (6, 69, 3, 72), (9, 67, 3, 68)], 5: [(0, 70, 3, 74), (3, 67, 6, 70), (9, 64, 3, 64)], 6: [(0, 69, 9, 74)], 7: [(0, 70, 3, 74), (3, 69, 3, 70), (6, 67, 3, 66), (9, 64, 3, 62)]}

    def chord(cs, k):
        return cs[1] if len(cs) > 1 and k >= 6 else cs[0]

    def guitar(x, soft=0):
        for q, (sec, i, cs) in enumerate(bars):
            pat = [(0, 'b', 78), (2, 0, 52), (3, 2, 60), (5, 1, 48), (6, 'b', 66), (8, 1, 52), (9, 3, 60), (11, 2, 48)]
            if sec == "C":
                pat = [(0, 'b', 70), (3, 1, 50), (6, 2, 54), (9, 3, 50)]
            for k, w, vel in pat:
                bs, v = chord(cs, k)
                n = (bs + 12 if bs < 40 else bs) if w == 'b' else v[w]
                S.add(x, gut(n, vel + S.rng.normal(0, 4) - soft, (5 if w == 'b' else 3.2) * S.step), S.at(q, k), 0.9, -0.12 if w == 'b' else 0.14)

    def p_guitar():
        x = S.bus()
        guitar(x)
        S.line(x, {k: v for k, v in T.items() if k in (6, 7)}, a, gut, 0.7, 0.05)   # 歌のしっぽだけ、はじめから聞こえる
        S.line(x, {k: v for k, v in T.items() if k in (0, 1)}, c + 6 - 0, gut, 0.0)
        S.line(x, {3: [(3, 72, 3, 56), (6, 69, 3, 54), (9, 67, 3, 52)]}, a, gut, 0.7, 0.05)
        S.line(x, {3: [(3, 72, 3, 56), (6, 69, 3, 54), (9, 67, 3, 52)], 7: [(3, 69, 3, 54), (6, 67, 3, 52)]}, r, gut, 0.7, 0.05)
        return x

    def p_bass():
        x = S.bus()
        for q, (sec, i, cs) in enumerate(bars):
            if sec == "I":
                continue
            for h, k, l, v in ((0, 0, 5.4, 92), (1, 6, 3.6, 78), (2, 10, 1.6, 66)):
                if sec == "C" and h:
                    continue
                bs = chord(cs, k)[0]
                n = bs if h < 2 else (bs + 7 if bs < 40 else bs - 5)
                S.add(x, bass(n, v + S.rng.normal(0, 4), (l if sec != "C" else 10) * S.step), S.at(q, k, 0.006), 0.8)
        return x

    def p_drums():  # 工具箱の音：大きい太鼓・枠をたたく音・紙やすりのようにこする音
        x = S.bus()
        for q, (sec, i, cs) in enumerate(bars):
            if sec == "I":
                continue
            S.add(x, frame(92 if sec != "C" else 70, q), S.at(q, 0), 0.9)
            if sec != "C":
                S.add(x, frame(58, q + 1), S.at(q, 5), 0.7)
                S.add(x, rim(70, q), S.at(q, 6, 0.01), 0.6, 0.12)
                S.add(x, wood(40, q), S.at(q, 11), 0.5, -0.25)
                for k in range(12):
                    S.add(x, shk((54 if k % 3 == 0 else 26 if k % 3 == 1 else 40) + S.rng.normal(0, 4), k), S.at(q, k), 0.42, 0.3)
            else:   # 機械室：同じ間で、木をたたく音だけ
                for k, v in ((3, 46), (6, 58), (9, 46)):
                    S.add(x, wood(v, k), S.at(q, k), 0.55, 0.2)
        return x

    def p_climb():
        x = S.bus()
        for q, (sec, i, cs) in enumerate(bars):
            if sec == "I":
                continue
            for j, (bs, v) in enumerate(cs):
                ln = (12 if len(cs) == 1 else 6) - 0.6
                for m, n in enumerate(v):
                    S.add(x, rhodes(n, int(66 + 3 * (m == 3)), ln * S.step), S.at(q, j * 6) + 0.02 * m, 0.5, (m / 3 - 0.5) * 0.5)
            if sec in "BR":   # 木琴：3つずつ、下から上へ
                for k in range(12):
                    _, v = chord(cs, k)
                    S.add(x, mar(v[(0, 2, 1, 3)[(k // 3 + k) % 4]], 52 + 10 * (k % 3 == 0), 1.6 * S.step), S.at(q, k), 0.42, -0.3)
            elif sec == "C":
                for k in (0, 6):
                    S.add(x, mar(chord(cs, k)[0] + 12, 66, 5 * S.step), S.at(q, k), 0.6, -0.2)
        return x

    def p_lead():     # 古いピアノ。2回目は、1オクターブ下を重ねる
        x = S.bus()
        S.line(x, T, a, piano, 0.95, 0.05)
        S.line(x, U, b, piano, 0.95, 0.05, v=4)
        S.line(x, U, b, piano, 0.5, -0.1, up=-12)
        S.line(x, T, r, piano, 0.95, 0.05, v=6)
        S.line(x, T, r, sax, 0.62, -0.08, up=-12, v=2, late=0.015)
        S.line(x, {0: [(0, 62, 11, 56)], 2: [(0, 65, 6, 56), (6, 62, 5, 52)], 4: [(0, 65, 11, 54)], 6: [(0, 62, 6, 54), (6, 65, 6, 54)], 7: [(0, 64, 6, 54), (9, 67, 2, 50), (11, 69, 1, 50)]}, c, piano, 0.9, 0.05)
        S.line(x, {k: v for k, v in T.items() if k < 2}, S.intro + S.loop, piano, 0.95, 0.05)
        return x

    parts = dict(guitar=p_guitar, bass=p_bass, drums=p_drums, climb=p_climb, lead=p_lead)
    fx = dict(
        guitar=lambda x: room(shelf(hp(x, 75), 1400, 5), 1.0, 0.16, 4200, 3),
        bass=lambda x: sat(shelf(hp(x, 45), 500, 6) * 1.1, 1.6),
        drums=lambda x: room(shelf(hp(x, 45), 1600, 3), 0.9, 0.2, 4500, 7),
        climb=lambda x: room(shelf(hp(x, 110), 900, 5), 1.6, 0.24, 4200, 9),
        lead=lambda x: room(shelf(hp(x, 120), 1100, 5), 1.5, 0.24, 4800, 11))
    goal = dict(guitar=-22, bass=-27, drums=-26, climb=-26, lead=-22)
    return S, parts, fx, goal, dict(base=["guitar", "bass"], drums=["drums"], climb=["climb"], lead=["lead"]), lambda: solo(T, U, SA, SB)


def solo(T, U, SA, SB):
    """山口の bare：ギターだけ。最後の一本（150円）の場面"""
    S = Song("yama-bare", 60 / 50 / 3, 12, 0, 16, seed=5)
    x = S.bus()
    for q, cs in enumerate(SA + SB):
        for k, w, vel in [(0, 'b', 60), (3, 0, 40), (6, 1, 44), (9, 2, 38)]:
            bs, v = cs[1] if len(cs) > 1 and k >= 6 else cs[0]
            S.add(x, gut(bs + 12 if bs < 40 else bs, vel, 6 * S.step) if w == 'b' else gut(v[w], vel, 5 * S.step), S.at(q, k, 0, 0.014), 0.8, -0.1)
    S.line(x, T, 0, lambda n, v, d: lp(harp(n, v, d, 0.6), 3400), 0.95, 0.08, v=-14, late=0.02)
    S.line(x, U, 8, lambda n, v, d: lp(harp(n, v, d, 0.6), 3400), 0.95, 0.08, v=-12, late=0.02)
    return S, room(shelf(hp(x, 70), 1400, 5), 2.0, 0.34, 4000, 13)


# =========================================================
#  四人目：ハ長調／イ短調・84。同じ節が、遅れてもう一度
# =========================================================
def shiori():
    S = Song("shiori", 60 / 84 / 4, 16, 4, 40, seed=21)
    F9, G6, E7, A9, AG, D9, FM7, CG = (41, [52, 57, 60, 67]), (43, [52, 59, 62, 67]), (40, [50, 55, 59, 67]), (45, [52, 55, 59, 60]), (43, [52, 57, 60, 64]), (38, [53, 57, 60, 65]), (41, [53, 57, 60, 64]), (43, [52, 55, 60, 64])
    SA = [F9, G6, E7, A9, F9, G6, A9, AG]
    SB = [D9, E7, FM7, G6, D9, (40, [52, 57, 59, 62]), A9, CG]
    SC = [FM7, (41, [53, 56, 60, 62]), (40, [52, 55, 60, 67]), A9, D9, (43, [53, 57, 60, 62]), (36, [52, 55, 59, 62]), (40, [52, 56, 59, 62])]
    form = [("A", SA), ("B", SB), ("R", SA), ("C", SC), ("Z", SA)]
    bars = [("I", i, SA[i]) for i in range(4)] + [(n, i, c) for n, q in form for i, c in enumerate(q)] + [("A", i, SA[i]) for i in range(2)]
    st = {n: 4 + 8 * i for i, (n, _) in enumerate(form)}
    T = {0: [(0, 67, 3, 70), (3, 69, 3, 72), (6, 72, 7, 84), (14, 71, 2, 66)], 1: [(0, 71, 3, 76), (3, 69, 3, 68), (6, 67, 9, 72)],
         2: [(0, 67, 3, 68), (3, 69, 3, 70), (6, 71, 7, 80), (14, 69, 2, 64)], 3: [(0, 69, 3, 72), (3, 67, 3, 66), (6, 64, 9, 68)],
         4: [(0, 67, 3, 70), (3, 69, 3, 72), (6, 72, 7, 84), (14, 74, 2, 74)], 5: [(0, 74, 3, 82), (3, 71, 3, 74), (6, 67, 9, 70)],
         6: [(0, 71, 3, 74), (3, 72, 3, 74), (6, 69, 10, 74)]}
    U = {0: [(0, 65, 6, 72), (6, 69, 6, 76), (12, 72, 4, 78)], 1: [(0, 71, 10, 78), (10, 67, 6, 66)], 2: [(0, 69, 6, 74), (6, 72, 6, 78), (12, 76, 4, 80)], 3: [(0, 74, 12, 80)],
         4: [(0, 72, 6, 78), (6, 69, 6, 72), (12, 65, 4, 66)], 5: [(0, 69, 6, 72), (6, 68, 9, 70)], 6: [(0, 67, 3, 66), (3, 69, 3, 68), (6, 71, 3, 72), (9, 72, 7, 78)], 7: [(0, 67, 14, 66)]}
    V = {0: [(0, 72, 12, 74)], 1: [(0, 72, 6, 70), (6, 68, 9, 70)], 2: [(0, 67, 12, 68)], 3: [(0, 64, 12, 64)], 4: [(0, 69, 6, 72), (6, 72, 9, 76)], 5: [(0, 74, 12, 76)], 6: [(0, 71, 14, 72)], 7: [(0, 68, 6, 66), (8, 64, 6, 60)]}

    def p_keys():
        x = S.bus()
        for q, (sec, i, (b, v)) in enumerate(bars):
            hits = [(0, 15, 66)] if sec in "IC" else [(0, 9.5, 70), (10, 5.5, 58)]
            for h, d, vel in hits:
                for j, n in enumerate(v):
                    S.add(x, rhodes(n, int(np.clip(vel + 3 * (j == 3) + S.rng.normal(0, 3), 30, 118)), d * S.step), S.at(q, h) + 0.024 * j, 0.5, (j / 3 - 0.5) * 0.5)
        return x

    def p_kal():
        x = S.bus()
        S.line(x, {k: v for k, v in T.items() if k in (0, 1)}, 2 - 2 + 2, kal, 0.8, 0.12, v=-8)
        for n in ("A", "R", "Z"):
            S.line(x, T, st[n], kal, 0.85, 0.12)
        S.line(x, {k: v for k, v in U.items()}, st["B"], kal, 0.6, 0.12, v=-10)
        S.line(x, {k: v for k, v in T.items() if k < 2}, S.intro + S.loop, kal, 0.85, 0.12)
        return x

    def p_bass():
        x = S.bus()
        for q, (sec, i, (b, v)) in enumerate(bars):
            if sec == "I" and i < 2:
                continue
            for k, l, vel in ([(0, 14, 80)] if sec in "IC" else [(0, 9, 88), (10, 4.6, 72)]):
                S.add(x, bass(b, vel + S.rng.normal(0, 4), l * S.step), S.at(q, k, 0.005), 0.8)
        return x

    def p_drums():  # とくん、とくん
        x = S.bus()
        for q, (sec, i, _) in enumerate(bars):
            if sec == "I":
                continue
            for k, v in ((0, 90), (3, 62)) if sec == "C" else ((0, 96), (3, 64), (10, 82)):
                S.add(x, kick(v + S.rng.normal(0, 3)), S.at(q, k), 0.85)
            if sec == "C":
                continue
            S.add(x, rim(74, q), S.at(q, 4, 0.01), 0.55, 0.12)
            S.add(x, rim(80, q + 1), S.at(q, 12, 0.01), 0.6, 0.12)
            for k in range(0, 16, 2):
                S.add(x, shk((46 if k % 4 == 2 else 28) + S.rng.normal(0, 4), k // 2), S.at(q, k), 0.42, -0.3)
        return x

    def p_climb():  # 時計の音と、三こま遅れてついてくる、同じ節
        x = S.bus()
        for q, (sec, i, (b, v)) in enumerate(bars):
            if sec == "I":
                continue
            for k in range(0, 16, 4):
                S.add(x, wood(38 if k % 8 else 54, 0 if k % 8 else 1), S.at(q, k), 0.45, 0.35)
            if sec in "BRZ":
                for k in range(0, 16, 2):
                    S.add(x, piano(v[(0, 1, 2, 3, 2, 1, 3, 2)[k // 2]], 46 + 8 * (k % 8 == 0), 1.8 * S.step), S.at(q, k), 0.5, -0.2)
        for n in ("A", "R", "Z"):
            S.line(x, T, st[n], vibes, 0.62, -0.32, v=-10, shift=3)
        S.line(x, V, st["C"], vibes, 0.55, -0.32, v=-10, shift=3)
        return x

    def p_lead():
        x = S.bus()
        S.line(x, {3: [(8, 72, 3, 58), (11, 71, 5, 56)], 7: [(0, 64, 6, 58), (6, 67, 8, 60)]}, st["A"], piano, 0.9, 0.05)
        S.line(x, U, st["B"], piano, 1.0, 0.05, v=4)
        for n, h in (("R", 0), ("Z", 12)):
            S.line(x, T, st[n], piano, 1.0, 0.05, v=6)
            S.line(x, T, st[n], piano, 0.5, -0.05, up=-12, v=0)
        S.line(x, V, st["C"], piano, 0.95, 0.05)
        S.line(x, {0: [(6, 64, 8, 60)], 1: [(6, 62, 8, 58)], 2: [(6, 62, 8, 58)], 3: [(6, 60, 8, 56)], 4: [(6, 64, 8, 62)], 5: [(6, 62, 8, 60)], 6: [(6, 64, 9, 60)]}, st["Z"], chime, 0.5, 0.2, up=0)
        return x

    parts = dict(keys=p_keys, kal=p_kal, bass=p_bass, drums=p_drums, climb=p_climb, lead=p_lead)
    fx = dict(
        keys=lambda x: room(shelf(shelf(hp(x, 120), 900, 5), 2600, 4), 1.8, 0.24, 4000, 3),
        kal=lambda x: room(hp(x, 180), 2.2, 0.36, 4200, 5),
        bass=lambda x: sat(shelf(hp(x, 45), 500, 6) * 1.1, 1.6),
        drums=lambda x: room(shelf(hp(x, 42), 1800, 4), 0.8, 0.16, 5000, 7),
        climb=lambda x: room(shelf(hp(x, 120), 1200, 4), 2.0, 0.3, 4600, 9),
        lead=lambda x: room(shelf(hp(x, 110), 1100, 5), 2.2, 0.32, 4800, 11))
    goal = dict(keys=-22.5, kal=-24.5, bass=-27.5, drums=-25, climb=-26, lead=-22)
    return S, parts, fx, goal, dict(base=["keys", "kal", "bass"], drums=["drums"], climb=["climb"], lead=["lead"]), None


# =========================================================
#  最後：変ロ短調・99。31こまで一回り（16＋15）。1こまぶん、時計が飛ぶ
# =========================================================
def saigo():
    S = Song("saigo", 60 / 99 / 4, 31, 2, 32, seed=31)
    Bm, Gf, Em, F7, Df, Gh, Ab, F5 = (34, [53, 56, 60, 61]), (30, [53, 56, 58, 61]), (39, [54, 58, 61, 65]), (41, [54, 57, 63, 67 - 1]), (37, [53, 56, 60, 63]), (31, [53, 58, 61, 65]), (32, [53, 58, 60, 65]), (29, [57, 61, 63, 66])
    SA = [(Bm, Gf), (Em, F7), (Bm, Df), (Gf, F5)]
    SB = [(Bm, Ab), (Gh, Gf), (Em, Df), (Gf, F7)]
    SC = [(Bm, Bm), (Gf, Gf), (Em, Em), (F7, F5)]
    form = [("A", SA), ("A2", SA), ("B", SB), ("A3", SA), ("C", SC), ("B2", SB), ("A4", SA), ("A5", SA)]
    bars = [("I", i, SA[i]) for i in range(2)] + [(n, i, c) for n, q in form for i, c in enumerate(q)] + [("A", i, SA[i]) for i in range(2)]
    st = {n: 2 + 4 * i for i, (n, _) in enumerate(form)}
    # 低いピアノの同じ形。1こま早く、次が来る
    R = [(0, 0, 3, 92), (3, 12, 2, 66), (6, 7, 2, 72), (8, 12, 1.5, 78), (11, 0, 2, 70), (14, 10, 1.6, 74)]
    T = {0: [(2, 65, 2, 78), (4, 68, 2, 80), (6, 72, 4, 90), (11, 70, 1, 74), (12, 68, 3, 80), (16, 65, 6, 82), (23, 63, 2, 70), (25, 65, 5, 78)],
         1: [(2, 66, 2, 78), (4, 70, 2, 80), (6, 73, 4, 90), (11, 72, 1, 74), (12, 70, 3, 80), (16, 69, 6, 84), (23, 66, 2, 72), (25, 63, 5, 74)],
         2: [(2, 65, 2, 80), (4, 68, 2, 82), (6, 72, 4, 92), (11, 73, 1, 78), (12, 72, 3, 82), (16, 68, 6, 84), (23, 65, 2, 72), (25, 68, 5, 80)],
         3: [(0, 70, 4, 88), (4, 68, 2, 78), (6, 65, 5, 80), (12, 61, 3, 70), (16, 63, 4, 78), (20, 66, 4, 80), (25, 69, 5, 84)]}
    U = {0: [(0, 73, 7, 90), (8, 72, 6, 84), (16, 70, 7, 84), (24, 68, 6, 80)], 1: [(0, 70, 7, 84), (8, 73, 6, 88), (16, 70, 13, 84)],
         2: [(0, 70, 7, 86), (8, 73, 6, 90), (16, 72, 7, 88), (24, 68, 6, 80)], 3: [(0, 70, 7, 84), (8, 65, 6, 78), (16, 69, 13, 86)]}
    W = {0: [(0, 65, 14, 70), (16, 68, 13, 70)], 1: [(0, 70, 14, 74), (16, 65, 13, 66)], 2: [(0, 63, 14, 70), (16, 70, 13, 74)], 3: [(0, 69, 14, 74), (16, 63, 6, 66), (24, 61, 6, 64)]}
    half = lambda k: 1 if k >= 16 else 0

    def p_keys():
        x = S.bus()
        for q, (sec, i, cs) in enumerate(bars):
            for h, (b, v) in enumerate(cs):
                o = h * 16
                hits = [(0, 13.5, 70)] if sec in ("I", "C") else [(0, 4, 84), (6, 3.2, 72), (11, 3.4, 78)] if sec[0] == "A" else [(0, 7, 84), (8, 6, 78)]
                for k, d, vel in hits:
                    for j, n in enumerate(v):
                        S.add(x, fm(n, vel + 4 * (j == 3) + S.rng.normal(0, 3), d * S.step, 0.25), S.at(q, o + k) + 0.005 * j, 0.5, (j / 3 - 0.5) * 0.6)
        return x

    def p_low():
        x = S.bus()
        for q, (sec, i, cs) in enumerate(bars):
            if sec == "I" and i == 0:
                continue
            for h, (b, v) in enumerate(cs):
                if sec == "C":
                    S.add(x, bass(b, 88, 13 * S.step), S.at(q, h * 16), 0.8)
                    continue
                for k, up, l, vel in R:
                    if h and k == 14:
                        k = 13
                    n = b + up
                    if up == 10 and (b % 12) in (6, 1):     # 長調の和音では、7度を外す
                        n = b + 7
                    S.add(x, bass(n if n < 52 else n - 12, vel + S.rng.normal(0, 4), l * S.step), S.at(q, h * 16 + k, 0.003), 0.8)
        return x

    def p_drums():
        x = S.bus()
        for q, (sec, i, cs) in enumerate(bars):
            if sec == "I":
                continue
            if sec == "C":   # 時計だけになる
                for k in range(0, 31, 4):
                    S.add(x, wood(64 if k % 8 == 0 else 46, k % 8 == 0), S.at(q, k), 0.6, 0.2)
                S.add(x, kick(84), S.at(q, 0), 0.8)
                if i == 3:
                    for k in (24, 26, 28, 29, 30):
                        S.add(x, snare(50 + 8 * (k - 24), k), S.at(q, k), 0.55)
                continue
            for k, v in ((0, 112), (7, 70), (10, 100), (16, 110), (19, 74), (25, 96), (26, 66)):
                S.add(x, kick(v + S.rng.normal(0, 3)), S.at(q, k), 0.95)
            for k in (4, 12, 20, 28):
                S.add(x, snare(102 + S.rng.normal(0, 3), q), S.at(q, k, 0.008), 0.7)
            for k in (9, 15, 23):
                S.add(x, snare(28, q + k), S.at(q, k), 0.6)
            for k in range(31):
                S.add(x, hat((62 if k % 4 == 0 else 32 if k % 2 else 46) + S.rng.normal(0, 4), k), S.at(q, k), 0.38, 0.28)
            if i % 4 == 3:   # かん、かん、かん ―― 1こま足りないまま、次へ
                for k in (26, 28, 30):
                    S.add(x, wood(84, 1), S.at(q, k), 0.8, -0.2)
        return x

    def p_climb():
        x = S.bus()
        for q, (sec, i, cs) in enumerate(bars):
            if sec == "I":
                continue
            for k in range(31):
                h = half(k)
                b, v = cs[h]
                j = k - 16 * h
                if sec == "C":
                    if j % 4 == 0:
                        S.add(x, piano(b + 24, 58, 3.4 * S.step), S.at(q, k), 0.6, -0.1)
                    continue
                n = v[(0, 2, 1, 3, 2, 0, 3, 1)[j % 8]]
                S.add(x, mar(n, 58 + 14 * (j % 3 == 0) + (6 if sec[0] == "B" else 0), 1.3 * S.step), S.at(q, k), 0.45, -0.34 if k % 2 else 0.34)
            for h, (b, v) in enumerate(cs):
                if sec != "C":
                    for up in (0, 12):
                        S.add(x, piano(b + up + (12 if b < 33 else 0), 72, 3 * S.step), S.at(q, h * 16), 0.5, -0.1)
        return x

    def p_lead():
        x = S.bus()
        for n in ("A", "A3", "A5"):
            S.line(x, T, st[n], vibes, 0.8, 0.12, v=4)
        for n in ("A2", "A4", "A5"):
            S.line(x, T, st[n], piano, 0.95, -0.05, v=8)
            S.line(x, T, st[n], piano, 0.55, -0.1, up=-12, v=4)
        for n in ("B", "B2"):
            S.line(x, U, st[n], sax, 0.8, -0.04, up=-12, v=4, late=0.012)
            S.line(x, U, st[n], vibes, 0.6, 0.15)
        S.line(x, W, st["C"], bell, 0.6, 0.1)
        S.line(x, {k: v for k, v in T.items() if k < 2}, S.intro + S.loop, vibes, 0.8, 0.12, v=4)
        return x

    parts = dict(keys=p_keys, low=p_low, drums=p_drums, climb=p_climb, lead=p_lead)
    fx = dict(
        keys=lambda x: room(shelf(lp(hp(x, 140), 5200, 1), 1200, 3), 1.4, 0.2, 4200, 3),
        low=lambda x: sat(shelf(hp(x, 42), 420, 7) * 1.2, 1.9),
        drums=lambda x: room(shelf(hp(x, 42), 1800, 4), 0.6, 0.13, 5500, 7),
        climb=lambda x: room(shelf(hp(x, 100), 1000, 4), 1.2, 0.2, 4600, 9),
        lead=lambda x: room(shelf(hp(x, 140), 1200, 4), 1.9, 0.28, 4800, 11))
    goal = dict(keys=-23.5, low=-24.5, drums=-22.5, climb=-25.5, lead=-21.5)
    return S, parts, fx, goal, dict(base=["keys", "low"], drums=["drums"], climb=["climb"], lead=["lead"]), None


# =========================================================
#  二部の試作：ニ短調・104。しのび足（低い弦をはじく形が、ずっと歩いている）
# =========================================================
def shinobi():
    S = Song("shinobi", 60 / 104 / 4, 16, 4, 40, swing=0.2, seed=51)
    Dm, Bb, A7, Gm, C9, FM, E7 = (38, [53, 57, 60, 64]), (34, [53, 56, 60, 62]), (33, [55, 58, 61, 64]), (43, [53, 58, 62, 65]), (36, [52, 58, 62, 67]), (41, [52, 57, 60, 64]), (40, [55, 58, 62, 64])
    SA = [Dm, Dm, Bb, A7, Dm, Dm, E7, A7]
    SB = [Gm, C9, FM, Dm, Gm, C9, E7, A7]
    form = [("A", SA), ("A2", SA), ("B", SB), ("C", SA), ("A3", SA)]
    bars = [("I", i, SA[i]) for i in range(4)] + [(n, i, c) for n, q in form for i, c in enumerate(q)] + [("A", i, SA[i]) for i in range(2)]
    st = {n: 4 + 8 * i for i, (n, _) in enumerate(form)}
    T = {0: [(4, 69, 1.5, 72), (6, 72, 1.5, 74), (8, 74, 5, 82)], 1: [(2, 72, 1, 66), (3, 69, 3, 74), (8, 65, 5, 70)], 2: [(4, 68, 1.5, 70), (6, 70, 1.5, 72), (8, 74, 5, 80)], 3: [(2, 73, 1, 68), (3, 70, 3, 74), (8, 67, 2, 66), (11, 64, 4, 70)],
         4: [(4, 69, 1.5, 72), (6, 72, 1.5, 74), (8, 76, 5, 82)], 5: [(2, 74, 1, 68), (3, 72, 3, 74), (8, 69, 5, 72)], 6: [(0, 70, 3, 74), (4, 67, 3, 70), (8, 64, 3, 68), (12, 62, 3, 66)], 7: [(0, 61, 3, 68), (4, 64, 3, 68), (8, 67, 6, 74)]}
    U = {0: [(0, 74, 6, 78), (8, 70, 6, 72)], 1: [(0, 72, 6, 76), (8, 67, 6, 70)], 2: [(0, 69, 6, 74), (8, 72, 6, 74)], 3: [(0, 69, 12, 72)], 4: [(0, 70, 6, 74), (8, 74, 6, 78)], 5: [(0, 76, 6, 80), (8, 74, 6, 76)], 6: [(0, 70, 6, 74), (8, 67, 6, 70)], 7: [(0, 64, 6, 70), (8, 61, 6, 68)]}

    def p_bass():
        x = S.bus()
        for q, (sec, i, (b, v)) in enumerate(bars):
            up = 12 if b < 36 else 0
            pat = [(0, b, 2, 96), (3, b + 3 if v[0] - b != 19 or b != 36 else b + 4, 1.4, 70), (6, b + 7, 1.4, 76), (8, b + (12 if b < 38 else 0), 2.6, 88), (12, b + 7, 1.4, 72), (14, b + 5 if i % 2 else b + 6, 1.4, 68)]
            if b in (33, 36, 40, 41):   # 長い三度の和音では、三度を外して五度へ
                pat[1] = (3, b + 7, 1.4, 70)
            for k, n, l, vel in pat if sec != "C" else pat[:1] + pat[3:4]:
                S.add(x, bass(n, vel + S.rng.normal(0, 4), l * S.step), S.at(q, k, 0.004), 0.85)
        return x

    def p_tick():
        x = S.bus()
        for q, (sec, i, _) in enumerate(bars):
            for k in (4, 12):
                S.add(x, rim(66 if k == 12 else 54, q), S.at(q, k, 0.006), 0.6, 0.15)
            for k in range(0, 16, 2):
                S.add(x, hat((38 if k % 4 == 2 else 22) + S.rng.normal(0, 3), k), S.at(q, k), 0.4, 0.3)
        return x

    def p_drums():
        x = S.bus()
        for q, (sec, i, _) in enumerate(bars):
            if sec == "I":
                continue
            for k, v in ((0, 88), (10, 66)) if sec == "C" else ((0, 96), (7, 58), (10, 84)):
                S.add(x, kick(v), S.at(q, k), 0.8)
            for k in range(16):
                S.add(x, shk((48 if k % 4 == 2 else 24) + S.rng.normal(0, 4), k), S.at(q, k), 0.34, -0.3)
            if i == 7:
                for k in (13, 14, 15):
                    S.add(x, wood(46 + 6 * (k - 12), k), S.at(q, k), 0.6, 0.2)
        return x

    def p_climb():
        x = S.bus()
        for q, (sec, i, (b, v)) in enumerate(bars):
            if sec == "I":
                continue
            for k, d, vel in ((2, 1.2, 74), (9, 1.2, 68)) if sec[0] == "A" else ((0, 7, 70), (10, 4, 60)):
                for j, n in enumerate(v):
                    S.add(x, rhodes(n, int(vel + 4 * (j == 3) + S.rng.normal(0, 3)), d * S.step), S.at(q, k), 0.5, (j / 3 - 0.5) * 0.5)
            if sec in ("A2", "A3", "C"):
                for k, j in ((5, 1), (7, 2), (13, 3), (15, 2)):
                    S.add(x, mar(v[j], 58, 1.2 * S.step), S.at(q, k), 0.5, -0.25)
        return x

    def p_lead():
        x = S.bus()
        S.line(x, {k: v for k, v in T.items() if k in (0, 1, 4, 5)}, st["A"], vibes, 0.75, 0.1)
        S.line(x, T, st["A2"], vibes, 0.8, 0.1)
        S.line(x, U, st["B"], vibes, 0.7, 0.1)
        S.line(x, U, st["B"], piano, 0.6, -0.1, up=-12)
        S.line(x, T, st["A3"], vibes, 0.8, 0.1, v=4)
        S.line(x, T, st["A3"], piano, 0.7, -0.1, up=-12, v=4)
        S.line(x, {k: v for k, v in T.items() if k < 2}, S.intro + S.loop, vibes, 0.75, 0.1)
        return x

    parts = dict(bass=p_bass, tick=p_tick, drums=p_drums, climb=p_climb, lead=p_lead)
    fx = dict(
        bass=lambda x: sat(shelf(hp(x, 45), 500, 7) * 1.1, 1.7),
        tick=lambda x: room(hp(x, 200), 0.7, 0.2, 4800, 3),
        drums=lambda x: room(shelf(hp(x, 42), 1800, 4), 0.6, 0.14, 5000, 7),
        climb=lambda x: room(shelf(shelf(hp(x, 120), 900, 5), 2600, 3), 1.3, 0.2, 4200, 9),
        lead=lambda x: room(shelf(hp(x, 140), 1200, 4), 2.0, 0.32, 4600, 11))
    goal = dict(bass=-23, tick=-31, drums=-26, climb=-24.5, lead=-22.5)
    return S, parts, fx, goal, dict(base=["bass", "tick"], drums=["drums"], climb=["climb"], lead=["lead"]), None


def ending():
    """結末：しおり・山口・安藤の節が、同じ調（変ホ長調）のピアノ一本で、順に戻ってくる"""
    S = Song("saigo-bare", 60 / 69 / 4, 16, 0, 20, seed=41)
    x = S.bus()
    Ab, Bb, Gm, Cm, Fm, Eb, G7 = (44, [55, 60, 63]), (46, [53, 58, 62]), (43, [53, 58, 62]), (48, [55, 58, 63]), (41, [56, 60, 63]), (39, [55, 58, 62]), (43, [53, 59, 65])
    prog = [Ab, Bb, Gm, Cm, Cm, Fm, Bb, Eb, Ab, G7, Eb, Gm, Ab, Bb, Fm, Bb, Ab, Bb, Eb, Eb]
    sh = {0: [(0, 70, 3, 60), (3, 72, 3, 62), (6, 75, 7, 74), (14, 74, 2, 56)], 1: [(0, 74, 3, 66), (3, 72, 3, 58), (6, 70, 9, 62)], 2: [(0, 70, 3, 58), (3, 72, 3, 60), (6, 74, 7, 70), (14, 72, 2, 54)], 3: [(0, 72, 3, 62), (3, 70, 3, 56), (6, 67, 9, 58)]}
    ya = {4: [(0, 67, 3, 62), (3, 67, 1, 50), (4, 72, 7, 72), (12, 70, 3, 60), (15, 67, 1, 52)], 5: [(0, 68, 7, 68), (8, 65, 3, 60), (11, 67, 1, 52), (12, 68, 4, 60)], 6: [(0, 65, 3, 60), (3, 65, 1, 48), (4, 70, 7, 70), (12, 68, 3, 58), (15, 65, 1, 50)], 7: [(0, 67, 12, 64)],
          8: [(0, 63, 3, 58), (3, 65, 1, 50), (4, 67, 7, 66), (12, 65, 3, 58), (15, 63, 1, 50)], 9: [(0, 62, 7, 62), (8, 59, 4, 56), (12, 62, 4, 58)]}
    an = {10: [(0, 67, 6, 62), (6, 70, 6, 66), (12, 72, 4, 64)], 11: [(0, 70, 10, 66), (10, 65, 6, 54)], 12: [(0, 67, 6, 60), (6, 63, 6, 56), (12, 60, 4, 52)], 13: [(0, 62, 14, 58)],
          14: [(0, 72, 6, 66), (6, 68, 6, 60), (12, 67, 4, 56)], 15: [(0, 65, 13, 60)]}
    en = {16: sh[0], 17: [(0, 74, 3, 66), (3, 72, 3, 58), (6, 70, 9, 62)], 18: [(0, 67, 3, 58), (3, 68, 3, 58), (6, 67, 10, 60)]}
    p6 = lambda n, v, d: piano(n, v, d, 0.7)
    for ph in (sh, ya, an, en):
        S.line(x, ph, 0, p6, 1.0, 0.08, late=0.018)
    for q, (b, v) in enumerate(prog):
        S.add(x, p6(b, 46, 15 * S.step), S.at(q, 0, 0, 0.012), 0.75, -0.15)
        for k, j in ((4, 0), (8, 1), (12, 2)) if q % 4 != 3 else ((6, 1),):
            S.add(x, p6(v[j], 36 + S.rng.normal(0, 2), (15 - k) * S.step), S.at(q, k, 0, 0.014), 0.7, -0.12)
        if q >= 4:
            S.add(x, glass(v[1] + 12 if v[1] < 62 else v[1], 40, 15 * S.step), S.at(q, 0), 0.10, 0.2)
    return S, room(shelf(hp(x, 65), 900, 5), 2.6, 0.4, 4200, 13)


def save(name, y, stereo=True, rate="128k"):
    p = os.path.join(TMP, name + ".wav")
    sf.write(p, y, SR)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", p, *([] if stereo else ["-ac", "1"]), "-b:a", rate, os.path.join(OUT, name + ".mp3")], check=True)


def wrap(S, x):
    m = int(S.loop * S.bar * SR)
    y = x[:m].copy()
    y[: len(x) - m] += x[m:]  # 余韻は、輪の頭へ
    return y


ALL = dict(yama=yama, shiori=shiori, saigo=saigo, shinobi=shinobi)


def work(a):
    song, part = a
    A["rng"] = np.random.default_rng(sum(map(ord, song + part)))
    S, parts, fx, *_ = ALL[song]()
    S.rng = np.random.default_rng(sum(map(ord, part)) + 7)
    return fx[part](parts[part]())


def main():
    if NAME == "bare":
        for f, n in ((lambda: ALL["yama"]()[5](), "yama-bare"), (ending, "saigo-bare")):
            S, x = f()
            save(n, to(wrap(S, x), -23.0), False, "96k")
            print(n, round(S.loop * S.bar, 2), "秒")
        return
    S, parts, fx, goal, layers, _ = ALL[NAME]()
    with Pool(4) as pool:
        P = dict(zip(parts, pool.map(work, [(NAME, p) for p in parts])))
    for k in P:
        P[k] = to(P[k], goal[k])
    full = sum(P.values())
    g = 10 ** ((-17.5 - lufs(full)) / 20)
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    e, w = np.abs(full * g).max(1), int(0.004 * SR)
    gr = np.minimum(1, 10 ** (-1.5 / 20) / np.maximum(uniform_filter1d(maximum_filter1d(e, w * 2), w), 1e-9))
    end = int(S.total * S.bar * SR)
    first = 0
    for k, x in {**{l: sum(P[p] for p in ps) for l, ps in layers.items()}, "full": full}.items():
        y = (x * g * gr[:, None])[:end]
        if k == "base":
            first = float(np.argmax(np.abs(y).max(1) >= 0.002) / SR)
        save(f"{NAME}-{k}", fade(y, 0, 60), k in ("base", "full"), "128k" if k in ("base", "full") else "80k")
    print(json.dumps(dict(song=NAME, introSec=round((S.intro + 1) * S.bar, 5), loopSec=round(S.loop * S.bar, 5), leadSec=round(first, 5), peak=round(20 * float(np.log10(e.max())), 1))))
    print({k: round(float(lufs(x * g)), 1) for k, x in P.items()})


if __name__ == "__main__":
    main()
