# 案内と望月の声を、人の話し方で作る（聞きくらべ用）：python tools/voice/nia.py [作るもの,…] → docs/voice/nia/*.mp3・list.js（ページは docs/nia-voice.html）
#   2026/12/30 nitoka「３かな。望月もこの声を調教して、ちょっと大人っぽくできないのかな？」「もうちょい人っぽく、かわいく調教してほしい」
#   2026/12/31 nitoka「望月とおるですね～で上に伸ばすの微妙すぎる。人っぽくしてほしい。とにかくナチュラルに。ここは、AIがこんなにしゃべれるんだってしたいから」
#     → 語尾を手で上げるのはやめた。人の話し方を学んだ音声AI（AivisSpeech）に手本を読ませて、その抑揚と間だけを、琴詠ニア（VOICEVOX）に移す
#
# 要るもの（numpy・scipy・pyworld・numba の入った python で動かす）
#   VOICEVOX   … localhost:50021（docker start vv）
#   AivisSpeech … localhost:10101（docker run --network host ghcr.io/aivis-project/aivisspeech-engine:cpu-latest）。声は /aivm_models/install で入れる（MODELS）
#   どちらも規約は CLAUDE.md の「案内の声」のところ
import copy, io, json, math, os, subprocess, sys, urllib.parse, urllib.request
import numpy as np, pyworld as pw, numba
from concurrent.futures import ThreadPoolExecutor
from scipy.io import wavfile
from scipy.signal import resample_poly
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT, VV, AV = R + "/docs/voice/nia/", "http://localhost:50021", "http://localhost:10101"
NIA, ST, MEAN, HOP = 74, math.log(2) / 12, math.log(270), 0.005
MODELS = {"らせつん": "9f36ec0d-8dac-42dc-aff4-149c5f99faad", "fumifumi": "71e72188-2726-4739-9aa9-39567396fb2a", "立神ケイ": "b2bee8fc-3f65-4c99-9607-a1075a10066b"}
RASE, RASE_SAD, FUMI, KEI = 893625024, 893625029, 606865152, 87094656

# 台詞：画面の字と、読み（' は音の下がる所。/ は続けて読む切れ目、、。？ は間）。アクセントは人の言い方に合わせて手で決める
KID = {
    "mijika": ("すごく、身近なものですよ。みなさん、一つずつ持ってます。", "スゴ'ク、ミジカナ'/モノ'デスヨ。ミナ'サン、ヒトツズ'ツ/モ'ッテマス。"),
    "motte": ("持ってますよ。いま、それで喋ってるじゃないですか。", "モ'ッテマスヨ。イ'マ、ソレデ'/シャベ'ッテルジャナイデスカ。"),
    "kamera": ("駅のカメラ、買い物、夜中に検索した言葉。", "エ'キノ/カ'メラ、カイモノ'、ヨナカ'ニ/ケンサクシタ'/コトバ'。"),
    "tsunagu": ("その人の全部をつないだのが、このファイルです。次に何を言うかまで、分かります。", "ソノヒトノ'/ゼ'ンブオ/ツナイダノ'ガ、コノファ'イルデス。ツギ'ニ/ナ'ニオ/イウカマ'デ、ワカリマ'ス。"),
    "jinkaku": ("つまり、人格を宿しています。", "ツ'マリ、ジンカクオ'/ヤド'シテイマス。"),
    "omotta": ("そう言うと思ってました。", "ソオイウト'/オモ'ッテマシタ。"),
    "annai": ("申し遅れました。案内です。", "モオシオクレマ'シタ。アンナ'イデス。"),
    "okoku": ("1億2千万人ぶん、聞いてきましたから。", "イチ'オク/ニセンマンニンブン'、キイテキマ'シタカラ。"),
    "yobi": ("呼びました？", "ヨビマ'シタ？"),
    "okosu": ("望月 透ですね。いま、起こします。", "モチ'ズキ/ト'オルデスネ。イ'マ、オコシマ'ス。"),
    "handan": ("正しい判断だと思います。", "タダシ'イ/ハ'ンダンダト/オモイマ'ス。"),
    "kesu": ("消されてるんです。だから、もうありません。", "ケサレテル'ンデス。ダ'カラ、モ'オ/アリマセ'ン。"),
    "tomete": ("止めてほしいって、言われなかったので。", "トメテ'/ホシ'イッテ、イワレナ'カッタノデ。"),
    "mienai": ("そこだけ、見えないんです。", "ソコダケ'、ミエ'ナインデス。"),
}
MOCHI = {
    "m_hai": ("……はい。望月です。", "ハ'イ。モチ'ズキデス。"),
    "m_waka": ("あ、分かりますか。僕が録ったんです。予算がなくて。", "ア'、ワカリマ'スカ。ボ'クガ/ト'ッタンデス。ヨサンガ'/ナ'クテ。"),
    "m_neta": ("録音の日は、よく寝てたので。", "ロクオンノ'/ヒ'ワ、ヨ'ク/ネテタノ'デ。"),
    "m_saigo": ("最後って……何か、あったんですか。", "サ'イゴッテ、ナ'ニカ、ア'ッタンデスカ。"),
}
SAD = {"kesu", "mienai"}  # 悲しい型で読む台詞

