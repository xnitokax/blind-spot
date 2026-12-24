# =========================================================
#  ※ 前の作り方（1 回目）。今の候補は tools/beat/sfx_design.py で作る。これを動かすと docs/sfx と sfx-list.js が前の候補に戻る
#  三部の効果音：Studio One で書き出した1本（候補24個）を切り分けて、仕上げる
#    使い方：python3 -I tools/beat/sfx_finish.py <三部の効果音.wav>
#      → docs/sfx/<効果音>-<候補>.mp3 と docs/js/sfx-list.js（名前と長さの一覧）
#    並びは tools/beat/sfx.py と同じ（1 秒目から 4 秒おき）
#    仕上げ：
#      ・どれも、部屋の響きを少しだけ（曲と同じ空気に）。高いほうをやわらかく丸める
#      ・blind-1 は長い響き＋だんだんこもる（音が沈む）
#      ・blind-2 は響きごと逆回し（吸いこまれて止まる）
#      ・blind-3 はテープが止まるように、ゆっくり低くなる
#      ・大きさは「鳴っている間の平均」でそろえる（強い音が飛び出さないように頭の山だけ抑える）
#    mp3 は ffmpeg（libmp3lame）。効果音なので、頭の数 ms の遅れは気にしない
# =========================================================
import json
import os
import time
import subprocess
import sys

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sfx import SFX, SLOT, START  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "docs", "sfx")
LIST = os.path.join(ROOT, "docs", "js", "sfx-list.js")
SR = 44100
# 作り直したとき、ブラウザやページのキャッシュで前の音が鳴らないように、読みこむ名前に日時をつける
VER = time.strftime("%Y%m%d%H%M")
rng = np.random.default_rng(7)

# 効果音ごとの、そろえる大きさ（鳴っている間の RMS、dBFS）。崩す・予測の外は大きめ、外れ・増えたは控えめ
#   2026/12/24 nitoka「なんか全体的にちっちゃくない？」で、全部 6 dB 上げた
TARGET = {"press": -15, "show": -18, "add": -18, "break": -13, "blind": -14, "miss": -19, "human": -17, "extract": -18}
# 効果音ごとの、部屋の響きの量
WET = {"press": 0.10, "show": 0.18, "add": 0.18, "break": 0.14, "blind": 0.22, "miss": 0.10, "human": 0.22, "extract": 0.2}


def lp(x, hz, order=2):
    return sosfilt(butter(order, hz, "low", fs=SR, output="sos"), x, axis=0)


def hp(x, hz, order=2):
    return sosfilt(butter(order, hz, "high", fs=SR, output="sos"), x, axis=0)


def ir(sec, damp_hz=5000, pre=0.012):
    """部屋の響き：左右で少し違う、減っていくノイズ（高いほうほど早く消える）"""
    n = int(sec * SR)
    t = np.arange(n) / SR
    out = []
    for _ in range(2):
        z = rng.standard_normal(n) * np.exp(-6.9 * t / sec)
        z = lp(z, damp_hz) * 0.6 + lp(z, damp_hz * 0.35) * 0.4
        z = np.concatenate([np.zeros(int(pre * SR)), z])
        out.append(z / np.sqrt(np.sum(z ** 2)))
    return np.stack(out, 1)


def reverb(x, sec, wet, damp_hz=5000):
    h = ir(sec, damp_hz)
    tail = int(sec * SR) + int(0.02 * SR)
    y = np.concatenate([x, np.zeros((tail, 2))])
    w = np.stack([fftconvolve(y[:, c], h[:, c])[: len(y)] for c in range(2)], 1)
    w = hp(w, 180)
    return y * (1 - wet * 0.5) + w * wet


def falling_lp(x, f0, f1, sec):
    """だんだんこもる：短い区切りごとに低域通過の位置を下げて、重ねてつなぐ"""
    hop, win = 512, 2048
    n = len(x)
    y = np.zeros_like(x)
    wsum = np.zeros(n)
    w = np.hanning(win)
    for s in range(0, n, hop):
        seg = x[s : s + win]
        if len(seg) < 8:
            break
        t = s / SR
        f = f0 * (f1 / f0) ** min(1.0, t / sec)
        pad = np.zeros((win, 2))
        pad[: len(seg)] = seg
        F = np.fft.rfft(pad * w[:, None], axis=0)
        fr = np.fft.rfftfreq(win, 1 / SR)
        F *= (1 / np.sqrt(1 + (fr / f) ** 4))[:, None]
        z = np.fft.irfft(F, n=win, axis=0)
        e = min(win, n - s)
        y[s : s + e] += z[:e]
        wsum[s : s + e] += w[:e]
    return y / np.maximum(wsum, 1e-3)[:, None] * 1.0


