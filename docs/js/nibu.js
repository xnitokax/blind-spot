// =========================================================
//  nibu：二部の試作（docs/part2-test.html）の土台。タイプのちがう4つを、同じ画面で遊べるようにする
//    2026/12/28 nitoka「いろんな2部作っててもいいよ。いろんなタイプを。」
//    どれも「三部で使う証拠を、二部で取ってくる」形（2026/12/21・26 nitoka の決まり）。中身は Claude の叩き台
//    1つ＝ NIBU.push({ id, no, name, kind, lead, get: [記録の名前（KOE_DOCS）], async run(root, nb) })
//    nb … say(行) 会話／got(名前) 証拠が取れた／ask(札, 問い, [選択肢]) 選ぶ／hints(関数) 師匠に相談／lose(字) 回線が1本減る
//    行の書き方は三部と同じ（師: 我: *: と、cast にある人の頭文字:）
// =========================================================
var NIBU = [];
(() => {
  "use strict";
  const $ = id => document.getElementById(id), FAST = /[?&]fast/.test(location.search);
  const wait = ms => new Promise(r => setTimeout(r, FAST ? Math.min(ms, 20) : ms));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  // 文節で折る（iPhone でも、言葉の途中で切れないように）
  const seg = window.Intl?.Segmenter ? new Intl.Segmenter("ja", { granularity: "word" }) : null;
  // つなぐ決まり：助詞・語尾は前の言葉に／「お・ご・何・一」のような一文字は次の言葉に／「者・室・目・分」のような一文字は前の言葉に／数字と単位／記号は前に
  const KANA = /^[ぁ-んー]+$/, MARK = /^[、。，．,.？！?!」』）…]+$/;
  const UNIT = /^([階時分日月年人名台回枚つ万億本度段番通円件秒倍割歳個杯行通丁]|センチ)/;
  function phrases(text) {
    if (!seg) return [text];
    const out = [];
    let end = true;
    for (const { segment: w } of seg.segment(text)) {
      const last = out[out.length - 1] ?? "", sum = last.length + w.length;
      const glue = last && (MARK.test(w) || /^[「『（]+$/.test(last)
        || (!end && KANA.test(w) && !/を$/.test(last) && sum <= (w.length < 3 ? 17 : 11))
        || (!end && /(^|[^一-龥])[一-龥おご]$/.test(last) && last.length < 4)
        || (!end && /^[一-龥]$/.test(w) && /[一-龥0-9]$/.test(last) && sum < 9)
        || (/[0-9]$/.test(last) && UNIT.test(w)) || (/[0-9][時月:.,]$/.test(last) && /^[0-9]/.test(w)));
      if (glue) out[out.length - 1] += w; else out.push(w);
      end = /[、。？！　 ]…*$/.test(out[out.length - 1]);
    }
    return out;
  }
  const words = (e, t) => { e.textContent = ""; for (const w of phrases(t)) { const s = el("span"); s.textContent = w; e.append(s); } };

  // ---------------- 音（三部と同じ効果音・ひとふれ。曲は「しのび足」） ----------------
  const SND = (() => {
    const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    let ac, master, bus, player, files, synth, text, lv = 0, stale = false, on = localStorage.getItem("uzu-muted") !== "1", playing = false;
    function build(at) {
      try { ac = new (window.AudioContext || window.webkitAudioContext)(IOS ? { latencyHint: "playback" } : undefined); } catch { return; }
      master = ac.createGain();
      master.gain.value = on ? 1 : 0;
      const lim = ac.createDynamicsCompressor(), fx = ac.createGain(); // 曲は割れ止めを通さない（koe.js と同じ）
      lim.threshold.value = -5; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.12;
      fx.connect(lim).connect(master);
      master.connect(ac.destination);
      bus = ac.createGain();
      bus.gain.value = 0.095;
      bus.connect(master);
      player = playing ? BGM.create(ac, bus, "shinobi", { stage: lv * 3, at }) : null;
      files = SFX.player(ac, fx); files.preload();
      synth = SFX.synth(ac, fx);
      text = SFX.text(ac, fx); text.preload();
    }
    const api = {
      start() { playing = true; lv = 0; if (!ac) build(0); else { player?.stop(); player = BGM.create(ac, bus, "shinobi", { stage: 0, at: 0 }); } },
      stop() { playing = false; player?.stop(); player = null; },
      stage(x) { lv = x; player?.setStage?.(x * 3); },
      play(k, g = 1) { if (ac && on) files.play(SFX.fileOf(k), g) || synth[k]?.(); },
      send(who, quiet) { if (ac && on && !FAST) text.send(who, quiet); },
      // 物の音：短い、低い「こつ」（紙・ボタン・足）。f 高さ・v 大きさ
      tick(f = 240, v = 0.05, len = 0.05) {
        if (!ac || !on) return;
        const n = Math.ceil(ac.sampleRate * len), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / n * 6);
        const s = ac.createBufferSource(), l = ac.createBiquadFilter(), g = ac.createGain();
        s.buffer = b; l.type = "bandpass"; l.frequency.value = f; l.Q.value = 1.1; g.gain.value = v * 5;
        s.connect(l).connect(g).connect(master); s.start();
      },
      back() { if (!ac) return; stale = true; if (ac.state !== "running" && ac.state !== "closed") ac.resume().catch(() => {}); },
      wake() {
        if (!ac) return;
        if (stale) { stale = false; if (IOS || ac.state === "closed") { const old = ac, at = player?.at || 0; player?.stop(); master.disconnect(); build(at); old.suspend().catch(() => {}); old.close().catch(() => {}); } }
        if (ac.state === "running") return;
        ac.resume().catch(() => {});
        const a = ac;
        setTimeout(() => { if (a === ac && a.state !== "running" && !document.hidden) stale = true; }, 1500);
      },
      toggle() { on = !on; localStorage.setItem("uzu-muted", on ? "0" : "1"); if (ac) master.gain.setTargetAtTime(on ? 1 : 0, ac.currentTime, 0.1); return on; },
      get on() { return on; },
    };
    return api;
  })();
  document.addEventListener("visibilitychange", () => !document.hidden && SND.back());
  addEventListener("pageshow", () => SND.back());
  addEventListener("pointerdown", () => SND.wake(), true);

  // ---------------- 会話 ----------------
  const cast = {};
  let tapped = null, typing = null, gen = 0, hintOf = null, hintAt = {}, line = 5;
  const box = () => $("nTalk");
  function bubble(raw) {
    const k = raw[0], t = raw.slice(2), m = el("div", "m " + (k === "師" ? "shisho" : k === "我" ? "me" : k === "*" ? "note" : "you guest")), p = el("p");
    const who = k === "師" ? "師匠" : k === "我" ? "you" : k === "*" ? "" : cast[k] || k;
    if (who) { const w = el("span", "w"); w.textContent = who; m.append(w); }
    m.append(p);
    let d = 0;
    const step = FAST ? 0 : 20;
    for (const w of phrases(t)) {
      const s = el("span");
      for (const ch of w) { const b = el("b"); b.textContent = ch; b.style.animationDelay = d + "ms"; s.append(b); d += /[、。？！]/.test(ch) ? step * 5 : ch === "…" ? step * 4 : step; }
      p.append(s);
    }
    for (const x of box().children) x.classList.add("past");
    box().append(m);
    while (box().children.length > 40) box().firstChild.remove();
    box().scrollTop = 1e6;
    if (k === "師" || k === "我") SND.send(k === "師" ? "s" : "m", !/[^、。,.\s…！？!?─]/.test(t));
    const end = performance.now() + d + 60;
    typing = () => { if (performance.now() >= end) return false; p.querySelectorAll("b").forEach(b => { b.style.animation = "none"; b.style.opacity = 1; }); return true; };
  }
  const dead = () => new Promise(() => {}); // 一覧へ戻ったあとは、前の話を進めない
  async function say(lines, opt = {}) {
    const g = gen;
    if (!opt.keep) box().textContent = "";
    $("nApp").classList.add("saying");
    for (const s of [].concat(lines)) {
      if (g !== gen) return dead();
      if (typeof s === "object") { if (s.pause) await wait(s.pause); if (s.sfx) SND.play(s.sfx); if (s.run) await s.run(); continue; }
      nb.log.push(s);
      bubble(s);
      await new Promise(ok => (tapped = ok));
      tapped = null;
    }
    if (g !== gen) return dead();
    $("nApp").classList.remove("saying");
    box().scrollTop = 1e6; // 相談のボタンの分だけ幅がせまくなるので、下をそろえ直す
  }
  const go = () => { if (!tapped) return; if (typing?.()) return; tapped(); };

  // ---------------- 選ぶ・師匠・回線・証拠 ----------------
  function ask(tag, q, opts) {
    const g = gen;
    return new Promise(ok => {
      const a = $("nAsk");
      a.innerHTML = "";
      const h = el("div", "q"), s = el("small"), b = el("b");
      s.textContent = tag; words(b, q); h.append(s, b); a.append(h);
      opts.forEach((o, i) => { const x = el("button"); x.type = "button"; x.textContent = o.t || o; x.style.animationDelay = i * 50 + "ms"; x.onclick = () => { a.classList.remove("on"); SND.tick(300, 0.05); if (g === gen) ok(i); }; a.append(x); });
      a.classList.add("on");
    });
  }
  function link(n) {
    line = n;
    [...$("nLink").querySelectorAll("i")].forEach((x, i) => x.classList.toggle("off", i >= n));
  }
  async function got(id, opt = {}) {
    const g = gen, d = KOE_DOCS[id] || opt.doc, c = $("nGot");
    $("nGName").textContent = d.name;
    $("nGSrc").textContent = opt.src || d.src;
    const turn = $("nGDoc");
    let sub = 0;
    const draw = () => {
      turn.innerHTML = "";
      const x = el("div", "doc " + (opt.cls ?? d.cls ?? ""), typeof d.html === "function" ? d.html(sub) : d.html);
      turn.append(x);
      x.querySelectorAll("[data-k]").forEach(b => (b.onclick = e => { e.stopPropagation(); sub = +b.dataset.k; draw(); }));
      const r = turn.parentElement.getBoundingClientRect(), k = Math.min(1.25, (r.width - 20) / 330, (r.height - 16) / x.offsetHeight);
      turn.style.transform = `translate(0, ${(r.height - x.offsetHeight * k) / 2}px) scale(${k})`;
    };
    c.classList.add("on");
    draw();
    SND.play("add");
    nb.have.push(d.name);
    await new Promise(ok => ($("nGGo").onclick = ok));
    c.classList.remove("on");
    if (g !== gen) return dead();
    await wait(300);
  }
  const nb = {
    $, el, wait, words, phrases, SND, FAST, say, ask, got, cast, log: [], have: [],
    get line() { return line; },
    lose() { link(Math.max(0, line - 1)); $("nLink").classList.remove("hit"); void $("nLink").offsetWidth; $("nLink").classList.add("hit"); SND.play("miss"); return line; },
    full() { link(5); },
    // 師匠に相談：fn() → { k: いまの場所の名前, h: [つぶやき, つぶやき, 本当のヒント] }
    hints(fn) { hintOf = fn; $("nHint").classList.toggle("on", !!fn); },
    alive(g) { return g === gen; },
    get gen() { return gen; },
    addr(t) { $("nAddr").textContent = t; },
  };
  window.NB = nb;
  $("nHint").onclick = async () => {
    if (!hintOf || $("nApp").classList.contains("saying")) return;
    const { k, h } = hintOf();
    const i = Math.min(hintAt[k] || 0, h.length - 1);
    hintAt[k] = i + 1;
    await say(["我:師匠。", ...[].concat(h[i])]);
  };

  // ---------------- 一覧 ----------------
  const docName = k => (KOE_DOCS[k] || KOE_ANDO.files[k]).name;
  const done = () => JSON.parse(localStorage.getItem("nibu-done") || "[]");
  function list() {
    gen++;
    tapped = typing = null;
    SND.stop();
    nb.hints(null);
    $("nApp").classList.remove("saying", "in");
    for (const k of ["nAsk", "nGot"]) $(k).classList.remove("on");
    $("nMain").innerHTML = "";
    const l = $("nList");
    l.innerHTML = "";
    for (const n of NIBU) {
      const b = el("button", done().includes(n.id) ? "did" : "", `<i>${n.no}</i><span><small>${n.kind}</small><b></b><em>${n.lead}</em><u>${n.get.map(docName).join("・")}</u></span>`);
      b.type = "button";
      b.querySelector("b").textContent = n.name;
      b.onclick = () => play(n);
      l.append(b);
    }
    $("nHub").classList.add("on");
  }
  async function play(n) {
    const g = ++gen;
    hintAt = {};
    nb.log = [];
    nb.have = [];
    link(5);
    box().textContent = "";
    $("nMain").innerHTML = "";
    $("nMain").className = "g-" + n.id;
    $("nHub").classList.remove("on");
    $("nApp").classList.add("in");
    nb.addr("teiwa-net/" + n.id);
    SND.start();
    SND.play("press");
    await wait(700);
    await n.run($("nMain"), nb);
    if (g !== gen) return;
    localStorage.setItem("nibu-done", JSON.stringify([...new Set([...done(), n.id])]));
    nb.hints(null);
    $("nEnd").classList.add("on");
    $("nEName").textContent = n.name;
    $("nEGet").innerHTML = nb.have.map(x => `<span>${x}</span>`).join("");
    nb.finished = n.id;
  }
  $("nBack").onclick = list;
  $("nETop").onclick = () => { $("nEnd").classList.remove("on"); list(); };
  $("nSnd").onclick = () => $("nSnd").classList.toggle("off", !SND.toggle());
  $("nSnd").classList.toggle("off", !SND.on);
  $("nTap").onclick = go;
  addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && tapped) { e.preventDefault(); go(); } });
  nb.play = play;
  addEventListener("DOMContentLoaded", list);
})();