def post(A, p, q, b=None): return urllib.request.urlopen(urllib.request.Request(f"{A}{p}?{urllib.parse.urlencode(q)}", data=json.dumps(b).encode() if b is not None else b"", method="POST", headers={"Content-Type": "application/json"}), timeout=90).read()
def wav(b, sr=24000):
    r, x = wavfile.read(io.BytesIO(b)); x = x.astype(float) / 32768; x = x if x.ndim == 1 else x.mean(1); g = math.gcd(r, sr)
    return resample_poly(x, sr // g, r // g) if r != sr else x
def bits(yomi):
    """読み → [(かな, うしろの記号), ...]"""
    out, k = [], ""
    for c in yomi:
        if c in "/、。？": out.append((k, c)); k = ""
        else: k += c
    return out
mora = lambda k: len([c for c in k if c not in "ァィゥェォャュョ'"])

# ---------------- 手本（AivisSpeech） ----------------
def tehon(name, text, yomi, sp, speed=1.0, into=1.0, tempo=1.0, sr=24000):
    q = json.loads(post(AV, "/audio_query", dict(text=text.replace(" ", "").lstrip("…").replace("……", "、").replace("録った", "撮った"), speaker=sp)))
    M, P, i = [m for a in q["accent_phrases"] for m in a["moras"]], [], 0
    for k, _ in bits(yomi):
        c, j = mora(k), i; i += c; body = "".join(m["text"] for m in M[j:i])
        while i < len(M) and M[i]["text"][0] in ".,!?、。…": i += 1
        P.append(dict(moras=M[j:i], accent=mora(k.split("'")[0]), pause_mora=None, is_interrogative=False))
        if body.replace("ー", "") != k.replace("'", "") and len(body) != len(k) - 1: print("！読みを確かめる", name, k, body)
    assert i == len(M), (name, "音の数がちがう", [m["text"] for m in M])
    q.update(accent_phrases=P, speedScale=speed, intonationScale=into, tempoDynamicsScale=tempo)
    return wav(post(AV, "/synthesis", dict(speaker=sp), q), sr)

# ---------------- 抑揚と間を、ニアに移す ----------------
def world(x, lo=70, hi=700):
    f, t = pw.harvest(x, 24000, f0_floor=lo, f0_ceil=hi); return pw.stonemask(x, f, t, 24000), t
def feat(x, f, t):
    c = pw.code_spectral_envelope(pw.cheaptrick(x, f, t, 24000), 24000, 25); e = np.clip(c[:, :1] - c[:, 0].max(), -9, 0); c = c[:, 1:]; loud = e[:, 0] > -7
    c = (c - c[loud].mean(0)) / (c[loud].std(0) + 1e-6); c[~loud] *= 0.2
    return np.hstack([c[:, :16] * 0.5, (e - e.mean()) / e.std() * 1.6, (f > 0).astype(float)[:, None] * 1.5])
@numba.njit
def _fw(A, B, pen):
    n, m = A.shape[0], B.shape[0]; C = np.full((n + 1, m + 1), 1e18); C[0, 0] = 0; T = np.zeros((n, m), np.int8)
    for i in range(n):
        for j in range(m):
            d = np.sqrt(((A[i] - B[j]) ** 2).sum()); b, c = C[i, j + 1] + pen, C[i + 1, j] + pen; k = 0; z = C[i, j]
            if b < z: z = b; k = 1
            if c < z: z = c; k = 2
            C[i + 1, j + 1] = d + z; T[i, j] = k
    return T
def dtw(A, B):
    """A の各コマが、B のどのコマに当たるか"""
    T = _fw(A.astype(np.float64), B.astype(np.float64), 0.35); i, j, P = len(A) - 1, len(B) - 1, []
    while i >= 0 and j >= 0: P.append((i, j)); k = T[i, j]; i, j = (i - 1, j - 1) if k == 0 else (i - 1, j) if k == 1 else (i, j - 1)
    P = np.array(P); z = np.array([P[P[:, 0] == i, 1].mean() if (P[:, 0] == i).any() else np.nan for i in range(len(A))]); a = np.arange(len(A)); g = ~np.isnan(z)
    return np.interp(a, a[g], z[g])
def times(q):
    t, out = q["prePhonemeLength"], []
    for a in q["accent_phrases"]:
        for m in a["moras"] + ([a["pause_mora"]] if a["pause_mora"] else []):
            for k in ("consonant_length", "vowel_length"):
                if m[k]: out.append((m, k, t, t + m[k])); t += m[k]
    return out
# アクセント（どの音で上がって、どの音で下がるか）は、手本からもらわない（2026/12/31 nitoka「いいんだけど、イントネーションが明らかにおかしいんだよな。」）
#   手本の音声AIは、頭の高い言葉をよくまちがえる（「も↓ってますよ」→「もってま↓すよ」、「な↓にを」→「なに↓を」）。1音ずつ測って分かった
#   → 上がり下がりの形は、読み（KID・MOCHI）どおりに言えるニア自身のもの（KATA の割合）。手本からは、間・音の長さ・句ごとの高さ・声の幅をもらう
KATA = 0.88
def utsusu(x, yomi, shift=0.0, wide=1.0, n=2, kata=None, gap=None):
    kata = KATA if kata is None else kata
    kana = "".join(k + ("" if i == len(bits(yomi)) - 1 else "/" if c == "/" else "、") for i, (k, c) in enumerate(bits(yomi)))
    q = json.loads(post(VV, "/audio_query", dict(text="あ", speaker=NIA))); q["accent_phrases"] = json.loads(post(VV, "/accent_phrases", dict(text=kana, speaker=NIA, is_kana="true")))
    q.update(kana=kana, speedScale=1, pitchScale=0, intonationScale=1, pauseLengthScale=1, prePhonemeLength=0.1, postPhonemeLength=0.1)
    fx, tx = world(x); Fx = feat(x, fx, tx); lx = np.where(fx > 0, np.log(np.maximum(fx, 1)), np.nan); md = np.nanmedian(lx); lx[np.abs(lx - md) > 0.75] = np.nan
    g = ~np.isnan(lx); k = np.hanning(9); ip = np.convolve(np.pad(np.interp(np.arange(len(lx)), np.where(g)[0], lx[g]), 4, "edge"), k / k.sum(), "valid")
    say = lambda: wav(post(VV, "/synthesis", dict(speaker=NIA, enable_interrogative_upspeak="false"), q)); high = lambda i, j: MEAN + (float(np.mean(ip[i:j])) - md) * wide + shift * ST
    def where():
        y = say(); w = dtw(feat(y, *world(y)), Fx); return lambda s: float(np.interp(s / HOP, np.arange(len(w)), w)) * HOP
    own = {id(m): m["pitch"] for a in q["accent_phrases"] for m in a["moras"] if m["pitch"] > 0}; ownmid = float(np.mean(list(own.values())))
    def katachi():
        """句ごとに、手本の高さを、正しいアクセントの形に直す"""
        for a in q["accent_phrases"]:
            M = [m for m in a["moras"] if id(m) in own]
            if not M: continue
            h, o = np.array([m["pitch"] for m in M]), np.array([own[id(m)] for m in M]); hm, om = np.median(h), np.median(o)
            w = float(np.clip(h.std() / (o.std() + 1e-6), 0.9, 1.25)) if len(M) > 2 else 1.0
            mid = MEAN + shift * ST + 0.6 * (om - ownmid) + 0.4 * float(np.clip(hm - MEAN - shift * ST, -4 * ST, 4 * ST))
            for m, a_, b_ in zip(M, h, o): m["pitch"] = float(mid + kata * w * (b_ - om) + (1 - kata) * np.clip(a_ - hm, -5 * ST, 5 * ST))
    for it in range(n):
        at = where()
        for m, key, a, b in times(q):
            z = at(b) - at(a); m[key] = max(0.03 if key == "consonant_length" else 0.045, z if it else 0.25 * m[key] + 0.75 * z)
            if key == "vowel_length" and m.get("pitch", 0) > 0: i = int(at(a) / HOP); m["pitch"] = high(i, max(int(at(b) / HOP), i + 2))
        if kata: katachi()
    # 長い母音の中で高さが動く所は、二つに分けて、なめらかにすべらせる
    at = where(); V = {id(m): (a, b) for m, key, a, b in times(q) if key == "vowel_length"}
    for a in q["accent_phrases"]:
        N = []
        for m in a["moras"]:
            N.append(m); s, e = V[id(m)]; i, j = int(at(s) / HOP), int(at(e) / HOP); c = (i + j) // 2
            if m["pitch"] <= 0 or m["vowel"] not in "aiueoN" or e - s < 0.1 or c - i < 3 or j - c < 3 or abs(high(i, c) - high(c, j)) < 0.06: continue
            lo, hi = high(i, c), high(c, j)
            if kata:  # 直したアクセントをくずさない：すべらせるのは、句の最後の音が下がるときだけ、半分の深さで
                if m is not a["moras"][-1] or hi > lo: continue
                g = min(lo - hi, 4 * ST) / 4; lo, hi = m["pitch"] + g, m["pitch"] - g
            m["vowel_length"] /= 2; m["pitch"] = lo; N.append(dict(text=dict(a="ア", i="イ", u="ウ", e="エ", o="オ", N="ン")[m["vowel"]], consonant=None, consonant_length=None, vowel=m["vowel"], vowel_length=m["vowel_length"], pitch=hi))
        a["moras"] = N
    if yomi.endswith("？"):  # 質問の終わり：手本のいちばん最後の上がりを取ってくる（VOICEVOX は終わりの上がりを小さく出すので、そのぶん足す）
        N = q["accent_phrases"][-1]["moras"]; e = np.where(fx > 0)[0][-1] - 4
        while len(N) > 1 and N[-1]["consonant"] is None and N[-2]["vowel"] == N[-1]["vowel"]: N[-2]["vowel_length"] += N.pop()["vowel_length"]
        m = N[-1]; z = max(m["vowel_length"], 0.19); d = int(z / HOP) // 3; m["vowel_length"] = z / 3; m["pitch"] = high(e - 3 * d, e - 2 * d)
        for i in (2, 1): N.append(dict(text=dict(a="ア", i="イ", u="ウ", e="エ", o="オ")[m["vowel"]], consonant=None, consonant_length=None, vowel=m["vowel"], vowel_length=z / 3, pitch=high(e - i * d, e - (i - 1) * d) + (4.0 if i == 2 else 8.0) * ST))
    if gap:  # 「、」の間（秒）を、決めた長さに（案内が、言葉ごとに機械へ化ける台詞）
        Z = [a["pause_mora"] for a in q["accent_phrases"] if a["pause_mora"]]; assert len(Z) == len(gap), (yomi, len(Z), gap)
        for m, s in zip(Z, gap): m["vowel_length"] = s
    q.update(prePhonemeLength=0.05, postPhonemeLength=0.2)
    return say()

# ---------------- 大人の声に移す ----------------
# 高さを semi 半音さげ、声の太さを r 倍に（r < 1 … のどが長い＝大人）。flat … 高さをまっすぐに（最後の章の、機械になった声）
#   VOICEVOX だけで低くすると、この声ではかすれるので、澄んだ高さで作ってから移す
def otona(x, semi=0.0, r=1.0, flat=False):
    x = np.concatenate([np.zeros(2400), x, np.zeros(2400)])  # 出だしの一音が、息だけに化けないように
    f, t = world(x, 65, 700); sp, ap = pw.cheaptrick(x, f, t, 24000), pw.d4c(x, f, t, 24000); h = np.arange(sp.shape[1]); src = np.minimum(h / r, h[-1])
    f = f * 2 ** (semi / 12)
    if flat: f = np.where(f > 0, np.median(f[f > 0]), 0.0)
    sp = np.exp(np.array([np.interp(src, h, np.log(s)) for s in sp])); ap = np.array([np.interp(src, h, a) for a in ap])
    return pw.synthesize(np.ascontiguousarray(f), np.ascontiguousarray(sp), np.ascontiguousarray(ap), 24000)

# 吐息まじりの、少し低い声に（2026/12/31 nitoka「これで喋ってるじゃないですかみたいな部分さ、4みたいに吐息多めちょっとだけ低めとかにできるんかな？」）
#   semi … 高さ（半音）　iki … 息の多さ（0〜1。0.6 くらいで、4の声＝fumifumi と同じくらい）
#   息まじりの声は、声の芯（いちばん下の音）が残って、その上の音が弱く、高い所が「はー」という息の音になる。それを WORLD で作る
def toiki(x, semi=-2.5, iki=0.6):
    x = np.concatenate([np.zeros(1200), x, np.zeros(1200)]); f, t = world(x, 80, 700); sp, ap = pw.cheaptrick(x, f, t, 24000), pw.d4c(x, f, t, 24000)
    h = np.arange(sp.shape[1]) * 12000 / (sp.shape[1] - 1); f2 = f * 2 ** (semi / 12)
    up = np.interp(h, [0, 700, 1500, 3000, 6000, 12000], [0, 0.12, 0.6, 1.15, 1.4, 1.4]) * iki  # 息にする割合
    for i in range(len(f)):
        if f2[i] <= 0: continue
        dip = np.interp(h, [0, f2[i] * 1.15, f2[i] * 1.8, 1200, 4000, 12000], [3, 3, -8, -8, -6, -3]) * iki  # 芯を残して、上を弱く（dB）
        sp[i] *= 10 ** (dip / 10)
        ap[i] = 1 - (1 - ap[i]) * (1 - np.minimum(up, 0.97))
    # 言い終わりに、息がふっと抜ける
    e = np.where(f2 > 0)[0][-1]; n = int(0.2 / HOP); c = sp[max(e - 6, 0):e].mean(0) * np.interp(h, [0, 500, 1500, 12000], [0.02, 0.15, 0.8, 1])
    for j in range(1, n):
        if e + j < len(sp): sp[e + j] = np.maximum(sp[e + j], c * iki * 0.5 * (1 - j / n) ** 2); ap[e + j] = 1
    return pw.synthesize(np.ascontiguousarray(f2), np.ascontiguousarray(sp), np.ascontiguousarray(ap), 24000)[1200:-1200]

def put(name, x, sr=24000, af=""):
    b = io.BytesIO(); wavfile.write(b, sr, (np.clip(x / max(1, abs(x).max() * 1.05), -1, 1) * 32767).astype(np.int16))
    # 頭とおしりの無音は、どの声も同じ長さに
    trim = "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.18,areverse,"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", "pipe:0", "-af", f"{trim}{af}loudnorm=I=-18:TP=-1.5", "-ac", "1", "-ar", str(sr), "-b:a", "96k" if sr > 24000 else "64k", f"{OUT}{name}.mp3"], input=b.getvalue(), check=True)

KIKAI = "highpass=f=380,lowpass=f=2300,"
KIDS = [dict(id="A", say="3番の声。表情ゆたかに"), dict(id="B", say="3番の声。さらっと、落ち着いて"), dict(id="C", say="別の音声AIの声。そのまま")]
MOCHIS = [dict(id="1", say="3番の声を、若い男の人に"), dict(id="2", say="3番の声を、もっと大人に"), dict(id="3", say="案内Cと同じ声を、大人に"), dict(id="4", say="別の音声AIの、男の人の声")]

# 息まじりに言う所：台詞ごとに、(先に言う読み, 息まじりの読み)。ここだけ（2026/12/31 nitoka「これ以外入れなくていいよ」）。4の声（fumifumi）の、さらっとした言い方を手本にする
SOFT = {
    "motte": ("持ってますよ。", "モ'ッテマスヨ。", "いま、それで喋ってるじゃないですか。", "イ'マ、ソレデ'/シャベ'ッテルジャナイデスカ。"),
}
SOFTS = dict(s1=(-1.5, 0.4), s2=(-2.5, 0.65), s3=(-3.0, 1.0))
def level(x): e = np.abs(x); return np.sqrt((x[e > e.max() * 0.08] ** 2).mean())
def cut(x): i = np.where(np.abs(x) > 0.004)[0]; return x[max(i[0] - 480, 0):i[-1] + 960]
def soft(k, names):
    t1, y1, t2, y2 = SOFT[k]; a = cut(utsusu(tehon(k, t1, y1, RASE, 1.2), y1, 0.5, 0.92)) if t1 else None; b = utsusu(tehon(k, t2, y2, FUMI, 0.97), y2)
    for n in names:
        z = cut(toiki(b, *SOFTS[n])); z = z / level(z) * 0.1
        if a is not None: z = np.concatenate([a / level(a) * 0.1, np.zeros(int(24000 * 0.32)), z * 0.8])  # 息まじりのほうを、2dB だけ小さく
        put(f"{n}-{k}", z)

def kid(c, k):
    t, y = KID[k]; sad = k in SAD
    if c == "A": return put(f"A-{k}", utsusu(tehon(k, t, y, RASE_SAD if sad else RASE, 1.2), y, 0.5, 0.92))
    if c == "B": return put(f"B-{k}", utsusu(tehon(k, t, y, RASE if "？" in t else FUMI, 1.02), y, 0, 0.9 if "？" in t else 1.0))  # B の手本は、質問の終わりが上がらない
    put(f"C-{k}", tehon(k, t, y, RASE_SAD if sad else RASE, 1.15, sr=44100), 44100)
def mochi(c, k):
    flat = k == "m_handan"; t, y = KID["handan"] if flat else MOCHI[k]; af = KIKAI if flat else ""
    if c in "12": x = otona(utsusu(tehon(k, t, y, KEI, 1.0), y, -0.5, 0.95), *((-8.0, 0.87) if c == "1" else (-12.0, 0.82)), flat)
    elif c == "3": x = otona(tehon(k, t, y, RASE, 1.1), -7.5, 0.86, flat)
    elif c == "4": x = tehon(k, t, y, FUMI, 1.0, sr=24000 if flat else 44100); x = otona(x, 0, 1, True) if flat else x
    put(f"{c}-{k}", x, 44100 if c == "4" and not flat else 24000, af)

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True); M = [*MOCHI, "m_handan"]
    jobs = [(kid, c["id"], k) for c in KIDS for k in KID] + [(mochi, c["id"], k) for c in MOCHIS for k in M]
    jobs += [(soft, k, list(SOFTS)) for k in SOFT]
    if len(sys.argv) > 1: jobs = [j for j in jobs if any(f"{j[1]}-{j[2]}".startswith(x) for x in sys.argv[1].split(","))]
    with ThreadPoolExecutor(4) as ex: list(ex.map(lambda j: j[0](j[1], j[2]), jobs))
    d = dict(kids=KIDS, mochis=MOCHIS, lines={k: t for k, (t, _) in {**KID, **MOCHI, "m_handan": KID["handan"]}.items()})
    open(OUT + "list.js", "w", encoding="utf-8").write(f"// 案内と望月の声の聞きくらべ（tools/voice/nia.py が書き出す。手で直さない）\nvar NIA_VOICE = {json.dumps(d, ensure_ascii=False)};\n")
    print(len(jobs), "本")
