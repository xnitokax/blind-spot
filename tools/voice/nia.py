# 琴詠ニアの声を、一言ずつ手で「調教」する：python3 tools/voice/nia.py → docs/voice/nia/*.mp3・list.js（ページは docs/nia-voice.html）
#   2026/12/30 nitoka「３かな。望月もこの声を調教して、ちょっと大人っぽくできないのかな？」「あと、もうちょい人っぽく、かわいく調教してほしい」
#   先に VOICEVOX を立てる（localhost:50021）
#
# 書き方：台詞ごとに、ひと息ずつ (かな, 直し) を並べる。' は音の下がる所（アクセント）
#   p … 高さ（半音）　k … 上がり下がりの大きさ　s … 長さ（1より大きいとゆっくり）　last … 最後の一音の長さ
#   tail … 最後の一音の高さ（半音）　gap … うしろの間（秒）　end … 最後の一音から、続けてすべらせる [(半音, 秒), ...]（「ですよ↑」の↑）
# 声の太さ（r）：VOICEVOX で r のぶんだけ低く・速く作っておいて、そのまま早回し（遅回し）する。声を作り直さないので、音がにごらない
#   r > 1 … のどが短い＝幼い　r < 1 … のどが長い＝大人
#   大人の男の人まで下げるときだけは、VOICEVOX がこの声では低い音を出しきれず、かすれる。澄んだ高さで作ってから、WORLD（pyworld）で高さと太さを移す（low）
#     望月を作るときは、numpy・pyworld の入った python で動かす
import json, math, os, random, subprocess, sys, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT, API, NIA, ST = R + "/docs/voice/nia/", "http://localhost:50021", 74, math.log(2) / 12
MEAN = math.log(286)  # ニアのふだんの高さ（はかった値）

