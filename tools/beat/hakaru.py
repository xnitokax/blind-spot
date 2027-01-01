# 曲・効果音・声を測る：tools/oto.sh hakaru <mp3 か wav …>（曲の輪を見るときは --loop 前奏の秒 輪の秒）
#   耳で聞けないので、数字で見る。目安は 音の作り方.md の「数字の目安」
#   LUFS … 聞こえの大きさ（短い音は RMS）／山 … いちばん大きい所（-1 dB を超えたら、割れのおそれ）／
#   スマホ … 250Hz より上に残る大きさ（元との差。-12 dB より小さいと、iPhone ではほとんど聞こえない）／高い … 4kHz より上（-25 dB より大きいと、耳に刺さりやすい）／
#   立ち上がり … 鳴りはじめから、山の半分まで（10ms より短いと「打つ音」。nitoka は苦手）／山の時刻 … 画面の動きと合わせる所／ざらつき … 山がつぶれて平らになった所の数
import subprocess, sys
import numpy as np, pyloudnorm
from scipy.signal import butter, sosfiltfilt
SR = 48000
def read(p): return np.frombuffer(subprocess.run(["ffmpeg", "-loglevel", "error", "-i", p, "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout, np.float32).reshape(-1, 2).astype(float)
db = lambda v: 20 * np.log10(max(v, 1e-7)); rms = lambda x: np.sqrt((x ** 2).mean())
def measure(p, loop=None):
    x = read(p); m = x.mean(1); n = len(m); hi = lambda f: sosfiltfilt(butter(4, f, "high", fs=SR, output="sos"), m)
    w = int(0.02 * SR); e = np.sqrt(np.convolve(m ** 2, np.ones(w) / w, "same")); loud = e > e.max() * 0.05; pk = int(e.argmax()); on = int(np.argmax(e > e.max() * 0.05)); half = on + int(np.argmax(e[on:] > e.max() * 0.5))
    L = pyloudnorm.Meter(SR).integrated_loudness(x) if n > 3 * SR else db(rms(m[loud]))
    flat = int(((np.abs(x[1:-1]) > 0.98) & (np.abs(x[1:-1] - x[:-2]) < 1e-4) & (np.abs(x[1:-1] - x[2:]) < 1e-4)).sum())
    out = [f"{n / SR:7.2f}秒", f"{L:6.1f} {'LUFS' if n > 3 * SR else 'RMS '}", f"山 {db(np.abs(x).max()):5.1f}", f"スマホ {db(rms(hi(250)[loud]) / (rms(m[loud]) + 1e-9)):5.1f}", f"高い {db(rms(hi(4000)[loud]) / (rms(m[loud]) + 1e-9)):5.1f}", f"立ち上がり {1000 * (half - on) / SR:4.0f}ms", f"山の時刻 {pk / SR:.2f}", f"ざらつき {flat}"]
    if loop:  # 輪のつなぎ目：終わりから頭へ飛んだ所の高い音を、つなぎ目のない所（前奏から輪に入る所）とくらべる。大きく増えていたら「プチッ」
        a, b, k = int(loop[0] * SR), int((loop[0] + loop[1]) * SR), int(0.5 * SR); w = int(0.002 * SR)
        def puchi(j): z = sosfiltfilt(butter(4, 5000, "high", fs=SR, output="sos"), j); return db(np.sqrt(np.convolve(z ** 2, np.ones(w) / w, "same"))[k - 3 * w: k + 3 * w].max())
        if b > n: out.append("つなぎ目 曲が輪より短い")
        else: u, v = puchi(np.concatenate([m[b - k: b], m[a: a + k]])), puchi(m[a - k: a + k]); out.append(f"つなぎ目 {u:.0f} dB（ふつうは {v:.0f}。ゲームでは bgm.js の seam がなめらかにつなぐ）")
    return "  ".join(out)
if __name__ == "__main__":
    A = sys.argv[1:]; loop = None
    if "--loop" in A: i = A.index("--loop"); loop = (float(A[i + 1]), float(A[i + 2])); A = A[:i] + A[i + 3:]
    for p in A: print(f"{p.split('/')[-1]:28s}", measure(p, loop), flush=True)