def tape_stop(x, sec, end_rate=0.42):
    """テープが止まるように、読み出す速さを 1 → end_rate へ（音の高さもいっしょに下がる）"""
    n = len(x)
    out_len = int(n / ((1 + end_rate) / 2)) + SR
    rate = np.ones(out_len)
    k = int(sec * SR)
    ramp = np.linspace(0, 1, k)
    rate[: min(k, out_len)] = 1 + (end_rate - 1) * (ramp[: min(k, out_len)] ** 1.3)
    rate[k:] = end_rate
    pos = np.cumsum(rate)
    pos = pos[pos < n - 1]
    return np.stack([np.interp(pos, np.arange(n), x[:, c]) for c in range(2)], 1)


def fade(x, a_ms, r_ms):
    x = x.copy()
    a, r = int(a_ms * SR / 1000), int(r_ms * SR / 1000)
    if a:
        x[:a] *= np.linspace(0, 1, a)[:, None] ** 2
    if r:
        x[-r:] *= np.cos(np.linspace(0, np.pi / 2, r))[:, None] ** 2
    return x


def trim_tail(x, db=-62, floor_db=-120):
    """響きが消えたところで切る（いちばん大きい所から db 下がったところ。floor_db より下は、書き出しの底のざわざわなので見ない）"""
    env = np.max(np.abs(x), 1)
    pk = env.max()
    th = max(pk * 10 ** (db / 20), 10 ** (floor_db / 20))
    k = 512
    blocks = [env[i : i + k].max() for i in range(0, len(env), k)]
    last = 0
    for i, b in enumerate(blocks):
        if b > th:
            last = i
    return x[: min(len(x), (last + 2) * k)]


def active_rms(x):
    env = np.sqrt(np.mean(x ** 2, 1))
    k = 1024
    r = np.array([np.sqrt(np.mean(env[i : i + k] ** 2)) for i in range(0, len(env), k)])
    pk = r.max()
    act = r[r > pk * 0.1]
    return float(np.sqrt(np.mean(act ** 2)))


def soft_peak(x, limit=0.85):
    """頭の山だけ抑える（tanh でやわらかく）"""
    return limit * np.tanh(x / limit)


def main():
    src = sys.argv[1]
    sr, a = wavfile.read(src)
    assert sr == SR, sr
    a = a.astype(np.float64) / 32768.0
    os.makedirs(OUT, exist_ok=True)
    meta = {}
    for i, (key, cand, name, notes) in enumerate(SFX):
        t0 = START + SLOT * i
        # MIDI どおり、枠の頭から鳴っている（測ると 0〜5 ms 後）。前の候補の響きが残っていることがあるので、鳴りはじめは探さない
        s0, s1 = int((t0 - 0.001) * SR), int((t0 + SLOT - 0.05) * SR)
        x = a[s0:s1].copy()
        x = trim_tail(x, -55, -56)  # 書き出しの底（-64 dB くらいのざわざわ）は見ない
        x = fade(x, 0, 350)  # 枠の終わりでまだ鳴っている音（シンバルなど）も、やわらかく閉じてから響きを足す
        x = lp(x, 9000, 1)  # 高いほうを少し丸める
        tag = f"{key}-{cand}"
        if tag == "blind-1":
            x = reverb(x, 3.2, 0.55, 3500)
            x = falling_lp(x, 6000, 260, 2.2)
            x = trim_tail(x, -55)
        elif tag == "blind-2":
            x = reverb(x, 2.4, 0.6, 4000)
            x = trim_tail(x, -50)
            x = x[::-1].copy()
            x = fade(x, 300, 0)
            # 逆回しの終わり（もとの頭）は、とがらないように 60 ms で閉じて、少しだけ響きを残す
            x = fade(x, 0, 60)
            x = reverb(x, 1.2, 0.25, 2500)
        elif tag == "blind-3":
            x = tape_stop(x, 1.6)
            x = reverb(x, 2.2, 0.35, 3000)
        else:
            x = reverb(x, 1.4 if key in ("press", "miss") else 2.0, WET[key])
        x = trim_tail(x, -58)
        x = fade(x, 2, 120)
        g = 10 ** (TARGET[key] / 20) / max(active_rms(x), 1e-9)
        x = soft_peak(x * g, 0.85)
        x = fade(x, 0, 40)
        wav = os.path.join(OUT, f"_{tag}.wav")
        wavfile.write(wav, SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
        mp3 = os.path.join(OUT, f"{tag}.mp3")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-c:a", "libmp3lame", "-b:a", "128k", mp3], check=True)
        os.remove(wav)
        dur = len(x) / SR
        meta.setdefault(key, []).append({"n": cand, "name": name, "file": f"sfx/{tag}.mp3?v={VER}", "sec": round(dur, 2)})
        print(f"{tag:10s} {dur:5.2f}s  peak {20*np.log10(np.max(np.abs(x))):6.1f} dB  rms {20*np.log10(active_rms(x)):6.1f} dB  {name}")
    with open(LIST, "w", encoding="utf-8") as f:
        f.write("// 三部の効果音の候補（tools/beat/sfx_finish.py が書き出す。手で直さない）\n")
        f.write("window.SFX_LIST = " + json.dumps(meta, ensure_ascii=False, indent=1) + ";\n")
    print(LIST)


if __name__ == "__main__":
    main()
