// =========================================================
//  三部の曲の仕上げ（Studio One のステム → ゲームで流す mp3）
//    2026/12/24 nitoka「もっと音きれいになったりするんかな？…インストロメンタルを変えるしかないんかな？」
//                     「わーんとかのゆがみも入ってるんだよね。最初の部分が明けたらクリアになるとか？
//                       いっぱい使ってもいいからオシャレでゲームに合う感じで頼む。」
//    やること
//      - 前奏（1〜4小節）：こもった音から、だんだん晴れてクリアになる（揺れも大きめから落ち着く）
//      - 本編（5〜16小節 → 1〜4小節 の16小節）：輪にして鳴らす。ゲームは前奏のあと、ここだけを回す
//      - テープの揺れ（わーん）：ゆっくりの揺れ＋細かい揺れ。輪の長さで割り切れる速さにして、つなぎ目で途切れない
//      - 部屋の響き・テープの温かさ・高いほうを少し丸める
//    使い方（Node だけで動く。mp3 にするには、動かすフォルダで npm i @breezystack/lamejs）
//      node finish.mjs <ステムのフォルダ> <出力フォルダ>
//    ステムは Studio One の「ステムをエクスポート」（トラック・ソングスタート/エンド間）で書き出したもの
//      "skylady-flow_tones - Rhodes (E.Piano).wav" など。節は "Tone xxx (...)" の数だけ候補を作る
// =========================================================
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const BPM = 99;
const BAR = (4 * 60) / BPM;
// 長さ：--loop 68 --straight で長い版（skylady_long.py）。指定がなければ短い版（16小節を 5〜16 → 1〜4 に並べ替えて回す）
const ARGS = process.argv.slice(2);
const opt = (k, d) => { const i = ARGS.indexOf(k); return i < 0 ? d : ARGS[i + 1]; };
const LOOP_BARS = +opt("--loop", 16);
const INTRO_BARS = +opt("--intro", 4); // --intro 8：長い入り（long_intro.py。2026/12/31 nitoka「BGMの入りの部分を作った方がいいかな。」）
const STRAIGHT = ARGS.includes("--straight");
const OUT_NAME = opt("--name", null);

// ---------- WAV ----------
function readWav(file) {
  const b = fs.readFileSync(file);
  let p = 12, fmt = null, data = null;
  while (p + 8 <= b.length) {
    const id = b.toString("ascii", p, p + 4), n = b.readUInt32LE(p + 4);
    if (id === "fmt ") fmt = { tag: b.readUInt16LE(p + 8), ch: b.readUInt16LE(p + 10), sr: b.readUInt32LE(p + 12), bits: b.readUInt16LE(p + 22) };
    if (id === "data") data = b.subarray(p + 8, p + 8 + n);
    p += 8 + n + (n & 1);
  }
  const bps = fmt.bits / 8, frames = Math.floor(data.length / (bps * fmt.ch));
  const ch = Array.from({ length: 2 }, () => new Float32Array(frames));
  for (let i = 0; i < frames; i++) for (let c = 0; c < 2; c++) {
    const o = (i * fmt.ch + Math.min(c, fmt.ch - 1)) * bps;
    let v;
    if (fmt.tag === 3) v = data.readFloatLE(o);
    else if (fmt.bits === 16) v = data.readInt16LE(o) / 32768;
    else if (fmt.bits === 24) v = data.readIntLE(o, 3) / 8388608;
    else v = data.readInt32LE(o) / 2147483648;
    ch[c][i] = v;
  }
  return { sr: fmt.sr, ch };
}
function writeWav(file, sr, [L, R]) {
  const n = L.length, b = Buffer.alloc(44 + n * 4);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 4, 4); b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(sr, 24);
  b.writeUInt32LE(sr * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4);
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4);
  }
  fs.writeFileSync(file, b);
}

// ---------- 道具 ----------
const st = n => [new Float32Array(n), new Float32Array(n)];
const slice = (s, a, b) => s.map(c => c.slice(a, b));
const rms = s => { let q = 0, n = 0; for (const c of s) for (const v of c) { q += v * v; n++; } return Math.sqrt(q / Math.max(1, n)); };
const peak = s => { let m = 0; for (const c of s) for (const v of c) m = Math.max(m, Math.abs(v)); return m; };
const addTo = (dst, src, g = 1, at = 0) => { for (let c = 0; c < 2; c++) for (let i = 0; i < src[c].length && at + i < dst[c].length; i++) dst[c][at + i] += src[c][i] * g; };
const scale = (s, g) => { for (const c of s) for (let i = 0; i < c.length; i++) c[i] *= g; return s; };

