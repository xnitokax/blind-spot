// =========================================================
//  trial：三部の試作（写しの尋問）を動かす。docs/trial-test.html から TRIAL.start(台本) で使う
//    証言を一文ずつ見て、ゆさぶる（問いつめる）・つきつける（記録を見せる）。崩すと、写しが人間に近づく
//    自由入力の質問は js/ask.js で拾う。打っている途中で、予測の内なら答えが先に浮かぶ（先読み）
//    記録は2つ並べると、推理が生まれることがある（組み合わせ）。ほかの写しの証言も、記録としてつきつけられる（対質）
//  台本の書き方は js/trial-ando.js の先頭
// =========================================================

var TRIAL = (() => {
  const $ = id => document.getElementById(id);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  // 師匠の台詞は、本編と同じく「、」「。」を「, 」「. 」にする（screen.js の shishou）
  const shishou = s => s.replace(/、/g, ", ").replace(/。/g, ". ").trim();

  let D, S, askers, skip;

  // ---------------- 台詞を出す ----------------
  const logEl = () => $("log");
  function addLine(cls, html, who) {
    const d = document.createElement("div");
    d.className = `ln ${cls}`;
    d.innerHTML = (who ? `<span class="who">${esc(who)}</span>` : "") + html;
    logEl().appendChild(d);
    logEl().scrollTop = logEl().scrollHeight;
    return d;
  }
  async function say(lines, opt = {}) {
    for (const raw of lines) {
      const i = raw.indexOf(":");
      const tag = raw.slice(0, i), text = raw.slice(i + 1);
      let el;
      if (tag === "師") el = addLine("shi", esc(shishou(text)), "師匠");
      else if (tag === "*") el = addLine("sys", esc(text));
      else {
        const m = Object.values(D.minds).find(x => x.short === tag);
        el = addLine(`it ${opt.cls || ""}`, esc(text), m ? m.name : tag);
      }
      if (opt.cls === "blind") el.classList.add("freeze");
      await pause(Math.min(1400, 380 + text.length * 32));
    }
  }
  // 画面をタップすると、待ちを飛ばせる
  function pause(ms) {
    return new Promise(res => {
      const t = setTimeout(done, ms);
      function done() { clearTimeout(t); skip = null; res(); }
      skip = done;
    });
  }

  // ---------------- 動き ----------------
  async function run(acts = []) {
    for (const a of acts) {
      if (a.say) await say(a.say);
      if (a.add) for (const id of a.add) await addRecord(id);
      if (a.unmemo) S.memo = S.memo.filter(m => !a.unmemo.includes(m.text));
      if (a.memo) for (const row of a.memo) addMemo(row);
      if (a.human) await setHuman(...a.human);
      if (a.test) { S.test[a.test[0]] = a.test[1]; S.sel[a.test[0]] = 0; }
      if (a.unlock) { S.unlocked.add(a.unlock); }
      if (a.go) await go(a.go);
      if (a.scan) await scan(a.scan);
      if (a.end) await ending();
      render();
    }
  }
  async function addRecord(id) {
    if (S.have.has(id)) return;
    S.have.add(id);
    const r = D.records[id];
    addLine("sys add", `記録に追加：${esc(r.name)}`);
    pulse($("bRec"));
    render();
    await pause(500);
  }
  function addMemo(row) {
    if (S.memo.some(m => m.text === row.text)) return;
    S.memo.push(row);
    addLine("sys add", `メモに追加：${esc(row.t === "?" ? "" : row.t + "　")}${esc(row.text)}`);
    pulse($("bMemo"));
  }
  async function scan(what) {
    const el = addLine("sys scan", "");
    for (let f = 1; f <= 8; f++) {
      el.textContent = `search subjects.mind --memory "${what}" [${"▮".repeat(f)}${"·".repeat(8 - f)}]`;
      await wait(70);
    }
    el.textContent = `search subjects.mind --memory "${what}" ── done`;
    await pause(400);
  }
  async function setHuman(id, n) {
    if ((S.human[id] || 0) >= n) return;
    S.human[id] = n;
    render();
    if (id === S.cur) {
      pulse($("fig"), "grow", 1600);
      await say([`*:写しが、人間に近づいた（${["", "手足", "頭", "体つき", "顔"][n]}）`]);
    }
  }
  function pulse(el, cls = "pulse", ms = 900) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), ms);
  }
  async function go(id) {
    if (S.cur === id) return;
    S.cur = id;
    render();
    const m = D.minds[id];
    addLine("sys head", `── ${esc(m.name)}の写し（${esc(m.code)}）──`);
    if (!S.entered.has(id)) {
      S.entered.add(id);
      if (m.enter) await say(m.enter);
    }
  }

  // ---------------- 証言 ----------------
  const curMind = () => D.minds[S.cur];
  const curTestId = () => S.test[S.cur];
  const curTest = () => curMind().tests[curTestId()];
  const curLine = () => curTest().lines[S.sel[S.cur] || 0];
  const key = (tid, i) => `${S.cur}:${tid}:${i}`;

  async function press() {
    if (S.busy) return;
    S.busy = true;
    const ln = curLine();
    addLine("me", `ゆさぶる：「${esc(ln.t)}」`);
    await say((ln.press || ["……。"]).map(x => x), {});
    if (ln.pressAct) await run(ln.pressAct);
    S.busy = false;
    render();
  }

  async function present(recId) {
    if (S.busy) return;
    S.busy = true;
    closeSheet();
    const tid = curTestId(), idx = S.sel[S.cur] || 0, ln = curLine();
    addLine("me", `つきつける：${esc(D.records[recId].name)}<br><small>→「${esc(ln.t)}」</small>`);
    let res = ln.show?.[recId];
    if (typeof res === "string") res = D.shows[res];
    if (res) {
      if (res.brk) document.body.classList.add("hit"), setTimeout(() => document.body.classList.remove("hit"), 500);
      await run(res.act);
      if (res.brk && !S.broke.has(key(tid, idx))) {
        S.broke.add(key(tid, idx));
        render();
        await checkDone(tid);
      }
    } else await miss(tid);
    S.busy = false;
    render();
  }
  async function miss(tid) {
    S.trace = Math.min(100, S.trace + 10);
    document.body.classList.add("shake");
    setTimeout(() => document.body.classList.remove("shake"), 400);
    const m = curMind();
    S.wrong[tid] = (S.wrong[tid] || 0) + 1;
    const n = S.wrong[tid];
    await say([m.miss[(n - 1) % m.miss.length], D.miss[(n - 1) % D.miss.length]]);
    render();
    if (S.trace >= 100) return gameover();
    // 3回目・5回目に、本当のヒント（同じことは二度言わない）
    const hint = curTest().hint, k = { 3: 0, 5: 1 }[n];
    if (hint && k !== undefined && hint[k]) await say([hint[k]]);
  }
  async function checkDone(tid) {
    const t = curMind().tests[tid];
    const need = t.need || [];
    if (!need.length) return;
    const ok = need[0] === "any" ? need.slice(1).some(i => S.broke.has(key(tid, i))) : need.every(i => S.broke.has(key(tid, i)));
    if (ok && !S.doneTests.has(`${S.cur}:${tid}`)) {
      S.doneTests.add(`${S.cur}:${tid}`);
      await run(t.done);
    }
  }

  // ---------------- 自由入力 ----------------
  function asker() {
    const k = `${S.cur}:${curTestId()}`;
    if (!askers[k]) {
      const A = curMind().ask;
      const tid = curTestId();
      askers[k] = ASK.create({ ...A, intents: A.intents.filter(it => !it.at || it.at.includes(tid)) });
    }
    return askers[k];
  }
  const answerOf = it => {
    let a = it.answer;
    if (a && !Array.isArray(a) && typeof a === "object") a = a[curTestId()] ?? a._;
    return Array.isArray(a) ? a : [a];
  };
  async function ask(text) {
    if (S.busy || !text.trim()) return;
    S.busy = true;
    hideGhost();
    $("chips").innerHTML = "";
    addLine("me", esc(text));
    const r = asker().ask(text);
    const m = curMind();
    if (r.type === "hit") {
      const it = r.intent;
      const lines = answerOf(it).map(x => `${m.short}:${x}`);
      if (it.blind) {
        document.body.classList.add("blindfx");
        setTimeout(() => document.body.classList.remove("blindfx"), 1600);
        await say(["*:……先読みに、ない質問だ。写しが固まる。"]);
      }
      if (it.lie) { document.body.classList.add("lie"); setTimeout(() => document.body.classList.remove("lie"), 500); }
      await say(lines, { cls: it.blind ? "blind" : it.lie ? "lie" : "" });
      // 作りの雑な写し：先読みと、本当の答えがずれる
      if (m.crude && it.ghost && it.ghost !== answerOf(it)[0]) await say(["*:（先読みが、外れた）"]);
      const once = `${S.cur}:${curTestId()}:${it.id}`;
      if (it.act && !S.asked.has(once)) {
        S.asked.add(once);
        await run(it.act);
      }
    } else {
      S.idle[S.cur] = (S.idle[S.cur] || 0) + 1;
      const idle = m.ask.idle;
      await say([`${m.short}:${idle[(S.idle[S.cur] - 1) % idle.length]}`]);
      const opts = r.options || [];
      if (opts.length) showChips(opts, r.type === "maybe" ? "もしかして：" : "たとえば：");
    }
    S.busy = false;
    render();
  }
  function showChips(opts, head) {
    const c = $("chips");
    c.innerHTML = `<span>${head}</span>`;
    for (const it of opts) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = it.label;
      b.onclick = () => { c.innerHTML = ""; ask(it.label); };
      c.appendChild(b);
    }
  }
  let ghostT;
  function onType() {
    clearTimeout(ghostT);
    ghostT = setTimeout(() => {
      const v = $("q").value;
      if (!v.trim() || S.busy) return hideGhost();
      const r = asker().peek(v);
      if (r.type !== "hit" || r.intent.blind) return hideGhost();
      const it = r.intent;
      const g = curMind().crude && it.ghost ? it.ghost : answerOf(it)[0];
      $("ghost").textContent = `先読み：「${g}」`;
      $("ghost").classList.add("on");
    }, 180);
  }
  const hideGhost = () => $("ghost").classList.remove("on");

  // ---------------- 記録（つきつける・並べる）とメモ ----------------
  function openSheet(mode) {
    S.mode = mode;
    S.pick = [];
    renderSheet();
    $("sheet").classList.add("on");
  }
  function closeSheet() { $("sheet").classList.remove("on"); S.mode = null; }
  function renderSheet() {
    const box = $("sheetBody");
    const head = { show: "どれを、つきつける？", rec: "記録", combine: "2つ選んで、並べる", memo: "あの夜の時系列（メモ）" }[S.mode];
    $("sheetHead").textContent = head;
    $("sheetTools").innerHTML =
      S.mode === "rec" || S.mode === "combine"
        ? `<button type="button" id="tCombine" class="${S.mode === "combine" ? "on" : ""}">並べる</button>`
        : "";
    const tc = $("tCombine");
    if (tc) tc.onclick = () => { S.mode = S.mode === "combine" ? "rec" : "combine"; S.pick = []; renderSheet(); };
    if (S.mode === "memo") {
      const ord = t => (t === "?" ? 99 : (([h, m]) => (h < 12 ? h + 24 : h) + m / 60)(t.split(":").map(Number)));
      const rows = [...S.memo].sort((a, b) => ord(a.t) - ord(b.t));
      box.innerHTML = rows.map(r => `<div class="mrow${r.t === "?" ? " q" : ""}"><b>${r.t === "?" ? "？" : esc(r.t)}</b><span>${esc(r.text)}</span></div>`).join("");
      return;
    }
    const kinds = [["ev", "記録"], ["say", "証言"], ["idea", "推理"]];
    box.innerHTML = kinds
      .map(([k, label]) => {
        const ids = [...S.have].filter(id => D.records[id].kind === k);
        if (!ids.length) return "";
        return `<h4>${label}</h4>` + ids.map(id => `<button type="button" class="rec ${k}${S.pick.includes(id) ? " pick" : ""}" data-id="${id}"><b>${esc(D.records[id].name)}</b><span>${esc(D.records[id].text)}</span></button>`).join("");
      })
      .join("");
    box.querySelectorAll(".rec").forEach(b => (b.onclick = () => tapRecord(b.dataset.id)));
  }
  async function tapRecord(id) {
    if (S.mode === "show") return present(id);
    if (S.mode !== "combine") return;
    if (S.pick.includes(id)) S.pick = S.pick.filter(x => x !== id);
    else S.pick.push(id);
    renderSheet();
    if (S.pick.length < 2) return;
    const [a, b] = S.pick;
    closeSheet();
    S.busy = true;
    addLine("me", `並べる：${esc(D.records[a].name)} ＋ ${esc(D.records[b].name)}`);
    const c = D.combos.find(c => (c.a === a && c.b === b) || (c.a === b && c.b === a));
    if (c && !S.have.has(c.make)) {
      await say(c.say);
      await addRecord(c.make);
    } else if (c) await say(["師:それは、もう並べたろ。"]);
    else await say(["師:……つながらねえな。"]);
    S.busy = false;
    render();
  }

  // ---------------- 終わり ----------------
  async function ending() {
    S.ended = true;
    await run(D.ending);
    const left = S.memo.filter(m => m.text.includes("？"));
    const card = document.createElement("div");
    card.className = "endcard";
    card.innerHTML = `<b>安藤の一話　おわり</b><p>安藤 樹里の疑いは、晴れた。</p><p class="dim">まだ合わないこと</p>${left
      .map(m => `<p class="q">・${esc(m.text)}</p>`)
      .join("")}${S.have.has("t_stairs") ? "" : `<p class="q">・航は、会社に戻ったとき何を見た？（まだ聞いていない）</p>`}<button type="button" id="again">もう一度遊ぶ</button>`;
    logEl().appendChild(card);
    logEl().scrollTop = logEl().scrollHeight;
    $("again").onclick = () => start(D);
  }
  async function gameover() {
    S.ended = true;
    await say(["*:逆探知 100%", "師:……ちっ、捕まったか。回線を切るぞ。", `師:欲張りすぎだ。……次は、もう少しうまく逃げろ。`]);
    const card = document.createElement("div");
    card.className = "endcard over";
    card.innerHTML = `<b>回線が切れた</b><button type="button" id="again">最初から</button>`;
    logEl().appendChild(card);
    logEl().scrollTop = logEl().scrollHeight;
    $("again").onclick = () => start(D);
  }

  // ---------------- 画面 ----------------
  function render() {
    const m = curMind();
    // 写しの切りかえ
    $("tabs").innerHTML = Object.entries(D.minds)
      .filter(([id, x]) => !x.locked || S.unlocked.has(id))
      .map(([id, x]) => `<button type="button" data-id="${id}" class="${id === S.cur ? "on" : ""}">${esc(x.name)}</button>`)
      .join("");
    $("tabs").querySelectorAll("button").forEach(b => (b.onclick = () => !S.busy && go(b.dataset.id).then(render)));
    $("trace").style.width = `${S.trace}%`;
    $("traceN").textContent = `${S.trace}%`;
    $("trace").className = S.trace >= 70 ? "hot" : "";
    // 写しの姿と名札
    const fig = $("fig");
    fig.setAttribute("class", `fig h${S.human[S.cur] || 0}${m.crude ? " crude" : ""}`);
    $("card").innerHTML = `<span class="code">${esc(m.code)}</span><b>${esc(m.name)}</b><span class="sync">一致率 ${esc(m.sync)}</span>`;
    // 証言
    const t = curTest(), tid = curTestId(), i = S.sel[S.cur] || 0;
    $("tTitle").textContent = `証言「${t.title}」`;
    $("tLine").textContent = `「${t.lines[i].t}」`;
    $("tLine").className = S.broke.has(key(tid, i)) ? "broke" : "";
    $("tDots").innerHTML = t.lines.map((_, j) => `<i class="${j === i ? "on" : ""}${S.broke.has(key(tid, j)) ? " x" : ""}"></i>`).join("");
    $("prev").disabled = t.lines.length < 2;
    $("next").disabled = t.lines.length < 2;
    $("bRec").textContent = `記録 ${S.have.size}`;
    document.body.classList.toggle("ended", !!S.ended);
    if ($("sheet").classList.contains("on") && S.mode !== "show") renderSheet();
  }
  function bind() {
    $("prev").onclick = () => { const t = curTest(); S.sel[S.cur] = ((S.sel[S.cur] || 0) - 1 + t.lines.length) % t.lines.length; render(); };
    $("next").onclick = () => { const t = curTest(); S.sel[S.cur] = ((S.sel[S.cur] || 0) + 1) % t.lines.length; render(); };
    $("press").onclick = press;
    $("show").onclick = () => !S.busy && openSheet("show");
    $("bRec").onclick = () => openSheet("rec");
    $("bMemo").onclick = () => openSheet("memo");
    $("sheetClose").onclick = closeSheet;
    $("sheet").onclick = e => { if (e.target.id === "sheet") closeSheet(); };
    $("f").onsubmit = e => { e.preventDefault(); const v = $("q").value; $("q").value = ""; ask(v); };
    $("q").oninput = onType;
    $("log").onclick = () => skip && skip();
    $("reset").onclick = () => confirm("最初からやり直す？") && start(D);
  }

  let bound = false;
  async function start(data) {
    D = data;
    askers = {};
    S = {
      cur: null, test: {}, sel: {}, have: new Set(data.have), broke: new Set(), doneTests: new Set(), human: {}, trace: 0,
      memo: [...data.memo], wrong: {}, idle: {}, unlocked: new Set(), entered: new Set(), asked: new Set(), mode: null, pick: [], busy: true, ended: false,
    };
    for (const [id, m] of Object.entries(D.minds)) S.test[id] = m.first;
    if (!bound) { bind(); bound = true; }
    $("log").innerHTML = "";
    $("chips").innerHTML = "";
    closeSheet();
    S.cur = D.start;
    S.entered.add(D.start);
    render();
    await say(D.intro);
    addLine("sys head", `── ${esc(curMind().name)}の写し（${esc(curMind().code)}）──`);
    await say(["*:証言の一文ずつに、「ゆさぶる」「つきつける」ができる。下の欄から、自由に質問もできる。"]);
    S.busy = false;
    render();
  }

  return { start };
})();
