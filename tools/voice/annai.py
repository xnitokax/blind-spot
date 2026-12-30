# 案内（千里眼）の声の聞きくらべを作る：python3 tools/voice/annai.py → docs/voice/annai/*.mp3・list.js（ページは docs/annai-voice.html）
#   2026/12/30 nitoka「案内の声さ、癒し系の声に変えるのって物語に支障きたす？」「かわいい男の子ってどうなん？」「聞きくらべを作って」
#   先に VOICEVOX を立てる（localhost:50021）。読みは tools/voice/yomi.json で確かめたものだけを使う。新しい台詞は YOMI に、かなで書く
import json, os, subprocess, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT, API = R + "/docs/voice/annai/", "http://localhost:50021"
Y = json.load(open(R + "/tools/voice/yomi.json", encoding="utf-8")); YOMI = {**Y["ok"], **Y["fix"]}
YOMI["あ、僕です。小学生のころの。家のビデオから、作りました。予算がなくて。"] = "ア'、ボ'クデ_ス、ショオガ_ク'セエノ/コ'ロノ、イエノ'/ビ'デオカラ、_ツクリマ'_シタ、ヨサンガ'/ナ'_クテ"
YOMI["9歳なので。"] = "キュ'ウサイナノデ"
# 声：id, 名前, 型（ふつう・うれしい・ふるえる）, 抑揚, 速さ, 高さ
CAND = [
    ("a", "白上虎太郎", "わーい", dict(calm=32, happy=32, nervous=33), 0.86, 0.95, 0.0),
    ("b", "満別花丸", "ボーイ", dict(calm=73, happy=73, nervous=73), 1.08, 0.97, 0.0),
    ("c", "琴詠ニア", "", dict(calm=74, happy=74, nervous=74), 1.05, 0.98, 0.0),
    ("d", "白上虎太郎", "ふつう", dict(calm=12, happy=32, nervous=33), 1.1, 0.97, 0.1),
    ("e", "栗田まろん", "", dict(calm=67, happy=67, nervous=67), 1.1, 0.95, 0.1),
    ("now", "玄野武宏", "", dict(calm=11, happy=39, nervous=41), 1.12, 0.97, 0.0),
]
LINES = [
    ("mijika", "すごく、身近なものですよ。みなさん、一つずつ持ってます。", "calm"),
    ("annai", "申し遅れました。案内です。", "calm"),
    ("omotta", "そう言うと思ってました。", "calm"),
    ("okoku", "1億2千万人ぶん、聞いてきましたから。", "calm"),
    ("yobi", "呼びました？", "happy"),
    ("handan", "正しい判断だと思います。", "calm"),
    ("kesu", "消されてるんです。だから、もうありません。", "calm"),
    ("tomete", "止めてほしいって、言われなかったので。", "calm"),
    ("mienai", "そこだけ、見えないんです。", "nervous"),
    ("okosu", "望月 透ですね。いま、起こします。", "calm"),
]
# 大人の望月（いまの声のまま）。handan だけは、最後の章の、機械になった声
MOCHI = [("m_hai", "……はい。望月です。", 1), ("m_boku", "あ、僕です。小学生のころの。家のビデオから、作りました。予算がなくて。", 1), ("m_kyu", "9歳なので。", 1), ("m_handan", "正しい判断だと思います。", 0)]

def post(p, q, b=None):
    return urllib.request.urlopen(urllib.request.Request(f"{API}{p}?{urllib.parse.urlencode(q)}", data=json.dumps(b).encode() if b is not None else b"", method="POST", headers={"Content-Type": "application/json"})).read()

def make(name, text, sp, into, speed, pitch, pause=1.15, af=""):
    q = json.loads(post("/audio_query", dict(text=text, speaker=sp)))
    q["accent_phrases"] = json.loads(post("/accent_phrases", dict(text=YOMI[text], speaker=sp, is_kana="true")))
    q.update(kana=YOMI[text], intonationScale=into, speedScale=speed, pitchScale=pitch, pauseLengthScale=pause, prePhonemeLength=0.04, postPhonemeLength=0.18)
    wav = post("/synthesis", dict(speaker=sp), q)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", "pipe:0", "-af", af + "loudnorm=I=-18:TP=-1.5", "-ac", "1", "-ar", "24000", "-b:a", "64k", f"{OUT}{name}.mp3"], input=wav, check=True)

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    jobs = [(f"{c[0]}_{k}", t, c[3][m], 1.05 if m == "nervous" else c[4], 0.93 if m == "nervous" else c[5], c[6]) for c in CAND for k, t, m in LINES]
    jobs += [(k, t, 11, 1.12 if h else 0, 0.97 if h else 1.08, 0.0, 1.15 if h else 0.5, "" if h else "highpass=f=380,lowpass=f=2300,") for k, t, h in MOCHI]
    with ThreadPoolExecutor(3) as ex: list(ex.map(lambda j: make(*j), jobs))
    json.dump(dict(cand=[dict(id=c[0], name=c[1], kata=c[2]) for c in CAND], lines=[[k, t] for k, t, _ in LINES], mochi=[[k, t] for k, t, _ in MOCHI]), open(OUT + "list.js", "w", encoding="utf-8"), ensure_ascii=False)
    s = open(OUT + "list.js", encoding="utf-8").read(); open(OUT + "list.js", "w", encoding="utf-8").write(f"// 案内の声の聞きくらべ（tools/voice/annai.py が書き出す。手で直さない）\nvar ANNAI_VOICE = {s};\n")
    print(len(jobs), "本")
