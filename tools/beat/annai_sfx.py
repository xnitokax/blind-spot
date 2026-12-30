# =========================================================
#  三部のはじまり：1億2千万人の「次の一言」が読み込まれて、案内の一人の声になる音（docs/js/annai.js の時刻 T とそろえる）
#    2026/12/29 nitoka「もっと次の一言、を出して、それが加速度的に、読み込まれていって」
#    0.70 秒 一人ずつの声がぽつぽつ → 半分（3.6 秒あたり）まで、何を言っているか聞きとれる → 間が詰まって、ざわめきになる → 5.90 秒 ぜんぶの声が一つに吸いこまれる → 一瞬しずまって → 6.75 秒 低くやわらかい一打。このあと、案内が一人の声で名のる
#      （2026/12/30 nitoka「もうちょっとAIで人の声するのさ、今最初だけだけど、もうちょい長くてもいいかも？半分くらいまで？」。前は、同時に鳴る「わっと広がる音」に、1.7 秒から声が埋もれていた）
#    声：VOICEVOX（三部に出ている4人。クレジットは画面に出ている）。先にエンジンを立てておく（localhost:50021）
#    楽器：VCSL（CC0）と、ここで作った風だけ
#    使い方：python3 -I tools/beat/annai_sfx.py <jRhodes3c のフォルダ> <VCSL のフォルダ> → docs/sfx/annai-1.mp3 と、sfx-list.js の annai
# =========================================================
import io, json, os, re, subprocess, sys, urllib.parse, urllib.request
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sfx_design as D
from sfx_design import SR, bp, fade, hp, lp, noise, pad, reverb, sub, vc
import pyloudnorm, soundfile as sf
from scipy.signal import resample_poly

JS = open("docs/js/annai.js", encoding="utf-8").read()
SAY = re.findall(r'"([^"]+)"', JS.split("const SAY = [", 1)[1].split("];", 1)[0])
WORDS, SUCK, LAND = [float(re.search(rf"const T = {{.*?\b{k}: ([\d.]+)", JS).group(1)) for k in ("words", "suck", "land")]
TIMES, t, d = [], WORDS, 0.5
while len(TIMES) < 640:
    TIMES.append(t); t += d; d *= 0.887 if d > 0.022 else 0.981
WHO = [11, 39, 41, 94, 97, 98, 53, 53, 23, 24, 26]  # 玄野武宏・中部つるぎ・麒ヶ島宗麟・WhiteCUL
R = np.random.default_rng(7)
END = 9.35
HALF = 3.9  # ここまでに言いはじめる声は、一人ずつ聞きとれるように


def post(p, q, body=None):
    r = urllib.request.Request(f"http://localhost:50021{p}?" + urllib.parse.urlencode(q), data=json.dumps(body).encode() if body is not None else None, method="POST", headers={"Content-Type": "application/json"})
    return urllib.request.urlopen(r).read()