# ---------------- 案内 ----------------
KID = {
    "mijika": ("すごく、身近なものですよ。みなさん、一つずつ持ってます。", [
        ("スゴ'ク", dict(p=2.2, k=1.25, s=1.12, gap=0.16)), ("ミジカナ'", dict(p=0.3, s=0.94)), ("モノ'デスヨ", dict(p=0.4, k=1.1, last=0.8, tail=3, end=[(2.5, 0.07), (4.5, 0.06)], gap=0.4)),
        ("ミナ'サン", dict(p=0.8, s=0.92, gap=0.1)), ("ヒトツズ'ツ", dict(p=1.6, k=1.2, s=1.05)), ("モ'ッテマス", dict(p=-0.6, s=0.94))]),
    "annai": ("申し遅れました。案内です。", [
        ("モオシオクレマ'シタ", dict(p=0.4, k=1.15, s=0.92, gap=0.34)), ("アンナ'イデス", dict(p=2.6, k=1.35, s=1.04))]),
    "omotta": ("そう言うと思ってました。", [
        ("ソオ'", dict(p=1.4, s=0.96)), ("イウト'", dict(p=0.8, s=0.88)), ("オモ'ッテマシタ", dict(p=1.4, k=1.35, s=0.98, last=0.8, tail=2.5, end=[(2.5, 0.07), (4, 0.06)]))]),
    "okoku": ("1億2千万人ぶん、聞いてきましたから。", [
        ("イチ'オク", dict(p=1.4, k=1.2, s=1.04)), ("ニセンマンニンブン'", dict(p=0.6, k=1.05, s=0.92, gap=0.22)), ("キイテ'", dict(p=0.4, s=0.98)), ("キマ'シタカラ", dict(p=0, k=1.15, s=0.96, last=0.8, tail=3, end=[(2.5, 0.08), (4.5, 0.06)]))]),
    "yobi": ("呼びました？", [("ヨビマ'シタ", dict(p=2.4, k=1.25, s=0.93, last=0.7, end=[(6, 0.07), (9.5, 0.08)]))]),
    "handan": ("正しい判断だと思います。", [
        ("タダシ'イ", dict(p=0.6, k=1.15, s=1.02)), ("ハ'ンダンダト", dict(p=1, k=1.25, s=0.97)), ("オモイマ'ス", dict(p=-0.6, s=0.92))]),
    "kesu": ("消されてるんです。だから、もうありません。", [
        ("ケサレテル'ンデス", dict(p=-1.4, k=0.9, s=1.05, gap=0.6)), ("ダ'カラ", dict(p=-0.8, k=0.9, s=1.02, gap=0.2)), ("モ'オ", dict(p=-0.6, s=1.12)), ("アリマセ'ン", dict(p=-2.2, k=0.85, s=1.1, last=1.2))]),
    "tomete": ("止めてほしいって、言われなかったので。", [
        ("トメテ'", dict(p=1, s=0.95)), ("ホシ'イッテ", dict(p=1, k=1.2, s=0.98, gap=0.26)), ("イワレナ'カッタノデ", dict(p=0.2, k=1.2, s=0.95, last=0.85, tail=2.5, end=[(2, 0.09), (3.5, 0.07)]))]),
    "mienai": ("そこだけ、見えないんです。", [("ソコダケ'", dict(p=-0.6, k=1.1, s=1.14, gap=0.6)), ("ミエ'ナインデス", dict(p=-1.4, k=0.8, s=1.14, yure=1))]),
    "okosu": ("望月 透ですね。いま、起こします。", [
        ("モチ'ズキ", dict(p=0.8, k=1.1, s=0.95, gap=0.05)), ("ト'オルデスネ", dict(p=0.4, k=1.15, s=0.97, last=0.8, tail=3.5, end=[(2.5, 0.08), (4.5, 0.06)], gap=0.34)), ("イ'マ", dict(p=1.4, s=1.0, gap=0.1)), ("オコシマ'ス", dict(p=0.8, k=1.2, s=0.95))]),
}
# ---------------- 望月（大人。すこし眠そうで、遠慮がち） ----------------
MOCHI = {
    "m_hai": ("……はい。望月です。", [("ハ'イ", dict(p=-0.8, k=0.8, s=1.1, gap=0.42)), ("モチ'ズキデス", dict(p=-0.4, k=0.9, s=1.02))]),
    "m_waka": ("あ、分かりますか。僕が録ったんです。予算がなくて。", [
        ("ア'", dict(p=1, s=1.05, gap=0.12)), ("ワカリマ'スカ", dict(p=0.8, k=1.05, s=0.96, last=0.9, tail=1.5, end=[(2, 0.08)], gap=0.42)), ("ボ'クガ", dict(p=0.4, s=0.97)), ("ト'ッタンデス", dict(p=0.2, k=1.05, s=0.97, gap=0.46)), ("ヨサンガ'", dict(p=-0.4, s=0.98)), ("ナ'クテ", dict(p=-0.8, k=0.9, s=1.04, last=1.35))]),
    "m_neta": ("録音の日は、よく寝てたので。", [("ロクオンノ'", dict(p=0.2, s=0.97)), ("ヒ'ワ", dict(p=0.2, s=1.02, gap=0.26)), ("ヨ'ク", dict(p=0.8, k=1.1, s=1.02)), ("ネテタノ'デ", dict(p=-0.4, k=0.95, s=1.0, last=1.4))]),
    "m_saigo": ("最後って……何か、あったんですか。", [("サ'イゴッテ", dict(p=0.4, s=1.04, last=1.25, gap=0.7)), ("ナ'ニカ", dict(p=0.4, k=0.95, s=1.06, gap=0.2)), ("ア'ッタンデスカ", dict(p=0.2, k=1.0, s=1.04, last=0.9, tail=2, end=[(2.5, 0.1)]))]),
}

def post(p, q, b=None):
    return urllib.request.urlopen(urllib.request.Request(f"{API}{p}?{urllib.parse.urlencode(q)}", data=json.dumps(b).encode() if b is not None else b"", method="POST", headers={"Content-Type": "application/json"})).read()

