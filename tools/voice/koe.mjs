// 三部の声を、VOICEVOX で前もって作る（章・登場人物は docs/js/koe-story.js の並びから読む）
//   2026/12/22 nitoka「どんどん感情がのるように」「声も段階的に人間っぽく抑揚つけたりできる？」、2026/12/27 nitoka「音声はどうなったの？」
//   エンジン：docker run -d -p 50021:50021 --name vv voicevox/voicevox_engine:cpu-latest（止まっていたら docker start vv）
//   使い方：node tools/voice/koe.mjs [--kana [章の番号]]（--kana は、読みだけを並べて確かめる）
//     --redo 字,字 … その字が入っている台詞だけ、作り直す（読みを直したとき）　--who 千 … その人の台詞を全部作り直す（話し方を変えたとき）
//     --ok … いまの読みを全部、確かめた印をつける（先に --kana で一行ずつ読む。--kana --new で、まだの台詞だけ出る）
//     → docs/voice/koe/<番号>.mp3 と、一覧 docs/voice/koe/index.js（KOE_VOICE）
//     作ってあるものは作り直さない。台詞を変えたら、もう一度動かす。声・話し方を変えたら docs/voice/koe の、その人のぶんを消してから
//   番号の付け方（koe.js の VO.key と同じ）
//     安：文_消えた言い分の数／ほかの「その章の写し」：行_r写しの段（0〜8）／それ以外の人：行_g
//   話し方：段が低いうちは抑揚なしの棒読み → 人の話し方へ少しずつ。最後の章（望月）は逆に、段が下がって棒読みへ戻る
//   案内と望月は、別の作り方（tools/voice/nia_koe.py。2026/12/31 nitoka「Aと2かなあ。」「許可要らない。全部入れて」）。台詞を変えたら：--kana で読みを見る → --ok → nia_koe.py → koe.mjs
//   声は koe-story.js の cast の vv（name・styles・read）。クレジットは「VOICEVOX:名前」を画面に出す
import fs from "fs";
import vm from "vm";
import { execFileSync } from "child_process";

const API = "http://localhost:50021", OUT = "docs/voice/koe";
fs.mkdirSync(OUT, { recursive: true });
const ctx = {};
vm.createContext(ctx);
const files = fs.readFileSync("docs/trial-test.html", "utf8").match(/js\/koe-[a-z]+\.js/g);
vm.runInContext(files.map(f => fs.readFileSync("docs/" + f, "utf8")).join("\n") + "\nthis.ST = KOE_STORY;", ctx);
const ST = ctx.ST, CAST = ST.cast;

// koe.js と同じ番号の作り方（FNV-1a）
const hash = s => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
};

