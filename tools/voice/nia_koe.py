# 三部の、案内と望月の声を作る：python tools/voice/nia_koe.py [台詞に入っている字,…] → docs/voice/koe/*.mp3
#   2026/12/31 nitoka「Aと2かなあ。」「息まじりは一番強い方がいいかなぁ」「これ以外入れなくていいよ」「三部の試作変えてないの？？」「許可要らない。全部入れて」
#   台詞・読み・段は koe.mjs から（--jobs --kana）。アクセントは yomi.json の fix に、1行ずつ決めてある。声の作り方は nia.py
#     案内 … nia.py の案内 A。「いま、それで喋ってるじゃないですか。」だけ、息まじり（強）
#     望月 … nia.py の望月 2。写しの段が低いほど、高さの動きを小さくして棒読みに（koe.mjs の manner の intonation）。最後の章は逆に、人から機械へ
#   聞きくらべで nitoka が聞いて選んだ言い方（docs/voice/nia の A-・2-・s3-）は、作り直さずに、そのまま使う
#   要るもの：VOICEVOX と AivisSpeech（nia.py の頭）。もとの声は一時フォルダの nia-base に残るので、途中で止めても続きから作れる
#   このあと node tools/voice/koe.mjs で、一覧（index.js）を書き出す
import hashlib, json, os, re, subprocess, sys, tempfile, time, warnings; warnings.filterwarnings("ignore")
import numpy as np, pyworld as pw
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import accent, nia
OUT, BASE, MF = nia.R + "/docs/voice/koe/", os.path.join(tempfile.gettempdir(), "nia-base/"), nia.R + "/tools/voice/made.json"; os.makedirs(BASE, exist_ok=True)
SAD = ("だから、もうありません", "見えない", "もう一回、いいですか", "本人に、聞く", "いえ、だって", "そんなの……")  # 案内が、悲しい型・とまどう型で話す所
PICK = {**{t: f"A-{k}" for k, (t, _) in nia.KID.items()}, **{t: f"2-{k}" for k, (t, _) in nia.MOCHI.items()}, nia.KID["motte"][0]: "s3-motte", "次に何を言うかまで、分かります。": "A-wakaru"}  # A-wakaru … 聞いてもらった A-tsunagu の、後ろ半分
TEHON = {"いい話": "いいハナシ", "14日は": "じゅうよっかわ", "三つ半": "みっつハン", "8分です": "はちぶです", "次が": "つぎが"}  # 手本の音声AIが読みまちがえる字
def tehon_text(s):
    for a, b in TEHON.items(): s = s.replace(a, b)
    return s