// 輪のまま処理する（後ろを前に足してから処理し、後半を取る。IIR や響きが、つなぎ目で途切れない）
function circ(s, fn) {
  const n = s[0].length;
  const two = s.map(c => { const d = new Float32Array(n * 2); d.set(c); d.set(c, n); return d; });
  const out = fn(two);
  return out.map(c => c.slice(n));
}

// 双二次フィルター（RBJ）
function coef(type, f, sr, q = 0.707, db = 0) {
  const w = (2 * Math.PI * Math.min(f, sr * 0.45)) / sr, cs = Math.cos(w), sn = Math.sin(w), al = sn / (2 * q), A = Math.pow(10, db / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === "lp") { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else if (type === "hp") { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else if (type === "hs") { const s2 = 2 * Math.sqrt(A) * al; b0 = A * ((A + 1) + (A - 1) * cs + s2); b1 = -2 * A * ((A - 1) + (A + 1) * cs); b2 = A * ((A + 1) + (A - 1) * cs - s2); a0 = (A + 1) - (A - 1) * cs + s2; a1 = 2 * ((A - 1) - (A + 1) * cs); a2 = (A + 1) - (A - 1) * cs - s2; }
  else if (type === "ls") { const s2 = 2 * Math.sqrt(A) * al; b0 = A * ((A + 1) - (A - 1) * cs + s2); b1 = 2 * A * ((A - 1) - (A + 1) * cs); b2 = A * ((A + 1) - (A - 1) * cs - s2); a0 = (A + 1) + (A - 1) * cs + s2; a1 = -2 * ((A - 1) + (A + 1) * cs); a2 = (A + 1) + (A - 1) * cs - s2; }
  else { b0 = 1 + al * A; b1 = -2 * cs; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cs; a2 = 1 - al / A; } // peak
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}
function filt(s, sr, type, f, q, db) {
  const [b0, b1, b2, a1, a2] = coef(type, f, sr, q, db);
  for (const c of s) { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < c.length; i++) { const x = c[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; c[i] = y; } }
  return s;
}
// 動く低域通過（前奏の「こもり → 晴れ」）
function sweepLP(s, sr, fAt, q = 0.8) {
  for (const c of s) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, k = null;
    for (let i = 0; i < c.length; i++) {
      if (i % 32 === 0) k = coef("lp", fAt(i / sr), sr, q);
      const [b0, b1, b2, a1, a2] = k, x = c[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y; c[i] = y;
    }
  }
  return s;
}

// 部屋の響き（Freeverb のつくり）
function reverb(s, sr, { room = 0.84, damp = 0.5, pre = 0.022 } = {}) {
  const k = sr / 44100, combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617], aps = [556, 441, 341, 225];
  const n = s[0].length, out = st(n), pd = Math.round(pre * sr);
  for (let c = 0; c < 2; c++) {
    const sp = c ? 23 : 0, inp = s[0].map((v, i) => (s[0][i] + s[1][i]) * 0.5);
    const acc = new Float32Array(n);
    for (const L0 of combs) {
      const L = Math.round((L0 + sp) * k), buf = new Float32Array(L); let p = 0, store = 0;
      for (let i = 0; i < n; i++) {
        const x = i >= pd ? inp[i - pd] : 0, y = buf[p];
        store = y * (1 - damp) + store * damp;
        buf[p] = x * 0.015 + store * room; p = (p + 1) % L; acc[i] += y;
      }
    }
    for (const L0 of aps) {
      const L = Math.round((L0 + sp) * k), buf = new Float32Array(L); let p = 0;
      for (let i = 0; i < n; i++) { const b = buf[p], x = acc[i]; acc[i] = -x + b; buf[p] = x + b * 0.5; p = (p + 1) % L; }
    }
    out[c] = acc;
  }
  return out;
}

// テープの揺れ（わーん）：読み出す位置を、ゆっくり・細かく揺らす
//   速さは「輪（16小節）の中に何回」で決める → つなぎ目でも揺れがそろう
const W1 = Math.round((20 * LOOP_BARS) / 16), W2 = Math.round((7 * LOOP_BARS) / 16), W3 = Math.round((233 * LOOP_BARS) / 16);
function wow(s, sr, t0, depth = 1, circular = false) {
  const n = s[0].length, LOOP = LOOP_BARS * BAR, base = 220, out = st(n);
  for (let i = 0; i < n; i++) {
    const t = t0 + i / sr, ph = (2 * Math.PI * (((t % LOOP) + LOOP) % LOOP)) / LOOP;
    const g = typeof depth === "function" ? depth(i / sr) : depth;
    const d = base + g * (46 * Math.sin(W1 * ph) + 20 * Math.sin(W2 * ph + 1.3)) + 1.1 * Math.sin(W3 * ph + 0.4);
    let r = i - d;
    if (circular) r = ((r % n) + n) % n; else if (r < 0) r = 0;
    const a = Math.floor(r), f = r - a, b = circular ? (a + 1) % n : Math.min(a + 1, n - 1);
    for (let c = 0; c < 2; c++) out[c][i] = s[c][a] * (1 - f) + s[c][b] * f;
  }
  return out;
}

// テープの温かさ（やわらかく頭をつぶす）
const TAPE = ARGS.includes("--tape"); // 前の仕上げ（わざと少し歪ませる）。2026/12/29 nitoka「BGMの音割れがひどいです」で、ふだんは使わない
function tape(s, drive = 1.25) { if (!TAPE) return s; const k = Math.tanh(drive); for (const c of s) for (let i = 0; i < c.length; i++) c[i] = Math.tanh(c[i] * drive) / k; return s; }

// まとめる（ゆるいコンプ）
function glue(s, sr, thr, ratio = 2) {
  const n = s[0].length, at = Math.exp(-1 / (0.012 * sr)), rl = Math.exp(-1 / (0.18 * sr));
  let e = 0;
  for (let i = 0; i < n; i++) {
    const x = Math.max(Math.abs(s[0][i]), Math.abs(s[1][i]));
    e = x > e ? at * e + (1 - at) * x : rl * e + (1 - rl) * x;
    const g = e > thr ? Math.pow(e / thr, 1 / ratio - 1) : 1;
    s[0][i] *= g; s[1][i] *= g;
  }
  return s;
}

// 山だけを下げる：先を見て、音量をなめらかに下げる（波の形は変えないので、歪まない）
function tame(s, sr, top) {
  const n = s[0].length, look = Math.round(0.004 * sr), rl = Math.exp(-1 / (0.09 * sr)), want = new Float32Array(n);
  for (let i = 0; i < n; i++) want[i] = Math.min(1, top / Math.max(1e-9, Math.abs(s[0][i]), Math.abs(s[1][i])));
  // look ぶん先までの、いちばん小さい値（両側から）→ ゆっくり戻す → 平らにならす
  const q = [], low = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++) { while (j < Math.min(n, i + look)) { while (q.length && want[q[q.length - 1]] >= want[j]) q.pop(); q.push(j++); } while (q[0] < i) q.shift(); low[i] = want[q[0]]; }
  let e = 1; for (let i = 0; i < n; i++) { e = low[i] < e ? low[i] : rl * e + (1 - rl) * low[i]; low[i] = e; }
  let sum = 0; for (let i = 0; i < n; i++) { sum += low[i]; if (i >= look) sum -= low[i - look]; const g = sum / Math.min(i + 1, look); s[0][i] *= g; s[1][i] *= g; }
  return s;
}

