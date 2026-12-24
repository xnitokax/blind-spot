# =========================================================
#  三部の効果音：候補を MIDI に並べる（Studio One で鳴らして、1つの音にまとめて書き出す）
#    2026/12/24 nitoka「効果音を作る」（曲と同じ楽器で作る案に）
#    好み：柔らかく・ふんわり・低め。高い音・ピコピコ・コミカル・鋭いアタックは苦手
#    曲（Sky Lady の流れ）と同じ A♯マイナー・同じ楽器（ローズ・ビブラフォン・Steel Pans・ベース・ジャズの太鼓）
#  並べ方：テンポ 60（1拍＝1秒）。1つの候補に 4 秒。最初の候補は 1 秒目から
#  使い方：python3 -I tools/beat/sfx.py → 素材/効果音/sfx.mid
#    → Studio One で開き、Drums に TM Jazz Kit 1 をのせて、メインだけを書き出す（ソングスタート/エンド）
#    → tools/beat/sfx_finish.py で切り分けて docs/sfx/ へ
# =========================================================
import os
import mido

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "素材", "効果音")
SLOT, START = 4.0, 1.0

# トラック：(名前, チャンネル, GM の音色)
TRACKS = {
    "rhodes": ("Rhodes (E.Piano)", 0, 4),
    "vib": ("Vib (Vibraphone)", 1, 11),
    "pans": ("Pans (Steel Pans)", 2, 113),
    "bass": ("Bass", 3, 33),
    "pad": ("Pad (Warm)", 4, 89),
    "drums": ("Drums (GM)", 9, None),
}


def roll(trk, notes, t0, gap, dur, v0, v1=None):
    """下から順に少しずつずらして鳴らす"""
    v1 = v0 if v1 is None else v1
    n = len(notes)
    return [(t0 + i * gap, trk, m, round(v0 + (v1 - v0) * i / max(1, n - 1)), dur) for i, m in enumerate(notes)]


def swell(t0, length, v0, v1, step=1 / 16):
    """ライドを細かく叩いて、だんだん大きく（シンバルのふくらみ）"""
    k, out = 0, []
    while k * step < length:
        x = k * step / length
        out.append((t0 + k * step, "drums", 51, round(v0 + (v1 - v0) * x * x), 0.1))
        k += 1
    return out


