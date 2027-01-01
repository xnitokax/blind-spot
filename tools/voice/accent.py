# 声のアクセントを確かめる：python tools/voice/accent.py --new（新しく作った、三部の声）／--game 字（その字の入った台詞）
#   聞きくらべの声は python tools/voice/accent.py [声の名前,…]（例 A-motte,s3-motte,2-m_hai。省くと全部）
#   2026/12/31 nitoka「いいんだけど、イントネーションが明らかにおかしいんだよな。」 → 聞きとり（whisper）では、アクセントのまちがいは見つからないので作った
#   VOICEVOX（localhost:50021）に同じ読みを言わせて、音の位置をそろえ、1音ごとの高さ（半音。声のまんなかが 0）を並べる。↓ は、下がるはずの所
#   点は、正しい形とのちがい（半音）。0.3〜0.8 くらいなら合っている。1 を超えたら、数字を目で見る（声の出ない音「ス」「ヒ」で跳ねただけのこともある）
import json, os, subprocess, sys, warnings; warnings.filterwarnings("ignore")
import numpy as np
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nia

def read(p): return np.frombuffer(subprocess.run(["ffmpeg", "-loglevel", "error", "-i", p, "-ac", "1", "-ar", "24000", "-f", "f32le", "-"], capture_output=True, check=True).stdout, np.float32).astype(float)
def yomi(n):
    c, k = n.split("-", 1); return (nia.SOFT[k][1] or "") + nia.SOFT[k][3] if c[0] == "s" else {**nia.KID, **nia.MOCHI}[k][1]
def plain(y):
    """読みどおりに言わせただけの、ニアの声と、音の位置"""
    B = nia.bits(y); kana = "".join(k + ("" if i == len(B) - 1 else "/" if c == "/" else "、") for i, (k, c) in enumerate(B))
    q = json.loads(nia.post(nia.VV, "/audio_query", dict(text="あ", speaker=nia.NIA))); q["accent_phrases"] = json.loads(nia.post(nia.VV, "/accent_phrases", dict(text=kana, speaker=nia.NIA, is_kana="true"))); q.update(kana=kana, prePhonemeLength=0.1, postPhonemeLength=0.1)
    return nia.wav(nia.post(nia.VV, "/synthesis", dict(speaker=nia.NIA, enable_interrogative_upspeak="false"), q)), q
def measure(x, r, q):
    f, t = nia.world(x, 65, 700); w = nia.dtw(nia.feat(r, *nia.world(r)), nia.feat(x, f, t)); at = lambda s: float(np.interp(s / nia.HOP, np.arange(len(w)), w))
    V = {id(m): (a, b) for m, k, a, b in nia.times(q) if k == "vowel_length"}; z = np.where(f > 0, 12 * np.log2(np.maximum(f, 1)), np.nan); z -= np.nanmedian(z); out = []
    for a in q["accent_phrases"]:
        row = []
        for m in a["moras"]: i = int(at(V[id(m)][0])); c = z[i:max(int(at(V[id(m)][1])), i + 3)]; row.append((m["text"], float(np.nanmedian(c)) if (~np.isnan(c)).sum() > 1 else np.nan))
        out.append((a["accent"], row, bool(a["pause_mora"])))
    return out
def score(P, R):
    e = []
    for (_, p, _), (_, r, _) in zip(P, R):
        x, y = (np.array([np.nan if t == "ッ" else v for t, v in z]) for z in (p, r)); g = ~np.isnan(x) & ~np.isnan(y)
        if g.sum() < 2: continue
        x, y = (np.clip(v[g] - np.median(v[g]), -8, 8) for v in (x, y)); x, y = x - x.mean(), y - y.mean(); e += list((x * np.clip((x * y).sum() / ((x * x).sum() + 1e-6), 0.5, 1.6) - y) ** 2)
    return float(np.sqrt(np.mean(e))) if e else 0.0