# 一言を、VOICEVOX の楽譜（audio_query）にする。st … 全体の高さ（半音）　r … 声の太さ　wide … 抑揚　speed … 速さ
def score(name, bits, st=0.0, r=1.0, wide=1.0, speed=1.0):
    rnd = random.Random(name)
    q = json.loads(post("/audio_query", dict(text="あ", speaker=NIA)))
    # 間（gap）のある所は「、」、無い所は「/」でつないで読ませる
    kana = "".join(k + ("" if i == len(bits) - 1 else "、" if d.get("gap") else "/") for i, (k, d) in enumerate(bits))
    ap = json.loads(post("/accent_phrases", dict(text=kana, speaker=NIA, is_kana="true")))
    assert len(ap) == len(bits), (name, kana)
    drift, breath = 0.0, 0
    for a, (_, d) in zip(ap, bits):
        v = [m["pitch"] for m in a["moras"] if m["pitch"] > 0]; mid = sum(v) / len(v)
        for i, m in enumerate(a["moras"]):
            drift = drift * 0.6 + rnd.uniform(-0.22, 0.22)  # 人の声の、ほんの少しのゆらぎ
            if m["pitch"] > 0:
                x = MEAN + (mid - MEAN) * 0.7 + (m["pitch"] - mid) * d.get("k", 1) * wide + (d.get("p", 0) * wide - breath * 0.35 + drift) * ST
                if d.get("yure"): x += math.sin(i * 2.2) * 0.45 * ST
                m["pitch"] = x
            z = d.get("s", 1) * rnd.uniform(0.965, 1.035) * (d.get("last", 1) if i == len(a["moras"]) - 1 else 1)
            m["vowel_length"] *= z
            if m["consonant_length"]: m["consonant_length"] *= 0.5 + z / 2
        # 「です」「ます」の消える「す」は短く
        for m, n in zip(a["moras"], a["moras"][1:]):
            if m["text"] == "ス" and m["vowel"] == "U" and n["text"] in "ヨネカ": m["vowel_length"] *= 0.6
        e = a["moras"][-1]
        if e["pitch"] > 0: e["pitch"] += d.get("tail", 0) * ST
        base = e["pitch"]
        for up, sec in d.get("end", []) if base > 0 else []:
            a["moras"].append(dict(text={"a": "ア", "i": "イ", "u": "ウ", "e": "エ", "o": "オ"}[e["vowel"].lower()], consonant=None, consonant_length=None, vowel=e["vowel"].lower(), vowel_length=sec, pitch=base + up * ST))
        breath += 1
        if a["pause_mora"]: a["pause_mora"]["vowel_length"] = d["gap"]; breath = 0 if d["gap"] > 0.3 else breath
        a["is_interrogative"] = False
    # 早回し（r）のぶん、先に高さを下げて、ゆっくり作る
    for a in ap:
        for m in a["moras"] + ([a["pause_mora"]] if a["pause_mora"] else []):
            if m["pitch"] > 0: m["pitch"] += st * ST - math.log(r)
    q.update(accent_phrases=ap, kana=kana, intonationScale=1, pitchScale=0, speedScale=speed / r, pauseLengthScale=1, prePhonemeLength=0.05 * r, postPhonemeLength=0.2 * r)
    return q

def sing(q, sp=NIA): return post("/synthesis", dict(speaker=sp, enable_interrogative_upspeak="false"), q)