// 横の広がり（M/S）
function width(s, w) { for (let i = 0; i < s[0].length; i++) { const m = (s[0][i] + s[1][i]) / 2, d = ((s[0][i] - s[1][i]) / 2) * w; s[0][i] = m + d; s[1][i] = m - d; } return s; }

// ---------- 組み立て ----------
function mixPart(P, sr, { circular, introT0 = null }) {
  const n = P.rhodes[0].length;
  const run = fn => (x => (circular ? circ(x, fn) : fn(x)));
  // 楽器ごとの音づくり
  const rh = run(x => filt(filt(filt(x, sr, "pk", 520, 0.8, -4), sr, "pk", 2300, 0.8, 4.5), sr, "ls", 160, 0.7, -2))(P.rhodes);
  const bs = run(x => filt(x, sr, "lp", 2600, 0.7))(P.bass);
  const dr = run(x => filt(filt(x, sr, "hs", 7000, 0.7, -4.5), sr, "hp", 35, 0.7))(P.drums);
  const ml = run(x => filt(filt(filt(filt(x, sr, "hp", 170, 0.7), sr, "lp", 6500, 0.7), sr, "hs", 3800, 0.7, -2.5), sr, "pk", 1800, 0.9, 2))(P.mel);
  // 響き
  const send = st(n);
  addTo(send, rh, 0.22); addTo(send, ml, 0.38); addTo(send, dr, 0.05);
  // 「かん、かん、かん」：響きに送る（2026/12/24 nitoka「音なくなって、かんかんかんの音だけ響いて、次に進むとかいいよね」）
  //   2026/12/24 nitoka「かんかんかんの音がくぐもった音で、もっときれいな高いカンカンカンを想定してる」「カンカンカンはもうちょい大きくてもいいかも」
  //   → 高いほうは切らない（耳に痛いところだけ少し丸める）。そのままの音を大きめに
  const kn = P.kan ? run(x => filt(filt(x, sr, "lp", 11000, 0.7), sr, "hp", 220, 0.7))(P.kan) : null;
  if (kn) {
    // 打った瞬間の山だけをやわらかく抑える（山が曲全体の大きさを決めてしまうので）。響きはそのまま
    const T = 0.4 * peak(kn);
    if (TAPE) { for (const c of kn) for (let i = 0; i < c.length; i++) c[i] = T * Math.tanh(c[i] / T); }
    else tame(kn, sr, T * 0.8);
    addTo(send, kn, 0.7);
  }
  const wet = (circular ? circ(send, x => reverb(x, sr)) : reverb(send, sr));
  filt(filt(wet, sr, "hp", 260, 0.7), sr, "lp", 5500, 0.7);
  width(wet, 1.35);
  const mix = st(n);
  // 大きさのつり合い：原曲（Sky Lady）の帯域の割合に近づける（低い音を厚く、中の濁りを減らす）
  addTo(mix, rh, 1); addTo(mix, bs, 1.45); addTo(mix, dr, 1.2); addTo(mix, ml, 1); addTo(mix, wet, 0.8);
  if (kn) addTo(mix, kn, 2.2);
  return mix;
}

