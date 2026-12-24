# =========================================================
#  三部の曲「Sky Lady の流れ」：MIDI（Studio One 用）と、本物のローズで鳴らした試し聞きを書き出す
#    2026/12/23 nitoka「Sky Lady の流れ（節なし・ビート）…これの方がまだましって感じかな。俺、stdio one 5買ってるけど、使ってみたい？笑」
#    「おしゃれじゃない！あのビートを聞いた感動がない！」
#  形は bgm.js の「節なし・ビート」と同じ（波形から読んだ形：99BPM・A♯マイナー・2小節で4つの和音、2拍ずつ）。
#  節（メロディ）はない。ローズの和音のいちばん上の音が少しずつ動いて、歌のかわりになる。
#
#  使い方：
#    pip install mido numpy scipy soundfile
#    python3 tools/beat/skylady_flow.py [jRhodes3c の flac のフォルダ]
#  出力：素材/曲/skylady-flow/（MIDI：全部入り・ローズ・ベース・太鼓）と、docs/bgm/skylady-flow-preview.mp3（試し聞き）
#  ローズの音：jRhodes3c（Jeffrey Learman。1977 Rhodes Mark I。作品の中で使うのは自由。音そのものを配るときは CC BY 4.0）
#    https://github.com/sfzinstruments/jlearman.jRhodes3c
# =========================================================
import os, sys, re, math, random, subprocess
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_MID = os.path.join(ROOT, "素材", "曲", "skylady-flow")
OUT_MP3 = os.path.join(ROOT, "docs", "bgm", "skylady-flow-preview.mp3")
BPM = 99
PPQ = 480
random.seed(7)

# ---------------------------------------------------------
#  曲（16分のこま。1小節 16 こま。2小節 32 こまでひと回り）
# ---------------------------------------------------------
# 和音：2拍（8こま）ずつ。ローズの声部は低い順。A・B の2通り（いちばん上が動く）
CHORDS = [
    # 名前,       ベース, A の声部,             B の声部
    ("Bmaj9",      35, [51, 58, 61, 66],     [51, 58, 63, 70]),   # D♯ A♯ C♯ F♯ ／ D♯ A♯ D♯ A♯
    ("A♯m7/F",     41, [56, 58, 61, 65],     [56, 61, 65, 68]),   # G♯ A♯ C♯ F ／ G♯ C♯ F G♯
    ("D♯m9",       39, [54, 58, 61, 65],     [54, 61, 65, 66]),   # F♯ A♯ C♯ F ／ F♯ C♯ F F♯
    ("F7sus(♭9)",  41, [58, 60, 63, 66],     [58, 63, 66, 70]),   # A♯ C D♯ F♯ ／ A♯ D♯ F♯ A♯
]
# ローズの刻み（2拍の中で）：[こま, 長さ（こま）, 強さ]。ネタを切り貼りしたような、頭＋3こま後の食い
RHODES_HITS = [(0, 3, 92), (3, 4.5, 74)]
# 16小節の形：A=声部A, B=声部B, 0=休み。(ローズ, ベース, 太鼓) の組み
FORM = (
    [("A", "intro", "intro")] * 2       # 1〜4 小節：ローズとハイハットだけ
    + [("A", "on", "full")] * 2          # 5〜8
    + [("B", "on", "full")] * 2          # 9〜12
    + [("A", "on", "full"), ("B", "on", "fill")]  # 13〜16（最後に太鼓のつなぎ）
)
# ベース：[こま, 音（ずれ）, 長さ, 強さ]。"r" 根音、"a" 次の和音へ半音で入る
BASS = [(0, "r", 3.5, 100), (6, "r", 1.2, 70), (8, "r", 3.5, 96), (14, "a", 1.6, 78),
        (16, "r", 3.5, 100), (20, "r", 1, 64), (22, "r", 1.5, 72), (24, "r", 3.5, 96), (30, "a", 1.6, 80)]