// ---------------- 台本を頭から進めて、声のある台詞と、その時の段を集める ----------------
const want = new Map(); // 番号 → { who, text, t（人らしさ 0〜1）, cry, end, ch }
for (const [ch, D] of ST.chapters.entries()) {
  let n = 0, cry = false, vo = null, total = 0;
  const each = (steps, f) => { for (const s of steps || []) { if (typeof s !== "object") continue; f(s); for (const k of ["test", "point", "choose"]) if (s[k]) { each(s[k].after, f); for (const e of s[k].each || []) if (!e.alt) each(e.then, f); each(s[k].then, f); } if (s.if) each(s.then, f); } };
  for (const a of D.acts) each(a.steps, s => s.lie && total++);
  const res = k => (D.look ? D.look[Math.min(k, D.look.length - 1)] : (k / (total || 1)) * 8);
  const add = (raw, ns) => {
    const who = raw[0], c = CAST[who], text = raw.slice(2);
    if (raw[1] !== ":" || !c?.vv || /[{}]/.test(text) || !/[\p{L}\p{N}]/u.test(text.replace(/っ/g, ""))) return;
    for (const k of ns) {
      const main = who === D.who, r = vo ?? Math.round(res(k));
      const key = who === "安" ? `${hash(text)}_${k}` : `${hash(raw)}_${main ? "r" + r : "g"}`;
      const t = c.human != null ? c.human : who === "安" ? k / (total || 1) : main ? r / 8 : 1;
      if (!want.has(key)) want.set(key, { who, text, t, cry, end: main && k >= total && total > 0 && !D.cold, ch });
    }
  };
  const walk = (steps, ns) => {
    for (const s of steps || []) {
      if (typeof s === "string") { add(s, ns || [n]); continue; }
      if (s.lie) n++;
      if (s.mood) cry = s.mood === "cry";
      if (s.voice !== undefined) vo = s.voice;
      if (s.if || s.not) { walk(s.then, ns); walk(s.else, ns); }
      const t = s.test || s.point || s.choose;
      if (!t) continue;
      const n0 = n;
      for (const l of t.lines || []) if (!l.hide) add(D.who + ":" + l.t, [n]);
      walk(t.after, ns);
      for (const e of t.each || []) { const m = n; if (e.alt) n = n0; walk(e.then); if (e.alt) n = m; } // alt … 同じ所へ着く別の道。段は、はじめから数え直す
      // 潜る・外す・相談は、いくつ消えたところでも起こる
      const at = Array.from({ length: n - n0 + 1 }, (_, i) => n0 + i).filter(k => k < n || k === n0);
      if (ns) at.splice(0, at.length, ...ns); // 潜っている会話の中の問い
      for (const l of t.lines || []) { add(D.who + ":" + l.t, at); walk(l.dive, at); walk(l.deep, at); }
      walk(t.stuck, at);
      for (const v of Object.values(t.near || {})) walk([].concat(v), at);
      for (const h of t.hint || []) walk([].concat(h), at);
      if (t.voice) add(t.voice, ns || [n]);
      for (const o of t.opts || []) { walk(o.say, at); walk(o.then, ns); }
      for (const m of [...(D.miss || ST.miss), D.firstMiss, D.relink || ST.relink]) walk(m, at);
      walk(t.miss, at);
      walk(t.then, ns);
      walk(t.again);
    }
  };
  for (const a of D.acts) { vo = null; walk(a.steps); }
}

// ---------------- 話し方 ----------------
const lerp = (a, b, t) => a + (b - a) * t;
function manner({ who, text, t, cry, end }) {
  const loud = /！/.test(text), tone = Object.entries(CAST[who].vv.tone || {}).find(([x]) => text.includes(x))?.[1];
  const p = { intonation: lerp(0, 1.12, Math.pow(t, 0.7)), speed: lerp(1.08, 0.97, t), pause: lerp(0.5, 1.15, t), pitch: 0, style: "calm" };
  if (tone) Object.assign(p, tone === "nervous" ? { style: tone, intonation: 1.05, speed: 0.93, pause: 1.2 } : { style: tone, intonation: 1.1, speed: 1 });
  else if (loud && t >= 0.62) Object.assign(p, { style: "angry", intonation: 1.25, speed: 1.06, pause: 0.6 });
  else if (cry) Object.assign(p, { style: "nervous", intonation: 0.95, speed: 0.92, pause: 1.25 });
  else if (end) Object.assign(p, { style: "sad", intonation: 0.95, speed: 0.9, pause: 1.35 });
  if (/こんな、感じ/.test(text)) Object.assign(p, { pitch: 0.05, intonation: 0.35, speed: 0.9 });
  return p;
}
// 声にする前の字：読みまちがえるところだけ直す（画面の字は変えない）
const read = (who, s) => Object.entries({ ...ST.read, ...CAST[who].vv.read }).reduce((x, [a, b]) => x.replaceAll(a, b), s.replace(/[「」『』]/g, "").replace(/……+/g, "、").replace(/^、+/, "").replace(/^は？/, "ハァ？"));

