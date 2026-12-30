# 案内（AI）の音のもと：電子の音だけで、やわらかく・低め。録音の楽器は使わない
#   2026/12/30 nitoka「太鼓の音、AIっぽくないんだけど…笑」→ 案内の音から、太鼓を全部なくした
import numpy as np
from sfx_design import SR, bp, lp, noise, reverb, sine

R = np.random.default_rng(11)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
CHORD = [44, 51, 58, 65, 70]  # 低くて、明るくも暗くもない和音（A♭・E♭・B♭・F・B♭）


def env(n, atk, rel, hold=0.0):  # ふわっと出て、ふわっと消える（秒）
    t = np.arange(n) / SR
    return np.clip(t / atk, 0, 1) ** 1.6 * np.exp(-np.clip(t - atk - hold, 0, None) / rel)


def tone(f, sec, kind="koe", f1=None):
    """一つの音（ステレオ）。koe … 声のような電子音　kikai … 機械のうなり　garasu … ガラスのような澄んだ音。f1 … 終わりの高さ"""
    n = int(sec * SR); t = np.arange(n) / SR; u = np.linspace(0, 1, n); out = np.zeros((n, 2))
    base = f * (np.ones(n) if f1 is None else (f1 / f) ** (u * u * (3 - 2 * u)))
    for ch, det in ((0, -0.0022), (1, 0.0022), (0, 0.0011), (1, -0.0011)):
        ph = 2 * np.pi * np.cumsum(base * (1 + det + 0.0016 * np.sin(2 * np.pi * (4.6 + det * 90) * t + det * 900))) / SR
        x = np.zeros(n)
        if kind == "koe":  # 「う」から「あ」へ、口がひらく
            o = u ** 0.6; F1, F2 = 310 + 330 * o, 720 + 420 * o
            for h in range(1, int(min(26, 3300 / max(f, f1 or f))) + 1):
                q = base * h; a = np.exp(-(((q - F1) / 150) ** 2)) + 0.5 * np.exp(-(((q - F2) / 210) ** 2)) + 0.12 * np.exp(-(((q - 2500) / 420) ** 2)) + 0.10 / h
                x += a * np.sin(ph * h + h * 1.7)
        elif kind == "kikai":
            x = np.sin(ph + (1.5 * np.exp(-t * 2.2) + 0.35) * np.sin(ph * 1.0015)) + 0.35 * np.sin(2 * ph + 0.8 * np.sin(ph * 0.5))
        else:
            for r, g, d in ((1, 1, 0.5), (2.003, 0.42, 1.2), (2.98, 0.16, 2.4), (4.1, 0.05, 4)): x += g * np.exp(-t * d) * np.sin(ph * r)
        out[:, ch] += x
    return out / max(1e-9, np.abs(out).max())


def add(buf, x, at, g, pan=0.0):
    i = int(at * SR); n = min(len(x), len(buf) - i)
    if n > 0: buf[i:i + n] += (x[:n] if x.ndim == 2 else x[:n, None]) * g * np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)]) * 1.414


def bloom(kind, sec=2.6, chord=CHORD, atk=0.05):
    """和音が、低いほうから順に、ふわっとひらく。いちばん下に、体で感じる低い音"""
    n = int(sec * SR); out = np.zeros((n, 2))
    for i, m in enumerate(chord):
        at = 0.016 * i; k = int((sec - at) * SR); x = tone(hz(m), k / SR, kind); add(out, x * env(len(x), atk + 0.02 * i, 0.75 - 0.05 * i, 0.12)[:, None], at, 0.9 / (1 + 0.32 * i), (-1) ** i * 0.12 * i)
    s = sine(52, sec)
    s = s[:, 0] if s.ndim == 2 else s; add(out, s[:n] * env(min(len(s), n), 0.035, 0.42), 0, 0.85)
    a = bp(noise(sec), 500, 2600)[:n]; out += a / np.abs(a).max() * (env(n, 0.03, 0.16) * 0.22)[:, None]  # 空気が動く
    return out / np.abs(out).max()


def rise(sec, kind, m0=32, m1=44):
    """眠っていた機械が起きあがる：うなりが、終わりに近づくほど急に大きく・明るくなる"""
    n = int(sec * SR); u = np.linspace(0, 1, n); out = np.zeros((n, 2))
    for m, g in ((m0, 1), (m0 + 7, 0.7), (m0 + 12, 0.6)): out += tone(hz(m), sec, "kikai" if kind == "garasu" else kind, hz(m + m1 - m0)) * g
    dark, light = lp(out, 260), lp(out, 1900); w = (u ** 2.4)[:, None]; out = dark * (1 - w) + light * w
    return out / np.abs(out).max() * ((np.exp(3.6 * u) - 1) / (np.exp(3.6) - 1) * np.clip((1 - u) * sec / 0.05, 0, 1))[:, None]


def dust(sec, count, kind, power, bright=1.0):
    """情報の粒：和音の高さの、ごく短い音のかけら。だんだん詰まる（電子音っぽくならないよう、うすく）"""
    out = np.zeros((int((sec + 0.2) * SR), 2)); src = {m: tone(hz(m), 0.12, "garasu" if kind == "garasu" else "koe") for m in (58, 63, 65, 70, 75)}
    for _ in range(count):
        w = 1 - (1 - R.random()) ** power if power > 0 else R.random() ** -power
        n = int(R.uniform(0.02, 0.05) * SR); x = src[int(R.choice(list(src)))][:n] * np.hanning(n)[:, None]; add(out, x, sec * w, (0.25 + 0.75 * w) if power > 0 else (1 - w) ** 1.5, float(R.uniform(-1, 1)))
    return lp(out, 1900 * bright)
