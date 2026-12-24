# =========================================================
#  三部の曲「Sky Lady の流れ」長い版（3分弱）：MIDI（Studio One 用）と、本物のローズのステムを書き出す
#    2026/12/24 nitoka「オシャレさが足りてもナイトい思う。これを繰り返しなのもね。繰り返しはいいんだけど、
#                     キラーフレーズとして、繰りかえすとかならまだしも、続けて繰り返すんでしょ？」
#                    「もっと長くしてもいいけどね。ループして何回も聞くフレーズじゃないようなさ感じする」
#                    「音なくなって、かんかんかんの音だけ響いて、次に進むとかいいよね」
#                    「3分弱ぐらいで作ってみる？」
#  形（前奏4小節は最初の1回だけ。そのあと 68 小節＝約2分45秒を回す）
#    前奏 4   ローズとハイハット（仕上げで、こもった音から晴れる）
#    A1   8   キラーフレーズ（A2「てっ、てれって…」）→ こたえ → キラーフレーズ → 終わりのこたえ
#    A2   8   ローズが主役。ライドシンバルで少し景色を変える。トランペットはひと言だけ
#    ブレイク 2  全部の音が消えて「かん、かん、かん」だけが響く
#    B1   8   和音が変わる（1小節に1つ。G♯m9 → C♯13 → F♯maj9 → Bmaj9♯11 → D♯m9 → G♯13 → Cm7♭5 → F7♭9）。ビブラフォンの別の節
#    B2   8   同じ和音。ビブラフォン＋トランペットが長い音で裏の線（ガイドトーン）
#    A3   8   キラーフレーズがもどる
#    C    8   太鼓をうすく。トランペットが静かな別の節
#    ブレイク 2  もう一度「かん、かん、…かん」
#    B3   8   B の和音。ビブラフォンだけで、うすく
#    息つぎ 8  ローズとベース。最後の小節で太鼓がつないで、A1 へもどる
#  キラーフレーズは A1 と A3 だけ（続けては鳴らさない）。節はどれも、その時の和音とぶつからない音だけ（下で確かめる）
#
#  使い方：python3 -I tools/beat/skylady_long.py [jRhodes3c の flac のフォルダ]
#    → 素材/曲/skylady-long/skylady-long.mid（Studio One で開く）
#    → フォルダを渡すと、本物のローズのステム（skylady-long - Rhodes2.wav）も書き出す
# =========================================================
import os, sys, random
import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
import skylady_flow as F  # 和音・刻み・本物のローズの読み込みを使い回す

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "素材", "曲", "skylady-long")
BPM, PPQ, SWING = 99, 480, 0.2
SPB = 60 / BPM / 4  # 16分1こまの秒
random.seed(24)

# ---------- 和音 ----------
# A：もとの2小節の輪（2拍ずつ）。F.CHORDS = (名前, ベース, 声部A, 声部B)
A_CH = [(n, b, va, vb, pc) for (n, b, va, vb), pc in zip(F.CHORDS, F.OK_PC)]
# B：1小節に1つ。(名前, ベース, ローズの声部, 節で使ってよい音)
B_CH = [
    ("G♯m9", 44, [59, 63, 66, 70], {8, 11, 3, 6, 10}),
    ("C♯13", 37, [53, 59, 63, 70], {1, 5, 8, 11, 3, 10}),
    ("F♯maj9", 42, [58, 61, 65, 68], {6, 10, 1, 5, 8}),
    ("Bmaj9♯11", 35, [58, 61, 63, 65], {11, 3, 5, 6, 10, 1}),
    ("D♯m9", 39, [54, 58, 61, 65], {3, 6, 10, 1, 5}),
    ("G♯13", 44, [54, 60, 65, 70], {8, 0, 3, 6, 10, 5}),
    ("Cm7♭5", 36, [54, 58, 60, 63], {0, 3, 6, 10, 8}),
    ("F7♭9", 41, [57, 63, 66, 72], {5, 9, 0, 3, 6}),
]

# ---------- 節（[こま, 音, 長さ]。2小節＝32こまひと組。A は和音が8こまごと、B は16こまごと） ----------
HOOK0 = F.MELODIES["tere"]["phrases"][0]
HOOK1 = F.MELODIES["tere"]["phrases"][1]
ANS1 = [(2, 66, 1), (3, 68, 1), (4, 70, 3), (10, 70, 1), (11, 68, 1), (12, 65, 4),
        (18, 68, 1), (19, 70, 1), (20, 73, 4), (24, 72, 2), (26, 70, 2), (28, 68, 3)]
ANS2 = [(0, 75, 2), (2, 73, 1), (3, 70, 2), (6, 68, 2), (8, 70, 4), (12, 72, 2),
        (16, 73, 6), (24, 70, 6), (30, 72, 2)]
