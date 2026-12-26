# =========================================================
#  三部の曲（長い版）の終わり方を作る。仕上げ（finish.mjs）の前に、ステムを切り貼りする
#    2026/12/26 nitoka「最後の終わり方、キラーフレーズのラッパだけ残して終わりにしよう。最後、しりすぼみな感じだから、よくないかもね。
#                     最後の一小節をラッパ独唱気味に変えるのと、ループで違和感ないようにしてね。」
#                    「最後のとぎれとぎれのリードが好きじゃなかったって感じだから、最後のあれも消してね」
#  - 最後の2小節（トランペットのとぎれとぎれのこたえ ANS3）は、丸ごと外す。曲はキラーフレーズで終わる（輪は 66 → 64 小節）
#  - キラーフレーズの後半（＝最後の1小節）は、頭で全員が一発鳴らして止まり、あとはトランペットだけ。少し前に出す
#  - そのあと、輪の頭（A1）で全員がもどる
#  使い方：python3 tools/beat/long_ending.py <ステムのフォルダ（hum_after_kan.py の final）> <出力>
#    → node finish.mjs <出力> <書き出し先> --loop 64 --straight --name skylady-long --bass -3
# =========================================================
import glob, os, sys
import numpy as np, soundfile as sf

SPB = 60 / 99 / 4   # 16分1こまの秒
END = 68            # 曲の終わり（前奏4＋輪64小節）
SOLO = END - 1      # 独唱の小節（0 から数える）
# 頭の一発のあと、どのこまからどのこままでで消すか（ローズの次の刻みは 3 こま目、ハイハットは 1 こま目）
STOP = {"Rhodes": (1.6, 2.8), "Rhodes2": (1.6, 2.8), "Bass": (1.8, 3.0), "Drums": (.45, .9)}
LEAD_UP = 5.5       # 独唱の小節で、トランペットを上げる量（dB）

HALL = 0.30         # 独唱の小節だけの、長い響きの量（余韻が輪の頭までかかって、プツッと切れない）


def hall(x, sr, rt=2.4):
    """広い部屋の響き（丸い音の減っていく雑音を畳みこむ）"""
    from scipy.signal import butter, fftconvolve, sosfilt
    n, rng = int(rt * sr), np.random.default_rng(7)
    t = np.arange(n) / sr
    ir = rng.standard_normal((n, 2)) * (10 ** (-3 * t / rt) * np.clip(t / .03, 0, 1))[:, None]
    ir = sosfilt(butter(2, [280, 3600], "bandpass", fs=sr, output="sos"), ir, axis=0)
    ir /= np.sqrt((ir ** 2).sum(0))
    m = x.mean(1)
    return np.stack([fftconvolve(m, ir[:, c])[:len(x)] for c in (0, 1)], 1)


def main():
    src, dst = sys.argv[1:3]
    os.makedirs(dst, exist_ok=True)
    for f in glob.glob(os.path.join(src, "*.wav")):
        name = os.path.basename(f).split(" - ")[1][:-4]
        x, sr = sf.read(f, always_2d=True)
        k = np.arange(len(x)) / sr / SPB  # こま
        s, e = SOLO * 16, END * 16
        ramp = lambda a, b: np.clip((k - a) / (b - a), 0, 1)
        if name == "Lead":
            g = 10 ** (LEAD_UP / 20 * ramp(s - .5, s - .1))
        elif name in STOP:
            a, b = STOP[name]
            g = .5 + .5 * np.cos(np.pi * ramp(s + a, s + b))
        else:  # ビブラフォン・合いの手・かん：独唱の小節には入らない
            g = 1 - ramp(s - .35, s - .05)
        g = g * (k < e - .15)  # とぎれとぎれのこたえは、音の出だしから消す
        y = x * g[:, None]
        if name == "Lead":
            y = y + HALL * hall(y * (k >= s - .3)[:, None], sr)
        sf.write(os.path.join(dst, os.path.basename(f)), y, sr, subtype="PCM_16")


main()
