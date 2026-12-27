// 三部の試作を、一幕から最後まで続けて遊び、場面ごとに画面を写す（出す前のチェック用）。台詞の切れ・はみ出し・重なりも数える
//   先に node tools/serve.mjs。使い方：node tools/koe-pass.mjs 遊び方 幅 高さ 何行ごとに写すか
//   遊び方：dive 全部潜る・plain 潜らない・wrong 外しまくる・hint 相談しまくる・rand 適当。写した画面は、一時フォルダの koe-pass に
import fs from "node:fs";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
const OUT = tmpdir() + "/koe-pass";
fs.mkdirSync(OUT, { recursive: true });
const { chromium } = createRequire(import.meta.url)("playwright");
const from = 0, all = true, [STYLE, W, H, EVERY] = process.argv.slice(2);
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: { width: +W, height: +H } });
const errs = [];
p.on("pageerror", e => errs.push(e.message));
let shots = 0; await p.exposeFunction("snapN", async () => { await p.screenshot({ path: `${OUT}/P_${STYLE}_${String(shots++).padStart(3,"0")}.png` }); });
await p.goto(`http://localhost:8766/docs/trial-test.html?fast`);
await p.waitForFunction(() => document.querySelector("#stage canvas"));
const res = await p.evaluate(async ({ from, all, STYLE, EVERY }) => {
  const $ = q => document.querySelector(q), sleep = ms => new Promise(r => setTimeout(r, ms));
  const D = KOE_ANDO, out = { near: 0, dive: 0, wrap: 0 }, tried = new Set();
  const flat = [];
  (function w(ss) { for (const s of ss || []) if (typeof s === "object") { for (const k of ["test", "point", "choose"]) if (s[k]) { flat.push([k, s[k]]); w(s[k].then); } } })(D.acts.flatMap(a => a.steps));
  const vis = c => $("#deck").classList.contains(c) && !$("#deck").classList.contains("hide") && !$("#files").classList.contains("on");
  async function show(f, s, turn) {
    $("#hShow").click();
    for (let i = 0; i < 200 && !$("#files").classList.contains("on"); i++) await sleep(5);
    [...$("#fTabs").children].find(b => b.dataset.id === f).click();
    if (f === "jinji" && s) KOE.state.sub.jinji = +s.slice(-1), [...$("#fTabs").children].find(b => b.dataset.id === f).click();
    if (D.files[f].find) { // 検索する記録：時刻だけで探す
      const r = s && D.files[f].rows.find(r => r[0] + r[2].replace(":", "") === s);
      $("#fName").value = r ? "" : "安藤"; $("#fHour").value = r ? `${r[1]}-${r[2].slice(0, 2)}` : "";
      $("#fName").dispatchEvent(new Event("input"));
    }
    const el = s ? $(`#turn [data-s="${s}"]`) : $("#turn [data-s]");
    if (!el) throw new Error("字がない " + f + "/" + s);
    const desk = $("#desk").getBoundingClientRect(), cx = desk.x + desk.width / 2, cy = desk.y + desk.height / 2;
    const ev = (t, x, y) => $("#desk").dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: 1, bubbles: true }));
    $("#desk").setPointerCapture = () => {};
    if (turn) { ev("pointerdown", cx + 120, cy); for (let a = 0; a <= 180; a += 10) ev("pointermove", cx + 120 * Math.cos(a / 57.3), cy + 120 * Math.sin(a / 57.3)); ev("pointerup", cx - 120, cy); await sleep(520); }
    const r = el.getClientRects()[0];
    ev("pointerdown", r.x + r.width / 2, r.y + r.height / 2); ev("pointerup", r.x + r.width / 2, r.y + r.height / 2);
    if (!$("#fGo").classList.contains("ok")) throw new Error("字にさわれない " + f + "/" + s);
    $("#fGo").click();
  }
  const bad = (out.bad = []), snap = async () => { SLICE.off = false; await sleep(260); await snapN(); SLICE.off = true; };
  let said = 0, seed = STYLE.length * 7919 + STYLE.charCodeAt(0); const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const seen = new Set();
  const keep = { dive: a => a[0] === "dive", plain: a => false, wrong: a => a[0] === "opt" || (a[0] === "near" && rnd() < .5), hint: a => a[0] === "hint" || (a[0] === "dive" && rnd() < .4), rand: a => rnd() < .3 && a[0] !== "miss" }[STYLE];
  const check = () => { // 台詞が切れていないか・重なっていないか
    const t = $("#talk").getBoundingClientRect(), m = [...document.querySelectorAll("#talk .m")].at(-1); if (!m) return;
    const r = m.getBoundingClientRect(), tx = m.textContent.slice(0, 24);
    if (r.bottom > t.bottom + 2 || r.top < t.top - 2) bad.push("切れ " + tx);
    if (r.right > innerWidth + 1 || r.left < -1) bad.push("はみ出し " + tx);
    for (const id of ["paper", "pin"]) { const e = $("#" + id); if (!e.classList.contains("on") || getComputedStyle(e).opacity === "0") continue; const q = e.getBoundingClientRect(); if (q.bottom > r.top && q.top < r.bottom && q.right > r.left && q.left < r.right) bad.push(id + "と重なる " + tx); }
  };
  SLICE.off = true; // 3D は描かない（速く終わるように。見た目は別に確かめる）
  $(`#boot .acts button[data-a="${from}"]`).click();
  const t0 = performance.now();
  let idle = 0, sig = "";
  while (!KOE.state?.done && true) {
    await sleep(8);
    if (performance.now() - t0 > 280000) throw new Error("時間切れ：" + $("#line").textContent);
    if ($("#line").scrollWidth > $("#line").clientWidth + 1) out.wrap++;
    if ($("#files").classList.contains("on")) { if (!$("#fTabs").children[1]) $("#fGo").click(); continue; }
    if ($("#caught").classList.contains("on")) { $("#cGo").click(); out.caught = 1; continue; }
    if (vis("wait")) { check(); if (++said % EVERY === 0) await snap(); $("#talk").click(); continue; }
    const line = $("#line").getAttribute("aria-label");
    const step = flat.find(([k, t]) => (k === "test" ? vis("exam") && t.lines.some(l => l.t === line) : (k === "point" ? vis("asking") : vis("choosing")) && t.q === line));
    if (!step) continue;
    const [k, t] = step;
    if (!seen.has(t)) { seen.add(t); await sleep(60); await snap(); }
    if (all && !tried.has(t)) {
      tried.add(t);
      t._todo = [];
      if (k === "test") t.lines.forEach((l, i) => { t._todo.push(["dive", i]); for (const h of l.hint) t._todo.push(["hint", i]); });
      for (const h of t.hint || []) t._todo.push(["hint"]);
      if (k === "choose") t.opts.filter(o => !o.ok).forEach(o => t._todo.push(["opt", o]));
      else { for (const key of Object.keys(t.near || {})) { const q = key.split("|"), l = q.length === 3 ? +q.shift() : null; t._todo.push(["near", l, q[0], q[1]]); } }
      if (t === flat[0][1]) for (let i = 0; i < 6; i++) t._todo.push(["miss"]);
    }
    if (!t._cut) { t._cut = 1; t._todo = (t._todo || []).filter(keep); }
    const a = t._todo.shift();
    if (a) {
      if (a[0] === "dive") { $("#rail").children[a[1]].click(); $("#hDive").click(); out.dive++; }
      if (a[0] === "hint" && k === "test") $("#rail").children[a[1]].click();
      if (a[0] === "hint") (k === "choose" ? $("#opts .hint") : $("#hHint")).click();
      if (a[0] === "opt") [...$("#opts").children].find(b => b.textContent === a[1].t).click();
      if (a[0] === "miss") { $("#rail").children[0].click(); await show("mail" in D.files && KOE.state.files.includes("mail") ? "mail" : "gate"); }
      if (a[0] === "near") {
        const [, l, f, s] = a;
        if (!KOE.state.files.includes(f)) continue;
        const el = document.createElement("div");
        if (k === "test") $("#rail").children[l ?? 0].click();
        await show(f, s);
        out.near++;
      }
      await sleep(30);
      continue;
    }
    if (k === "choose") [...$("#opts").children].find(b => b.textContent === t.opts.filter(o => o.ok).at(STYLE === "dive" || STYLE === "hint" ? -1 : 0).t).click();
    else { const n = t.ans[0]; if (!KOE.state.files.includes(n.f)) throw new Error("記録がない " + n.f); if (k === "test") $("#rail").children[n.l[0]].click(); await show(n.f, n.s?.[0], n.turn); }
    await sleep(30);
  }
  return { ...out, lies: [...document.querySelectorAll("#eL li")].map(x => (x.className ? "○" : "×") + x.textContent), say: KOE.state.log.length, chars: KOE.state.log.reduce((n, l) => n + l[2].length, 0), log: KOE.state.log.map(l => l[1] + "「" + l[2] + "」"), sec: Math.round((performance.now() - t0) / 1000) };
}, { from, all, STYLE, EVERY: +EVERY }).catch(e => ({ fail: e.message.split("\n")[0] }));
await p.waitForTimeout(2500); await p.screenshot({ path: `${OUT}/P_${STYLE}_end.png` });
const { log, ...rest } = res; console.log(STYLE, JSON.stringify(rest, null, 1), errs.length ? errs : "エラーなし");
if (process.env.SHOT) { // 最後の画面を写す
  await p.waitForTimeout(2600);
  await p.screenshot({ path: process.env.SHOT + "_end.png" });
  await p.evaluate(() => { document.querySelector("#end").classList.remove("on"); SLICE.show(1); });
  await p.waitForTimeout(2600);
  await p.screenshot({ path: process.env.SHOT + "_true.png" });
}
await b.close();
process.exit(res.fail || errs.length ? 1 : 0);