ANS3 = [(0, 75, 2), (2, 73, 1), (3, 70, 2), (6, 68, 2), (8, 70, 4), (12, 68, 2),
        (16, 66, 6), (24, 65, 8)]                     # A3 の終わり：低くおさまる
CNT_A = [(12, 70, 1), (13, 73, 3)]                    # A2 のひと言
CNT_B = [(24, 72, 1), (25, 70, 1), (26, 68, 4)]
C_MEL = [
    [(0, 66, 6), (8, 65, 4), (12, 68, 3), (16, 70, 8), (24, 68, 6)],
    [(0, 63, 6), (8, 65, 6), (16, 66, 4), (20, 68, 2), (22, 70, 2), (24, 72, 8)],
    [(0, 70, 4), (4, 68, 2), (6, 66, 2), (8, 65, 8), (16, 66, 3), (19, 63, 5), (24, 65, 8)],
    [(0, 63, 12), (16, 61, 6), (24, 60, 4), (28, 63, 4)],
]
# B の節（ビブラフォン）：2小節ずつ4つ
B_MEL = [
    [(0, 70, 3), (4, 68, 2), (6, 66, 6), (14, 63, 2), (16, 65, 6), (24, 68, 2), (26, 70, 4), (30, 71, 2)],
    [(0, 73, 8), (10, 70, 2), (12, 68, 4), (16, 65, 3), (20, 66, 2), (22, 70, 10)],
    [(0, 73, 4), (4, 70, 2), (6, 66, 4), (12, 65, 4), (16, 63, 3), (20, 65, 2), (22, 66, 4), (26, 68, 6)],
    [(0, 70, 6), (8, 66, 4), (12, 63, 4), (16, 69, 6), (24, 66, 4), (28, 65, 4)],
]
B_MEL_END = [(0, 70, 6), (8, 66, 4), (12, 63, 4), (16, 69, 8), (26, 66, 6)]
# B2 のトランペット：和音の3度・7度をつなぐ長い音（ガイドトーン）
B_GUIDE = [
    [(2, 66, 12), (18, 65, 12)],
    [(2, 65, 12), (18, 63, 12)],
    [(2, 66, 12), (18, 66, 12)],
    [(2, 63, 12), (18, 63, 12)],
]

# ---------- 形 ----------
# (名前, 和音の種類, 2小節の数, ローズ, ベース, 太鼓, 節の並び)
#   節の並び：2小節ごとに [(トラック, 節), ...] のリスト
SECTIONS = [
    ("前奏", "A", 2, "A", None, "intro", [[], []]),
    ("A1", "A", 4, "A", "on", "full", [[("lead", HOOK0)], [("lead", ANS1)], [("lead", HOOK1)], [("lead", ANS2)]]),
    ("A2", "A", 4, "B", "on", "ride", [[("lead", CNT_A)], [], [("lead", CNT_B)], []]),
    ("ブレイク1", "-", 1, None, None, "break", [[]]),
    ("B1", "B", 4, "B", "on", "light", [[("vib", m)] for m in B_MEL]),
    ("B2", "B", 4, "B", "on", "ride", [[("vib", m), ("lead", g)] for m, g in zip(B_MEL[:3] + [B_MEL_END], B_GUIDE)]),
    ("A3", "A", 4, "A", "on", "full", [[("lead", HOOK0)], [("lead", ANS1)], [("lead", HOOK1)], [("lead", ANS3)]]),
    ("C", "A", 4, "B", "on", "light", [[("lead", m)] for m in C_MEL]),
    ("ブレイク2", "-", 1, None, None, "break2", [[]]),
    ("B3", "B", 4, "B", "on", "light", [[("vib", m)] for m in B_MEL[:3] + [B_MEL_END]]),
    ("息つぎ", "A", 4, "A", "on", "breath", [[], [], [], []]),
]
INTRO_BARS = 4
LOOP_BARS = sum(s[2] for s in SECTIONS) * 2 - INTRO_BARS
BREAKS = []  # 仕上げで響きを深くする小節（1 から数える）


def at(k):
    return k * SPB + (SPB * SWING if k % 2 == 1 else 0)


def hum(ms):
    return random.uniform(-ms, ms) / 1000