# 大人の声へ移す：高さを semi 半音さげ、声の太さを r 倍に。mix … 玄野武宏（いまの望月）の声を、どれだけまぜるか（0〜1）
def low(name, bits, semi, r, mix=0.0, wide=1.0, speed=1.0):
    import io, wave, copy, numpy as np, pyworld as pw
    def look(b, lo):
        w = wave.open(io.BytesIO(b)); x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float) / 32768
        f, t = pw.harvest(x, 24000, f0_floor=lo, f0_ceil=lo * 6); f = pw.stonemask(x, f, t, 24000)
        return f, pw.cheaptrick(x, f, t, 24000, f0_floor=71), pw.d4c(x, f, t, 24000, fft_size=pw.get_cheaptrick_fft_size(24000, 71))
    q = score(name, bits, wide=wide, speed=speed); f, sp, ap = look(sing(q), 110); f = f * 2 ** (semi / 12)
    h = np.arange(sp.shape[1]); src = np.minimum(h / r, h[-1])  # r のぶん、声の山（フォルマント）を下へ寄せる
    sp = np.exp(np.array([np.interp(src, h, np.log(s)) for s in sp])); ap = np.array([np.interp(src, h, a) for a in ap])
    if mix:
        g = copy.deepcopy(q)
        for a in g["accent_phrases"]:
            for m in a["moras"]:
                if m["pitch"] > 0: m["pitch"] += semi * ST
        f2, s2, a2 = look(sing(g, 11), 60); n = min(len(f), len(f2)); f, sp, ap, s2, a2 = f2[:n], sp[:n], ap[:n], s2[:n], a2[:n]
        e = lambda s: np.log(s.sum(1, keepdims=True)); a = np.log(sp) - e(sp); b = np.log(s2) - e(s2)
        sp = np.exp(a * (1 - mix) + b * mix + e(sp) * (1 - mix) + e(s2) * mix); ap = ap * (1 - mix) + a2 * mix
    if not wide: f = np.where(f > 0, np.median(f[f > 0]), 0.0)  # 機械の声は、高さをまっすぐに
    y = pw.synthesize(np.ascontiguousarray(f), np.ascontiguousarray(sp), np.ascontiguousarray(ap), 24000)
    o = io.BytesIO(); w = wave.open(o, "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(24000); w.writeframes((np.clip(y / max(1, abs(y).max() * 1.05), -1, 1) * 32767).astype(np.int16).tobytes()); w.close()
    return o.getvalue()

def make(name, bits, r=1.0, af="", out=OUT, semi=None, mix=0.0, now=0, **o):
    if now:  # いまの望月（玄野武宏。手直しなし）
        kana, flat = "".join(k + ("" if i == len(bits) - 1 else "、" if d.get("gap") else "/") for i, (k, d) in enumerate(bits)), o.get("wide") == 0
        q = json.loads(post("/audio_query", dict(text="あ", speaker=11))); q.update(kana=kana, accent_phrases=json.loads(post("/accent_phrases", dict(text=kana, speaker=11, is_kana="true"))), intonationScale=0 if flat else 1.12, speedScale=1.08 if flat else 0.97, pauseLengthScale=0.5 if flat else 1.15, postPhonemeLength=0.18)
        wav = sing(q, 11)
    elif semi is None: wav = sing(score(name.split("-")[-1], bits, r=r, **o))
    else: wav, r = low(name.split("-")[-1], bits, semi, r, mix, **o), 1.0
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", "pipe:0", "-af", f"asetrate={round(24000 * r)},aresample=24000,{af}loudnorm=I=-18:TP=-1.5", "-ac", "1", "-ar", "24000", "-b:a", "64k", f"{out}{name}.mp3"], input=wav, check=True)

# 案内の仕上げ（A〜C）と、望月の仕上げ（1〜4）
KIDS = [
    dict(id="A", say="話し方だけ、人っぽく", o=dict()),
    dict(id="B", say="Aを、もう少し幼く", o=dict(st=1.2, r=1.1, wide=1.12)),
    dict(id="C", say="Aを、男の子っぽく（低め）", o=dict(st=-2.6, r=0.985, wide=1.05)),
]
MOCHIS = [
    dict(id="1", say="少しだけ大人", o=dict(semi=-5.2, r=0.93, wide=0.9, speed=0.96)),
    dict(id="2", say="若い男の人", o=dict(semi=-8.6, r=0.87, wide=0.85, speed=0.95)),
    dict(id="3", say="大人の男の人", o=dict(semi=-12.6, r=0.82, wide=0.8, speed=0.94)),
    dict(id="4", say="3に、いまの望月の声を半分まぜる", o=dict(semi=-12.6, r=0.82, wide=0.8, speed=0.94, mix=0.5)),
]
# 最後の章の、機械になった望月（抑揚なし・こもった声）
FLAT = [(k, {x: v for x, v in d.items() if x == "gap"}) for k, d in KID["handan"][1]]

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    jobs = [(f"{c['id']}-{k}", b, c["o"]) for c in KIDS for k, (_, b) in KID.items()]
    jobs += [(f"{c['id']}-{k}", b, c["o"]) for c in MOCHIS for k, (_, b) in MOCHI.items()]
    jobs += [(f"{c['id']}-m_handan", FLAT, dict(c["o"], wide=0, speed=1.08, af="highpass=f=380,lowpass=f=2300,")) for c in MOCHIS]
    jobs += [(f"now-{k}", b, dict(now=1)) for k, (_, b) in MOCHI.items()] + [("now-m_handan", FLAT, dict(now=1, wide=0, af="highpass=f=380,lowpass=f=2300,"))]
    if len(sys.argv) > 1: jobs = [j for j in jobs if any(j[0].startswith(x) for x in sys.argv[1].split(","))]
    with ThreadPoolExecutor(3) as ex: list(ex.map(lambda j: make(j[0], j[1], **j[2]), jobs))
    d = dict(kids=[dict(id=c["id"], say=c["say"]) for c in KIDS], mochis=[dict(id=c["id"], say=c["say"]) for c in MOCHIS], lines={k: t for k, (t, _) in {**KID, **MOCHI}.items()})
    d["lines"]["m_handan"] = KID["handan"][0]
    open(OUT + "list.js", "w", encoding="utf-8").write(f"// 琴詠ニアの調教の聞きくらべ（tools/voice/nia.py が書き出す。手で直さない）\nvar NIA_VOICE = {json.dumps(d, ensure_ascii=False)};\n")
    print(len(jobs), "本")