function master(mix, sr, { circular, t0, depth, gain = null }) {
  let m = wow(mix, sr, t0, depth, circular);
  const g = gain ?? 0.62 / Math.max(1e-6, peak(m)); scale(m, g);
  m = (circular ? circ(m, x => glue(x, sr, 0.18)) : glue(m, sr, 0.18));
  tape(m, 1.3);
  // 仕上げの色：中の上（2.5kHz あたり）を少し前へ、高いところは丸く
  const tone = x => filt(filt(filt(x, sr, "pk", 2500, 0.7, 2.5), sr, "hs", 7500, 0.7, -2.5), sr, "hp", 28, 0.7);
  m = circular ? circ(m, tone) : tone(m);
  m.gain = g; // 前奏も本編と同じ大きさで鳴らすため
  return m;
}

// fixed：{ bodyGain, finalScale }。層ごとに書き出すとき、全部そろった曲と同じ大きさの基準で仕上げる（足すと元の曲になるように）
function build(stems, melKey, sr, fixed = null) {
  const B = Math.round(BAR * sr), I = INTRO_BARS * B, Lp = LOOP_BARS * B;
  const get = k => stems[k];
  const P = { rhodes: get("rhodes"), bass: get("bass"), drums: get("drums"), mel: get(melKey) };
  if (stems.kan) P.kan = stems.kan;
  let r2used = null;
  // 本物の Rhodes の録音（jRhodes3c）を重ねて、鈴のような明るさを足す（Studio One のローズはこもっている）
  if (stems.rhodes2) {
    const n = Math.max(P.rhodes[0].length, stems.rhodes2[0].length), r = st(n);
    addTo(r, P.rhodes, 0.6);
    const r2gain = fixed?.r2gain ?? (rms(P.rhodes) / Math.max(1e-6, rms(stems.rhodes2))) * 0.9;
    addTo(r, stems.rhodes2, r2gain);
    P.rhodes = r;
    r2used = r2gain;
  }
  // 本編の輪：5〜16小節 → 1〜4小節（16小節の終わりの残り音は、輪の頭へ重ねる）
  const body = {}, intro = {};
  for (const [k, s] of Object.entries(P)) {
    if (STRAIGHT) {
      // 長い版：前奏のあと、そのまま Lp 小節を回す。最後の残り音は輪の頭へ重ねる
      body[k] = [0, 1].map(c => { const d = new Float32Array(Lp); d.set(s[c].subarray(I, Math.min(I + Lp, s[c].length))); return d; });
      addTo(body[k], slice(s, I + Lp, s[0].length), 1);
    } else {
      const a = slice(s, I, Lp), b = slice(s, 0, I), tail = slice(s, Lp, s[0].length);
      addTo(b, tail, 1);
      body[k] = [new Float32Array(Lp), new Float32Array(Lp)];
      for (let c = 0; c < 2; c++) { body[k][c].set(a[c]); body[k][c].set(b[c], a[c].length); }
    }
    intro[k] = slice(s, 0, I);
  }
  const bodyMix = master(mixPart(body, sr, { circular: true }), sr, { circular: true, t0: 4 * BAR, depth: 1, gain: fixed?.bodyGain ?? null });
  // 前奏：同じ音づくり＋こもり → 晴れ。揺れも大きめから落ち着く
  const im = mixPart(intro, sr, { circular: false });
  const len = I / sr, open0 = len * 0.55;
  const depth = t => 1 + 1.4 * Math.max(0, 1 - t / len);
  let introMix = master(im, sr, { circular: false, t0: (4 - INTRO_BARS) * BAR, depth, gain: bodyMix.gain });
  const fAt = t => (t < open0 ? 380 : 380 * Math.pow(18000 / 380, Math.min(1, (t - open0) / (len - open0)) ** 1.6));
  // 長い入りは、はじめから少しずつ晴らす（ずっとこもったままだと、スマホでは何も聞こえない）
  const fLong = t => 700 * Math.pow(18000 / 700, Math.min(1, t / (len * 0.72)) ** 1.3);
  sweepLP(introMix, sr, INTRO_BARS > 4 ? fLong : fAt, 0.9);
  for (let i = 0; i < I; i++) {
    const t = i / sr, k = Math.min(1, t / len), w = 0.35 + 0.65 * k * k, g = 0.82 + 0.18 * k;
    const m = (introMix[0][i] + introMix[1][i]) / 2, d = ((introMix[0][i] - introMix[1][i]) / 2) * w;
    introMix[0][i] = (m + d) * g; introMix[1][i] = (m - d) * g;
  }
  // 前奏と本編の大きさをそろえる（本編の山に合わせる）
  const all = st(I + Lp);
  addTo(all, introMix, 1, 0); addTo(all, bodyMix, 1, I);
  const finalScale = fixed?.finalScale ?? 0.89 / peak(all);
  scale(all, finalScale);
  return { all, introSec: I / sr, loopSec: Lp / sr, bodyGain: bodyMix.gain, finalScale, r2gain: r2used };
}

