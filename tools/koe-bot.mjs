// 三部（docs/trial-test.html）を自動で遊ぶ手。koe-test.mjs（章ごとに、全部の返事を試す）と koe-pass.mjs（はじめから結末まで通す）が使う
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

export async function open(w, h, scale = 1) {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale }), errs = [];
  p.on("pageerror", e => errs.push(e.message));
  p.on("response", r => r.status() >= 400 && !/voice\//.test(r.url()) && errs.push(`${r.status()} ${r.url().replace(/.*\/docs\//, "")}`));
  return { b, p, errs };
}
// o：c 章・a 幕・only その章（幕）だけ・style 遊び方・every 何行ごとに写すか・ends 結末をいくつ見るか・limit 秒・slow 人の速さ（声と字が終わるまで待つ。音を録るとき）
export async function play(p, o) {
  return p.evaluate(async o => {
    const $ = q => document.querySelector(q), sleep = ms => new Promise(r => setTimeout(r, ms));
    const out = { near: 0, dive: 0, wrap: 0, bad: [], ends: [], verdict: [], chapters: [] }, log = [], tried = new Set(), seen = new Set();
    let D = null, flat = [], S = null;
    const collect = () => { flat = []; (function w(ss) { for (const s of ss || []) if (typeof s === "object") { for (const k of ["test", "point", "choose"]) if (s[k]) { const t = s[k]; flat.push([k, t]); w(t.after); (t.lines || []).forEach(l => { w(l.dive); w(l.deep); }); w(t.stuck); Object.values(t.near || {}).forEach(v => w([].concat(v))); w(t.then); (t.each || []).forEach(e => w(e.then)); (t.opts || []).forEach(x => { w(x.say); w(x.then); }); } w(s.then); w(s.else); } })(D.acts.flatMap(a => a.steps)); };
    const has = (q, c) => $(q).classList.contains(c);
    const vis = c => has("#deck", c) && !has("#deck", "hide") && !has("#files", "on") && !has("#deck", "coach");
    let seed = o.style.length * 7919 + o.style.charCodeAt(0);
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const keep = { all: () => true, dive: a => a[0] === "dive", plain: () => false, wrong: a => a[0] === "opt" || a[0] === "miss" || (a[0] === "near" && rnd() < 0.5), hint: a => a[0] === "hint" || (a[0] === "dive" && rnd() < 0.4), rand: a => rnd() < 0.3 && a[0] !== "miss" }[o.style];
    const rail = t => { const x = [...$("#rail").children].find(b => b.textContent === t); if (x) x.click(); return !!x; };
    async function show(f, s, turn) {
      $("#hShow").click();
      for (let i = 0; i < 200 && !has("#files", "on"); i++) await sleep(5);
      const tab = [...$("#fTabs").children].find(b => b.dataset.id === f);
      if (!tab) throw new Error("記録がない " + f);
      tab.click();
      const d = D.files[f];
      if (d.find) { // 検索する記録：時刻だけで探す
        const r = !d.seek && s && d.rows.find(r => r[0] + r[2].replace(":", "") === s);
        const q = d.seek ? d.seek(s || "") : { name: r ? "" : "安藤", hour: r ? `${r[1]}-${r[2].slice(0, 2)}` : "" };
        $("#fName").value = d.seek && !s ? d.find.name || "" : q.name || ""; $("#fHour").value = d.seek && !s ? d.find.hour : q.hour;
        $("#fName").dispatchEvent(new Event("input"));
      } else if (s) for (let k = 0; k < 3 && !$(`#turn [data-s="${s}"]`); k++) { KOE.state.sub[f] = k; tab.click(); }
      const el = s ? $(`#turn [data-s="${s}"]`) : $("#turn [data-s]");
      if (!el) throw new Error("字がない " + f + "/" + s);
      const desk = $("#desk").getBoundingClientRect(), cx = desk.x + desk.width / 2, cy = desk.y + desk.height / 2;
      const ev = (t, x, y) => $("#desk").dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: 1, bubbles: true }));
      $("#desk").setPointerCapture = () => {};
      if (turn) { ev("pointerdown", cx + 120, cy); for (let a = 0; a <= 180; a += 10) ev("pointermove", cx + 120 * Math.cos(a / 57.3), cy + 120 * Math.sin(a / 57.3)); ev("pointerup", cx - 120, cy); await sleep(520); }
      const r = el.getClientRects()[0], x = r.x + r.width / 2, y = r.y + r.height / 2;
      if (r.bottom > desk.bottom + 1 || r.top < desk.top - 1 || r.left < -1 || r.right > innerWidth + 1) out.bad.push(`紙からはみ出す ${f}/${s}`);
      ev("pointerdown", x, y); ev("pointerup", x, y);
      if (!has("#fGo", "ok")) throw new Error("字にさわれない " + f + "/" + s);
      const got = $("#turn .pick")?.dataset.s;
      if (s && got !== s) out.bad.push(`ちがう所を拾う ${f}/${s} → ${got}`);
      $("#fGo").click();
    }
    const snap = async tag => { if (!o.every) return; SLICE.off = false; await sleep(260); await snapN(tag || ""); SLICE.off = !!D && !$("#scene").classList.contains("on") ? true : true; };
    const check = () => { // 台詞が切れていないか・重なっていないか
      const t = $("#talk").getBoundingClientRect(), m = [...document.querySelectorAll("#talk .m")].at(-1); if (!m) return;
      const r = m.getBoundingClientRect(), tx = m.textContent.slice(0, 24); log.push(m.innerText.trim().replace(/\n+/g, "：")); // 出た順の会話
      if (r.bottom > t.bottom + 2 || r.top < t.top - 2) out.bad.push("切れ " + tx);
      if (r.right > innerWidth + 1 || r.left < -1) out.bad.push("はみ出し " + tx);
      for (const id of ["paper", "pin"]) { const e = $("#" + id); if (!e.classList.contains("on") || getComputedStyle(e).opacity === "0") continue; const q = e.getBoundingClientRect(); if (q.bottom > r.top && q.top < r.bottom && q.right > r.left && q.left < r.right) out.bad.push(id + "と重なる " + tx); }
    };
    SLICE.off = true; // 3D は描かない（見た目は別に確かめる）
    KOE.go(o.c || 0, o.a || 0);
    const t0 = performance.now();
    let said = 0, last = performance.now(), sig = "";
    const stopAt = () => KOE.state?.done || (o.only && KOE.state && (KOE.state.c !== (o.c || 0) || (o.one && KOE.state.act != null && KOE.state.act !== (o.a || 0))));
    while (!stopAt()) {
      await sleep(8);
      if (KOE.data !== D && KOE.state) { D = KOE.data; S = KOE.state; collect(); out.chapters.push(D.pick || D.name); }
      if (!D) continue;
      const now = `${KOE.state.log.length}|${$("#deck").className}|${$("#term").textContent.length}|${$("#line").textContent}|${$("#files").className}|${$("#end").className}|${$("#dusk").className}`;
      if (now !== sig) { sig = now; last = performance.now(); }
      if (performance.now() - last > (o.slow ? 45000 : 15000)) throw new Error(`止まった：${D.pick} ${sig.slice(0, 160)}`);
      if (performance.now() - t0 > (o.limit || 280) * 1000 && o.slow) return { ...out, cut: true, sec: Math.round((performance.now() - t0) / 1000), log };
      if (performance.now() - t0 > (o.limit || 280) * 1000) throw new Error("時間切れ：" + $("#line").textContent);
      if ($("#line").scrollWidth > $("#line").clientWidth + 1) out.wrap++;
      if (has("#files", "on")) { if ($("#fGo").textContent === "閉じる") { if (!seen.has($("#turn").textContent)) { seen.add($("#turn").textContent); await snap("doc"); } $("#fGo").click(); } continue; }
      if (has("#caught", "on")) { await snap("caught"); $("#cGo").click(); out.caught = 1; continue; }
      if (has("#end", "on")) { await snap("end"); out.verdict.push(D.name + " " + $("#eV").textContent + "：" + [...document.querySelectorAll("#eL li")].map(x => (x.classList.contains("true") ? "○" : "×") + x.textContent).join(" ")); $("#eGo").click(); await sleep(60); if (o.only) break; continue; }
      if (has("#fin", "on")) { await snap("fin"); const n = $("#fin b").textContent; out.ends.push(n); if (o.slow) return { ...out, log }; (out.ends.length < (o.ends || 1) ? $("#nAgain") : $("#nTop")).click(); await sleep(60); continue; }
      if (has("#term", "on")) { if (has("#term", "done")) { const x = $("#term").textContent; if (!seen.has(x)) { seen.add(x); log.push("［画面］" + $("#term > div").innerText.replace(/\n+/g, " / ")); await snap("term"); } } if (o.slow) { if (!has("#term", "done")) { o._term = 0; continue; } if (!o._term) o._term = performance.now(); if (performance.now() - o._term < 2200) continue; o._term = 0; } /* 音を録るときは、読み終わるまで待つ（曲が鳴る間もなく飛ばしてしまうので） */ $("#term").click(); continue; }
      if (vis("wait") || vis("tell")) {
        if (vis("wait") && !$("#talk .m")) continue;
        if (o.slow) { // 読み終わるころ・声が終わるころに、次へ
          const i = KOE_LOG.findLastIndex(x => x[1] === "文字"), T = KOE_LOG[i];
          if (!T || (o._done === T && performance.now() - o._at < 1500)) continue;
          const you = T[2] === "you";
          let end = T[0] + T[3].length * (you ? 45 : 26) + 450;
          const v = KOE_LOG.slice(i).find(x => x[1] === "声");
          if (v) { const st = ST.findLast(q => Math.abs(q[0] - v[0]) < 40 && !q[2] && q[1] < 20); /* 同時に始まった曲を、声と数えない */ if (st) end = Math.max(end, st[0] + st[1] * 1000 + 250); } else if (you && performance.now() - T[0] < 900) continue;
          if (performance.now() < end) continue;
          o._done = T; o._at = performance.now();
          KOE_LOG.push([performance.now(), "送る", ""]);
        }
        if (vis("wait")) check(); else if ($("#line").getAttribute("aria-label")) log.push("｜" + $("#line").getAttribute("aria-label")); if (o.every && ++said % o.every === 0) await snap(); $("#talk").click(); continue; }
      if (has("#deck", "coach") && !has("#deck", "hide")) { // 使い方の説明。ボタンが見えたまま、師匠が話す
        if (!$("#talk .m")) continue;
        if (o.slow && performance.now() - (o._coach || 0) < 2600) continue;
        o._coach = performance.now(); check(); if (o.every && ++said % o.every === 0) await snap(); $("#talk").click(); continue; }
      const line = $("#line").getAttribute("aria-label");
      const step = flat.find(([k, t]) => (k === "test" ? vis("exam") && t.lines.some(l => l.t === line) : (k === "point" ? vis("asking") : vis("choosing")) && t.q === line));
      if (!step) continue;
      const [k, t] = step;
      if (!seen.has(t)) { seen.add(t); await sleep(o.slow ? 1200 : 60); await snap(k); log.push(`〔${k === "test" ? "言い分：" + t.title : t.tag + "：" + t.q}〕`); }
      if (!tried.has(t)) {
        tried.add(t);
        let todo = [];
        if (k === "test") t.lines.forEach(l => { todo.push(["dive", l.t]); if (l.deep) todo.push(["dive", l.t]); for (const h of l.hint) todo.push(["hint", l.t]); });
        for (const h of t.hint || []) todo.push(["hint"]);
        if (k === "choose") t.opts.filter(x => !x.ok).forEach(x => todo.push(["opt", x.t]));
        else for (const key of Object.keys(t.near || {})) { const q = key.split("|"), l = q.length === 3 || /^\d$/.test(q[0]) ? +q.shift() : null; todo.push(["near", l, q[0], q[1]]); if (JSON.stringify(t.near[key]).includes('"turned"')) for (let i = 0; i < 2; i++) todo.push(["near", l, q[0], q[1], 0, 1]); /* 紙を回したときの返事も（2回目の言い返しまで） */ }
        if (k === "test" && t === flat.find(x => x[0] === "test")?.[1]) for (let i = 0; i < 6; i++) todo.push(["miss"]);
        if (k === "test") todo.sort((x, y) => (y[0] === "dive") - (x[0] === "dive")); // 先に全部潜る（言い分が増える・手詰まりになる）
        t._todo = todo.filter(keep);
        t._each = (t.each || []).slice();
        const sa = o.saki && k === "test" && (t.ans || []).find(x => x.see != null); // まだ出ていない言い分の証拠を、先にぶつける人
        if (sa && !rail(t.lines[sa.see].t)) { rail(t.lines[0].t); await show(sa.f, sa.s?.[0]); out.near++; await sleep(30); continue; }
      }
      const a = t._todo.shift();
      if (a) {
        if (a[0] === "dive") { if (rail(a[1])) { $("#hDive").click(); out.dive++; } else if (!a[2]) t._todo.splice(t._todo.findLastIndex(x => x[0] === "dive") + 1, 0, ["dive", a[1], 1]); /* まだ出ていない言い分は、あとで */ }
        else if (a[0] === "hint") { if (k !== "test" || rail(a[1])) (k === "choose" ? $("#opts .hint") : $("#hHint")).click(); }
        else if (a[0] === "opt") [...$("#opts").children].find(b => b.textContent === a[1]).click();
        else if (a[0] === "miss") { // 返事の用意がない記録を、わざとぶつける
          const f = KOE.state.files.find(f => !Object.keys(t.near || {}).some(x => x.split("|").includes(f)) && !(t.ans || []).some(x => x.f === f)) || KOE.state.files[0];
          $("#rail").children[0].click(); await show(f);
        } else {
          const [, l, f, s] = a;
          if (!KOE.state.files.includes(f)) { out.bad.push(`near の記録がまだ無い ${f}`); continue; }
          // 言い分の番号がない返事は、正解にならない言い分にぶつけて確かめる
          const hit = i => [...(t.ans || []), ...(t._each || []).flatMap(e => (e.need == null || !t._each.some(y => (y.off || [y.l]).includes(e.need)) ? e.ans : []).map(x => ({ ...(e.l == null ? {} : { l: [e.l] }), ...x })))].some(x => x.f === f && (!x.s || !s || x.s.includes(s)) && (!x.l || x.l.includes(i)));
          if (k === "test" && l != null && !rail(t.lines[l].t)) continue; // もう無い・まだ無い言い分
          if (k === "test" && (l != null ? hit(l) : t.lines.every((_, i) => hit(i)))) { if (!a[4]) (t._late ||= []).push([...a.slice(0, 4), 1]); continue; } // どこにぶつけても当たる：一つ崩してから、もう一度
          if (k === "test" && l == null) rail(t.lines[Math.max(0, t.lines.findIndex((_, i) => !hit(i)))].t);
          await show(f, s, a[5]); out.near++;
        }
        await sleep(30);
        continue;
      }
      if (k === "choose") {
        const oks = t.opts.filter(x => x.ok), pickOne = oks.length > 1 && oks[0].then ? oks[out.ends.length % oks.length] : oks.at(o.style === "dive" || o.style === "hint" ? -1 : 0);
        [...$("#opts").children].find(b => b.textContent === pickOne.t).click();
      } else {
        const free = (t._each || []).filter(e => e.need == null || !t._each.some(x => (x.off || [x.l]).includes(e.need))); // 先に崩すものがある言い分は、あと
        const part = t.each ? t._each.splice(t._each.indexOf(free.at(o.michi ?? { wrong: -1, hint: 1 }[o.style] ?? 0) || free[0]), 1)[0] : t, n = part.ans[0];
        // 暴く言い分：ふつうは、消える言い分か、はじめに書いてあるもの。o.iibun があれば、その番号の言い分にぶつけてみる（どこにぶつけても通るかを見る）
        const uke = t.each ? (part.l != null ? [part.l] : [(part.off || [0])[0], ...(t.lines || []).keys()]) : n.see != null ? [n.see] : n.l ?? [...(t.lines || []).keys()];
        if (k === "test" && o.iibun != null && (t.each ? part.l == null : !n.l || n.l.includes(o.iibun))) uke.unshift(o.iibun);
        if (k === "test" && !uke.some(i => t.lines[i] && rail(t.lines[i].t))) { // 暴く言い分が、まだ出ていない：出るまで潜る
          if (t.each) t._each.unshift(part);
          t._dig ||= t.lines.flatMap(l => [l.t, l.t]);
          const x = t._dig.shift();
          if (!x) throw new Error("暴く言い分が、出てこない：" + t.title);
          if (rail(x)) { $("#hDive").click(); out.dive++; }
          await sleep(30);
          continue;
        }
        if (!KOE.state.files.includes(n.f)) { // まだ手もとにない記録：その尋問の中で、出てくる所をさわる（例：メールの「添付」）
          const key = Object.keys(t.near || {}).find(x => JSON.stringify(t.near[x]).includes(`"file":"${n.f}"`));
          if (!key) throw new Error("記録が、出てこない：" + n.f);
          if (t.each) t._each.unshift(part);
          await show(...key.split("|"));
          await sleep(30);
          continue;
        }
        const nth = k === "point" ? { dive: 1, hint: 2 }[o.style] ?? 0 : 0; // 正解がいくつもあるときは、遊び方ごとに、ちがうものを選ぶ
        await show(n.f, n.s?.[nth] ?? n.s?.[0], n.turn);
        if (part.off) t._each = t._each.filter(e => !(e.off || []).some(k => part.off.includes(k))); // 同じ所へ着く別の道は、もう通れない
        if (t._late) { t._todo.push(...t._late); t._late = null; }
      }
      await sleep(30);
      if (o.every) await sleep(10);
    }
    return { ...out, sec: Math.round((performance.now() - t0) / 1000), log };
  }, o).catch(e => ({ fail: e.message.split("\n").slice(0, 2).join(" ") }));
}