# 太鼓（GM の番号）：36 キック・38 スネア・37 リム・42 閉じたハイハット・46 開いたハイハット
KICK = [(0, 110), (3, 70), (9, 96), (16, 110), (19, 70), (25, 96), (26, 66)]
SNARE = [(4, 104), (12, 104), (20, 104), (28, 104)]
GHOST = [(7, 34), (15, 40), (23, 34), (31, 44)]
OPEN = [14, 30]
SWING = 0.2  # 裏の16分を、16分の 20% だけ後ろへ（はねる）

# ---------------------------------------------------------
#  節（メロディ）の候補。2026/12/23 nitoka「いいね！後はメロディとか？」
#    3つを別々のトラックにして、Studio One で1つずつ鳴らして選んでもらう。
#    どれも Sky Lady の節は写さない。和音の音（と、ぶつからない音）だけで作る。
#    [こま, 音, 長さ]。2小節（32こま）ひと組。5小節目から入る
# ---------------------------------------------------------
# 和音ごとに、節で使ってよい音（C=0 … B=11）
OK_PC = [
    {11, 3, 6, 10, 1, 8},      # Bmaj9：B D♯ F♯ A♯ C♯ G♯
    {10, 0, 1, 3, 5, 8},       # A♯m7/F：A♯ C C♯ D♯ F G♯
    {3, 5, 6, 8, 10, 1},       # D♯m9：D♯ F F♯ G♯ A♯ C♯
    {5, 6, 10, 0, 3, 8},       # F7sus(♭9)：F F♯ A♯ C D♯ G♯
]
MELODIES = {
    # 2026/12/23 nitoka「てっ、てれって、てててってれー、てれれ～れてってれってて。みたいなのが好きなんだよね。最初の。」
    #   て＝音の頭、れ＝つなぐ音、っ＝止める、ー・～＝のばす、として16分の升目に置いた：
    #     小節1：て・・てれ・て・ ててて・てれーー
    #     小節2：てれれ～れて・てれ・てて・・・・
    #   高さは和音とぶつからない音だけ（A♯4〜D♯5 のせまい中）
    "tere": {
        "name": "Melody A2 tere (Muted Trumpet)", "program": 59,
        "phrases": [
            [(0, 73, 0.8), (3, 70, 1), (4, 73, 0.8), (6, 75, 0.8),
             (8, 73, 0.8), (9, 73, 0.8), (10, 72, 0.8), (12, 73, 1), (13, 70, 3),
             (16, 70, 1), (17, 73, 1), (18, 75, 2), (20, 73, 1), (21, 70, 0.8), (23, 68, 1),
             (24, 70, 0.8), (26, 72, 1), (27, 70, 1.5)],
            [(0, 73, 0.8), (3, 70, 1), (4, 73, 0.8), (6, 75, 0.8),
             (8, 73, 0.8), (9, 73, 0.8), (10, 72, 0.8), (12, 73, 1), (13, 70, 3),
             (16, 70, 1), (17, 73, 1), (18, 75, 2), (20, 73, 1), (21, 70, 0.8), (23, 68, 1),
             (24, 72, 0.8), (26, 70, 1), (27, 72, 2)],
            # 2026/12/24 nitoka「てれれーれれ、てれっれれーで上がっていくのが気持ち悪いのかな。これで上がらず、ループに繋がってるのが」
            #   → 2回目の終わりを D♯5 まで上げず、C5 で止めて、頭の C♯5 へ半音でつながるようにした
        ],
        "order": [0, 1, 0, 1, 0, 1],
        "vel": 86,
        "accent": True,
    },
    # 16分で刻む（原曲の「速い感じ」。同じ音の連打と、和音の音をなぞる動き）
    "riff": {
        "name": "Melody A riff (Muted Trumpet)", "program": 59,
        "phrases": [
            [(0, 73, 1), (1, 73, 1), (2, 71, 1), (3, 70, 2), (6, 66, 1), (7, 68, 1),
             (8, 70, 2), (10, 68, 1), (11, 65, 2), (14, 68, 1), (15, 70, 1),
             (16, 73, 1), (17, 73, 1), (18, 70, 1), (19, 66, 2), (22, 65, 1), (23, 66, 1),
             (24, 72, 2), (26, 70, 1), (27, 72, 1), (28, 75, 4)],
            [(2, 71, 1), (3, 73, 1), (4, 75, 2), (6, 73, 1), (7, 71, 1),
             (8, 70, 3), (12, 68, 1), (13, 70, 1), (14, 72, 2),
             (16, 73, 2), (18, 70, 1), (19, 68, 1), (20, 66, 3),
             (24, 65, 2), (26, 63, 1), (27, 65, 1), (28, 65, 4)],
        ],
        "order": [0, 1, 0, 1, 0, 1],
        "vel": 84,
    },
    # ゆったり歌う（長い音。ローズかビブラフォンで）
    "song": {
        "name": "Melody B slow (Vibraphone)", "program": 11,
        "phrases": [
            [(0, 73, 6), (8, 72, 4), (12, 70, 3), (16, 70, 6), (24, 72, 4), (28, 70, 2), (30, 68, 2)],
            [(0, 66, 6), (8, 65, 6), (16, 66, 3), (19, 68, 3), (24, 65, 8)],
        ],
        "order": [0, 1, 0, 1, 0, 1],
        "vel": 78,
    },
    # 呼びかけと間（吹いて、2小節休む。やわらかい金管で）
    "call": {
        "name": "Melody C call (Flugelhorn)", "program": 56,
        "phrases": [
            [(4, 66, 2), (6, 68, 2), (8, 70, 4), (12, 73, 4), (16, 75, 6), (22, 73, 2), (24, 72, 6)],
            [(26, 70, 2), (28, 68, 2), (30, 66, 2)],
        ],
        "order": [0, 1, 0, 1, 0, 1],
        "vel": 80,
    },
}


