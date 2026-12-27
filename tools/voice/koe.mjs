// 三部の試作・2つ目（koe）の、写しの声を VOICEVOX で前もって作る
//   2026/12/22 nitoka「どんどん感情がのるように」「声も段階的に人間っぽく抑揚つけたりできる？」、2026/12/27 nitoka「音声はどうなったの？」
//   エンジン：docker run -d -p 50021:50021 --name vv voicevox/voicevox_engine:cpu-latest（止まっていたら docker start vv）
//   使い方：node tools/voice/koe.mjs [--kana]（--kana は、読みだけを並べて確かめる）
//     → docs/voice/koe/<文の番号>_<消えた言い分の数>.mp3 と、一覧 docs/voice/koe/index.js（KOE_VOICE）
//     作ってあるものは作り直さない。台詞を変えたら、もう一度動かす。声・話し方を変えたら docs/voice/koe を消してから
//   話し方：言い分が消えた数（0〜8）で、抑揚なしの棒読み → 人の話し方へ少しずつ。大声・泣きは感情の型
//   声は台本の vv（name・styles）。クレジットは「VOICEVOX:名前」を画面に出す
import fs from "fs";
import vm from "vm";
import { execFileSync } from "child_process";

const API = "http://localhost:50021", OUT = "docs/voice/koe";
fs.mkdirSync(OUT, { recursive: true });
const ctx = {};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync("docs/js/koe-ando.js", "utf8") + "\nthis.D = KOE_ANDO;", ctx);
const D = ctx.D, vv = D.vv;

// koe.js と同じ番号の作り方（FNV-1a）
const hash = s => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
};

// ---------------- 台本を頭から進めて、写しの台詞と、その時の「消えた数」を集める ----------------
const want = new Map(); // 番号_数 → { text, n, cry }
let n = 0, cry = false, total = 0;
const add = (text, k = n, c = cry) => /[\p{L}\p{N}]/u.test(text.replace(/っ/g, "")) && want.set(`${hash(text)}_${k}`, { text, n: k, cry: c });
function walk(steps) {
  for (const s of steps || []) {
    if (typeof s === "string") { if (s.startsWith("安:")) add(s.slice(2)); continue; }
    if (s.lie) { n++; total++; }
    if (s.mood) cry = s.mood === "cry";
    if (s.if) walk(s.then);
    const t = s.test || s.point || s.choose;
    if (!t) continue;
    for (const l of t.lines || []) { add(l.t); }
    walk(t.after);
    for (const l of t.lines || []) walk(l.dive);
    for (const v of Object.values(t.near || {})) walk([].concat(v));
    for (const h of t.hint || []) walk([].concat(h));
    for (const o of t.opts || []) walk(o.say);
    [...D.miss, D.firstMiss].forEach(m => walk(m));
    walk(t.miss);
    walk(t.then);
  }
}
for (const a of D.acts) walk(a.steps);

// ---------------- 話し方 ----------------
const lerp = (a, b, t) => a + (b - a) * t;
function manner({ text, n, cry }) {
  const t = n / total, loud = /！/.test(text);
  const p = { intonation: lerp(0, 1.12, Math.pow(t, 0.7)), speed: lerp(1.08, 0.97, t), pause: lerp(0.5, 1.15, t), pitch: 0, style: "calm" };
  if (loud && n >= 5) Object.assign(p, { style: "angry", intonation: 1.25, speed: 1.06, pause: 0.6 });
  else if (cry) Object.assign(p, { style: "nervous", intonation: 0.95, speed: 0.92, pause: 1.25 });
  else if (n >= total) Object.assign(p, { style: "sad", intonation: 0.95, speed: 0.9, pause: 1.35 });
  if (/こんな、感じ/.test(text)) Object.assign(p, { pitch: 0.05, intonation: 0.35, speed: 0.9 });
  return p;
}
// 声にする前の字：読みまちがえるところだけ直す（画面の字は変えない）
const read = s => Object.entries(vv.read || {}).reduce((x, [a, b]) => x.replaceAll(a, b), s.replace(/[「」]/g, "").replace(/……+/g, "、").replace(/^、+/, "").replace(/^は？/, "ハァ？"));

async function post(p, params, body) {
  const r = await fetch(`${API}${p}?${new URLSearchParams(params)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : "" });
  if (!r.ok) throw new Error(`${p} ${r.status} ${await r.text()}`);
  return p === "/synthesis" ? Buffer.from(await r.arrayBuffer()) : r.json();
}
const jobs = [...want.entries()], kanaOnly = process.argv.includes("--kana"), seen = new Set();
let made = 0;
async function worker(id) {
  for (;;) {
    const j = jobs.shift();
    if (!j) return;
    const [key, w] = j, file = `${OUT}/${key}.mp3`;
    if (!kanaOnly && fs.existsSync(file)) continue;
    if (kanaOnly && seen.has(w.text)) continue;
    seen.add(w.text);
    const m = manner(w), speaker = vv.styles[m.style], q = await post("/audio_query", { text: read(w.text), speaker });
    if (kanaOnly) { console.log(`${w.text}\n    ${q.kana.replace(/['_]/g, "")}`); continue; }
    Object.assign(q, { intonationScale: m.intonation, speedScale: m.speed, pitchScale: m.pitch, pauseLengthScale: m.pause, prePhonemeLength: 0.04, postPhonemeLength: 0.18 });
    const wav = await post("/synthesis", { speaker }, q);
    // 大きさは、大声だけ少し大きく。ほかはそろえる
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", "pipe:0", "-af", `loudnorm=I=${m.style === "angry" ? -15 : -18}:TP=-1.5`, "-ac", "1", "-ar", "24000", "-b:a", "48k", file], { input: wav });
    made++;
  }
}
await Promise.all([1, 2, 3].map(worker));
if (!kanaOnly) {
  const keep = new Set([...want.keys()].map(k => k + ".mp3"));
  for (const f of fs.readdirSync(OUT)) if (f.endsWith(".mp3") && !keep.has(f)) fs.unlinkSync(`${OUT}/${f}`);
  fs.writeFileSync(`${OUT}/index.js`, `// 写しの声の一覧（tools/voice/koe.mjs が書き出す。手で直さない）\nvar KOE_VOICE = ${JSON.stringify({ credit: `VOICEVOX:${vv.name}`, list: [...want.keys()] })};\n`);
}
console.log(`台詞 ${want.size}・作った ${made}`);