def rise(x):
    """質問の語尾が、何半音上がったか"""
    f, _ = nia.world(x, 65, 700); v = f[f > 0]; e = v[-max(len(v) // 4, 6):]; return 12 * np.log2(np.median(e[-len(e) // 3:]) / np.percentile(e, 10))
def speak(who, text, y, gap=None):
    """一続きの声。望月は、まだ澄んだ高さのまま"""
    if who == "千": a, p = (nia.RASE_SAD if any(s in text for s in SAD) else nia.RASE, 1.2), (0.5, 0.92)
    else: a, p = (nia.KEI, 1.0), (-0.5, 0.95)
    best = None
    for i in range(4 if y.endswith("？") else 1):
        x = nia.utsusu(nia.tehon(text, text, y, *a), y, *p, gap=gap)
        if not y.endswith("？"): return x
        r = rise(x)
        if best is None or r > best[0]: best = (r, x)
        if r >= 3: break
    return best[1]
def base(j):
    f = BASE + hashlib.md5((j["who"] + j["kana"] + str(j.get("gap")) + j["text"]).encode()).hexdigest() + ".npy"
    if os.path.exists(f): return np.load(f)
    # 「？」のあとに言葉が続く台詞は、質問の所で切って、別々に言わせる
    T, K = re.findall(r"[^？]+？?", tehon_text(j["read"])), re.findall(r"[^？]+？?", j["kana"].replace("_", "")); assert len(T) == len(K), j["text"]
    X = []
    for t, k in zip(T, K):
        k = k.strip("、"); x = nia.cut(speak(j["who"], t.strip(" 　、"), k if k.endswith("？") else k + "。", j.get("gap"))); X += [np.zeros(int(24000 * 0.34)), x] if X else [x]
    x = np.concatenate(X); np.save(f, x); return x
OTOSHI = 0.8  # 文の終わりの、下がり方（1 で、もとの声のまま）
def owari(x, text):
    """「。」で終わる文の、終わりの時刻（秒）。声の長い切れ目を「、。」に当てはめる（koe.js の beats と同じ）"""
    lv = np.array([np.sqrt(np.mean(x[i:i + 240] ** 2)) for i in range(0, len(x) - 240, 240)]); on = lv > lv.max() * 0.03; w = np.where(on)[0]; gaps, q = [], -1
    for i in range(w[0], w[-1] + 1):
        if not on[i]: q = i if q < 0 else q
        elif q >= 0: gaps.append((q / 100, i / 100)); q = -1
    mid = [m.group() for m in re.finditer(r"[、。？！…][、。？！…\s]*", text) if 0 < m.start() and m.end() < len(text)]; got = sorted(sorted(gaps, key=lambda g: g[0] - g[1])[:len(mid)])
    return ([g[0] for g, m in zip(got, mid) if m[0] == "。"] if len(got) == len(mid) else []) + ([(w[-1] + 1) / 100] if text.endswith("。") else [])
def flat(x, k, ends=()):
    """高さの動きを k 倍に（0 で、まっすぐ）。ends … 文の終わり。棒読みでも、ここだけは、もとの声のとおりに下げる（2027/1/1 nitoka「一人でした↘︎かな」。まっすぐにしすぎて、「でした」の下がりまで消えていた）"""
    if k > 0.98: return x
    f, t = nia.world(x, 65, 700); sp, ap = pw.cheaptrick(x, f, t, 24000), pw.d4c(x, f, t, 24000); m = np.median(f[f > 0]); K = np.full(len(f), float(k)); T = np.arange(len(f)) * nia.HOP
    for e in ends: u = np.clip((T - (e - 0.45)) / 0.22, 0, 1); K = np.maximum(K, k + max(0.0, OTOSHI - k) * u * u * (3 - 2 * u) * (T < e + 0.06))
    g = np.where(f > 0, m * (np.maximum(f, 1) / m) ** K, 0.0)
    return pw.synthesize(g, sp, ap, 24000)

MANNAKA = {"千": 279.0, "望": 129.0}  # ふだんの声の、まんなかの高さ（Hz。takasa.py で全部測った）
def soroe(x, who):
    """その台詞だけ高くなるのを、そろえる。まんなかより 2 半音以上高い声は、1.2 半音までに下げる
       （2027/1/1 nitoka「急にここだけ声高くて怖い」。「いえ。真っ暗で、…」だけ、5半音も高かった。手本の音声AIは、台詞ごとに高さが変わる）"""
    f, _ = nia.world(x, 65, 700); d = 12 * np.log2(np.median(f[f > 0]) / MANNAKA[who])
    return nia.otona(x, 1.2 - d, 0.97 if who == "望" else 1.0) if d > 2 else x
def one(j):
    try:
        pick = PICK.get(j["text"]) if not j.get("gap") else None
        x = accent.read(f"{nia.R}/docs/voice/nia/{pick}.mp3") if pick else base(j)
        if j["who"] == "望" and not (pick or "").startswith("2-"): x = nia.otona(x, -12.0, 0.82)
        if not pick: x = soroe(x, j["who"])
        done = {}
        for k in j["keys"]:
            r = 1.0 if j["who"] == "千" else round(min(1.0, k["intonation"] / 1.12), 2); n = (r, r < 0.6 and k["ch"] < 6)  # 最後の章（人から機械へ）は、終わりまで、まっすぐのまま
            if n not in done: nia.put(k["k"], flat(x, r, owari(x, j["text"]) if n[1] else ())); done[n] = k["k"]
            else: open(OUT + k["k"] + ".mp3", "wb").write(open(OUT + done[n] + ".mp3", "rb").read())
        return j, None
    except Exception as e: return j, f"{type(e).__name__} {e}"

if __name__ == "__main__":
    nia.OUT = OUT; t0 = time.time()
    J = [json.loads(l) for l in subprocess.run(["node", "tools/voice/koe.mjs", "--jobs", "--kana"], cwd=nia.R, capture_output=True, text=True, check=True).stdout.splitlines() if l.startswith("{")]
    made = json.load(open(MF)); J = [j for j in J if j["who"] in "千望" and (any(s in j["text"] for s in sys.argv[1].split(",")) if len(sys.argv) > 1 else any(made.get(k["k"]) != j["print"] or not os.path.exists(OUT + k["k"] + ".mp3") for k in j["keys"]))]
    print(len(J), "台詞", flush=True); bad = []
    with ThreadPoolExecutor(3) as ex:
        for n, (j, e) in enumerate(ex.map(one, J), 1):
            if e: bad.append((j["text"], e)); print("×", j["text"], e, flush=True); continue
            made.update({k["k"]: j["print"] for k in j["keys"]})
            if n % 10 == 0 or n == len(J): json.dump(made, open(MF, "w"), ensure_ascii=False, separators=(",", ":"), sort_keys=True); open(MF, "a").write("\n"); print(f"{n}/{len(J)}  {time.time() - t0:.0f}秒", flush=True)
    print("できなかった", len(bad))