def speak(text, who, pitch, speed):
    q = json.loads(post("/audio_query", {"text": text, "speaker": who}))
    q.update(pitchScale=pitch, speedScale=speed, intonationScale=1.15, prePhonemeLength=0.02, postPhonemeLength=0.05, outputSamplingRate=24000, outputStereo=False)
    x, r = sf.read(io.BytesIO(post("/synthesis", {"speaker": who}, q)))
    x = resample_poly(x, SR // 300, r // 300)
    return x / (np.sqrt(np.mean(x ** 2)) + 1e-9) * 0.1


def put(buf, x, at, g, pan):
    i = int(at * SR); n = min(len(x), len(buf) - i)
    if n <= 0:
        return
    buf[i:i + n, 0] += x[:n] * g * np.cos((pan + 1) * np.pi / 4)
    buf[i:i + n, 1] += x[:n] * g * np.sin((pan + 1) * np.pi / 4)


# 一人ずつの声：一言に二人ぶん（ちがう人・ちがう高さ）
V = [[speak(s, int(WHO[(i * 5 + k * 4) % len(WHO)]), float(R.uniform(-0.09, 0.03)), float(R.uniform(1.0, 1.2))) for k in range(2)] for i, s in enumerate(SAY)]
dry, crowd = np.zeros((int(END * SR), 2)), np.zeros((int(END * SR), 2))
for i, at in enumerate(TIMES[:260]):
    if at > SUCK - 0.05:
        break
    x = V[i % len(SAY)][(i // len(SAY)) % 2]
    near = at < HALF
    # 近い声は、右・左と交互に置く。「わっと広がる音」が大きいあいだ（1.7〜3.8 秒）は、声も持ちあげる
    lift = 1 + 3.4 * np.clip((at - 1.1) / 0.6, 0, 1)
    j = i - sum(q < HALF for q in TIMES)
    put(dry if near else crowd, x, at, lift if near else 0.9 * 0.95 ** j + 0.14, (0.55 if i % 2 else -0.55) * float(R.uniform(0.4, 1.3)) if near else float(R.uniform(-0.8, 0.8)))
# ざわめき：同じ声を何重にも。だんだん濃くなって、吸いこまれる所で一つになる
for k in range(620):
    at = 3.3 + (LAND - 3.35) * (1 - R.random() ** 2.2)
    x = V[int(R.integers(len(SAY)))][int(R.integers(2))]
    a = int(R.integers(0, max(1, len(x) - SR // 3))); x = fade(np.stack([x[a:a + SR // 2]] * 2, 1), 40, 120)[:, 0]
    put(crowd, x, at, 0.055, float(R.uniform(-1, 1)))
m = bp(dry, 170, 5200) * 0.9 + bp(dry, 1100, 3600) * 0.7 + reverb(bp(dry, 250, 3000), 1.2, 1.0, 2400)[:len(dry)] * 0.16
c = bp(crowd, 200, 3800); c = c * 0.75 + reverb(c, 1.6, 1.0, 2200)[:len(c)] * 0.35
T = np.arange(len(m)) / SR
swell = 1 + 1.7 * np.clip((T - 3.6) / (LAND - 3.6), 0, 1) ** 2.2
gate = np.clip((LAND - 0.055 - T) / 0.03, 0, 1)  # 一打の直前で、ふっと消える
m = (m + 1.75 * c * swell[:, None]) * gate[:, None]
# 吸いこみ：下から持ちあがる風。最後に急に近づく
n = int((LAND - 0.05 - 4.3) * SR); w = bp(noise(n / SR), 160, 1100)[:n]
u = np.linspace(0, 1, n); w = w / np.abs(w).max() * (u ** 4.2)[:, None]
m[int(4.3 * SR):int(4.3 * SR) + n] += w * 0.36
# 一打：広い部屋の、やわらかい太鼓。小さいスピーカーでも聞こえるよう、中くらいの高さを少し足す
norm = lambda x: x / max(1e-9, np.abs(x).max())
hit = np.zeros((int(2.6 * SR), 2))
for x, g in ((lp(vc("Membranophones/Struck Membranophones/Bass Drum 2", "hit_mf1", None, 0), 1300), 0.62), (lp(vc("Membranophones/Struck Membranophones/Frame Drum", "HDrumL_Hit_v3"), 1500), 0.4), (sub(64, 42, 1.2), 0.26)):
    x = norm(x)[:len(hit)]; hit[:len(x)] += x * g
h = norm(bp(np.tanh(norm(hit) * 4), 280, 1400)); hit = reverb(hit + fade(h, 9, 0) * 0.22, 2.4, 0.4, 1500)
i = int(LAND * SR); k = min(len(hit), len(m) - i); m[i:i + k] += norm(hit)[:k] * 0.95
m = fade(m, 5, 500)
meter = pyloudnorm.Meter(SR)
m *= 10 ** ((-18 - meter.integrated_loudness(m)) / 20)
m = np.where(np.abs(m) > 0.7, np.sign(m) * (0.7 + 0.25 * np.tanh((np.abs(m) - 0.7) / 0.25)), m)
wav = os.path.join(D.OUT, "_annai-1.wav")
sf.write(wav, m.astype(np.float32), SR, subtype="PCM_16")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-c:a", "libmp3lame", "-b:a", "112k", os.path.join(D.OUT, "annai-1.mp3")], check=True)
os.remove(wav)
txt = open(D.LIST, encoding="utf-8").read()
head, rest = txt.split("window.SFX_LIST = ", 1)
meta = json.loads(rest.rstrip().rstrip(";"))
meta["annai"] = [{"n": "1", "name": "みんなの一言が重なって、一人の声になる", "file": f"sfx/annai-1.mp3?v={D.VER}", "sec": round(len(m) / SR, 2)}]
# 「わっと広がる音」（nitoka が選んだ human-2）：ゲームでは元のまま鳴らす。声とぶつかる高さ（1〜3.8kHz）だけ、声のあいだゆずる版も、聞きくらべに並べる
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", os.path.join(D.OUT, "human-2.mp3"), "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"], capture_output=True).stdout
H = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)
from scipy.signal import butter, sosfiltfilt
mid = sosfiltfilt(butter(2, [1000, 3800], "band", fs=SR, output="sos"), H, axis=0)
tt = np.arange(len(H)) / SR; dip = np.clip((tt - 1.3) / 0.5, 0, 1) * np.clip((4.3 - tt) / 0.5, 0, 1)
H2 = H - mid * (0.68 * dip)[:, None]
sf.write(wav, H2.astype(np.float32), SR, subtype="PCM_16")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-c:a", "libmp3lame", "-b:a", "112k", os.path.join(D.OUT, "hiroga-2.mp3")], check=True); os.remove(wav)
old = next(x for x in meta["human"] if x["n"] == "2")
meta["hiroga"] = [{"n": "1", "name": "わっと広がる（元のまま）", "file": old["file"], "sec": old["sec"]}, {"n": "2", "name": "わっと広がる（みんなの声のあいだだけ、声とぶつかる高さをゆずる）", "file": f"sfx/hiroga-2.mp3?v={D.VER}", "sec": old["sec"]}]
open(D.LIST, "w", encoding="utf-8").write(head + "window.SFX_LIST = " + json.dumps(meta, ensure_ascii=False, indent=1) + ";\n")
F = np.abs(np.fft.rfft(m.mean(1))) ** 2; f = np.fft.rfftfreq(len(m), 1 / SR)
print("長さ", len(m) / SR, "LUFS", round(meter.integrated_loudness(m), 1), "山", round(20 * np.log10(np.abs(m).max()), 1), "2kHzより上", round(10 * np.log10(F[f > 2000].sum() / F.sum()), 1), "5kHzより上", round(10 * np.log10(F[f > 5000].sum() / F.sum()), 1))
for a in np.arange(0, END, 0.5):
    q = m[int(a * SR):int((a + 0.5) * SR)]; print(f"{a:3.1f}秒 {20 * np.log10(np.sqrt(np.mean(q ** 2)) + 1e-9):6.1f}dB", end="  ")
print()
# 同時に鳴る「わっと広がる音」と、声の聞きとりやすい高さ（1〜3.4kHz）でくらべる。声のほうが大きければ、聞こえる
h = H2.mean(1)
print("わっと広がる音の大きさ　元", round(meter.integrated_loudness(H), 1), "→", round(meter.integrated_loudness(H2), 1), "LUFS")
a, b = bp(np.stack([m.mean(1)] * 2, 1), 1000, 3400)[:, 0], bp(np.stack([h] * 2, 1), 1000, 3400)[:, 0]
pk = lambda x, s: 20 * np.log10(np.percentile(np.abs(x[int(s * SR):int((s + 0.4) * SR)]), 90) + 1e-5)
c = bp(np.stack([H.mean(1)] * 2, 1), 1000, 3400)[:, 0]
for n_, y in (("元の音", c), ("ゆずる版", b)): print("声 −", n_, "（1〜3.4kHz）", " ".join(f"{s:.1f}秒:{pk(a, s) - pk(y, s):+.0f}" for s in np.arange(0.8, 4.5, 0.4)))
