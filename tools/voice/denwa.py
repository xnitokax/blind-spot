# 三部の証拠「タクシーの電話」の録音を作る：python tools/voice/denwa.py → docs/sfx/rec/taxi-1.mp3・taxi-2.mp3・kagi.mp3
#   2027/1/1 nitoka「タクシーを呼んだってのが、証拠になってない。何か音がしてるとか、別の証拠が必要。」
#   受付 VOICEVOX:九州そら・運転手 VOICEVOX:玄野武宏（どちらも、名前を書けば商用可）、望月は nia_koe.py と同じ作り方
#   後ろの音：機械の部屋の低いうなりと、鍵のかかる「ガシャン」。どちらも、ここで計算して作る（素材は使っていない）
#   最後に、電話の音にする（300〜3400Hz）。歪ませる処理は使わない
import json, os, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfiltfilt, fftconvolve
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nia, nia_koe
SR, OUT = 24000, nia.R + "/docs/sfx/rec/"; os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(914)
band = lambda x, lo, hi, o=4: sosfiltfilt(butter(o, [lo, hi], "bandpass", fs=SR, output="sos"), x)

def vv(text, speaker, speed=1.0, pitch=0.0, into=1.0, kana=None):
    q = json.loads(nia.post(nia.VV, "/audio_query", dict(text=text, speaker=speaker)))
    if kana: q["accent_phrases"] = json.loads(nia.post(nia.VV, "/accent_phrases", dict(text=kana, speaker=speaker, is_kana="true")))
    print(text, "→", "".join(m["text"] for a in q["accent_phrases"] for m in a["moras"]))
    q.update(speedScale=speed, pitchScale=pitch, intonationScale=into, prePhonemeLength=0.05, postPhonemeLength=0.05); return nia.wav(nia.post(nia.VV, "/synthesis", dict(speaker=speaker), q), SR)
def mochi(text, y):  # 手本の音声AIは「帝和」を読みまちがえるので、かなで渡す
    return nia.otona(nia_koe.base(dict(who="望", text=text, read=text.replace("帝和", "テーワ"), kana=y)), -12.0, 0.82)

def hit(f0, dec, bright, sec=1.2):
    """金属がぶつかる音：倍音のそろわない響きを重ねる"""
    t = np.arange(int(SR * sec)) / SR; x = np.zeros_like(t)
    for k, r in enumerate([1, 1.58, 2.24, 2.92, 3.76, 4.58, 5.41, 6.73]):
        x += np.sin(2 * np.pi * f0 * r * t + rng.uniform(0, 6.28)) * np.exp(-t / (dec / (1 + 0.45 * k))) * bright ** k
    n = band(rng.standard_normal(len(t)), 500, 5200) * np.exp(-t / 0.018) * 0.9
    return (x * 0.5 + n) * np.minimum(1, t / 0.0015)
def room(x, sec=1.1, wet=0.32):
    t = np.arange(int(SR * sec)) / SR; ir = band(rng.standard_normal(len(t)), 180, 4200) * np.exp(-t / (sec / 5)); ir /= np.sqrt((ir ** 2).sum())
    return np.concatenate([x, np.zeros(len(ir) - 1)]) + wet * fftconvolve(x, ir)
def gashan():
    """「ガ」（かんぬきが走る）→「シャン」（受けに入って、扉と棚がふるえる）"""
    x = np.zeros(int(SR * 1.6)); add = lambda y, at, g: x.__setitem__(slice(int(at * SR), int(at * SR) + len(y[: len(x) - int(at * SR)])), x[int(at * SR): int(at * SR) + len(y[: len(x) - int(at * SR)])] + g * y[: len(x) - int(at * SR)])
    add(hit(196, 0.09, 0.62), 0.0, 0.75); add(hit(262, 0.05, 0.7), 0.045, 0.35)
    add(hit(147, 0.26, 0.74), 0.135, 1.0); add(hit(523, 0.34, 0.8), 0.142, 0.34)
    s = band(rng.standard_normal(len(x)), 1400, 5200); t = np.arange(len(x)) / SR - 0.14; add(s * np.where(t > 0, np.exp(-np.maximum(t, 0) / 0.10), 0), 0, 0.30)  # 「シャ」
    y = room(x); return y / np.abs(y).max()
def hum(n):
    """機械の部屋の、低いうなりと風"""
    t = np.arange(n) / SR; x = sum(np.sin(2 * np.pi * f * t + p) * g for f, p, g in [(120, 0, 0.5), (240, 1, 0.34), (361, 2, 0.26), (487, 4, 0.12)]) + band(rng.standard_normal(n), 250, 1800, 2) * 0.9
    return x / np.sqrt((x ** 2).mean())

lev = lambda x, db: x / np.sqrt((x[np.abs(x) > 0.02 * np.abs(x).max()] ** 2).mean()) * 10 ** (db / 20)
def phone(x):
    y = band(x, 300, 3400, 6); return y
def lay(parts, tail=0.5):
    """(秒, 音) を並べる"""
    n = int(max(a + len(x) / SR for a, x in parts) * SR + tail * SR); y = np.zeros(n)
    for a, x in parts: i = int(a * SR); y[i:i + len(x)] += x
    return y
def save(name, x):
    x = x * min(1, 0.89 / np.abs(x).max()); f = int(SR * 0.05); x[:f] *= np.linspace(0, 1, f); x[-4 * f:] *= np.linspace(1, 0, 4 * f)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-b:a", "64k", OUT + name + ".mp3"], input=x.astype(np.float32).tobytes(), check=True); print(name, f"{len(x) / SR:.2f}秒")

if __name__ == "__main__":
    U1, K1 = vv("はい、配車センターです。", 16, 1.06), mochi("1時半ごろに、1台お願いします。帝和の本社前です。", "イチジハ'ンゴロニ、イチ'ダイ/オネガイシマ'ス、テエワノ'/ホンシャマ'エデス")
    U2, K2a, K2b = vv("お車、着きました。本社前です。", 11, 1.04, -0.02), mochi("すみません。", "スミマセ'ン"), mochi("もう少し、待ってください。", "モオスコ'シ、マ'ッテクダサイ")
    G = gashan(); save("kagi", lev(G, -15)); cue = {}
    def call(name, who, body):
        """相手の声 → 望月の声（望月の側だけ、うなりと鍵の音が入る）"""
        L = [(0.35, lev(who, -20))]; a = 0.35 + len(who) / SR + 0.35; c = [0.35, round(a, 2)]
        for kind, x, gap in body:
            a += gap; L.append((a, lev(x, -20 if kind == "v" else -17.5)));
            if kind == "g": c.append(round(a, 2)); a += 0.55 if x is G else 0
            else: a += len(x) / SR
        y = lay(L); y += hum(len(y)) * 10 ** (-43 / 20); save(name, phone(y)); cue[name] = c
    call("taxi-1", U1, [("v", K1, 0), ("g", G, 0.18)])
    call("taxi-2", U2, [("v", K2a, 0), ("g", G, 0.05), ("v", K2b, 0.25)])
    print(json.dumps(cue))
