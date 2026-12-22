// 三部の試作の、写しの声を VOICEVOX で前もって作る（2026/12/22 nitoka「声も段階的に人間っぽく抑揚つけたりできる？」）
//   エンジン：docker run -d -p 50021:50021 --name vv voicevox/voicevox_engine:cpu-latest
//   使い方：node tools/voice/trial.mjs [docs/js/trial-ando.js]
//     → docs/voice/trial/<写し>_<文の番号>_<段>.mp3 と、一覧 docs/voice/trial/index.js（TRIAL_VOICE）
//     もう作ってあるものは作り直さない（声や段の話し方を変えたら、docs/voice/trial を消してから）
//   段（崩した数）ごとに話し方を変える：0 は抑揚なしの棒読み（AI の写し）→ 4 で感情の型、抑揚も大きく
//   文の番号は、文の字から作る（docs/js/trial.js の VOICE と同じ作り方）。台詞を変えたら、作り直す
//   声は台本の minds.*.vv（name・styles）。クレジットは「VOICEVOX:名前」を画面に出す
import fs from "fs";
import path from "path";
import vm from "vm";
import os from "os";
import { execFileSync } from "child_process";

const API = "http://localhost:50021";
const SRC = process.argv[2] || "docs/js/trial-ando.js";
const OUT = "docs/voice/trial";
fs.mkdirSync(OUT, { recursive: true });

const ctx = {};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(SRC, "utf8") + "\nthis.D = typeof TRIAL_ANDO !== 'undefined' ? TRIAL_ANDO : null;", ctx);
const D = ctx.D;

// trial.js と同じ番号の作り方（FNV-1a）
export const hash = s => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
};
const clean = s => s.replace(/[「」]/g, "").trim();

// 段ごとの話し方（gen.py と同じ）
const STAGE = {
  0: { intonation: 0.0, speed: 1.04, pause: 0.55, pitch: 0.0 },
  1: { intonation: 0.35, speed: 1.02, pause: 0.75, pitch: 0.0 },
  2: { intonation: 0.75, speed: 1.0, pause: 0.95, pitch: 0.0 },
  3: { intonation: 1.05, speed: 1.0, pause: 1.1, pitch: 0.0 },
  4: { intonation: 1.3, speed: 0.98, pause: 1.25, pitch: 0.0 },
};

// ---------------- 台本から、写しの台詞と、言うかもしれない段を集める ----------------
const want = {}; // mindId → { text → Set(段) }
const byShort = {};
for (const [id, m] of Object.entries(D.minds)) byShort[m.short] = id;
function add(mind, text, stages) {
  text = clean(text);
  if (!/[\p{L}\p{N}]/u.test(text)) return; // 「……っ。」だけのような、声にならないもの
  const w = (want[mind] ||= {});
  const set = (w[text] ||= new Set());
  for (const s of stages) set.add(s);
}
// 台詞の列（"安:…"）。stage は写しごとの段（human の動きで変わる）
function sayLines(lines, stageOf) {
  for (const raw of lines) {
    const i = raw.indexOf(":");
    const tag = raw.slice(0, i), id = byShort[tag];
    if (id) add(id, raw.slice(i + 1), [stageOf(id)]);
  }
}
function acts(list, stages) {
  for (const a of list || []) {
    if (a.human) stages[a.human[0]] = a.human[1];
    if (a.say) sayLines(a.say, id => stages[id] ?? 0);
  }
}
const allStages = m => [...new Set(Object.values(m.tests).map(t => t.stage ?? 0))];
for (const [id, m] of Object.entries(D.minds)) {
  const testStage = t => m.tests[t]?.stage ?? 0;
  for (const [tid, t] of Object.entries(m.tests)) {
    const st = t.stage ?? 0;
    const base = () => ({ ...Object.fromEntries(Object.entries(D.minds).map(([k, x]) => [k, allStages(x).at(-1)])), [id]: st });
    for (const ln of t.lines) {
      add(id, ln.t, [st]);
      sayLines(ln.press || [], k => (k === id ? st : base()[k]));
      acts(ln.pressAct, base());
      for (const v of Object.values(ln.show || {})) {
        const r = typeof v === "string" ? D.shows[v] : v;
        acts(r?.act, base());
      }
    }
    acts(t.done, base());
  }
  // 自由入力の答え
  for (const it of m.ask.intents) {
    const tests = it.at || Object.keys(m.tests);
    const a = it.answer;
    if (typeof a === "object" && !Array.isArray(a)) {
      for (const [k, v] of Object.entries(a)) {
        const ss = k === "_" ? tests.filter(t => !(t in a)).map(testStage) : [testStage(k)];
        add(id, v, ss.length ? ss : [0]);
      }
    } else for (const v of [].concat(a)) add(id, v, tests.map(testStage));
    for (const t of tests) acts(it.act, { [id]: testStage(t) });
  }
  for (const x of [...(m.miss || []), ...(m.ask.idle || [])]) {
    const i = x.indexOf(":");
    add(id, i >= 0 && byShort[x.slice(0, i)] ? x.slice(i + 1) : x, allStages(m));
  }
  if (m.enter) sayLines(m.enter, () => 0);
}
sayLines(D.crossFirst || [], () => 0);
acts(D.ending, Object.fromEntries(Object.entries(D.minds).map(([k, x]) => [k, allStages(x).at(-1)])));