def one(n):
    r, q = plain(yomi(n)); x = read(f"{nia.OUT}{n}.mp3"); P, R = measure(x, r, q), measure(r, r, q); end = ""
    if yomi(n).endswith("？"):  # 質問は、語尾が上がっているか（手本は言うたびに変わり、平らになることがある。3 半音は上がってほしい）
        f, _ = nia.world(x, 65, 700); v = f[f > 0]; e = v[-len(v) // 4:]; end = f"  語尾 {12 * np.log2(np.median(e[-len(e) // 3:]) / np.percentile(e, 10)):+.1f}半音"
    return f"{score(P, R):5.2f}  {n:12s}" + " ".join(" ".join(f"{t}{'' if np.isnan(v) else round(v)}{'↓' if i + 1 == a < len(p) else ''}" for i, (t, v) in enumerate(p)) + (" 、" if z else " /") for a, p, z in P) + end

def game(new=True, pick=None):
    """三部に入れた声（docs/voice/koe）。new … まだコミットしていない声だけ。pick … 台詞に入っている字"""
    G = subprocess.run(["git", "status", "--porcelain", "-uall", "--", "docs/voice/koe"], cwd=nia.R, capture_output=True, text=True).stdout
    for l in subprocess.run(["node", "tools/voice/koe.mjs", "--jobs", "--kana"], cwd=nia.R, capture_output=True, text=True, check=True).stdout.splitlines():
        if not l.startswith("{"): continue
        j = json.loads(l)
        for k in j["keys"]:
            if k["intonation"] < 0.75 or not j["kana"] or j["who"] not in "千望": continue  # わざと棒読みの段は、測っても意味がない
            if (pick and pick in j["text"]) or (not pick and (not new or f"/{k['k']}.mp3" in G)): yield j, k["k"]; break
def one_game(z):
    j, k = z
    try:
        y = j["kana"].replace("_", "").strip("、"); r, q = plain(y if y[-1] in "？。" else y + "。"); x = read(f"{nia.R}/docs/voice/koe/{k}.mp3"); P, R = measure(x, r, q), measure(r, r, q); s = score(P, R); v = nia.world(x, 65, 700)[0]; v = v[v > 0]; e = v[-len(v) // 5:]
        up = 12 * np.log2(np.median(e[-len(e) // 3:]) / np.percentile(e, 10)); o = f"{s:5.2f} {'見る' if s > 1.3 else '　　'} 語尾 {up:+.1f}{' ← 上がっている' if up > 3 and not j['text'].endswith(('？', 'か。')) else ''}  {j['text']}"
        if s > 1.3: o += "\n        言った形 " + " / ".join(" ".join(f"{t}{'' if np.isnan(c) else round(c)}" for t, c in p) for _, p, _ in P) + "\n        正しい形 " + " / ".join(" ".join(f"{t}{'' if np.isnan(c) else round(c)}" for t, c in p) for _, p, _ in R)
        return o
    except Exception as e: return f"！測れない {k} {j['text']} {str(e)[:60]}"

if __name__ == "__main__":
    if "--new" in sys.argv or "--game" in sys.argv:  # --new … 新しい声だけ／--game 字 … その字の入った台詞
        g = sys.argv.index("--game") if "--game" in sys.argv else 0; Z = list(game(pick=sys.argv[g + 1] if g else None)); print(f"{len(Z)} 台詞を測る（0.8 まではよい。1.3 を超えたら形を目で見る。幅が小さいだけなら、よい）")
        with ThreadPoolExecutor(2) as ex:
            for s in ex.map(one_game, Z): print(s, flush=True)
        sys.exit()
    N = sys.argv[1].split(",") if len(sys.argv) > 1 else [f"A-{k}" for k in nia.KID] + [f"s3-{k}" for k in nia.SOFT] + [f"2-{k}" for k in nia.MOCHI]
    with ThreadPoolExecutor(3) as ex:
        for s in ex.map(one, N): print(s, flush=True)
