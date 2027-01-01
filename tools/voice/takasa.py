# 案内と望月の声の「まんなかの高さ」を全部測って、そこだけ高い・低い台詞を出す：tools/oto.sh python tools/voice/takasa.py 望（または 千）
#   2027/1/1 nitoka「急にここだけ声高くて怖い」→ 「いえ。真っ暗で、…」だけ、ほかより 5 半音も高かった。聞きとり（whisper）や高低（accent.py）では見つからない
#   ふだんは、上下 1.5 半音に入る。2 を超えて高い台詞は、nia_koe.py の soroe が下げる
import json, os, subprocess, sys; from concurrent.futures import ProcessPoolExecutor
import numpy as np, pyworld as pw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import accent
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../..")
def hakaru(a):
    k, text, ch = a
    try: x = accent.read(f"{R}/docs/voice/koe/{k}.mp3").astype(np.float64)
    except Exception: return None
    f, t = pw.dio(x, 24000, 60, 700, 2, 10.0); f = pw.stonemask(x, f, t, 24000); v = f[f > 0]
    return (k, text, ch, float(np.median(v)), float(np.percentile(v, 95))) if len(v) > 5 else None
if __name__ == "__main__":
    who = sys.argv[1] if len(sys.argv) > 1 else "望"
    J = [json.loads(l) for l in subprocess.run(["node", "tools/voice/koe.mjs", "--jobs", "--kana"], cwd=R, capture_output=True, text=True).stdout.splitlines() if l.startswith("{")]
    L = [(k["k"], j["text"], k["ch"]) for j in J if j["who"] == who for k in j["keys"]]
    with ProcessPoolExecutor(3) as ex: O = [o for o in ex.map(hakaru, L, chunksize=8) if o]
    M = np.median([o[3] for o in O]); s = lambda v: 12 * np.log2(v / M); D = [s(o[3]) for o in O]
    print(f"{who} {len(O)}の声　まんなか {M:.0f} Hz　ばらつき {np.percentile(D, 5):+.1f}〜{np.percentile(D, 95):+.1f} 半音"); seen = set()
    for o in sorted(O, key=lambda o: -abs(s(o[3]))):
        if abs(s(o[3])) < 1.5: break
        if o[1] not in seen: seen.add(o[1]); print(f"  {s(o[3]):+.1f}  高い所 {s(o[4]):+.1f}  {o[2]}章  {o[1]}")