async function post(p, params, body) {
  const r = await fetch(`${API}${p}?${new URLSearchParams(params)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : "" });
  if (!r.ok) throw new Error(`${p} ${r.status} ${await r.text()}`);
  return p === "/synthesis" ? Buffer.from(await r.arrayBuffer()) : r.json();
}
const ki = process.argv.indexOf("--kana"), kanaOnly = ki > 0, only = kanaOnly && process.argv[ki + 1] != null ? +process.argv[ki + 1] : null;
const jobs = [...want.entries()].filter(([, w]) => only == null || w.ch === only), seen = new Set();
if (process.argv.includes("--count")) {
  const c = {};
  for (const [k, w] of want) { (c[w.who] ||= [0, 0])[0]++; if (!fs.existsSync(`${OUT}/${k}.mp3`)) c[w.who][1]++; }
  console.log("人ごとの［全部, まだ］", JSON.stringify(c));
  process.exit();
}
// ---------------- 読みの確かめ ----------------
//   2026/12/29 nitoka「「いちおくにせんまんじんぶん」になってる。…ミスは許されない。チェックちゃんとして。」
//   yomi.json の ok … 目で読んで確かめた読み。ここに無い台詞・読みが変わった台詞は、声を作らずに並べて止まる → 一行ずつ読んで、合っていたら --ok で印をつける
//             fix … 読み・切れ目を、かなで決めてある台詞（' は音の下がる所、/ は切れ目）
const YF = "tools/voice/yomi.json", YOMI = fs.existsSync(YF) ? JSON.parse(fs.readFileSync(YF, "utf8")) : { ok: {}, fix: {} };
// どの読みで作った声か。読みを直したら、その台詞だけ作り直す
const MF = "tools/voice/made.json", MADE = fs.existsSync(MF) ? JSON.parse(fs.readFileSync(MF, "utf8")) : {};
const markOk = process.argv.includes("--ok"), fresh = [], other = []; // other … 案内と望月（cast の by: "nia"）。声は tools/voice/nia_koe.py が作る
// 「、」の間（秒）。案内のドットが機械に化けるのを、言葉ごとにちゃんと見せる（2026/12/30 nitoka「買い物のところとか、人格の心電図とかが短いかな。もうちょい長くてもいい。かといって、文字に合わせても欲しい」）
const GAP = { "駅のカメラ、買い物、夜中に検索した言葉。": [1.05, 1.05], "人格の写しなら、いつでも起こせますよ。使う前に、聞いておくことは？": [0.36, 1.1, 0.42], "そのほうが、話しやすいかと思って。": [1], "つまり、人格を宿しています。": [0.5], "AIですよ。よく、間違えられます。": [0.55, 0.2], "本当のことを突きつけられたら、認めます。そういう決まりになってます。": [0.28, 0.5] };
const print = (t, who) => hash(YOMI.ok[t] + (GAP[t] || "")) + (CAST[who].vv.by || ""); // 声の作り方を替えた人は、しるしも替わる
// 数字が「じゅう・にかい」と切れないように、つなげる
const joinNum = k => k.replace(/ニ'ジュウ\/サン'ジ/g, "ニジュウサ'ンジ").replace(/((?:^|[\/、？])(?:[^\/、？]*?)(?:ジュ|ヒャ|セ)(?:ウ|_?ク|ン))'\/(?=(?:イ|ニ|サ|ヨ|ゴ|ロ|ナ|シ|ハ|キュ|ク|レ)[^\/、？]*(?:カイ|ニチ|ヨッカ|ジ(?!ュ)|フン|プン|ド|コ|ダン|バン|エン|ニン|ケン|ネン))/g, "$1");
const ri = process.argv.indexOf("--redo"), redo = ri > 0 ? process.argv[ri + 1].split(",") : [], wi = process.argv.indexOf("--who"), whose = wi > 0 ? process.argv[wi + 1] : null;
let made = 0;
async function worker() {
  for (;;) {
    const j = jobs.shift();
    if (!j) return;
    const [key, w] = j, file = `${OUT}/${key}.mp3`, vv = CAST[w.who].vv;
    if (!kanaOnly && !markOk && fs.existsSync(file) && YOMI.ok[w.text] && MADE[key] === print(w.text, w.who) && !redo.some(x => w.text.includes(x)) && w.who !== whose) continue;
    if ((kanaOnly || markOk) && seen.has(w.who + w.text)) continue;
    seen.add(w.who + w.text);
    const m = manner(w), speaker = vv.styles[m.style] ?? vv.styles.calm, q = await post("/audio_query", { text: read(w.who, w.text), speaker });
    const base = q.kana, kana = YOMI.fix[w.text] || joinNum(base);
    if (kana !== base) { q.accent_phrases = await post("/accent_phrases", { text: kana, speaker, is_kana: true }); q.kana = kana; }
    if (markOk) { YOMI.ok[w.text] = kana; continue; }
    if (!kanaOnly && YOMI.ok[w.text] !== kana) { fresh.push(`${w.who} ${w.text}\n    ${kana.replace(/_/g, "")}`); continue; }
    if (kanaOnly && process.argv.includes("--jobs")) { console.log(JSON.stringify({ who: w.who, text: w.text, kana, keys: [...want].filter(([, x]) => x.who === w.who && x.text === w.text).map(([k, x]) => ({ k, t: +x.t.toFixed(3), ch: x.ch, ...manner(x) })), gap: GAP[w.text], read: read(w.who, w.text), print: print(w.text, w.who) })); continue; }
    if (kanaOnly) { if (!process.argv.includes("--new") || YOMI.ok[w.text] !== kana) console.log(`${w.who} ${w.text}\n    ${q.kana.replace(/_/g, "")}`); continue; }
    if (vv.by === "nia") { other.push(`${w.who} ${w.text}`); continue; }
    Object.assign(q, { intonationScale: m.intonation, speedScale: m.speed * (vv.speed || 1), pitchScale: m.pitch, pauseLengthScale: m.pause, prePhonemeLength: 0.04, postPhonemeLength: 0.18 });
    if (GAP[w.text]) { const ps = q.accent_phrases.filter(a => a.pause_mora); if (ps.length !== GAP[w.text].length) throw new Error("間の数がちがう " + w.text); ps.forEach((a, i) => (a.pause_mora.vowel_length = (GAP[w.text][i] * q.speedScale) / q.pauseLengthScale)); }
    const wav = await post("/synthesis", { speaker }, q);
    // 大きさは、大声だけ少し大きく。ほかはそろえる
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", "pipe:0", "-af", `loudnorm=I=${m.style === "angry" && /！/.test(w.text) ? -15 : -18}:TP=-1.5`, "-ac", "1", "-ar", "24000", "-b:a", "48k", file], { input: wav });
    made++;
    MADE[key] = print(w.text, w.who);
    if (made % 40 === 0) fs.writeFileSync(MF, JSON.stringify(MADE));
  }
}
await Promise.all([1, 2, 3].map(worker));
if (markOk) {
  const all = new Set([...want.values()].map(w => w.text)); // 使わなくなった台詞の印は消す
  YOMI.ok = Object.fromEntries(Object.entries(YOMI.ok).filter(([t]) => all.has(t)).sort());
  fs.writeFileSync(YF, JSON.stringify(YOMI, null, 1) + "\n");
  console.log("読みに印をつけた", Object.keys(YOMI.ok).length);
  process.exit();
}
fs.writeFileSync(MF, JSON.stringify(Object.fromEntries(Object.entries(MADE).filter(([k]) => want.has(k)).sort())) + "\n");
if (fresh.length) { console.log("読みを確かめていない台詞（声は作っていない。一行ずつ読んで、合っていたら --ok）\n" + fresh.join("\n")); process.exit(1); }
if (other.length) { console.log("案内・望月の声がまだ（python tools/voice/nia_koe.py で作る）\n" + [...new Set(other)].join("\n")); process.exit(1); }
if (!kanaOnly) {
  const keep = new Set([...want.keys()].map(k => k + ".mp3"));
  for (const f of fs.readdirSync(OUT)) if (f.endsWith(".mp3") && !keep.has(f)) fs.unlinkSync(`${OUT}/${f}`);
  const names = [...new Set([...[...want.values()].map(w => CAST[w.who].vv.name), "玄野武宏", "九州そら"])]; // 玄野武宏 … 1億2千万人の声が重なる音（tools/beat/annai_sfx.py）と、タクシーの運転手。九州そら … タクシーの受付（tools/voice/denwa.py）
  fs.writeFileSync(`${OUT}/index.js`, `// 写しの声の一覧（tools/voice/koe.mjs が書き出す。手で直さない）\nvar KOE_VOICE = ${JSON.stringify({ credit: names.map(n => "VOICEVOX:" + n).join("、"), list: [...want.keys()] })};\n`);
}
console.log(`台詞 ${want.size}・作った ${made}`);