// ---------- 実行 ----------
const [dir = ".", outDir = "out"] = ARGS.filter((a, i) => !a.startsWith("--") && !(i > 0 && ARGS[i - 1].startsWith("--") && ARGS[i - 1] !== "--straight"));
fs.mkdirSync(outDir, { recursive: true });
let sr = 44100;
const { stems, mels } = readStems(dir);
function readStems(dir) {
const files = fs.readdirSync(dir).filter(f => /\.wav$/i.test(f) && !/\(\d+\)\.wav$/i.test(f));
const stems = {}, mels = [];
for (const f of files) {
  const nm = f.replace(/^.* - /, "").replace(/\.wav$/i, "");
  const w = readWav(path.join(dir, f)); sr = w.sr;
  let key = null;
  if (/^Rhodes2 Chords/i.test(nm)) key = "rhodes2chords"; else if (/^Rhodes2 Lick/i.test(nm)) key = "rhodes2lick"; else if (/^Rhodes2/i.test(nm)) key = "rhodes2"; else if (/^Rhodes/i.test(nm)) key = "rhodes"; else if (/^Bass/i.test(nm)) key = "bass"; else if (/^Drums/i.test(nm)) key = "drums";
  else if (/^Tone (\w+)/i.test(nm)) { key = "mel_" + nm.match(/^Tone (\w+)/i)[1].toLowerCase(); mels.push(key); }
  else if (/^Kan/i.test(nm)) key = "kan";
  else if (/^(Lead|Vib|Lick)/i.test(nm)) {
    // 長い版の節：トランペットとビブラフォンを1つの「節」にまとめる（大きさは Studio One のまま）
    if (!stems.mel_long) { stems.mel_long = st(w.ch[0].length); mels.push("mel_long"); }
    addTo(stems.mel_long, w.ch, 1);
    stems["part_" + nm.match(/^(Lead|Vib|Lick)/i)[1].toLowerCase()] = w.ch;
  }
  if (key) stems[key] = w.ch;
}
return { stems, mels };
}
// 節の大きさ：nitoka が「いいじゃん」と言ったミュートトランペットの大きさにそろえ、少しだけ控えめに
const ref = stems.mel_mute ? rms(stems.mel_mute) : null;
// （長い版の mel_long は、そのままの大きさ）
for (const k of mels) if (ref && k !== "mel_long") scale(stems[k], (ref * 0.85) / Math.max(1e-6, rms(stems[k])));

