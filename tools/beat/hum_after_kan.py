# =========================================================
#  nitoka の歌から読んだ節を、完成版の曲に差しかえて聞きくらべる（完成版は変えない）
#    2026/12/25 nitoka（歌の録音を添付して）「かんかんかんの後とか参考にしてほしい」
#    歌の録音はリポジトリに入れない。読みとった音符だけを、ここに書く
#    使い方：python3 tools/beat/hum_after_kan.py <ステムのフォルダ> <書き出し先>
#      → 書き出し先/{now,vib,rhodes}/ にステム一式。それぞれを finish.mjs --loop 66 --straight で仕上げる
# =========================================================
import os
import sys

import numpy as np
import soundfile as sf

STEMS, DEST = sys.argv[1], sys.argv[2]
sys.argv = sys.argv[:1]
import sfx_design as D  # noqa: E402
import skylady_long as L  # noqa: E402

SR = 44100
# 歌ったまま（2小節＝32こま。歌は1オクターブ下）。くり返しの後半は、最後のファ♯をファへ下ろす（C♯13 の和音に合わせる）
SUNG = [(0, 63, .9), (1, 63, .9), (2, 65, .9), (3, 66, .9), (4, 68, 1.6), (6, 66, 2.4),
        (14, 63, 1.8), (16, 70, 1.8), (18, 66, .9), (19, 68, 2.8), (22, 66, 3)]
SUNG_1 = SUNG[:-1] + [(22, 66, 1.8), (24, 65, 2.5)]
# こたえ：同じリズムで、下りてくる形（続けて4回くり返さない。nitoka「続けて繰り返すんでしょ？」）
REPLY_1 = [(0, 70, .9), (1, 70, .9), (2, 68, .9), (3, 66, .9), (4, 68, 1.6), (6, 65, 2.4),
           (14, 63, 1.8), (16, 70, 1.8), (18, 66, .9), (19, 65, 2.8), (22, 63, 3)]
REPLY_2 = [(0, 63, .9), (1, 63, .9), (2, 66, .9), (3, 68, .9), (4, 70, 1.6), (6, 66, 2.4),
           (14, 63, 1.8), (16, 69, 1.8), (18, 66, .9), (19, 69, 2.8), (22, 72, 3)]
B1 = [SUNG_1, REPLY_1, SUNG, REPLY_2]
B1_K = 21 * 16  # 22小節目の頭（21小節目が「かん、かん、かん」）


def stem(n):
    x, sr = sf.read(os.path.join(STEMS, f"skylady-long - {n}.wav"), dtype="float32", always_2d=True)
    assert sr == SR
    return x


def rms_active(x):
    e = np.sqrt((x[: len(x) // 2205 * 2205].reshape(-1, 2205, 2) ** 2).mean((1, 2)))
    return float(np.sqrt((e[e > e.max() * .1] ** 2).mean()))


def play(inst, n):
    out = np.zeros((n, 2), np.float32)
    regs = L.F.load_rhodes(D.RHODES_DIR) if inst == "rhodes" else None
    for u, ph in enumerate(B1):
        for k, m, ln in ph:
            v = 92 + (10 if k in (4, 16) else 0) - (8 if k in (1, 3, 18) else 0)
            d = ln * L.SPB
            if inst == "rhodes":
                y = L.F.rhodes_note(regs, m, v, d)
            else:
                y = D.vib(m - 12)  # VCSL のビブラフォンは、ファイル名より1オクターブ高く鳴る（測って確かめた）
                y = y if y.ndim == 2 else np.stack([y, y], 1)
                y = y[: int((d + .28) * SR)].copy()
                r = min(len(y), int(.28 * SR))
                y[-r:] *= (np.cos(np.linspace(0, np.pi, r)) * .5 + .5)[:, None]
                y *= (v / 100) ** 1.5
            i = int((L.at(B1_K + u * 32 + k) + (.002 if inst == "rhodes" else -.005)) * SR)
            out[i:i + len(y)] += y[: n - i]
    return out


def replace(x, a, b, y):
    """a〜b 秒を y に差しかえる（つなぎ目は 8ms でなめらかに）"""
    w = np.ones(len(x), np.float32)
    i, j, f = int(a * SR), int(b * SR), int(.008 * SR)
    w[i:j] = 0
    w[i - f:i] = np.linspace(1, 0, f)
    w[j - f:j] = np.linspace(0, 1, f)
    return x * w[:, None] + y


def hook_end(lead):
    """キラーフレーズの終わりの3音を、歌の「ド・ド♯・ド」にする（完成版のトランペットの音を切り貼り）"""
    ev, _ = L.build()
    ld = sorted((t, d, m) for t, d, i, m, v in ev if i == "lead")
    find = lambda k: min(ld, key=lambda e: abs(e[0] - L.at(k)))
    out = lead.copy()
    h0, h1 = 4 * 16, 8 * 16  # A1 の1回目・2回目
    c5, cs5, c5l = find(h1 + 24), find(h0 + 12), find(h1 + 27)
    assert (c5[2], cs5[2], c5l[2]) == (72, 73, 72), (c5, cs5, c5l)
    for h in (h0, h1):
        y = np.zeros_like(lead)
        for (t, d, m), k, ln in ((c5, 24, .8), (cs5, 26, .85), (c5l, 27, 1.7)):
            a, n = int((t - .004) * SR), int((ln * L.SPB + .06) * SR)
            s = lead[a:a + n].copy()
            f, g = int(.003 * SR), int(.04 * SR)
            s[:f] *= np.linspace(0, 1, f)[:, None]
            s[-g:] *= np.linspace(1, 0, g)[:, None]
            i = int((L.at(h + k) + .001) * SR)
            y[i:i + n] += s
        out = replace(out, L.at(h + 24) - .012, L.at(h + 32) - .012, y)
    return out


def main():
    names = ["Rhodes", "Rhodes2", "Bass", "Drums", "Kan", "Lead", "Vib", "Lick"]
    S = {n: stem(n) for n in names}
    a, b = L.at(B1_K) - .02, L.at(B1_K + 128) - .012
    seg = S["Vib"][int(a * SR):int(b * SR)]
    vib0 = replace(S["Vib"], a, b, 0)
    lead2 = hook_end(S["Lead"])
    vb = play("vib", len(S["Vib"]))
    vb *= rms_active(seg) / rms_active(vb)
    rh = play("rhodes", len(S["Lick"]))
    rh *= rms_active(S["Lick"]) / rms_active(rh) * 1.15
    sets = {"now": S, "vib": {**S, "Vib": vib0 + vb, "Lead": lead2}, "rhodes": {**S, "Vib": vib0, "Lick": S["Lick"] + rh}}
    for k, s in sets.items():
        d = os.path.join(DEST, k)
        os.makedirs(d, exist_ok=True)
        for n, x in s.items():
            sf.write(os.path.join(d, f"skylady-long - {n}.wav"), x, SR, subtype="PCM_16")
    print("書き出し:", DEST)


if __name__ == "__main__":
    main()