// ---------------- 声の型（段が上がるほど、感情の型に） ----------------
function moodOf(text, stage) {
  if (stage < 3) return "calm";
  if (/！/.test(text)) return "angry";
  if (/^……|……$|。……/.test(text)) return "sad";
  if (/[？]|っ。|……/.test(text)) return "nervous";
  return "calm";
}

async function post(p, params, body) {
  const url = `${API}${p}?${new URLSearchParams(params)}`;
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : "" });
  if (!r.ok) throw new Error(`${p} ${r.status} ${await r.text()}`);
  return p === "/synthesis" ? Buffer.from(await r.arrayBuffer()) : r.json();
}
async function synth(text, speaker, stage, file) {
  const q = await post("/audio_query", { text, speaker });
  const s = STAGE[stage];
  Object.assign(q, { intonationScale: s.intonation, speedScale: s.speed, pitchScale: s.pitch, pauseLengthScale: s.pause, prePhonemeLength: 0.05, postPhonemeLength: 0.2, volumeScale: 1 });
  const wav = await post("/synthesis", { speaker }, q);
  const tmp = path.join(os.tmpdir(), `vv_${process.pid}.wav`);
  fs.writeFileSync(tmp, wav);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", tmp, "-af", "loudnorm=I=-18:TP=-2", "-ac", "1", "-ar", "24000", "-b:a", "40k", file]);
}

const index = {};
const credits = new Set();
let made = 0, kept = 0;
for (const [id, lines] of Object.entries(want)) {
  const vv = D.minds[id].vv;
  if (!vv) continue;
  credits.add(`VOICEVOX:${vv.name}`);
  index[id] = {};
  for (const [text, stages] of Object.entries(lines)) {
    const h = hash(text);
    index[id][h] = [...stages].sort();
    for (const st of stages) {
      const file = `${OUT}/${id}_${h}_${st}.mp3`;
      if (fs.existsSync(file)) { kept++; continue; }
      const style = vv.styles[moodOf(text, st)] ?? vv.styles.calm;
      await synth(text, style, st, file);
      made++;
      process.stdout.write(`\r${made} 作った（${id} ${st}）${text.slice(0, 16)}　　　　`);
    }
  }
}
// 使わなくなった声は消す
const keep = new Set(Object.entries(index).flatMap(([id, x]) => Object.entries(x).flatMap(([h, ss]) => ss.map(s => `${id}_${h}_${s}.mp3`))));
let removed = 0;
for (const f of fs.readdirSync(OUT)) if (f.endsWith(".mp3") && !keep.has(f)) { fs.unlinkSync(`${OUT}/${f}`); removed++; }
fs.writeFileSync(
  `${OUT}/index.js`,
  `// 写しの声の一覧（tools/voice/trial.mjs が書き出す。手で直さない）\n//   写し → 文の番号 → 作ってある段\nvar TRIAL_VOICE = ${JSON.stringify({ credit: [...credits].join("、"), lines: index })};\n`,
);
console.log(`\n作った ${made}・そのまま ${kept}・消した ${removed}・ファイル ${keep.size}`);