// mp3 にする道具（@breezystack/lamejs。lamejs の直した版）。今いるフォルダの node_modules から読む
let lame = null;
function save(name, all, kbps = 160) {
  if (lame) {
    const enc = new lame.Mp3Encoder(2, sr, kbps), toI = c => Int16Array.from(c, v => Math.round(Math.max(-1, Math.min(1, v)) * 32767));
    const L = toI(all[0]), R = toI(all[1]), parts = [];
    for (let i = 0; i < L.length; i += 1152) parts.push(Buffer.from(enc.encodeBuffer(L.subarray(i, i + 1152), R.subarray(i, i + 1152))));
    parts.push(Buffer.from(enc.flush()));
    fs.writeFileSync(path.join(outDir, name + ".mp3"), Buffer.concat(parts));
  } else writeWav(path.join(outDir, name + ".wav"), sr, all);
}
function saveMono(name, x, kbps = 96) {
  if (!lame) return writeWav(path.join(outDir, name + ".wav"), sr, [x, x]);
  const enc = new lame.Mp3Encoder(1, sr, kbps), a = Int16Array.from(x, v => Math.round(Math.max(-1, Math.min(1, v)) * 32767)), parts = [];
  for (let i = 0; i < a.length; i += 1152) parts.push(Buffer.from(enc.encodeBuffer(a.subarray(i, i + 1152))));
  parts.push(Buffer.from(enc.flush()));
  fs.writeFileSync(path.join(outDir, name + ".mp3"), Buffer.concat(parts));
}
try { lame = await import(pathToFileURL(path.join(process.cwd(), "node_modules/@breezystack/lamejs/dist/lamejs.js")).href); } catch {}
const info = {};
// --layers：崩すたびに曲が豪華になる版（2026/12/24 nitoka「一つずつ、Breakしていくごとに、音楽が豪華になっていく仕様にしない？正直、この音楽、勝ってるときな感じなんだよね」）
//   全部そろった曲と同じ大きさの基準で、層ごとに書き出す。ゲームは全部を同時に鳴らし、崩すたびに次の層を上げる。4つを足すと元の曲
//     0 base ：ローズ・ベース（はじめから鳴る。段が低いうちは大きめに鳴らす）
//       kan  ：かん（はじめから鳴る。大きさは変えない）
//     1 drums：太鼓
//     2 color：ビブラフォン・ローズの合いの手
//     3 lead ：トランペット（キラーフレーズ）
const LAYERS = ARGS.includes("--layers");
if (LAYERS) {
  const zero = () => st(stems.rhodes[0].length);
  const sum = (...xs) => { const r = zero(); for (const x of xs) if (x) addTo(r, x, 1); return r; };
  const full = build(stems, "mel_long", sr);
  const fixed = { bodyGain: full.bodyGain, finalScale: full.finalScale, r2gain: full.r2gain };
  if (!stems.rhodes2chords || !stems.rhodes2lick) throw new Error("Rhodes2 Chords / Rhodes2 Lick のステムがない（skylady_long.py の split）");
  // ベースの倍音：小さいスピーカー（ノート PC・スマホ）は 150Hz より下をほとんど鳴らさないので、
  //   ベースを歪ませて 2〜6 倍の高さの倍音を作り、少し足す（2026/12/24 nitoka「なんか、小さいんじゃないかな。ベース。」）
  const bassH = (() => {
    const b = stems.bass, n = b[0].length, m = new Float32Array(n);
    let pk = 1e-6; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs((b[0][i] + b[1][i]) / 2));
    for (let i = 0; i < n; i++) m[i] = Math.tanh(((b[0][i] + b[1][i]) / 2 / pk) * 3);
    let y = [m, Float32Array.from(m)];
    y = filt(filt(filt(filt(y, sr, "hp", 170, 0.7), sr, "hp", 170, 0.7), sr, "lp", 1100, 0.7), sr, "lp", 1100, 0.7);
    scale(y, (rms(b) * 0.5) / Math.max(1e-6, rms(y)));
    return sum(b, y);
  })();
  const parts = {
    // 本物のローズは、和音（Rhodes2 Chords）と合いの手（Rhodes2 Lick）に分けたものを使う（skylady_long.py が書き出す）
    //   2026/12/24 nitoka「え、最初にリードがあるんだけど？」：合いの手が一番下の層に混ざっていた
    //   かんは別の層にして、ゲームが段の低いうちローズとベースだけを大きめに鳴らせるようにする
    base: { rhodes: stems.rhodes, rhodes2: stems.rhodes2chords, bass: bassH, drums: zero(), mel: zero() },
    kan: { rhodes: zero(), bass: zero(), kan: stems.kan, drums: zero(), mel: zero() },
    drums: { rhodes: zero(), bass: zero(), drums: stems.drums, mel: zero() },
    color: { rhodes: zero(), rhodes2: stems.rhodes2lick, bass: zero(), drums: zero(), mel: sum(stems.part_vib, stems.part_lick) },
    lead: { rhodes: zero(), bass: zero(), drums: zero(), mel: sum(stems.part_lead) },
  };
  const base = OUT_NAME || "skylady-long";
  for (const [k, P] of Object.entries(parts)) {
    const { all, introSec, loopSec } = build(P, "mel", sr, fixed);
    const name = `${base}-${k}`;
    save(name, all, 128);
    info[name] = { introSec: +introSec.toFixed(5), loopSec: +loopSec.toFixed(5), peak: +peak(all).toFixed(3), rms: +rms(all).toFixed(4) };
    console.log(name, info[name]);
  }
  fs.writeFileSync(path.join(outDir, "info.json"), JSON.stringify(info, null, 1));
  process.exit(0);
}
for (const k of mels) {
  // --bass -3：ベースだけを下げる（2026/12/26 nitoka「ベースもうちょい小さめ。」）
  //   ほかの楽器が大きくならないよう、下げる前と同じ大きさの基準で仕上げる
  const bassDb = +opt("--bass", 0);
  let built = build(stems, k, sr);
  if (bassDb) {
    const low = { ...stems, bass: scale(stems.bass.map(c => c.slice()), Math.pow(10, bassDb / 20)) };
    built = build(low, k, sr, { bodyGain: built.bodyGain, finalScale: built.finalScale, r2gain: built.r2gain ?? undefined });
  }
  const { all, introSec, loopSec } = built;
  const name = OUT_NAME || "skylady-" + k.replace("mel_", "");
  // --bed <ステム>：ラッパを抜いた伴奏も、同じ大きさの基準で書き出す（long_ending.py --bed。ゲームは同じ位置のまま入れかえる）
  const bedDir = opt("--bed", null);
  if (bedDir) {
    const b = readStems(bedDir).stems;
    if (bassDb) scale(b.bass, Math.pow(10, bassDb / 20));
    const bed = build(b, k, sr, { bodyGain: built.bodyGain, finalScale: built.finalScale, r2gain: built.r2gain ?? undefined });
    save(name + "-bed", bed.all);
    console.log(name + "-bed", +rms(bed.all).toFixed(4), +peak(bed.all).toFixed(3));
  }
  if (lame) {
    const enc = new lame.Mp3Encoder(2, sr, 160), toI = c => Int16Array.from(c, v => Math.round(Math.max(-1, Math.min(1, v)) * 32767));
    const L = toI(all[0]), R = toI(all[1]), parts = [];
    for (let i = 0; i < L.length; i += 1152) parts.push(Buffer.from(enc.encodeBuffer(L.subarray(i, i + 1152), R.subarray(i, i + 1152))));
    parts.push(Buffer.from(enc.flush()));
    fs.writeFileSync(path.join(outDir, name + ".mp3"), Buffer.concat(parts));
  } else writeWav(path.join(outDir, name + ".wav"), sr, all);
  info[name] = { introSec: +introSec.toFixed(5), loopSec: +loopSec.toFixed(5), peak: +peak(all).toFixed(3), rms: +rms(all).toFixed(4) };
  console.log(name, info[name]);
}
fs.writeFileSync(path.join(outDir, "info.json"), JSON.stringify(info, null, 1));