def chord_at(kind, k):
    """2小節の中の k こま目の和音"""
    if kind == "A":
        return A_CH[(k // 8) % 4]
    return None


def build():
    ev, bad = [], []
    unit = 0  # 2小節の通し番号
    for name, kind, n, rv, bv, dv, mel in SECTIONS:
        for u in range(n):
            base = unit * 32
            if dv.startswith("break"):
                BREAKS.append(unit * 2 + 1)
            # その2小節の和音： [(先頭のこま, 長さ, ベース, 声部, 使ってよい音)]
            if kind == "A":
                chs = [(i * 8, 8, c[1], (c[2] if rv == "A" else c[3]), c[4]) for i, c in enumerate(A_CH)]
            elif kind == "B":
                b0 = B_CH[(u * 2) % 8], B_CH[(u * 2 + 1) % 8]
                chs = [(0, 16, b0[0][1], b0[0][2], b0[0][3]), (16, 16, b0[1][1], b0[1][2], b0[1][3])]
            else:
                chs = []
            last = (u == n - 1)
            # ローズ
            for ci, (k0, ln, root, voice, pc) in enumerate(chs):
                hits = F.RHODES_HITS if ln == 8 else [(0, 5, 90), (6, 2, 66), (10, 5, 80)]
                if dv == "breath" and ln == 8:
                    hits = [(0, 6, 82)]
                for k, l, vel in hits:
                    t = at(base + k0 + k) + hum(6)
                    for j, m in enumerate(voice):
                        v = max(30, min(120, vel + random.randint(-6, 6) - (10 if dv in ("intro", "breath") else 0)))
                        ev.append((t + j * 0.006, l * SPB * 0.95, "rhodes", m, v))
            # ベース
            if bv == "on":
                if kind == "A":
                    pat = F.BASS if dv != "breath" else [(0, "r", 6, 92), (16, "r", 6, 88)]
                    for k, spec, ln, vel in pat:
                        ci = (k // 8) % 4
                        m = F.bass_note(ci, spec, A_CH[ci][1])
                        ev.append((at(base + k) + hum(4), ln * SPB, "bass", m, vel + random.randint(-5, 5)))
                else:
                    for ci, (k0, ln, root, voice, pc) in enumerate(chs):
                        nxt = chs[ci + 1][2] if ci + 1 < len(chs) else B_CH[(u * 2 + 2) % 8][1]
                        for k, spec, l, vel in [(0, "r", 5, 100), (6, "r", 1.5, 70), (8, "r", 3, 88), (14, "a", 1.6, 78)]:
                            m = root if spec == "r" else (nxt - 1 if nxt > root else nxt + 1)
                            ev.append((at(base + k0 + k) + hum(4), l * SPB, "bass", m, vel + random.randint(-5, 5)))
            # 太鼓
            drums(ev, base, dv, last)
            # 節
            for trk, ph in mel[u]:
                for k, m, ln in ph:
                    # ぶつからないか
                    pcs = next((c[4] for c in chs if c[0] <= k < c[0] + c[1]), None)
                    if pcs is not None and m % 12 not in pcs:
                        bad.append((name, u, trk, k, m))
                    acc = (6 if k % 2 == 0 else -10) if ph in (HOOK0, HOOK1) else 0
                    vel = {"lead": 84, "vib": 80}[trk] + acc + random.randint(-6, 4)
                    if ph in B_GUIDE:
                        vel -= 16
                    ev.append((at(base + k) + random.uniform(-0.006, 0.006), ln * SPB * 0.92, trk, m, vel))
            unit += 1
    if bad:
        raise SystemExit(f"節の音が和音とぶつかる: {bad}")
    return sorted(ev), unit * 32 * SPB


def drums(ev, base, dv, last):
    def hit(k, m, v, ln=1, dt=0.0):
        ev.append((at(base + k) + hum(4) + dt, ln * SPB, "drums", m, max(1, min(127, v + random.randint(-6, 4)))))
    if dv == "break":
        # かん、かん、かん（Studio One では GM の 115 が竹のマリンバになる。A♯3 でやわらかく）
        for k, v in [(0, 92), (4, 86), (8, 98)]:
            ev.append((at(base + k) + hum(2), SPB * 2, "kan", 58, v))
        return
    if dv == "break2":
        for k, v in [(0, 92), (4, 86), (14, 96)]:         # かん、かん、……かん
            ev.append((at(base + k) + hum(2), SPB * 2, "kan", 58, v))
        return
    fill = last and dv in ("full", "breath", "light", "ride")
    for k in range(32):
        # ハイハット／ライド
        if dv in ("full", "intro", "light", "breath"):
            hv = (64 if k % 4 == 0 else 78) if k % 2 == 0 else 38
            if dv == "intro":
                hv = int(hv * 0.8)
            if dv in ("light", "breath"):
                hv = int(hv * 0.7)
                if k % 2 == 1:
                    hv = 0
            if hv and (k not in F.OPEN or dv != "full"):
                hit(k, 42, hv, 0.5)
        if dv == "ride" and k % 4 in (0, 3):
            hit(k, 51, 70 if k % 4 == 0 else 48, 2)
        if dv in ("full", "ride"):
            if dv == "full" and k in F.OPEN:
                hit(k, 46, 62, 2)
            for x, v in F.KICK:
                if x == k and not (fill and k >= 24):
                    hit(k, 36, v)
            for x, v in F.SNARE:
                if x == k:
                    hit(k, 38, v, dt=0.008)
            for x, v in F.GHOST:
                if x == k:
                    hit(k, 38, v)
        if dv in ("light", "breath"):
            if k in (0, 16):
                hit(k, 36, 96)
            if k in (9, 25) and dv == "light":
                hit(k, 36, 70)
            if k in (4, 12, 20, 28):
                hit(k, 38, 62 if dv == "light" else 50, dt=0.008)
        if fill and k in (24, 26, 27, 29, 30, 31):
            hit(k, 38, 50 + (k - 24) * 8)


def write_midi(ev, total):
    import mido
    os.makedirs(OUT, exist_ok=True)
    tick = lambda sec: int(round(sec / (60 / BPM) * PPQ))
    tracks = [("rhodes", "Rhodes (E.Piano)", 0, 4), ("bass", "Bass", 1, 33), ("drums", "Drums (GM)", 9, None),
              ("lead", "Lead (Muted Trumpet)", 2, 59), ("vib", "Vib (Vibraphone)", 3, 11), ("kan", "Kan (Bamboo Marimba)", 4, 115)]
    f = mido.MidiFile(type=1, ticks_per_beat=PPQ)
    h = mido.MidiTrack()
    h.append(mido.MetaMessage("track_name", name="Sky Lady no nagare long", time=0))
    h.append(mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(BPM), time=0))
    h.append(mido.MetaMessage("time_signature", numerator=4, denominator=4, time=0))
    h.append(mido.MetaMessage("marker", text="end", time=tick(total + 4 * 4 * 4 * SPB)))  # 残り音のため、2小節あとまで
    f.tracks.append(h)
    for key, name, ch, prog in tracks:
        tr = mido.MidiTrack()
        tr.append(mido.MetaMessage("track_name", name=name, time=0))
        if prog is not None:
            tr.append(mido.Message("program_change", channel=ch, program=prog, time=0))
        msgs = []
        for t, d, i, m, v in ev:
            if i != key:
                continue
            a = max(0, tick(t))
            msgs.append((a, 1, mido.Message("note_on", channel=ch, note=m, velocity=int(v))))
            msgs.append((a + max(1, tick(d)), 0, mido.Message("note_off", channel=ch, note=m, velocity=0)))
        msgs.sort(key=lambda x: (x[0], x[1]))
        last = 0
        for a, _, msg in msgs:
            msg.time = a - last
            last = a
            tr.append(msg)
        f.tracks.append(tr)
    p = os.path.join(OUT, "skylady-long.mid")
    f.save(p)
    return p


def render_rhodes(ev, total, folder, path):
    """本物のローズ（jRhodes3c）だけのステム。仕上げで Studio One のローズに重ねる"""
    import soundfile as sf
    from scipy.signal import butter, lfilter, fftconvolve
    SR = F.SR
    regs = F.load_rhodes(folder)
    L = int((total + 5) * SR)
    r = np.zeros((L, 2), np.float32)
    for t, d, inst, m, v in ev:
        if inst != "rhodes":
            continue
        y = F.rhodes_note(regs, m, v, d)
        i0 = int(max(0, t) * SR)
        n = min(len(y), L - i0)
        r[i0:i0 + n] += y[:n]
    tt = np.arange(L) / SR
    pan = 0.5 + 0.18 * np.sin(2 * np.pi * 3.2 * tt)
    r[:, 0] *= (1.15 - pan * 0.3); r[:, 1] *= (0.85 + pan * 0.3)
    r = np.tanh(r * 1.8) / 1.8
    b, a = butter(2, 6000 / (SR / 2)); r = lfilter(b, a, r, axis=0)
    b, a = butter(1, 140 / (SR / 2), "high"); r = lfilter(b, a, r, axis=0)
    b, a = butter(2, 800 / (SR / 2), "high"); r = r + 0.9 * lfilter(b, a, r, axis=0)
    sf.write(path, r.astype(np.float32) * 0.5, SR, subtype="PCM_16")


def main():
    ev, total = build()
    p = write_midi(ev, total)
    print("MIDI:", p, f"{total:.1f} 秒（前奏 {INTRO_BARS} 小節＋輪 {LOOP_BARS} 小節）", "ブレイク:", BREAKS)
    if len(sys.argv) > 1:
        out = os.path.join(sys.argv[2] if len(sys.argv) > 2 else OUT, "skylady-long - Rhodes2.wav")
        render_rhodes(ev, total, sys.argv[1], out)
        print("本物のローズ:", out)


if __name__ == "__main__":
    main()
