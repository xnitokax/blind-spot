# 写しの声を VOICEVOX で作る（三部）
#   エンジンを立てる：docker run -d -p 50021:50021 voicevox/voicevox_engine:cpu-latest
#   使い方：python3 tools/voice/gen.py docs/voice/test tools/voice/test.json
#   段（崩した数）0 は抑揚なし（AI の棒読み）→ 4 で感情の型。声ごとの規約は voice-test.html の下に
import json, tempfile, urllib.request, urllib.parse, subprocess, os, sys
API = "http://localhost:50021"
OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)

def post(path, params, body=None):
    url = API + path + "?" + urllib.parse.urlencode(params)
    data = json.dumps(body).encode() if body is not None else b""
    req = urllib.request.Request(url, data=data, method="POST", headers={"Content-Type": "application/json"})
    return urllib.request.urlopen(req).read()

# 段（人間に近づく度合い）ごとの話し方。0 は抑揚なし（AI の写し）、4 で感情の型
STAGE = {
    0: dict(intonation=0.0, speed=1.04, pause=0.55, pitch=0.0),
    1: dict(intonation=0.35, speed=1.02, pause=0.75, pitch=0.0),
    2: dict(intonation=0.75, speed=1.0, pause=0.95, pitch=0.0),
    3: dict(intonation=1.05, speed=1.0, pause=1.1, pitch=0.0),
    4: dict(intonation=1.3, speed=0.98, pause=1.25, pitch=0.0),
}

def synth(text, style, stage, name, tweak=None):
    q = json.loads(post("/audio_query", {"text": text, "speaker": style}))
    s = dict(STAGE[stage]); s.update(tweak or {})
    q["intonationScale"] = s["intonation"]
    q["speedScale"] = s["speed"]
    q["pitchScale"] = s["pitch"]
    q["pauseLengthScale"] = s["pause"]
    q["prePhonemeLength"] = 0.05
    q["postPhonemeLength"] = 0.25
    q["volumeScale"] = 1.0
    wav = post("/synthesis", {"speaker": style}, q)
    wp = os.path.join(tempfile.gettempdir(), f"vv_{name}.wav")
    open(wp, "wb").write(wav)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wp, "-af", "loudnorm=I=-18:TP=-2", "-ac", "1", "-ar", "24000", "-b:a", "48k", f"{OUT}/{name}.mp3"], check=True)

cfg = json.load(open(sys.argv[2], encoding="utf-8"))
for c in cfg["cands"]:
    st = c["styles"]
    for i, ln in enumerate(cfg["lines"][c["who"]]):
        style = st.get(ln["mood"], st["calm"])
        synth(ln["t"], style, ln["stage"], f'{c["id"]}_{i}', c.get("tweak", {}).get(str(ln["stage"])))
    print("done", c["id"])
