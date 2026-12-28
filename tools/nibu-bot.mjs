// 二部の試作を、最初から最後まで自動で遊ぶ： node tools/nibu-bot.mjs nari|kami|ie|mawari [幅 高さ] [写す場所] [ふつう|まちがえる]
//   （先に node tools/serve.mjs を立てておく）場面が変わるたびに写す。まちがえる … わざと外す・師匠に相談する
import { createRequire } from "node:module";
import fs from "node:fs";
let pw; for (const p of [import.meta.url, "/opt/node22/lib/node_modules/x/"]) { try { pw = createRequire(p)("playwright"); break; } catch {} }
const [id, W = "390", H = "844", out = "", style = ""] = process.argv.slice(2), wrong = /まちがえる|wrong/.test(style);
if (out) { fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true }); }
const b = await pw.chromium.launch(), p = await b.newPage({ viewport: { width: +W, height: +H }, hasTouch: +W < 700, isMobile: +W < 700 });
const err = [], log = []; let n = 0, last = "", idle = 0, wide = 0;
p.on("pageerror", e => err.push(String(e))); p.on("console", m => m.type() === "error" && err.push(m.text()));
const shot = async t => { if (out) await p.screenshot({ path: `${out}/${String(n++).padStart(3, "0")}_${t}.png` }); };
await p.goto("http://localhost:8766/docs/part2-test.html?fast=1");
await p.evaluate(id => { NB.play(NIBU.find(x => x.id === id)); }, id);
const t0 = Date.now(), did = {};
const ST = () => p.evaluate(() => {
  const on = i => document.getElementById(i).classList.contains("on"), a = document.getElementById("nApp").classList.contains("saying");
  const clip = [...document.querySelectorAll("#nMain *, #nTalk *, #nAsk *")].filter(e => e.children.length === 0 && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow !== "visible").length;
  return { end: on("nEnd"), got: on("nGot"), ask: on("nAsk"), saying: a, m: document.querySelector("#nTalk .m:last-child p")?.textContent || "", cmp: !!document.querySelector(".cmp:not(.off)"), q: document.querySelector("#nAsk .q b")?.textContent || "", opts: [...document.querySelectorAll("#nAsk button")].map(x => x.textContent), clip, sw: document.documentElement.scrollWidth - innerWidth, name: document.getElementById("nGName").textContent };
});
while (Date.now() - t0 < 110000) {
  const s = await ST();
  if (s.sw > 0) wide++;
  if (s.end) { await p.waitForTimeout(500); await shot("end"); break; }
  if (s.got) { await p.waitForTimeout(400); await shot("got_" + s.name); log.push("◎ " + s.name); await p.click("#nGGo"); await p.waitForTimeout(120); idle = 0; continue; }
  if (s.saying) { if (s.m !== last) { last = s.m; log.push(s.m); if (out && log.length % 4 === 1) { await p.waitForTimeout(140); await shot("talk"); } } await p.evaluate(() => { const t = document.getElementById("nTap"); t.click(); t.click(); }); await p.waitForTimeout(15); idle = 0; continue; }
  if (s.ask) { await p.waitForTimeout(250); await shot("ask"); log.push(`？ ${s.q}（${s.opts.join("／")}）`); const key = s.q; did[key] = (did[key] ?? (wrong ? 0 : 0)); const RIGHT = { "なぜ、必要ですか。": 1 }; let k = RIGHT[key]; if (k == null || (wrong && did[key] < s.opts.length)) k = did[key] % s.opts.length; did[key]++; await p.evaluate(k => document.querySelectorAll("#nAsk button")[k].click(), k); await p.waitForTimeout(150); idle = 0; continue; }
  if (wrong && !did["hint" + log.length] && Object.keys(did).filter(k => k.startsWith("hint")).length < 14) { did["hint" + log.length] = 1; await p.click("#nHint", { timeout: 800 }).catch(() => {}); await p.waitForTimeout(80); continue; }
  // それぞれの手
  const act = await p.evaluate(async ({ id, wrong, turn }) => {
    const $ = s => document.querySelector(s), sleep = ms => new Promise(r => setTimeout(r, ms));
    if (id === "nari" && $(".cmp:not(.off)")) { const c = $(".cmp"); const w = wrong && turn % 5 !== 4; c.slots.forEach((s, i) => { let k = w ? (turn + i) % s.o.length : s.o.findIndex(x => x.ok), g = 0; while (c.at[i] !== k && g++ < 9) c.children[i].querySelectorAll("button")[1].click(); }); await sleep(60); return ["compose", 1]; }
    if (id === "kami" && NB.solve && !$("#nApp").classList.contains("saying")) return ["solve", 1];
    if (id === "ie" && $(".pc")) {
      if (!$(".login").classList.contains("hide")) return NB.type ? ["pin", 1] : null;
      if ($(".sw.live")) return ["switch", 1];
      if (NB.pc) return ["desk", [...NB.pc.have]];
    }
    if (id === "mawari" && NB.mw?.s && !NB.mw.busy) return ["walk", NB.mw.k];
    return null;
  }, { id, wrong, turn: (did.turn = (did.turn || 0) + 1) });
  if (!act) { await p.waitForTimeout(100); if (++idle > 60) { err.push("進まない：" + JSON.stringify(s)); await shot("stuck"); break; } continue; }
  idle = 0;
  if (act[0] === "compose") { await shot("compose"); await p.click(".cmp .send"); await p.waitForTimeout(200); }
  if (act[0] === "solve") { await p.waitForTimeout(200); await shot("strips"); await p.evaluate(() => { const f = NB.solve; NB.solve = null; f(); }); await p.waitForTimeout(700); await shot("joined"); }
  if (act[0] === "pin") { await shot("pin"); await p.click(".tocam"); await p.waitForTimeout(350); await shot("cam"); await p.click(".cam header button"); await p.waitForTimeout(300); const seq = wrong ? ["3109", "0930", "1234", "0000", "9999", "3009"] : ["3009"]; await p.evaluate(v => { NB.type(v); }, seq[did.pin = (did.pin ?? -1) + 1]); await p.waitForTimeout(400); }
  if (act[0] === "switch") { await p.waitForTimeout(200); await shot("toast"); await p.click(".tocam"); await p.waitForTimeout(350); await shot("live"); await p.evaluate(() => document.querySelector(".sw").dispatchEvent(new MouseEvent("click"))); await p.waitForTimeout(500); await shot("dark"); }
  if (act[0] === "desk") {
    const list = ["メモ帳", "メール", "工具ノート", "点検", "経費", "ごみ箱"], nm = list[(did.desk = (did.desk ?? -1) + 1) % list.length];
    if (!did.desktop) { did.desktop = 1; await shot("desktop"); }
    await p.evaluate(n => NB.pc.open(n), nm); await p.waitForTimeout(350); await shot(nm);
    const files = await p.evaluate(() => { const w = document.querySelector(".win.on .body"); return w ? [...w.querySelectorAll(".files button")].length : 0; });
    const drain = async () => { for (let i = 0; i < 60; i++) { const s = await ST(); if (s.got) { await p.waitForTimeout(300); await shot("got_" + s.name); log.push("◎ " + s.name); await p.click("#nGGo"); await p.waitForTimeout(120); } else if (s.saying) { if (s.m !== last) { last = s.m; log.push(s.m); } await p.evaluate(() => { const t = document.getElementById("nTap"); t.click(); t.click(); }); await p.waitForTimeout(15); } else { await p.waitForTimeout(30); const t = await ST(); if (!t.saying && !t.got) break; } } };
    if (nm === "工具ノート") await drain();
    for (let i = 0; i < files; i++) { const ok = await p.evaluate(({ nm, i }) => { let b = document.querySelectorAll(".win.on .files button")[i]; if (!b) { NB.pc.open(nm); b = document.querySelectorAll(".win.on .files button")[i]; } b?.click(); return !!b; }, { nm, i }); await p.waitForTimeout(120); if (ok && i < 3) await shot(nm + i); await drain(); }
    if (nm === "ごみ箱") for (const v of wrong ? ["小川", "真壁", "14番", "１３番のレンチ"] : ["13番"]) { if (!(await p.$(".win.on form"))) break; await p.fill(".win input", v); await p.waitForTimeout(60); if (v.includes("13")) await shot("answer"); await p.click(".win form button"); await p.waitForTimeout(150); await drain(); }
  }
  if (act[0] === "walk") {
    await p.waitForTimeout(120); await shot("floor" + act[1]);
    const how = wrong && !did["w" + act[1]] ? null : await p.evaluate(k => MAWARI.solve(k, 90, NB.mw.s), act[1]);
    did["w" + act[1]] = 1;
    for (const [i, a] of [...(how || "EESSEE")].entries()) { await p.evaluate(a => { NB.mw.act(a); }, a); await p.waitForTimeout(40); if (i % 6 === 5) await shot("walk" + act[1]); if ((await ST()).saying) break; }
    await p.waitForTimeout(120);
  }
}
console.log(log.join("\n"));
console.log(`【${id} ${W}】${((Date.now() - t0) / 1000).toFixed(0)}秒・台詞 ${log.length}・はみ出し ${wide}・終わりまで ${(await ST()).end ? "行けた" : "行けていない"}`, err.length ? "エラー：" + err.slice(0, 5).join(" / ") : "エラーなし");
await b.close();