def check_melodies():
    """節の音が、その時の和音とぶつからないか確かめる"""
    bad = []
    for key, M in MELODIES.items():
        for pi, ph in enumerate(M["phrases"]):
            for k, m, ln in ph:
                if m % 12 not in OK_PC[(k // 8) % 4]:
                    bad.append((key, pi, k, m))
    return bad


def melody_events():
    rnd = random.Random(11)
    spb = 60 / BPM / 4
    at = lambda k: k * spb + (spb * SWING if k % 2 == 1 else 0)
    out = {}
    for key, M in MELODIES.items():
        ev = []
        for i, w in enumerate(M["order"]):
            base = (i + 2) * 32  # 5小節目から
            for k, m, ln in M["phrases"][w]:
                acc = (6 if k % 2 == 0 else -10) if M.get("accent") else 0
                ev.append((at(base + k) + rnd.uniform(-0.006, 0.006), ln * spb * 0.92, key, m, M["vel"] + acc + rnd.randint(-6, 4)))
        out[key] = ev
    return out


def bass_note(i, spec, base):
    nxt = CHORDS[(i + 1) % 4][1]
    if spec == "a":
        return nxt - 1 if nxt > base else nxt + 1
    return base


def events():
    """(開始の秒, 長さの秒, 楽器, 音, 強さ) の並びと、全体の長さ"""
    spb = 60 / BPM / 4
    ev = []
    def at(k):  # こま → 秒（はねる）
        return k * spb + (spb * SWING if k % 2 == 1 else 0)
    def hum(ms):
        return random.uniform(-ms, ms) / 1000
    for pi, (rv, bv, dv) in enumerate(FORM):
        base = pi * 32
        for ci, (name, root, va, vb) in enumerate(CHORDS):
            voice = va if rv == "A" else vb
            c0 = base + ci * 8
            for k, ln, vel in RHODES_HITS:
                t = at(c0 + k) + hum(6)
                for j, m in enumerate(voice):
                    v = max(30, min(120, vel + random.randint(-6, 6) - (8 if rv and dv == "intro" else 0)))
                    ev.append((t + j * 0.006, ln * spb * 0.95, "rhodes", m, v))
        if bv == "on":
            for k, spec, ln, vel in BASS:
                ci = (k // 8) % 4
                m = bass_note(ci, spec, CHORDS[ci][1])
                ev.append((at(base + k) + hum(4), ln * spb, "bass", m, vel + random.randint(-5, 5)))
        for k in range(32):
            kk = base + k
            # ハイハット：8分は強め、裏の16分は弱め
            if dv in ("full", "fill", "intro"):
                hv = (64 if k % 4 == 0 else 78) if k % 2 == 0 else 38
                if dv == "intro":
                    hv = int(hv * 0.8)
                if k not in OPEN or dv == "intro":
                    ev.append((at(kk) + hum(5), spb * 0.5, "drums", 42, hv + random.randint(-6, 6)))
            if dv in ("full", "fill"):
                if k in OPEN:
                    ev.append((at(kk) + hum(4), spb * 2, "drums", 46, 62))
                for x, v in KICK:
                    if x == k and not (dv == "fill" and k >= 24):
                        ev.append((at(kk) + hum(4), spb, "drums", 36, v + random.randint(-6, 4)))
                for x, v in SNARE:
                    if x == k:
                        ev.append((at(kk) + hum(4) + 0.008, spb, "drums", 38, v + random.randint(-6, 4)))
                for x, v in GHOST:
                    if x == k:
                        ev.append((at(kk) + hum(6), spb, "drums", 38, v + random.randint(-4, 4)))
                # 最後の小節のつなぎ：スネアの16分を少しずつ強く
                if dv == "fill" and k in (24, 26, 27, 29, 30, 31):
                    ev.append((at(kk) + hum(4), spb, "drums", 38, 50 + (k - 24) * 8))
    total = len(FORM) * 32 * spb
    return sorted(ev), total


# ---------------------------------------------------------
#  MIDI
# ---------------------------------------------------------
def write_melody_midi():
    import mido
    tick = lambda sec: int(round(sec / (60 / BPM) * PPQ))
    f = mido.MidiFile(type=1, ticks_per_beat=PPQ)
    h = mido.MidiTrack()
    h.append(mido.MetaMessage("track_name", name="Sky Lady no nagare - melody", time=0))
    h.append(mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(BPM), time=0))
    h.append(mido.MetaMessage("time_signature", numerator=4, denominator=4, time=0))
    f.tracks.append(h)
    for ch, (key, ev) in enumerate(melody_events().items(), start=3):
        M = MELODIES[key]
        tr = mido.MidiTrack()
        tr.append(mido.MetaMessage("track_name", name=M["name"], time=0))
        tr.append(mido.Message("program_change", channel=ch, program=M["program"], time=0))
        msgs = []
        for t, d, _, m, v in ev:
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
    f.save(os.path.join(OUT_MID, "skylady-flow_melody.mid"))
    # 全部入り＋節の候補（Studio One で1つのソングとして開く用）
    g = mido.MidiFile(os.path.join(OUT_MID, "skylady-flow_all.mid"))
    g.tracks += f.tracks[1:]
    g.save(os.path.join(OUT_MID, "skylady-flow_full.mid"))
    # 音色の聞きくらべ用：節 A2 を GM の楽器番号ちがいで並べる（Studio One は番号で Presence の音色を選ぶ）
    # 2026/12/24 nitoka「もっと音きれいになったりするんかな？…インストロメンタルを変えるしかないんかな？」「音声の入れ替えとかやってみて」
    TONES = [("Tone vib (Vibraphone)", 11, 0), ("Tone gtr (Jazz Guitar)", 26, -12), ("Tone flute (Flute)", 73, 0),
             ("Tone sax (Tenor Sax)", 66, -12), ("Tone ep (E.Piano)", 4, 0), ("Tone mute (Muted Trumpet)", 59, 0)]
    ev = melody_events()["tere"]
    h2 = mido.MidiFile(os.path.join(OUT_MID, "skylady-flow_all.mid"))
    for ch, (name, prog, sh) in zip([2, 3, 4, 5, 6, 7], TONES):
        tr = mido.MidiTrack()
        tr.append(mido.MetaMessage("track_name", name=name, time=0))
        tr.append(mido.Message("program_change", channel=ch, program=prog, time=0))
        msgs = []
        for t, d, _, m, v in ev:
            a = max(0, tick(t))
            msgs.append((a, 1, mido.Message("note_on", channel=ch, note=m + sh, velocity=int(v))))
            msgs.append((a + max(1, tick(d)), 0, mido.Message("note_off", channel=ch, note=m + sh, velocity=0)))
        msgs.sort(key=lambda x: (x[0], x[1]))
        last = 0
        for a, _, msg in msgs:
            msg.time = a - last
            last = a
            tr.append(msg)
        h2.tracks.append(tr)
    h2.save(os.path.join(OUT_MID, "skylady-flow_tones.mid"))


def write_midi(ev):
    import mido
    os.makedirs(OUT_MID, exist_ok=True)
    tempo = mido.bpm2tempo(BPM)
    tick = lambda sec: int(round(sec / (60 / BPM) * PPQ))
    chans = {"rhodes": 0, "bass": 1, "drums": 9}
    names = {"rhodes": "Rhodes (E.Piano)", "bass": "Bass", "drums": "Drums (GM)"}
    progs = {"rhodes": 4, "bass": 33}
    def track_for(inst):
        tr = mido.MidiTrack()
        tr.append(mido.MetaMessage("track_name", name=names[inst], time=0))
        if inst in progs:
            tr.append(mido.Message("program_change", channel=chans[inst], program=progs[inst], time=0))
        msgs = []
        for t, d, i, m, v in ev:
            if i != inst:
                continue
            a = max(0, tick(t))
            msgs.append((a, 1, mido.Message("note_on", channel=chans[i], note=m, velocity=int(v))))
            msgs.append((a + max(1, tick(d)), 0, mido.Message("note_off", channel=chans[i], note=m, velocity=0)))
        msgs.sort(key=lambda x: (x[0], x[1]))
        last = 0
        for a, _, msg in msgs:
            msg.time = a - last
            last = a
            tr.append(msg)
        return tr
    def head():
        tr = mido.MidiTrack()
        tr.append(mido.MetaMessage("track_name", name="Sky Lady no nagare", time=0))
        tr.append(mido.MetaMessage("set_tempo", tempo=tempo, time=0))
        tr.append(mido.MetaMessage("time_signature", numerator=4, denominator=4, time=0))
        return tr
    f = mido.MidiFile(type=1, ticks_per_beat=PPQ)
    f.tracks += [head(), track_for("rhodes"), track_for("bass"), track_for("drums")]
    f.save(os.path.join(OUT_MID, "skylady-flow_all.mid"))
    for inst in ("rhodes", "bass", "drums"):
        g = mido.MidiFile(type=1, ticks_per_beat=PPQ)
        g.tracks += [head(), track_for(inst)]
        g.save(os.path.join(OUT_MID, f"skylady-flow_{inst}.mid"))


# ---------------------------------------------------------
#  試し聞き（本物のローズ＋合成のベースと太鼓）
# ---------------------------------------------------------
SR = 44100


def load_rhodes(folder):
    import soundfile as sf
    sfz = open(os.path.join(folder, "_jRhodes-stereo-looped.sfz"), encoding="utf-8", errors="ignore").read()
    regs = []
    for block in sfz.split("<region>")[1:]:
        d = dict(re.findall(r"(\w+)=(\S+)", block))
        if "sample" not in d:
            continue
        regs.append(d)
    names = "c c# d d# e f f# g g# a a# b".split()
    def key(s):
        m = re.match(r"([a-g]#?)(-?\d+)", s.lower())
        return names.index(m.group(1)) + (int(m.group(2)) + 1) * 12
    cache = {}
    out = []
    for d in regs:
        p = os.path.join(folder, d["sample"])
        if p not in cache:
            x, sr = sf.read(p, dtype="float32", always_2d=True)
            cache[p] = x
        out.append((key(d["lokey"]), key(d["hikey"]), int(d.get("lovel", 1)), int(d.get("hivel", 127)), key(d["pitch_keycenter"]), cache[p]))
    return out


def rhodes_note(regs, m, vel, dur):
    r = next(r for r in regs if r[0] <= m <= r[1] and r[2] <= vel <= r[3])
    x = r[5]
    ratio = 2 ** ((m - r[4]) / 12)
    n = int((dur + 0.35) * SR)
    pos = np.arange(n) * ratio
    if pos[-1] >= len(x) - 1:  # 足りないときは、うしろを伸ばす（音はもう小さい）
        pos = np.minimum(pos, len(x) - 2)
    i = pos.astype(int)
    fr = (pos - i)[:, None]
    y = x[i] * (1 - fr) + x[i + 1] * fr
    env = np.ones(n)
    rel = int(0.3 * SR)
    s = int(dur * SR)
    env[s:s + rel] = np.linspace(1, 0, len(env[s:s + rel]))
    env[s + rel:] = 0
    return y * env[:, None] * (0.25 + 0.75 * (vel / 127) ** 1.5)


def synth_bass(m, vel, dur):
    n = int((dur + 0.15) * SR)
    t = np.arange(n) / SR
    f = 440 * 2 ** ((m - 69) / 12)
    y = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t * 6) + 0.12 * np.sin(2 * np.pi * 3 * f * t) * np.exp(-t * 10)
    a = np.minimum(1, t / 0.008)
    r = np.clip((dur + 0.1 - t) / 0.1, 0, 1)
    return (y * a * r * np.exp(-t * 0.8) * (vel / 127) * 0.55)[:, None].repeat(2, 1)


def synth_drum(m, vel):
    from scipy.signal import butter, lfilter
    v = vel / 127
    if m == 36:
        n = int(0.5 * SR); t = np.arange(n) / SR
        f = 48 + 70 * np.exp(-t * 28)
        y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7.5)
        b, a = butter(2, 900 / (SR / 2))
        click = lfilter(b, a, np.random.randn(n)) * np.exp(-t * 120) * 0.25
        y = np.tanh((y + click) * 1.6) * 0.9 * v
    elif m == 38:
        n = int(0.35 * SR); t = np.arange(n) / SR
        b, a = butter(2, [900 / (SR / 2), 5200 / (SR / 2)], "band")
        nz = lfilter(b, a, np.random.randn(n)) * np.exp(-t * 16)
        tone = np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30)
        y = (nz * 0.55 + tone * 0.5) * v
    elif m in (42, 46):
        n = int((0.4 if m == 46 else 0.08) * SR); t = np.arange(n) / SR
        b, a = butter(2, [5500 / (SR / 2), 9500 / (SR / 2)], "band")
        y = lfilter(b, a, np.random.randn(n)) * np.exp(-t * (7 if m == 46 else 55)) * v * 0.6
    else:
        return None
    return y[:, None].repeat(2, 1).astype(np.float32)


