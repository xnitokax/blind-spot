// 台本の会話だけを抜き出して、人が読むための形にする（潜る・外れ・相談・選ぶ）
//   使い方：node tools/koe-yomu.mjs [章の番号 …] [--dive | --all | --kazu]
//     --kazu … 潜る会話の行数だけを、言い分の順に並べる（短いのが固まっていないかを見る）
//   自動で遊ぶテストは「止まらないか・字が切れないか」しか見ない。話がつながっているかは、これを出して1行ずつ読む
//   見ること：聞かれたことに答えているか／「AだからB」が、その場で納得できるか／主語が分かるか／つっこみが、すぐ前のボケにかかっているか
import fs from "node:fs";
import vm from "node:vm";
const args = process.argv.slice(2), only = args.filter(a => /^\d+$/.test(a)).map(Number), all = args.includes("--all");
const box = vm.createContext({ console, window: {}, document: { addEventListener() {} } });
box.window = box;
const html = fs.readFileSync("docs/trial-test.html", "utf8");
for (const [, f] of html.matchAll(/src="(js\/koe-[\w-]+\.js)/g)) vm.runInContext(fs.readFileSync("docs/" + f, "utf8"), box, { filename: f });
const list = vm.runInContext("KOE_STORY.chapters || KOE_STORY.list || []", box);
const line = s => typeof s === "string" ? "    " + s : s.add != null ? `    ＋ 言い分${s.drop != null ? "が変わる" : "が増える"}「${now?.lines?.[s.add]?.t}」` : s.lose ? "    − 回線が減る" : s.role ? "    ◎ 名札 → " + s.role : s.choose ? `    ？ ${s.choose.tag}：${s.choose.q}\n` + s.choose.opts.map(o => `      ・${o.t}${o.ok ? "" : "（もう一度）"}\n${(o.say || []).map(line).filter(Boolean).map(x => "    " + x).join("\n")}`).join("\n") + (s.choose.then ? "\n" + s.choose.then.map(line).filter(Boolean).join("\n") : "") : s.not ? `    〔${s.not} でないなら〕\n${(s.then || []).map(line).join("\n")}` : s.if ? `    〔${s.if} なら〕\n${(s.then || []).map(line).join("\n")}${s.else ? `\n    〔でなければ〕\n${s.else.map(line).join("\n")}` : ""}` : "";
if (args.includes("--kazu")) {
  const n = ss => (ss || []).reduce((a, s) => a + (typeof s === "string" ? 1 : s.if ? Math.max(n(s.then), n(s.else)) : s.choose ? 1 + Math.max(0, ...s.choose.opts.map(o => n(o.say))) + n(s.choose.then) : 0), 0), seen = new Set();
  const go = (ss, c) => { for (const s of ss || []) if (typeof s === "object") { for (const k of ["test", "point", "choose"]) { const t = s[k]; if (!t || seen.has(t)) continue; seen.add(t); if (k === "test") { console.log(`\n【${c}】${t.title}`); for (const l of t.lines) console.log(`  ${String(n(l.dive)).padStart(2)} ${"■".repeat(n(l.dive))}  ${l.t}`); } go(t.after, c); for (const e of t.each || []) go(e.then, c); go(t.then, c); for (const o of t.opts || []) { go(o.say, c); go(o.then, c); } } go(s.then, c); go(s.else, c); } };
  list.forEach((D, i) => { if (!only.length || only.includes(i)) for (const a of D.acts) go(a.steps, `${i} ${D.name || D.pick}・${a.no || ""}`); });
  process.exit();
}
let now = null;
const out = (h, ss) => { const t = [].concat(ss || []).map(line).filter(Boolean).join("\n"); if (t) console.log(`  ▼ ${h}\n${t}`); };
function walk(ss) {
  for (const s of ss || []) {
    if (typeof s === "string") { if (all) console.log("  " + s); continue; }
    if ((s.if || s.not || s.add != null || s.role || s.lose) && all) console.log(line(s));
    for (const k of ["test", "point", "choose"]) {
      const t = s[k]; if (!t) continue;
      console.log(`\n ■ ${t.title || t.q}`);
      if (k === "test") now = t;
      for (const l of t.lines || []) { out((l.hide ? "（増える言い分）" : "") + "潜る「" + l.t + "」", l.dive); out("　奥へ", l.deep); if (all) out("相談「" + l.t + "」", (l.hint || []).flat()); }
      for (const [n, v] of Object.entries(t.near || {})) if (all) out("惜しい " + n, v);
      for (const o of t.opts || []) out("選ぶ「" + o.t + "」", o.say);
      out("手詰まり", t.stuck);
      walk(t.after); for (const e of t.each || []) walk(e.then); walk(t.then);
    }
  }
}
list.forEach((D, i) => { if (only.length && !only.includes(i)) return; console.log(`\n======== ${i} ${D.pick || D.name}`); for (const a of D.acts) { console.log(`\n ── ${a.no || ""}幕 ${a.title || ""}`); walk(a.steps); } });
