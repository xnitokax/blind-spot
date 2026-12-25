# =========================================================
#  nitoka の歌から読んだ節を、完成版の曲に差しかえて聞きくらべる（完成版は変えない）
#    2026/12/25 nitoka（歌の録音を添付して）「かんかんかんの後とか参考にしてほしい」
#    歌の録音はリポジトリに入れない。読みとった音符だけを、ここに書く
#    使い方：python3 tools/beat/hum_after_kan.py <ステムのフォルダ> <書き出し先>
#      → 書き出し先/{now,vib,rhodes}/ に聞きくらべ用、書き出し先/final/ に選ばれた形のステム一式
#        それぞれを finish.mjs --loop 66 --straight で仕上げる（final は --layers でも）
#    選んだ：2026/12/25 nitoka「C　Eで！」＝ かんの後は歌った節をローズで・キラーフレーズの終わりは「ド・ド♯・ド」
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
B3_K = 54 * 16  # 2つ目の「かん、かん、かん」の後
# 2つ目は、長い音にだけ3度下を重ねて少し厚くする（ローズの2音の重ねは、かけ合いと同じ形）
B3 = [ph + [n for n in L.harm([x for x in ph if x[2] >= 1.6], L.B_PCS(u))] for u, ph in enumerate(B1)]


def stem(n):
    x, sr = sf.read(os.path.join(STEMS, f"skylady-long - {n}.wav"), dtype="float32", always_2d=True)
    assert sr == SR
    return x


def rms_active(x):
    e = np.sqrt((x[: len(x) // 2205 * 2205].reshape(-1, 2205, 2) ** 2).mean((1, 2)))
    return float(np.sqrt((e[e > e.max() * .1] ** 2).mean()))


def play(inst, n, parts=((B1_K, B1),)):
    out = np.zeros((n, 2), np.float32)
    regs = L.F.load_rhodes(D.RHODES_DIR) if inst == "rhodes" else None
    for base, u, ph in ((b, u, ph) for b, units in parts for u, ph in enumerate(units)):
        for k, m, ln in ph:
            v = 92 + (10 if k in (4, 16) else 0) - (8 if k in (1, 3, 18) else 0)
            low = any(k2 == k and m2 > m for k2, m2, _ in ph)  # 重ねの下の音は弱く
            v -= 24 if low else 0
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
            i = int((L.at(base + u * 32 + k) + (.002 if inst == "rhodes" else -.005)) * SR)
            out[i:i + len(y)] += y[: n - i] * (.55 if low else 1)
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


# 選ばれた形：キラーフレーズの全部の場所（曲の頭からの小節）
HOOKS = [4, 8, 37, 41, 49, 62, 66]
HOOKS_VIB = [49, 62, 66]  # ビブラフォンが3度下でハモる所


def heard(x, t):
    """t 秒の音の、実際に鳴っている高さ（前の音の余韻が勝っている所を、切り貼りに使わないため）"""
    y = x[int((t + .01) * SR):int((t + .12) * SR)].mean(1)
    q = np.abs(np.fft.rfft(y * np.hanning(len(y)), 1 << 16))
    f = np.fft.rfftfreq(1 << 16, 1 / SR)
    b = (f > 200) & (f < 700)
    return 69 + 12 * np.log2(f[b][q[b].argmax()] / 440)


def hook_all(x, ev, inst, bars, pitches, src_bars):
    """終わりの3音を、同じ楽器の近くの音の切り貼りで差しかえる"""
    evs = sorted((t, d, m) for t, d, i, m, v in ev if i == inst)
    pool = [e for e in evs if any(L.at(b * 16) - .03 <= e[0] < L.at(b * 16 + 32) - .03 for b in src_bars)]
    out = x.copy()
    for b in bars:
        h, y = b * 16, np.zeros_like(x)
        for k, m, ln in zip((24, 26, 27), pitches, (.8, .85, 1.7)):
            # 高さが同じで、長さが足りる音のうち、いちばん近い所のもの（足りなければ、いちばん長い音）
            c = [e for e in pool if e[2] == m and abs(heard(x, e[0]) - m) < .4]
            ok = [e for e in c if e[1] >= ln * L.SPB * .75] or [max(c, key=lambda e: e[1])]
            # 小さく鳴っている音は使わない（いちばん大きい音の 3dB 下まで）
            lv = [float(np.sqrt((x[int((e[0] + .01) * SR):int((e[0] + .1) * SR)] ** 2).mean())) for e in ok]
            ok = [e for e, v in zip(ok, lv) if v >= max(lv) * .7]
            t, d, _ = min(ok, key=lambda e: abs(e[0] - L.at(h + k)))
            a, n = int((t - .004) * SR), int((min(ln * L.SPB, d) + .06) * SR)
            q = x[a:a + n].copy()
            f, g = int(.003 * SR), int(.045 * SR)
            q[:f] *= np.linspace(0, 1, f)[:, None]
            q[-g:] *= np.linspace(1, 0, g)[:, None]
            i = int((L.at(h + k) + .001) * SR)
            y[i:i + n] += q
        out = replace(out, L.at(h + 24) - .012, L.at(h + 32) - .012, y)
    return out


def final(S):
    ev, _ = L.build()
    lead = hook_all(S["Lead"], ev, "lead", HOOKS, (72, 73, 72), HOOKS)
    vib = hook_all(S["Vib"], ev, "vib", HOOKS_VIB, (68, 70, 68), HOOKS_VIB)
    for k in (B1_K, B3_K):  # かんの後は、ローズだけが歌う
        a, b = L.at(k) - .02, L.at(k + 128) - .012
        vib = replace(vib, a, b, 0)
        lead = replace(lead, a, b, 0)
    one = play("rhodes", len(S["Lick"]))
    g = rms_active(S["Lick"]) / rms_active(one) * 1.15
    rh = play("rhodes", len(S["Lick"]), ((B1_K, B1), (B3_K, B3))) * g
    return {**S, "Lead": lead, "Vib": vib, "Lick": S["Lick"] + rh}


def write(k, s):
    d = os.path.join(DEST, k)
    os.makedirs(d, exist_ok=True)
    for n, x in s.items():
        sf.write(os.path.join(d, f"skylady-long - {n}.wav"), x, SR, subtype="PCM_16")


def main():
    names = ["Rhodes", "Rhodes2", "Rhodes2 Chords", "Rhodes2 Lick", "Bass", "Drums", "Kan", "Lead", "Vib", "Lick"]
    S = {n: stem(n) for n in names}
    if os.environ.get("ONLY") == "final":
        write("final", final(S))
        return
    a, b = L.at(B1_K) - .02, L.at(B1_K + 128) - .012
    seg = S["Vib"][int(a * SR):int(b * SR)]
    vib0 = replace(S["Vib"], a, b, 0)
    lead2 = hook_end(S["Lead"])
    vb = play("vib", len(S["Vib"]))
    vb *= rms_active(seg) / rms_active(vb)
    rh = play("rhodes", len(S["Lick"]))
    rh *= rms_active(S["Lick"]) / rms_active(rh) * 1.15
    write("now", S)
    write("vib", {**S, "Vib": vib0 + vb, "Lead": lead2})
    write("rhodes", {**S, "Vib": vib0, "Lick": S["Lick"] + rh})
    print("書き出し:", DEST)


if __name__ == "__main__":
    main()
