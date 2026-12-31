# =========================================================
#  三部の曲（長い版）の入りを作る。仕上げ（finish.mjs）の前に、ステムを切り貼りする
#    2026/12/31 nitoka「BGMの入りの部分を作った方がいいかな。最初の8小説リードなしだったり？だんだん大きくしたり？これは例で、任せるけど。」
#  前は、前奏4小節（ローズと小さなハイハット）のすぐあとに、太鼓・ベース・ラッパが全部いっぺんに入っていた。
#  前奏を8小節（約19秒）にして、和音が一回りする2小節ごとに、一つずつ増やす（中身は Claude の案）
#    1〜2　遠くのローズだけ（こもっている。仕上げでだんだん晴れる）
#    3〜4　ベースと、小さなハイハット
#    5〜6　太鼓が、そっと入る
#    7〜8　太鼓がしっかり。最後の1拍は、ローズとベースが休んで、太鼓だけでラッパを呼ぶ
#    9〜　 ラッパ（いままでの曲の頭。ここから先は、まったく同じ）
#  使い方：python3 tools/beat/long_intro.py <ステムのフォルダ（long_ending.py の出力）> <出力>
#    → node finish.mjs <出力> <書き出し先> --loop 64 --straight --intro 8 --name skylady-long --bass -3 [--bed <伴奏だけのほうの出力>]
# =========================================================
import glob, os, sys
import numpy as np, soundfile as sf

SPB = 60 / 99 / 4   # 16分1こまの秒
BAR = 16            # こま
EDGE = .15          # つなぐ所は、小節の頭の少し前（次の音の出だしを切らない）


def main():
    src, dst = sys.argv[1:3]
    os.makedirs(dst, exist_ok=True)
    for f in glob.glob(os.path.join(src, "*.wav")):
        name = os.path.basename(f).split(" - ")[1][:-4]
        x, sr = sf.read(f, always_2d=True)
        n = len(x) + round(4 * BAR * SPB * sr)
        out = np.zeros((n, x.shape[1]))
        k = np.arange(n) / sr / SPB  # 新しい曲のこま
        ramp = lambda a, b: np.clip((k - a) / (b - a), 0, 1)

        def put(a, b, frm, g=1.0):
            """元の曲の frm 小節目からを、新しい曲の a〜b 小節目に置く。両はじは 12ms でつなぐ"""
            d = round((a - frm) * BAR * SPB * sr)
            y = np.zeros_like(out)
            s, e = max(0, d), min(n, d + len(x))
            y[s:e] = x[s - d:e - d]
            w = .012 / SPB
            on = ramp(a * BAR - EDGE - w, a * BAR - EDGE) if a else 1.0
            off = 1 - ramp(b * BAR - EDGE - w, b * BAR - EDGE) if b else 1.0
            out[:] += y * (on * off * g)[:, None] if not np.isscalar(on * off * g) else y * (on * off * g)

        db = lambda pts: 10 ** (np.interp(k / BAR, *zip(*pts)) / 20)
        rest = 1 - .97 * ramp(8 * BAR - 4 - .3, 8 * BAR - 4 + .25)  # 最後の1拍を休む
        if name.startswith("Rhodes"):
            g = db([(0, -3.5), (6, 0)]) * rest
            put(0, 4, 4, g); put(4, 8, 0, g)
        elif name == "Bass":
            g = db([(2, -7), (6, 0)]) * rest
            put(2, 4, 6, g); put(4, 8, 8, g)
        elif name == "Drums":
            put(2, 4, 2, db([(2, -3), (4, 2)]))
            put(4, 8, 8, db([(4, -10), (6, -5), (8, 0)]))
        put(8, None, 4)  # ここから先は、いままでと同じ
        sf.write(os.path.join(dst, os.path.basename(f)), out, sr, subtype="PCM_16")


main()
