// =========================================================
//  koe：三部の試作・2つ目を動かす（docs/trial-test.html。台本は js/koe-ando.js）
//    2026/12/27 nitoka「試作を作ってみて」「BREAKってシステムすらいっしんしていいかな」「いろいろ読んだんでしょ？それを参考して」
//  しくみ
//    写しの言い分を一文ずつ読む。「潜る」＝その一文を問いつめる　「重ねる」＝記録の中の一か所を、その一文に重ねる
//      記録は、どの紙の・どの字かまで選ぶ。紙は指で回せる
//    合うと、言い分が線で消され、写しが描き直されて鮮明になる。写しは次の言い分を作り直す（逆転裁判の学び.md の2）
//      消された言い分は、画面に積もっていく。最後に、本当だったものだけ線が外れる
//      （「BREAK」の字・崩した数・緊張の目盛り・自由入力は、なくした）
//    外すと、写しに見返される（視線）。6つで回線を切られ、同じところからつなぎ直す
//    「師匠」＝つぶやき。1・2回目は独り言、3回目から本当のヒント（2026/12/10 nitoka）
// =========================================================
var KOE = (() => {
  const $ = id => document.getElementById(id);
  const wait = ms => new Promise(r => setTimeout(r, FAST ? Math.min(ms, 30) : ms));
  const FAST = /[?&]fast\b/.test(location.search); // 自動のテスト用
  const handle = () => (localStorage.getItem("uzu-handle") || "").trim() || "you";
  // 師匠の台詞は、本編と同じく「、」「。」を「, 」「. 」にする（screen.js の shishou）
  const shishou = s => s.replace(/、/g, ", ").replace(/。/g, ". ").trim();
  const VOICE = { 師: ["shisho", "師匠"], 我: ["me", handle], 安: ["you", "安藤 樹里"], "*": ["note", ""] };
  let D, S;

  // ---------------- 音 ----------------
  const SND = (() => {
    let ac, master, bus, player, files, synth, on = localStorage.getItem("uzu-muted") !== "1", vol = 1;
    const LEVEL = 0.62; // 曲は、効果音より後ろに
    return {
      start(stage) {
        if (ac) return;
        try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
        master = ac.createGain();
        master.gain.value = on ? 1 : 0;
        master.connect(ac.destination);
        bus = ac.createGain();
        bus.gain.value = LEVEL;
        bus.connect(master);
        player = BGM.create(ac, bus, "layers");
        player.setStage?.(stage * 3);
        files = SFX.player(ac, master);
        files.preload();
        synth = SFX.synth(ac, master);
      },
      play(k) { if (ac && on) files.play(SFX.fileOf(k)) || synth[k]?.(); },
      stage(x) { player?.setStage?.(x * 3); }, // 言い分が消えるたびに、曲の楽器が増える
      music(v, sec = 0.9) { vol = v; if (ac) bus.gain.setTargetAtTime(LEVEL * v, ac.currentTime, sec); },
      hush(ms) { if (!ac) return; bus.gain.setTargetAtTime(0.0001, ac.currentTime, 0.05); setTimeout(() => bus.gain.setTargetAtTime(LEVEL * vol, ac.currentTime, 0.5), ms); },
      toggle() { on = !on; localStorage.setItem("uzu-muted", on ? "0" : "1"); if (ac) master.gain.setTargetAtTime(on ? 1 : 0, ac.currentTime, 0.1); return on; },
      get on() { return on; },
    };
  })();

  // ---------------- 一文を出す ----------------
  const deck = $("deck");
  const mode = m => { for (const c of ["exam", "asking", "choosing", "wait"]) deck.classList.toggle(c, c === m); };
  let typing = null, tapped = null;
  // 言葉の途中で折り返さないように、ひとかたまりごとに分ける
  const seg = window.Intl?.Segmenter ? new Intl.Segmenter("ja", { granularity: "word" }) : null;
  function phrases(text) {
    if (!seg) return [text];
    const out = [];
    let end = true;
    for (const { segment: w } of seg.segment(text)) {
      const last = out[out.length - 1], stick = /^[ぁ-んー]+$/.test(w) || /^[、。，．,.？！?!」』）…]+$/.test(w);
      if (last != null && !end && stick && (last + w).length <= 11) out[out.length - 1] += w;
      else if (last != null && /^[「『（]+$/.test(last)) out[out.length - 1] += w;
      else if (last != null && /^[、。，．,.？！?!」』）…]+$/.test(w)) out[out.length - 1] += w;
      else out.push(w);
      end = /[、。？！　 ]$/.test(out[out.length - 1]);
    }
    return out;
  }
  function words(el, text) {
    el.innerHTML = "";
    for (const w of phrases(text)) { const s = document.createElement("span"); s.textContent = w; el.append(s); }
  }
  function put(voice, who, text) {
    $("text").dataset.v = voice;
    $("who").textContent = who;
    const p = $("line");
    p.setAttribute("aria-label", text);
    p.textContent = "";
    const step = FAST ? 0 : voice === "you" ? 34 : 24;
    let t = 0;
    for (const w of phrases(text)) {
      const box = document.createElement("span");
      for (const ch of w) {
        const b = document.createElement("b");
        b.textContent = ch;
        b.style.animationDelay = t + "ms";
        box.append(b);
        t += /[、。,.？！?!]/.test(ch) ? step * 5 : ch === "…" ? step * 4 : step;
      }
      p.append(box);
    }
    const end = performance.now() + t + 120;
    typing = () => {
      if (performance.now() >= end) return false;
      p.querySelectorAll("b").forEach(b => { b.style.animation = "none"; b.style.opacity = 1; });
      return true;
    };
    return t;
  }
  function parse(raw) {
    const k = raw[0], [v, w] = VOICE[k], body = raw.slice(2).replace(/\{handle\}/g, handle());
    return { v, who: typeof w === "function" ? w() : w, text: v === "shisho" ? shishou(body) : body };
  }
  async function say(raw) {
    const { v, who, text } = parse(raw);
    S.log.push([v, who, text]);
    mode("wait");
    put(v, who, text);
    await new Promise(ok => (tapped = ok));
    tapped = null;
  }
  // さわったら：出ている途中なら全部出す。出終わっていたら次へ
  function tap() {
    if (!tapped) return;
    if (typing && typing()) { typing = null; return; }
    const f = tapped;
    f();
  }

  // ---------------- 言い分が消える ----------------
  const total = () => count(D.acts.flatMap(a => a.steps));
  function walk(steps, f) {
    for (const s of steps || []) {
      if (typeof s !== "object") continue;
      f(s);
      for (const k of ["test", "point", "choose"]) if (s[k]) { walk(s[k].after, f); walk(s[k].then, f); }
      if (s.if) walk(s.then, f);
    }
  }
  function count(steps) { let n = 0; walk(steps, s => s.lie && n++); return n; }
  const resOf = n => 0.06 + 0.94 * Math.pow(n / S.total, 1.1);
  function stackLie(text, still) {
    const p = document.createElement("p"), s = document.createElement("span");
    s.textContent = text;
    p.append(s);
    p.dataset.t = text;
    if (still) p.style.animation = "none";
    $("lies").append(p);
    const all = [...$("lies").children];
    all.forEach((x, i) => x.classList.toggle("old", i < all.length - 3));
  }
  const anim = (el, kf, ms, easing = "ease", delay = 0) => el.animate(kf, { duration: FAST ? 1 : ms, delay: FAST ? 0 : delay, easing, fill: "both" }).finished;
  async function strike(text) {
    const lay = $("lay"), li = lay.querySelector(".li"), ev = lay.querySelector(".ev"), bar = lay.querySelector(".bar");
    deck.classList.add("hide");
    ev.textContent = "";
    words(li, text);
    lay.classList.add("on");
    SND.hush(2500);
    SND.play("break"); // 1.0秒で、いちばん大きく鳴る（逆回しで吸いこんで、落ちる）
    SLICE.freeze(FAST ? 1 : 1500);
    SLICE.dim(0.55, FAST ? 1 : 800);
    anim(li, [{ opacity: 0, letterSpacing: ".12em" }, { opacity: 1, letterSpacing: "0em" }], 700, "cubic-bezier(.2,.7,.1,1)");
    await anim(bar, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], 1000, "cubic-bezier(.7,0,.9,.4)");
    const r = resOf(++S.lies);
    SLICE.dim(1, FAST ? 1 : 200);
    const done = SLICE.cut(r, S.lies === S.total ? 1.25 : 1);
    SLICE.mood(S.lies === S.total ? "final" : S.cry ? "cry" : "hurt");
    SND.stage(S.lies / S.total);
    setTimeout(() => SND.play("human"), FAST ? 1 : 250);
    anim(li, [{ transform: "scaleY(1)", opacity: 1 }, { transform: "scaleY(0)", opacity: 1 }], 190, "cubic-bezier(.6,0,1,.6)");
    anim(bar, [{ opacity: 1, transform: "translateY(0)" }, { opacity: 0, transform: "translateY(-34vh)" }], 900, "cubic-bezier(.3,0,.2,1)", 260);
    await wait(900);
    stackLie(text);
    if (!FAST) await done; else await wait(30);
    lay.classList.remove("on");
    for (const x of [li, ev, bar]) x.getAnimations().forEach(a => a.cancel());
    deck.classList.remove("hide");
  }
  // 記録を、言い分に重ねる
  async function overlay(evText, liText) {
    const lay = $("lay"), li = lay.querySelector(".li"), ev = lay.querySelector(".ev"), bar = lay.querySelector(".bar");
    deck.classList.add("hide");
    words(li, liText || "");
    words(ev, evText);
    bar.style.opacity = 0;
    lay.classList.add("on");
    SND.play("show");
    SLICE.dim(0.42, FAST ? 1 : 400);
    SLICE.zoom(true, 0.84);
    anim(li, [{ opacity: 0 }, { opacity: 1 }], 300);
    if (liText) anim(li, [{ transform: "translateY(0)", opacity: 1 }, { transform: "translateY(38px)", opacity: 0.32 }], 420, "cubic-bezier(.2,.7,.1,1)", 560);
    await anim(ev, [{ transform: "translateY(-120px)", opacity: 0 }, { transform: "translateY(-34px)", opacity: 1 }], 640, "cubic-bezier(.6,0,.1,1)");
    await wait(700);
    await anim(lay, [{ opacity: 1 }, { opacity: 0 }], 260);
    lay.classList.remove("on");
    bar.style.opacity = "";
    for (const x of [lay, li, ev]) x.getAnimations().forEach(a => a.cancel());
    SLICE.zoom(false);
    SLICE.dim(1, FAST ? 1 : 500);
    deck.classList.remove("hide");
  }
  // 本当だったと分かる：線が外れる
  async function truth(text) {
    const p = [...$("lies").children].find(x => x.dataset.t === text);
    if (!p) return;
    S.truth.add(text);
    p.classList.remove("old");
    p.classList.add("true");
    await wait(2600);
  }

  // ---------------- 視線 ----------------
  function gaze(n) {
    S.gaze = n;
    document.querySelectorAll("#gaze i").forEach((x, i) => x.classList.toggle("on", i < n));
  }
  async function miss(list) {
    SND.play("miss");
    SLICE.stare();
    gaze(S.gaze + 1);
    if (S.gaze >= 6) {
      SND.music(0, 0.1);
      await wait(1100);
      $("caught").classList.add("on");
      await new Promise(ok => ($("cGo").onclick = ok));
      $("caught").classList.remove("on");
      SND.music(1);
      SND.play("extract");
      gaze(0);
      return run(["師:……つなぎ直した。当てずっぽうは、写しにも分かるらしい。"]);
    }
    const pool = list || D.miss;
    await run(pool[S.missN++ % pool.length]);
  }

  // ---------------- 言い分を調べる・示す・選ぶ ----------------
  // 記録の一か所（pick）が、答え（ans）に合うか
  function hit(ans, pick, line) {
    return ans.some(a => a.f === pick.f && (!a.s || a.s.includes(pick.s)) && (a.l == null || line == null || a.l.includes(line)) && (!a.turn || Math.abs(((pick.rot % 360) + 360) % 360 - 180) < 50));
  }
  const nearOf = (near, pick, line) => near && (near[`${line}|${pick.f}|${pick.s}`] || near[`${pick.f}|${pick.s}`] || near[pick.f]);
  async function hint(step) {
    const list = step.hint || [], n = (S.hints.get(step) || 0);
    S.hints.set(step, n + 1);
    await run([].concat(list[Math.min(n, list.length - 1)] || "師:……考えてる。"));
  }
  async function test(t) {
    SND.play("extract");
    for (const l of t.lines) await say("安:" + l.t);
    await run(t.after);
    let i = 0;
    const seen = new Set();
    for (;;) {
      const act = await new Promise(ok => {
        const draw = (quiet) => {
          mode("exam");
          seen.add(i);
          const rail = $("rail");
          rail.innerHTML = "";
          t.lines.forEach((_, k) => {
            const b = document.createElement("button");
            b.type = "button";
            b.setAttribute("aria-label", `${k + 1}つ目の言い分`);
            b.className = (seen.has(k) ? "seen " : "") + (k === i ? "on" : "");
            b.onclick = () => go(k);
            rail.append(b);
          });
          put("you", "", t.lines[i].t);
          if (quiet) typing();
        };
        const go = k => { i = (k + t.lines.length) % t.lines.length; draw(true); };
        S.go = d => go(i + d);
        $("hDive").onclick = () => ok("dive");
        $("hShow").onclick = async () => { const p = await openFiles(t.lines[i].t); if (p) ok(p); };
        $("hHint").onclick = () => ok("hint");
        draw(true);
      });
      S.go = null;
      if (act === "hint") { await hint(t); continue; }
      if (act === "dive") {
        SND.play("press");
        SLICE.zoom(true);
        if (!S.cry) SLICE.mood("guard");
        await run(t.lines[i].dive);
        SLICE.zoom(false);
        continue;
      }
      await overlay(act.text, t.lines[i].t);
      if (hit(t.ans, act, i)) { mode("wait"); return run(t.then); }
      const n = nearOf(t.near, act, i);
      n ? await run(n) : await miss(t.miss);
    }
  }
  async function point(t) {
    for (;;) {
      const act = await new Promise(ok => {
        mode("asking");
        put("ask", "", t.q);
        $("hShow").onclick = async () => { const p = await openFiles(t.q); if (p) ok(p); };
        $("hHint").onclick = () => ok("hint");
      });
      if (act === "hint") { await hint(t); continue; }
      await overlay(act.text);
      if (hit(t.ans, act)) { mode("wait"); return run(t.then); }
      const n = nearOf(t.near, act);
      n ? await run(n) : await miss(t.miss);
    }
  }
  async function choose(t) {
    const used = new Set();
    for (;;) {
      const o = await new Promise(ok => {
        mode("choosing");
        put("ask", "", t.q);
        const box = $("opts");
        box.innerHTML = "";
        t.opts.forEach((x, k) => {
          const b = document.createElement("button");
          b.type = "button";
          b.textContent = x.t;
          b.style.animationDelay = 0.08 * k + "s";
          if (used.has(x)) b.className = "used";
          b.onclick = () => ok(x);
          box.append(b);
        });
        if (t.hint) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "hint";
          b.textContent = "師匠";
          b.onclick = () => ok("hint");
          box.append(b);
        }
      });
      $("opts").innerHTML = "";
      if (o === "hint") { await hint(t); continue; }
      used.add(o);
      if (o.flag) S.flags.add(o.flag);
      if (o.say) await run(o.say);
      if (o.ok) return run(t.then);
      if (o.cost) await miss([[]]);
    }
  }

  // ---------------- 記録 ----------------
  let F = null; // { f, rot, pick, ok, view }
  function openFiles(q, only) {
    return new Promise(ok => {
      F = { f: only || (S.files.includes(S.lastFile) ? S.lastFile : S.files[0]), rot: 0, pick: null, ok, view: !!only };
      $("fQ").textContent = only ? "" : q;
      $("fTabs").innerHTML = "";
      for (const id of only ? [only] : S.files) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = D.files[id].name;
        b.dataset.id = id;
        b.onclick = () => { F.f = id; F.rot = 0; F.pick = null; drawFile(); b.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" }); };
        $("fTabs").append(b);
      }
      $("files").classList.add("on");
      drawFile();
    });
  }
  function closeFiles(v) {
    if (!F) return;
    const f = F;
    S.lastFile = f.view ? S.lastFile : f.f;
    F = null;
    $("files").classList.remove("on");
    f.ok(v);
  }
  function drawFile() {
    const d = D.files[F.f], turn = $("turn");
    for (const b of $("fTabs").children) b.classList.toggle("on", b.dataset.id === F.f);
    turn.innerHTML = `<div class="doc ${d.cls || ""}">${typeof d.html === "function" ? d.html(S.sub[F.f] || 0) : d.html}</div>`;
    $("fSrc").textContent = d.src + (F.view ? "" : "\n紙は指で回せる。");
    layFile();
    drawGo();
  }
  function layFile(smooth) {
    const doc = $("turn").firstChild, desk = $("desk");
    if (!doc) return;
    const h = doc.offsetHeight, s = Math.min((desk.clientWidth - 40) / 330, (desk.clientHeight - 36) / h, 1.35);
    doc.style.top = -h / 2 + "px";
    $("turn").style.transition = smooth ? "transform .45s cubic-bezier(.2,.7,.1,1)" : "none";
    $("turn").style.transform = `rotate(${F.rot}deg) scale(${s})`;
  }
  function drawGo() {
    const g = $("fGo");
    if (F.view) { g.textContent = "閉じる"; g.className = "ok"; return; }
    g.className = F.pick ? "ok" : "";
    g.innerHTML = F.pick ? `重ねる　<span></span>` : "重ねる字にふれる";
    if (F.pick) g.querySelector("span").textContent = `「${F.pick.text}」`;
  }
  function pickAt(x, y) {
    const el = document.elementFromPoint(x, y);
    const tog = el?.closest?.(".tog button");
    if (tog) { S.sub[F.f] = +tog.dataset.k; F.pick = null; return drawFile(); }
    // 字のあいだにふれたときは、すぐ近くの字を拾う
    let s = null;
    for (const [dx, dy] of [[0, 0], [0, -9], [0, 9], [-12, 0], [12, 0], [0, -16], [0, 16]]) if ((s = document.elementFromPoint(x + dx, y + dy)?.closest?.("#turn [data-s]"))) break;
    if (!s || F.view) return;
    $("turn").querySelectorAll(".pick").forEach(x => x.classList.remove("pick"));
    s.classList.add("pick");
    F.pick = { f: F.f, s: s.dataset.s, text: (s.dataset.x || (s.cells ? [...s.cells].map(c => c.textContent).join("　") : s.textContent)).trim().replace(/\s+/g, " ") };
    drawGo();
  }
  function deskEvents() {
    const desk = $("desk");
    let p = null;
    const ang = e => { const r = desk.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 57.29578; };
    desk.addEventListener("pointerdown", e => { p = { x: e.clientX, y: e.clientY, a: ang(e), r: F.rot, sum: 0, moved: false }; desk.setPointerCapture(e.pointerId); });
    desk.addEventListener("pointermove", e => {
      if (!p || !F) return;
      if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 10) return;
      p.moved = true;
      let d = ang(e) - p.a;
      d = ((d + 540) % 360) - 180;
      p.a += d;
      p.sum += Math.max(-24, Math.min(24, d)); // まん中の近くで急に回らないように
      F.rot = p.r + p.sum;
      layFile();
    });
    const up = e => {
      if (!p || !F) return (p = null);
      if (p.moved) { F.rot = Math.round(F.rot / 90) * 90; layFile(true); } else if (e.type === "pointerup") pickAt(e.clientX, e.clientY);
      p = null;
    };
    desk.addEventListener("pointerup", up);
    desk.addEventListener("pointercancel", up);
    $("fX").onclick = () => closeFiles(null);
    $("fGo").onclick = () => {
      if (!F) return;
      if (F.view) return closeFiles(null);
      if (F.pick) closeFiles({ ...F.pick, rot: F.rot });
    };
  }

  // ---------------- 台本を進める ----------------
  async function run(steps) {
    for (const s of steps || []) {
      if (typeof s === "string") { await say(s); continue; }
      if (s.lie) await strike(s.lie);
      if (s.mood) { S.cry = s.mood === "cry"; SLICE.mood(s.mood); }
      if (s.music != null) SND.music(s.music, s.sec);
      if (s.sfx) SND.play(s.sfx);
      if (s.file && !S.files.includes(s.file)) { S.files.push(s.file); S.lastFile = s.file; SND.play("add"); }
      if (s.pause) { deck.classList.add("hide"); await wait(s.pause); deck.classList.remove("hide"); }
      if (s.if) { if (S.flags.has(s.if)) await run(s.then); }
      if (s.test) await test(s.test);
      if (s.point) await point(s.point);
      if (s.choose) await choose(s.choose);
      if (s.truth) await truth(s.truth);
      if (s.leave) { deck.classList.add("hide"); await Promise.race([SLICE.hide(2800), wait(3000)]); deck.classList.remove("hide"); }
      if (s.doc) { if (!s.file) SND.play("add"); await openFiles("", s.doc); }
    }
  }
  async function card(no, mid) {
    deck.classList.add("hide");
    $("card").querySelector("b").textContent = no;
    $("card").classList.add("on");
    await wait(1000);
    mid?.();
    await wait(1100);
    $("card").classList.remove("on");
    await wait(600);
    deck.classList.remove("hide");
  }
  async function play(from) {
    S = { log: [], files: [...D.have], lies: 0, truth: new Set(), flags: new Set(), hints: new Map(), sub: {}, gaze: 0, missN: 0, lastFile: D.have[0], cry: false, total: 0 };
    S.total = total();
    $("lies").innerHTML = "";
    // 途中の幕から：それまでに消した言い分と、手に入れた記録をそろえる
    walk(D.acts.slice(0, from).flatMap(a => a.steps), s => {
      if (s.lie) { S.lies++; stackLie(s.lie, true); }
      if (s.file && !S.files.includes(s.file)) S.files.push(s.file);
    });
    const setup = () => { SLICE.show(1); SLICE.top(0.2); SLICE.res(resOf(S.lies)); SLICE.mood("calm"); };
    SND.start(S.lies / S.total);
    SND.stage(S.lies / S.total);
    SND.music(1);
    gaze(0);
    $("boot").style.opacity = 0;
    $("boot").style.pointerEvents = "none";
    await wait(700);
    $("boot").style.display = "none";
    for (let a = from; a < D.acts.length; a++) {
      gaze(0);
      S.act = a;
      await card(D.acts[a].no, a === from ? setup : null);
      if (a === from) {
        $("top").classList.remove("hide");
        SND.play("extract");
        SLICE.show(FAST ? 1 : 2400);
        await wait(1500);
      }
      await run(D.acts[a].steps);
    }
    $("top").classList.add("hide");
    deck.classList.add("hide");
    $("eL").innerHTML = "";
    for (const p of $("lies").children) {
      const li = document.createElement("li"), sp = document.createElement("span");
      sp.textContent = p.dataset.t;
      li.append(sp);
      li.classList.toggle("true", S.truth.has(p.dataset.t));
      $("eL").append(li);
    }
    $("end").classList.add("on");
    S.done = true;
  }

  // ---------------- 画面の組み立て ----------------
  function place() {
    const w = innerWidth, h = innerHeight;
    if (w >= 900) SLICE.view(0.2, -0.02, 3.9);
    else SLICE.view(w < 600 ? 0.13 : 0, h < 720 ? 0.13 : 0.115, h < 720 ? 5 : 4.7);
  }
  function boot(data) {
    D = data;
    place();
    addEventListener("resize", () => { place(); F && layFile(); });
    SLICE.res(0.2);
    const ready = SLICE.init($("stage")).then(() => S || SLICE.show(3200)).catch(e => console.error("3D", e));
    document.fonts?.load?.('17px "Yomogi"');
    document.fonts?.load?.('600 17px "Klee One"');
    const start = async a => { SND.start(0); await ready; play(a); };
    let started = false;
    const once = a => { if (!started) { started = true; $("bGo").textContent = "接続中"; start(a); } };
    $("bGo").onclick = () => once(0);
    document.querySelectorAll("#boot .acts button").forEach(b => (b.onclick = () => once(+b.dataset.a)));
    $("eGo").onclick = () => location.reload();
    $("text").addEventListener("click", tap);
    deskEvents();
    // 写し：さわると次へ、横に動かすと回る
    let p = null;
    const st = $("stage");
    st.addEventListener("pointerdown", e => { p = { x: e.clientX, x0: e.clientX, moved: false }; st.setPointerCapture(e.pointerId); });
    st.addEventListener("pointermove", e => { if (!p) return; if (Math.abs(e.clientX - p.x0) > 8) p.moved = true; if (p.moved) SLICE.spin(e.clientX - p.x); p.x = e.clientX; });
    const up = e => { if (!p) return; SLICE.spin(0, true); if (!p.moved && e.type === "pointerup") tap(); p = null; };
    st.addEventListener("pointerup", up);
    st.addEventListener("pointercancel", up);
    // 一文を横にはらうと、前・次の言い分
    let sx = null;
    $("text").addEventListener("touchstart", e => (sx = e.touches[0].clientX), { passive: true });
    $("text").addEventListener("touchend", e => { if (sx == null || !S?.go) return; const d = e.changedTouches[0].clientX - sx; if (Math.abs(d) > 40) S.go(d < 0 ? 1 : -1); sx = null; });
    addEventListener("keydown", e => {
      if (e.target.closest?.("button") && (e.key === "Enter" || e.key === " ")) return;
      if (e.key === "Enter" || e.key === " ") tap();
      if (e.key === "ArrowRight") S?.go?.(1);
      if (e.key === "ArrowLeft") S?.go?.(-1);
      if (e.key === "Escape") { closeFiles(null); $("logs").classList.remove("on"); }
    });
    const snd = () => { $("bSnd").textContent = SND.on ? "音" : "無音"; };
    snd();
    $("bSnd").onclick = () => { SND.toggle(); snd(); };
    $("bLog").onclick = () => {
      $("lB").innerHTML = "";
      for (const [v, w, t] of S.log) {
        const d = document.createElement("div"), n = document.createElement("small");
        d.className = v;
        n.textContent = w;
        d.append(n, t);
        $("lB").append(d);
      }
      $("logs").classList.add("on");
      $("lB").scrollTop = 1e9;
    };
    $("lX").onclick = () => $("logs").classList.remove("on");
  }
  return { boot, get state() { return S; }, get data() { return D; } };
})();