def render(ev, total, folder):
    from scipy.signal import butter, lfilter, fftconvolve
    regs = load_rhodes(folder)
    L = int((total + 2) * SR)
    bus = {k: np.zeros((L, 2), np.float32) for k in ("rhodes", "bass", "drums")}
    kick_env = np.zeros(L, np.float32)
    for t, d, inst, m, v in ev:
        i0 = int(max(0, t) * SR)
        if inst == "rhodes":
            y = rhodes_note(regs, m, v, d)
        elif inst == "bass":
            y = synth_bass(m, v, d)
        else:
            y = synth_drum(m, v)
            if m == 36:
                n = int(0.22 * SR)
                kick_env[i0:i0 + n] = np.maximum(kick_env[i0:i0 + n], np.linspace(1, 0, n)[: len(kick_env[i0:i0 + n])])
        if y is None:
            continue
        n = min(len(y), L - i0)
        bus[inst][i0:i0 + n] += y[:n]
    tt = np.arange(L) / SR
    # ローズ：左右にゆっくり揺れる（Rhodes のトレモロ）、少し歪ませて丸く、キックで少し沈む
    r = bus["rhodes"]
    pan = 0.5 + 0.18 * np.sin(2 * np.pi * 3.2 * tt)
    r[:, 0] *= (1.15 - pan * 0.3); r[:, 1] *= (0.85 + pan * 0.3)
    r = np.tanh(r * 1.8) / 1.8
    b, a = butter(2, 6000 / (SR / 2))
    r = lfilter(b, a, r, axis=0)
    b, a = butter(1, 140 / (SR / 2), "high")
    r = lfilter(b, a, r, axis=0)
    r *= (1 - 0.35 * kick_env)[:, None]
    # ローズの「鈴」のような明るさ（800Hz から上を少し持ち上げる）
    b, a = butter(2, 800 / (SR / 2), "high")
    r = r + 0.9 * lfilter(b, a, r, axis=0)
    # 部屋の響き（ローズとスネアに少し）
    irn = int(1.6 * SR)
    ir = np.random.randn(irn, 2) * np.exp(-np.arange(irn) / SR * 3.2)[:, None]
    b, a = butter(2, 4000 / (SR / 2))
    ir = lfilter(b, a, ir, axis=0) * 0.02
    rev = np.stack([fftconvolve(r[:, c], ir[:, c])[:L] for c in range(2)], 1)
    # ローズだけのステム（Studio One のステムに重ねる用。tools/beat/finish.mjs が「Rhodes2」として読む）
    if os.environ.get("RHODES_STEM"):
        import soundfile as sf
        sf.write(os.environ["RHODES_STEM"], (r * 0.85 + rev * 0.5).astype(np.float32), SR, subtype="PCM_16")
    # 太鼓：まとめて少し潰す
    dr = np.tanh(bus["drums"] * 1.4) / 1.4
    b, a = butter(2, 11000 / (SR / 2))
    dr = lfilter(b, a, dr, axis=0)
    bs = bus["bass"] * (1 - 0.25 * kick_env)[:, None]
    mix = r * 0.85 + rev * 0.5 + bs * 0.95 + dr * 1.15
    # 仕上げ：やわらかく潰して、高いところを少し落とす
    b, a = butter(2, 9000 / (SR / 2))
    mix = lfilter(b, a, mix, axis=0)
    mix = np.tanh(mix * 1.3) / 1.3
    # ループ：最後に出た響きを頭へ重ねて、つなぎ目をなめらかに
    N = int(total * SR)
    tail = mix[N:]
    out = mix[:N].copy()
    out[: len(tail)] += tail
    out /= np.max(np.abs(out)) / 0.89
    return out


def main():
    ev, total = events()
    write_midi(ev)
    bad = check_melodies()
    if bad:
        raise SystemExit(f"節の音が和音とぶつかる: {bad}")
    write_melody_midi()
    print("MIDI:", OUT_MID)
    folder = sys.argv[1] if len(sys.argv) > 1 else None
    if folder:
        import soundfile as sf
        out = render(ev, total, folder)
        os.makedirs(os.path.dirname(OUT_MP3), exist_ok=True)
        wav = OUT_MP3.replace(".mp3", ".wav")
        sf.write(wav, out, SR)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", wav, "-b:a", "160k", OUT_MP3], check=True)
        os.remove(wav)
        print("試し聞き:", OUT_MP3, f"{total:.1f} 秒")


if __name__ == "__main__":
    main()