# (効果音, 候補, 名前, [(秒, トラック, 音, 強さ, 長さ)])
SFX = [
    # 潜る（探る）：低く、短く、とん
    ("press", "1", "ローズの低い一音", [(0, "rhodes", 46, 92, .35)]),
    ("press", "2", "ベースのはじき＋キック", [(0, "bass", 34, 104, .25), (0, "drums", 36, 62, .2)]),
    ("press", "3", "ローズの低い重ね", [(0, "rhodes", 46, 86, .3), (0.012, "rhodes", 53, 74, .3)]),
    # 重ねる（差しこむ）：やわらかく入っていく
    ("show", "1", "ローズを下から鳴らす", roll("rhodes", [51, 58, 61, 66], 0, .045, .9, 70, 86)),
    ("show", "2", "ビブラフォンを下から", roll("vib", [58, 61, 65, 70], 0, .05, 1.0, 66, 80)),
    ("show", "3", "シンバルのふくらみ", swell(0, .8, 18, 70)),
    # 記録が増えた：やわらかい二音
    ("add", "1", "ビブラフォン2音", [(0, "vib", 65, 82, .6), (.09, "vib", 70, 76, .7)]),
    ("add", "2", "Steel Pans 2音（かんの仲間）", [(0, "pans", 70, 92, .5), (.1, "pans", 73, 84, .6)]),
    ("add", "3", "ローズの重ね2つ", [(0, "rhodes", 61, 80, .45), (0, "rhodes", 65, 72, .45), (.1, "rhodes", 66, 82, .6), (.1, "rhodes", 70, 74, .6)]),
    # 崩れた：低い、どん
    ("break", "1", "低い和音＋キック＋ベース", [(0, "drums", 36, 112, .3), (0, "bass", 34, 112, .9)] + roll("rhodes", [46, 53, 58, 61], 0, .008, 1.3, 104, 96)),
    ("break", "2", "バンドの決め（2つ）",
     [(0, "drums", 36, 96, .2), (0, "bass", 35, 98, .25)] + roll("rhodes", [47, 54, 58, 63], 0, .006, .25, 96, 90)
     + [(.36, "drums", 36, 116, .3), (.36, "drums", 38, 92, .3), (.36, "bass", 34, 114, .9)] + roll("rhodes", [46, 53, 58, 61], .36, .006, 1.2, 106, 98)),
    ("break", "3", "低いベースとライド", [(0, "drums", 36, 110, .3), (0, "bass", 34, 116, 1.2), (0, "rhodes", 46, 104, 1.4), (0, "drums", 51, 76, 1.5)]),
    # 予測の外（BLIND//SPOT）：音が吸いこまれて、止まる（仕上げで響き・逆回し・下げを足す）
    ("blind", "1", "かん一つ（響きが沈む）", [(0, "pans", 70, 122, 2.0)]),
    ("blind", "2", "ローズの和音を逆回し（吸いこまれる）", roll("rhodes", [58, 61, 65, 70], 0, .01, 2.6, 96, 88)),
    ("blind", "3", "ビブラフォン＋かん（ゆっくり沈む）", [(0, "vib", 58, 100, 2.5), (0, "pans", 70, 104, 2.5)]),
    # 外れ：低いうなり（しつこくしない）
    ("miss", "1", "ローズのぶつかる2音", [(0, "rhodes", 46, 74, .42), (0, "rhodes", 47, 66, .42)]),
    ("miss", "2", "ベースが半音下がる", [(0, "bass", 37, 88, .16), (.16, "bass", 36, 80, .32)]),
    ("miss", "3", "低いローズ＋小さなキック", [(0, "rhodes", 52, 66, .36), (0, "rhodes", 53, 60, .36), (0, "drums", 36, 44, .2)]),
    # 人の形に近づいた：ゆっくり上がる和音
    ("human", "1", "ローズがゆっくり上がる", roll("rhodes", [46, 53, 61, 65, 70], 0, .18, 2.0, 62, 82)),
    ("human", "2", "パッドがふくらむ", [(0, "pad", m, 84, 2.6) for m in [46, 58, 61, 65]]),
    ("human", "3", "ビブラフォン＋低いパッド", roll("vib", [58, 61, 65, 68, 70], 0, .15, 1.5, 64, 80) + [(0, "pad", 46, 74, 2.2), (0, "pad", 53, 70, 2.2)]),
    # 写しを取り出す：さらさら上がる
    ("extract", "1", "シンバルのふくらみ（長め）", swell(0, 1.4, 14, 82)),
    ("extract", "2", "ローズが速く駆け上がる", roll("rhodes", [46, 53, 58, 61, 65, 70, 73], 0, .07, .9, 58, 86)),
    ("extract", "3", "パッド＋ビブラフォン", [(0, "pad", m, 72, 1.8) for m in [53, 58, 61, 65]] + roll("vib", [61, 65, 70, 73], .2, .2, .9, 66, 80)),
]


def main():
    os.makedirs(OUT, exist_ok=True)
    ppq, bpm = 480, 60
    tick = lambda s: int(round(s * ppq))  # テンポ 60 なので 1 秒＝1 拍
    f = mido.MidiFile(type=1, ticks_per_beat=ppq)
    h = mido.MidiTrack()
    h.append(mido.MetaMessage("track_name", name="BLIND SPOT sfx", time=0))
    h.append(mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(bpm), time=0))
    h.append(mido.MetaMessage("time_signature", numerator=4, denominator=4, time=0))
    h.append(mido.MetaMessage("marker", text="end", time=tick(START + SLOT * len(SFX) + 1)))
    f.tracks.append(h)
    ev = []
    for i, (_, _, _, notes) in enumerate(SFX):
        t0 = START + SLOT * i
        for t, trk, m, v, d in notes:
            ev.append((t0 + t, trk, m, max(1, min(127, v)), d))
    for key, (name, ch, prog) in TRACKS.items():
        tr = mido.MidiTrack()
        tr.append(mido.MetaMessage("track_name", name=name, time=0))
        if prog is not None:
            tr.append(mido.Message("program_change", channel=ch, program=prog, time=0))
        msgs = []
        for t, trk, m, v, d in ev:
            if trk != key:
                continue
            msgs.append((tick(t), 1, mido.Message("note_on", channel=ch, note=m, velocity=v)))
            msgs.append((tick(t + d), 0, mido.Message("note_off", channel=ch, note=m, velocity=0)))
        msgs.sort(key=lambda x: (x[0], x[1]))
        last = 0
        for a, _, msg in msgs:
            msg.time = a - last
            last = a
            tr.append(msg)
        f.tracks.append(tr)
    p = os.path.join(OUT, "sfx.mid")
    f.save(p)
    print(p, f"{len(SFX)} 候補・{START + SLOT * len(SFX):.0f} 秒")
    for i, (k, c, nm, _) in enumerate(SFX):
        print(f"  {START + SLOT * i:5.1f}s  {k}-{c}  {nm}")


if __name__ == "__main__":
    main()
