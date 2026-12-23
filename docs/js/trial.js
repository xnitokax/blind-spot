// =========================================================
//  trial：三部の試作（写しの尋問）を動かす。docs/trial-test.html から TRIAL.boot(台本) で使う
//    上に写し（3D：3d/stage.js の STAGE）、下に証言と会話。会話はタップで一行ずつ進む
//    証言の一文ごとに「潜る」（その一文の記憶に潜って、問いつめる）・「重ねる」（記録を1つか2つ、その一文に重ねて、ずれを見せる）
//    （名前：2026/12/22 ゆさぶる → 探る、つきつける → 差しこむ。2026/12/23 探る → 潜る（dive）、差しこむ・並べる → 重ねる に）
//    下の欄は聞きこみ（js/ask.js で拾う）。関係ないことは一言で返る。大事なことを聞くと、証言に一文ふえる（隠れた行。点が「？」）
//      （2026/12/23 nitoka「自由入力が生かされてなさすぎる」。設定メモの nitoka の流れ「必要なところは複数の文章が出てくる」）
//    打っている途中、予測の内なら写しの頭の上に答えが浮かぶ（先読み）。ほかの写しの証言も、記録として重ねられる（対質）
//    外すと「視線」が上がる（写しに見返される。2026/12/23 逆探知から変えた）
//    崩すと写しの全身が切りかわって、鮮明になる（目じるしの点 → 荒い光 → 鮮明な光 → 白い人の形 → 人）
//  台本の書き方は js/trial-ando.js の先頭
// =========================================================

var TRIAL = (() => {
  const $ = id => document.getElementById(id);
  const app = () => $("app");
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  // 師匠の台詞は、本編と同じく「、」「。」を「, 」「. 」にする（screen.js の shishou）
  const shishou = s => s.replace(/、/g, ", ").replace(/。/g, ". ").trim();
  const handle = () => (localStorage.getItem("uzu-handle") || "").trim() || "you";
  const flashCls = (el, cls, ms) => {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), ms);
  };

  let D, S, askers;

  // =========================================================
  //  音（柔らかく、低く。高い音・ピコピコは使わない）
  // =========================================================
  const SND = (() => {
    let ac, master, on = localStorage.getItem("uzu-muted") !== "1";
    function start() {
      if (ac) return;
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        return;
      }
      master = ac.createGain();
      master.gain.value = on ? 1 : 0;
      master.connect(ac.destination);
      bgm();
    }
    const now = () => ac.currentTime;
    function env(node, peak, a, d, t0 = now()) {
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
      node.connect(g);
      g.connect(master);
      return g;
    }
    function noise(sec) {
      const b = ac.createBuffer(1, ac.sampleRate * sec, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = ac.createBufferSource();
      s.buffer = b;
      return s;
    }
    function lp(freq, q = 0.7) {
      const f = ac.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = freq;
      f.Q.value = q;
      return f;
    }
    // BGM は js/bgm.js（テンポ違いの3曲。docs/bgm-test.html で選ぶと、ここでも鳴る）
    let player;
    function bgm() { if (window.BGM) player = BGM.create(ac, master, BGM.pick()); }
    // 予測の外・BREAK・写しの声：BGM を一瞬しぼって、戻す
    function duck(ms, to = 0.03) { player?.duck(ms, to); }

    const fx = {
      // 差しこむ：柔らかい風
      show() {
        const n = noise(0.9), f = ac.createBiquadFilter();
        f.type = "bandpass";
        f.Q.value = 0.8;
        f.frequency.setValueAtTime(260, now());
        f.frequency.exponentialRampToValueAtTime(900, now() + 0.5);
        n.connect(f);
        env(f, 0.12, 0.18, 0.6);
        n.start();
      },
      // 探る：低く、短く、とん
      press() {
        const o = ac.createOscillator();
        o.type = "sine";
        o.frequency.setValueAtTime(160, now());
        o.frequency.exponentialRampToValueAtTime(70, now() + 0.18);
        env(o, 0.22, 0.005, 0.25);
        o.start();
        o.stop(now() + 0.35);
      },
      // 崩れる：低い、どん
      break() {
        const o = ac.createOscillator();
        o.type = "sine";
        o.frequency.setValueAtTime(110, now());
        o.frequency.exponentialRampToValueAtTime(38, now() + 0.9);
        env(o, 0.42, 0.01, 1.2);
        o.start();
        o.stop(now() + 1.4);
        const n = noise(1.2), f = lp(180);
        n.connect(f);
        env(f, 0.18, 0.01, 0.9);
        n.start();
      },
      // 予測の外：音が吸いこまれて、止まる
      blind() {
        const o = ac.createOscillator(), f = lp(600);
        o.type = "triangle";
        o.frequency.setValueAtTime(196, now());
        o.frequency.exponentialRampToValueAtTime(98, now() + 1.2);
        o.connect(f);
        env(f, 0.09, 0.5, 0.9);
        o.start();
        o.stop(now() + 1.6);
        const s = ac.createOscillator();
        s.type = "sine";
        s.frequency.value = 49;
        env(s, 0.2, 0.05, 1.6);
        s.start();
        s.stop(now() + 1.8);
      },
      // 外れ：低いうなり
      miss() {
        const f = lp(320, 2);
        for (const d of [-14, 14]) {
          const o = ac.createOscillator();
          o.type = "sawtooth";
          o.frequency.value = 73;
          o.detune.value = d;
          o.connect(f);
          o.start();
          o.stop(now() + 0.5);
        }
        env(f, 0.07, 0.02, 0.42);
      },
      // 記録が増えた：低めの、やわらかい二音
      add() {
        for (const [fr, t] of [[262, 0], [392, 0.09]]) {
          const o = ac.createOscillator();
          o.type = "sine";
          o.frequency.value = fr;
          env(o, 0.045, 0.04, 0.9, now() + t);
          o.start(now() + t);
          o.stop(now() + t + 1.1);
        }
      },
      // 人の形に近づいた：ゆっくり上がる和音
      human() {
        for (const [fr, t] of [[131, 0], [196, 0.12], [262, 0.24]]) {
          const o = ac.createOscillator(), f = lp(900);
          o.type = "triangle";
          o.frequency.value = fr;
          o.connect(f);
          env(f, 0.06, 0.5, 1.6, now() + t);
          o.start(now() + t);
          o.stop(now() + t + 2.4);
        }
      },
      // 写しを取り出す：さらさら上がる
      extract() {
        const n = noise(1.6), f = ac.createBiquadFilter();
        f.type = "bandpass";
        f.Q.value = 1.2;
        f.frequency.setValueAtTime(140, now());
        f.frequency.exponentialRampToValueAtTime(700, now() + 1.4);
        n.connect(f);
        env(f, 0.08, 0.6, 0.9);
        n.start();
      },
    };
    return {
      start,
      ctx: () => ac,
      play: k => ac && on && fx[k] && fx[k](),
      duck: (ms, to) => ac && duck(ms, to),
      toggle() {
        on = !on;
        localStorage.setItem("uzu-muted", on ? "0" : "1");
        if (master) master.gain.setTargetAtTime(on ? 1 : 0, ac.currentTime, 0.1);
        return on;
      },
      get on() { return on; },
    };
  })();

  // =========================================================
  //  声：写しの台詞だけを読む
  //    VOICEVOX で前もって作った声（docs/voice/trial。tools/voice/trial.mjs）があれば、それを鳴らす
  //      写しの段ごとに作ってある：0 は抑揚なしの棒読み（AI）→ 4 で感情の型。段が低いほど、声もこもらせる
  //      （2026/12/22 nitoka「声も段階的に人間っぽく抑揚つけたりできる？」）
  //    ない写しは、端末の読み上げ（Web Speech）。写しごとに高さと速さを変える（台本の minds.*.voice）
  // =========================================================
  const fnv = s => {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(36);
  };
  const VV = (() => {
    const list = window.TRIAL_VOICE?.lines || {};
    const cache = new Map();
    let src = null, gen = 0;
    // 段が低いほど、こもった機械の声（低い帯だけ通す）。柔らかく、鋭くしない
    const TONE = [
      { lo: 260, hi: 3000 },
      { lo: 200, hi: 4200 },
      { lo: 120, hi: 6500 },
      { lo: 70, hi: 10000 },
      { lo: 50, hi: 14000 },
    ];
    async function buffer(url) {
      if (!cache.has(url)) {
        cache.set(url, fetch(url).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then(b => new Promise((res, rej) => SND.ctx().decodeAudioData(b, res, rej))));
      }
      return cache.get(url);
    }
    // 段 n にいちばん近い（n 以下を優先）作ってある段
    const near = (have, n) => have.filter(x => x <= n).at(-1) ?? have[0];
    return {
      has: mind => !!list[mind],
      credit: window.TRIAL_VOICE?.credit || "",
      async play(mind, text, n, slow) {
        const ac = SND.ctx();
        this.stop();
        const have = list[mind]?.[fnv(text.replace(/[「」]/g, "").trim())];
        // 作っていない台詞・段（確かめ用。tools/voice/trial.mjs で作り直す）
        if (!have || !have.includes(n)) (window.__vvMiss ||= []).push(`${mind} ${n} ${text}${have ? ` (あるのは ${have})` : ""}`);
        if (!ac || !have) return;
        const st = near(have, n), my = ++gen;
        let buf;
        try { buf = await buffer(`voice/trial/${mind}_${fnv(text.replace(/[「」]/g, "").trim())}_${st}.mp3`); } catch { return; }
        if (my !== gen) return;
        const s = ac.createBufferSource();
        s.buffer = buf;
        s.playbackRate.value = slow ? 0.92 : 1;
        const hp = ac.createBiquadFilter(), lp = ac.createBiquadFilter(), g = ac.createGain();
        hp.type = "highpass"; hp.frequency.value = TONE[n].lo;
        lp.type = "lowpass"; lp.frequency.value = TONE[n].hi;
        g.gain.value = 0.95;
        s.connect(hp).connect(lp).connect(g).connect(ac.destination);
        s.start();
        SND.duck((buf.duration / s.playbackRate.value) * 1000, 0.3);
        src = s;
      },
      preload(mind, text, n) {
        const have = list[mind]?.[fnv(text.replace(/[「」]/g, "").trim())];
        if (have && SND.ctx()) buffer(`voice/trial/${mind}_${fnv(text.replace(/[「」]/g, "").trim())}_${near(have, n)}.mp3`).catch(() => {});
      },
      stop() { gen++; try { src?.stop(); } catch {} src = null; },
    };
  })();
  const VOICE = (() => {
    const synth = window.speechSynthesis;
    let on = localStorage.getItem("uzu-voice") !== "0", voices = [];
    const load = () => (voices = (synth?.getVoices() || []).filter(v => /^ja/i.test(v.lang)));
    if (synth) { load(); synth.addEventListener?.("voiceschanged", load); }
    const pickVoice = sex => {
      const f = /kyoko|haruka|ayumi|nanami|o-ren|sayaka|mizuki|female|女性/i, m = /otoya|ichiro|keita|hattori|daichi|male|男性/i;
      return voices.find(v => (sex === "m" ? m : f).test(v.name) && !(sex === "m" ? f : m).test(v.name)) || voices[0] || null;
    };
    return {
      ok: !!synth || !!window.TRIAL_VOICE,
      get on() { return on && (!!synth || !!window.TRIAL_VOICE); },
      // iPhone は、最初にタップしたときに一度鳴らしておかないと、あとで読めない
      unlock() { if (synth) { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; synth.speak(u); } },
      speak(text, v = {}, slow, mind) {
        if (!on) return;
        // VOICEVOX の声がある写しは、そちらだけ（ない台詞は、声なし。端末の声と混ぜない）
        if (mind && VV.has(mind.id)) { synth?.cancel(); return VV.play(mind.id, text, S.human[mind.id] || 0, slow); }
        VV.stop();
        if (!synth) return;
        synth.cancel();
        const u = new SpeechSynthesisUtterance(text.replace(/[「」]/g, ""));
        u.lang = "ja-JP";
        const voice = pickVoice(v.sex);
        if (voice) u.voice = voice;
        u.pitch = v.pitch ?? 1;
        u.rate = (v.rate ?? 1) * (slow ? 0.8 : 1);
        u.volume = 0.9;
        synth.speak(u);
      },
      stop() { synth?.cancel(); VV.stop(); },
      toggle() { on = !on; localStorage.setItem("uzu-voice", on ? "1" : "0"); if (!on) { synth?.cancel(); VV.stop(); } return on; },
    };
  })();

  // =========================================================
  //  会話（下の箱に一行ずつ。タップで進む）
  // =========================================================
  let tapWaiter = null, typing = null;
  function tap() {
    if (typing) return typing(); // 打っている途中なら、最後まで出す
    if (tapWaiter) { const t = tapWaiter; tapWaiter = null; t(); }
  }
  function speakerOf(tag) {
    if (tag === "師") return { cls: "shi", who: "師匠 ◉ 通話", text: shishou };
    if (tag === "我") return { cls: "me", who: handle(), text: s => s };
    if (tag === "*") return { cls: "sys", who: "SYSTEM", text: s => s };
    const m = Object.values(D.minds).find(x => x.short === tag);
    return { cls: "it", who: m ? `${m.name}（写し）` : tag, text: s => s, mind: m };
  }
  async function say(lines, opt = {}) {
    for (const raw of lines) {
      const i = raw.indexOf(":");
      const tag = raw.slice(0, i), sp = speakerOf(tag), text = sp.text(raw.slice(i + 1));
      await line(sp, text, { ...opt, auto: tag === "*" });
    }
  }
  async function line(sp, text, opt = {}) {
    const box = $("dialog");
    box.className = `${sp.cls} ${opt.cls || ""}`;
    $("dlWho").textContent = opt.target ? `${sp.who} ── 証言中` : sp.who;
    const el = opt.target || $("dlText");
    if (opt.target) $("dlText").textContent = "";
    el.textContent = "";
    S.backlog.push({ cls: sp.cls, who: sp.who, text });
    // 写しの台詞は、声でも読む（ほかの人の台詞に移ったら止める）
    if (sp.cls === "it") VOICE.speak(text, sp.mind?.voice, opt.cls === "blind", sp.mind);
    else VOICE.stop();
    // 一文字ずつ
    await new Promise(res => {
      let n = 0;
      const step = opt.cls === "blind" ? 70 : opt.target ? 34 : sp.cls === "sys" ? 12 : 26;
      const id = setInterval(() => {
        n++;
        el.textContent = text.slice(0, n);
        if (n >= text.length) finish();
      }, step);
      function finish() {
        clearInterval(id);
        el.textContent = text;
        typing = null;
        res();
      }
      typing = finish;
    });
    if (opt.auto) return void (await wait(700));
    box.classList.add("wait");
    await new Promise(res => (tapWaiter = res));
    box.classList.remove("wait");
  }

  // ---------------- 小さな知らせ（流れを止めない） ----------------
  function toast(kind, label, text) {
    const t = document.createElement("div");
    t.className = `toast ${kind}`;
    t.innerHTML = `<b>${esc(label)}</b>${esc(text)}`;
    $("toasts").appendChild(t);
    setTimeout(() => t.remove(), 3300);
  }
  function stamp(main, sub, kind) {
    const s = $("stamp");
    $("stampMain").textContent = main;
    $("stampSub").textContent = sub || "";
    s.className = kind || "";
    void s.offsetWidth;
    s.classList.add("on");
  }
  const flash = kind => flashCls($("flash"), kind, 1400);

  // =========================================================
  //  動き（台本の act）
  // =========================================================
  async function run(acts = []) {
    for (const a of acts) {
      // reveal：隠れた行を出す（出たときだけ then を話す）
      if (a.reveal) { if ((await reveal(a.reveal)) && a.then) await say(a.then); render(); continue; }
      if (a.say) await say(a.say);
      if (a.add) for (const id of a.add) addRecord(id);
      if (a.unmemo) S.memo = S.memo.filter(m => !a.unmemo.includes(m.text));
      if (a.memo) for (const row of a.memo) addMemo(row);
      if (a.human) await setHuman(...a.human);
      if (a.test) { S.test[a.test[0]] = a.test[1]; S.sel[a.test[0]] = 0; }
      if (a.unlock) { S.unlocked.add(a.unlock); S.fresh = a.unlock; }
      if (a.go) await go(a.go);
      if (a.mood) STAGE.mood(a.mood);
      if (a.scan) await scan(a.scan);
      if (a.end) await ending();
      render();
    }
    await recite();
  }

  // 証言：はじめに写しが頭から読む（出力開始）→ 読み終わったら尋問（探る・差しこむ）
  async function recite(again) {
    if (!S.cur || S.ended || S.reciting) return;
    const tid = curTestId(), k = `${S.cur}:${tid}`;
    if (!again && S.recited.has(k)) return;
    S.recited.add(k);
    const t = curTest(), sp = speakerOf(curMind().short);
    S.reciting = true;
    app().classList.add("reciting");
    SND.play("extract");
    stamp("出力開始", "OUTPUT", "test");
    S.sel[S.cur] = 0;
    render();
    $("tsLine").textContent = "";
    await wait(1500);
    const vis = visIdx(t);
    for (const i of vis) {
      S.sel[S.cur] = i;
      render();
      await line(sp, `「${t.lines[i].t}」`, { target: $("tsLine"), cls: "recite" });
    }
    S.sel[S.cur] = vis[0] ?? 0;
    S.reciting = false;
    app().classList.remove("reciting");
    $("dialog").className = "";
    $("dlWho").textContent = "";
    $("dlText").textContent = "";
    render();
    if (again) return;
    SND.play("show");
    stamp("解析開始", "ANALYZE", "cross");
    await wait(1300);
    if (!S.crossed && D.crossFirst) await say(D.crossFirst);
    S.crossed = true;
    // 証言を聞き終えたあとの、師匠のひとこと（隠れた行がある証言で、聞きこみへ向ける）
    if (t.heard) await say(t.heard);
  }
  // 聞きこみで、隠れた行が証言に出てくる
  async function reveal(lineId) {
    const t = curTest(), j = t.lines.findIndex(l => l.id === lineId), k = `${S.cur}:${lineId}`;
    if (j < 0 || S.revealed.has(k)) return false;
    S.revealed.add(k);
    S.sel[S.cur] = j;
    render();
    flashCls($("testimony"), "grow", 1400);
    SND.play("add");
    toast("", "証言", "一文ふえた");
    await say([`*:証言に追加 ── 「${t.lines[j].t}」`]);
    return true;
  }
  function addRecord(id) {
    if (S.have.has(id)) return;
    S.have.add(id);
    S.freshRec.add(id);
    const r = D.records[id];
    toast(r.kind === "idea" ? "idea" : "", r.kind === "idea" ? "推理" : r.kind === "say" ? "証言" : "記録", r.name);
    flashCls($("aRec"), "ping", 1000);
    SND.play("add");
  }
  function addMemo(row) {
    if (S.memo.some(m => m.text === row.text)) return;
    S.memo.push(row);
    toast("memo", "メモ", (row.t === "?" ? "" : row.t + " ") + row.text);
    flashCls($("aMemo"), "ping", 1000);
  }
  async function scan(what) {
    const sp = speakerOf("*");
    await line(sp, `search subjects.mind --memory "${what}"`, { auto: true });
    await line(sp, `[▮▮▮▮▮▮▮▮] 照合中……`, { auto: true });
  }
  async function setHuman(id, n) {
    if ((S.human[id] || 0) >= n) return;
    S.human[id] = n;
    if (id !== S.cur) return;
    STAGE.human(n);
    SND.play("human");
    render(n);
    toast("idea", "解像度", ["", "荒い光の人形", "鮮明な光", "白い人の形", "人"][n]);
    await wait(900);
  }
  async function go(id, first) {
    if (S.cur === id && !first) return;
    S.cur = id;
    const m = D.minds[id];
    app().classList.toggle("crude", !!m.crude);
    render();
    SND.play("extract");
    const p = STAGE.show(id, { motions: m.motions, crude: m.crude, human: m.figure, fast: S.entered.has(id), n: S.human[id] || 0 });
    await line(speakerOf("*"), `extract subjects.mind --id ${m.code}`, { auto: true });
    await p;
    if (!S.entered.has(id)) {
      S.entered.add(id);
      if (m.enter) await say(m.enter);
    }
  }

  // =========================================================
  //  証言：探る・差しこむ
  // =========================================================
  const curMind = () => D.minds[S.cur];
  const curTestId = () => S.test[S.cur];
  const curTest = () => curMind().tests[curTestId()];
  const curLine = () => curTest().lines[S.sel[S.cur] || 0];
  // 隠れた行は、聞きこみで出てくるまで見えない
  const lineVisible = (t, j) => !t.lines[j].hidden || S.revealed.has(`${S.cur}:${t.lines[j].id}`);
  const visIdx = t => t.lines.map((_, j) => j).filter(j => lineVisible(t, j));
  // 崩すべき行（need）：数字＝その行、配列＝どれか一つ、["any", …]＝どれか一つ
  const needItems = t => { const n = t.need || []; return n[0] === "any" ? [n.slice(1)] : n; };
  const needOk = (tid, x) => (Array.isArray(x) ? x.some(i => S.broke.has(key(tid, i))) : S.broke.has(key(tid, x)));
  const key = (tid, i) => `${S.cur}:${tid}:${i}`;
  const lock = on => { S.busy = on; app().classList.toggle("busy", on); if (on) hidePredict(); };

  async function press() {
    if (S.busy) return;
    lock(true);
    clearChips();
    const ln = curLine();
    flash("orange");
    flashCls(app(), "dive", 700);
    SND.play("press");
    await say([`我:${ln.ask || pick(D.mePress)}`]);
    STAGE.mood("press");
    bumpStress(62);
    S.count.press++;
    await say(ln.press || [`${curMind().short}:……。`]);
    if (ln.pressAct) await run(ln.pressAct);
    lock(false);
    render();
  }
  const pick = arr => arr[(S.count.press + S.count.show + S.count.ask) % arr.length];

  // 重ねる：記録を1つか2つ、今の一文に重ねる。台本の show のキーは「記録id」か「記録id+記録id」
  const showKey = ids => [...ids].sort().join("+");
  async function present(ids) {
    if (S.busy) return;
    ids = [].concat(ids);
    closeSheet();
    lock(true);
    clearChips();
    S.count.show++;
    const tid = curTestId(), idx = S.sel[S.cur] || 0, ln = curLine();
    const want = showKey(ids);
    let res = Object.entries(ln.show || {}).find(([k]) => showKey(k.split("+")) === want)?.[1];
    if (typeof res === "string") res = D.shows[res];
    // カットイン
    $("ciName").textContent = ids.map(id => D.records[id].name).join(" ＋ ");
    $("ciName").className = ids.length > 1 ? "two" : "";
    $("ciWho").textContent = handle();
    flashCls($("cutin"), "on", 1200);
    SND.play("show");
    STAGE.mood("show");
    await wait(1050);
    await say([`我:${res?.me || pick(D.meShow)}`]);
    if (res) {
      if (res.brk) {
        flash("white");
        SND.play("break");
        STAGE.mood("break");
        SND.duck(1400, 0.06);
        bumpStress(99);
        setTimeout(() => (stressGoal = 8), 1600);
        stamp("BREAK", "", "break");
        flashCls(app(), "tear", 700);
        await wait(1100);
      }
      await run(res.act);
      if (res.brk && !S.broke.has(key(tid, idx))) {
        S.broke.add(key(tid, idx));
        render();
        await checkDone(tid);
      }
    } else { stressGoal = 6; await miss(tid); }
    lock(false);
    render();
  }
  async function miss(tid) {
    S.trace = Math.min(100, S.trace + 10);
    flash("red");
    flashCls(app(), "shake", 420);
    flashCls($("traceBox"), "bump", 520);
    SND.play("miss");
    STAGE.mood("stare");
    render();
    const m = curMind();
    S.wrong[tid] = (S.wrong[tid] || 0) + 1;
    const n = S.wrong[tid];
    await say([m.miss[(n - 1) % m.miss.length], D.miss[(n - 1) % D.miss.length]]);
    if (S.trace >= 100) return gameover();
    // 3回目・5回目に、本当のヒント（同じことは二度言わない）
    const hint = curTest().hint, k = { 3: 0, 5: 1 }[n];
    if (hint && k !== undefined && hint[k]) await say([hint[k]]);
  }
  async function checkDone(tid) {
    const t = curMind().tests[tid];
    const need = t.need || [];
    if (!need.length) return;
    const ok = needItems(t).every(x => needOk(tid, x));
    if (ok && !S.doneTests.has(`${S.cur}:${tid}`)) {
      S.doneTests.add(`${S.cur}:${tid}`);
      await run(t.done);
    }
  }

  // =========================================================
  //  自由入力（自分の言葉で聞く）
  // =========================================================
  function asker() {
    const k = `${S.cur}:${curTestId()}`;
    if (!askers[k]) {
      const A = curMind().ask, tid = curTestId();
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
    text = text.trim();
    if (S.busy || !text) return;
    lock(true);
    clearChips();
    S.count.ask++;
    await say([`我:${text}`]);
    const r = asker().ask(text);
    const m = curMind();
    if (r.type === "hit") {
      const it = r.intent;
      const miss_ = m.crude && it.ghost && it.ghost !== answerOf(it)[0] && !it.blind;
      if (it.blind) {
        S.count.blind++;
        showPredict("─ NO DATA ─", "none");
        app().classList.add("blindfx");
        flash("inv");
        SND.play("blind");
        STAGE.mood("blind");
        SND.duck(2200, 0.004);
        bumpStress(99);
        stamp("BLIND//SPOT", "予測の外", "blind");
        await wait(1500);
        app().classList.remove("blindfx");
        hidePredict();
      } else if (miss_) {
        // 作りの雑な写し：先読みと、本当の答えがずれる
        showPredict(it.ghost, "crude");
        await wait(900);
        hidePredict();
      }
      if (it.lie) { STAGE.mood("lie"); flashCls(app(), "lie", 700); bumpStress(84); }
      else if (!it.blind) bumpStress(30);
      for (const x of answerOf(it)) await line(speakerOf(m.short), x, { cls: it.blind ? "blind" : it.lie ? "lie" : "" });
      if (miss_) await say(["*:先読み、不一致"]);
      const once = `${S.cur}:${curTestId()}:${it.id}`;
      (S.askedIds ||= new Set()).add(once);
      if (it.act && !S.asked.has(once)) {
        S.asked.add(once);
        await run(it.act);
      }
    } else {
      // 通じなかった：写しは聞き返すだけ（関係ない答えは返さない）。2回続いたら師匠が口を出す
      S.idle[S.cur] = (S.idle[S.cur] || 0) + 1;
      S.lost = (S.lost || 0) + 1;
      const idle = m.ask.idle;
      await say([`${m.short}:${idle[(S.idle[S.cur] - 1) % idle.length]}`]);
      if (S.lost >= 2 && D.askLost) {
        S.lostTalk = (S.lostTalk || 0) + 1;
        await say(D.askLost[(S.lostTalk - 1) % D.askLost.length]);
        S.lost = 0;
      }
      if (r.type === "maybe" && r.options?.length) showChips(r.options, "もしかして");
      else showChips(askable(), "聞けそうなこと");
    }
    if (r.type === "hit") S.lost = 0;
    lock(false);
    render();
  }
  // 今の証言で聞けること（自分で思いつく決め手は出さない。聞いたことは後ろへ）
  function askable() {
    const A = curMind().ask, tid = curTestId();
    const ok = A.intents.filter(it => !it.hidden && it.id !== "greet" && (!it.at || it.at.includes(tid)));
    const asked = it => S.asked.has(`${S.cur}:${tid}:${it.id}`) || S.askedIds?.has(`${S.cur}:${tid}:${it.id}`);
    const order = A.suggest || [];
    // まだ出ていない一文につながる質問を先に（予測の外の質問＝ hidden は出さない）
    const t = curTest();
    const pending = it => { const r = it.act?.find(x => x.reveal)?.reveal; return r && t.lines.some(l => l.id === r) && !S.revealed.has(`${S.cur}:${r}`) ? 0 : 1; };
    return ok.sort((a, b) => pending(a) - pending(b) || asked(a) - asked(b) || (order.indexOf(a.id) + 1 || 99) - (order.indexOf(b.id) + 1 || 99)).slice(0, 4);
  }
  function showChips(opts, head) {
    const c = $("chips");
    c.dataset.k = head;
    c.innerHTML = `<span>${head}</span>`;
    for (const it of opts) {
      const b = document.createElement("button");
      b.type = "button";
      b.innerHTML = `<i>${esc(it.label)}</i>`;
      b.onmousedown = e => e.preventDefault(); // 入力欄のフォーカスを外さない
      b.onclick = () => { $("q").value = ""; ask(it.label); };
      c.appendChild(b);
    }
  }
  const clearChips = () => { $("chips").innerHTML = ""; $("chips").dataset.k = ""; };

  // ---------------- 先読み（打っている途中で、頭の上に浮かぶ） ----------------
  let ghostT, predictOn = false;
  function onType() {
    clearTimeout(ghostT);
    ghostT = setTimeout(() => {
      const v = $("q").value;
      if (!v.trim() || S.busy) return hidePredict();
      const r = asker().peek(v);
      if (r.type !== "hit" || r.intent.blind) return hidePredict();
      const it = r.intent, m = curMind();
      showPredict(m.crude && it.ghost ? it.ghost : answerOf(it)[0], m.crude ? "crude" : "");
    }, 200);
  }
  function showPredict(text, kind) {
    const p = $("predict");
    $("prText").textContent = kind === "none" ? text : `「${text}」`;
    p.className = `on ${kind || ""}`;
    predictOn = true;
  }
  function hidePredict() {
    $("predict").className = "";
    predictOn = false;
  }
  // 緊張：うそ・問いつめで跳ねて、ゆっくり戻る（予測の外では振り切れる）
  let stress = 12, stressGoal = 12, lastT = performance.now();
  const bumpStress = v => (stressGoal = Math.min(99, Math.max(stressGoal, v)));
  // 頭の位置に合わせて動かす
  function follow() {
    const now = performance.now(), dt = Math.min(0.1, (now - lastT) / 1000);
    lastT = now;
    const base = S?.cur && curMind().crude ? 28 : 12;
    stressGoal += (base - stressGoal) * (1 - Math.pow(0.55, dt));
    stress += (stressGoal - stress) * (1 - Math.pow(0.002, dt));
    const shown = Math.round(stress + (stress > 70 ? Math.sin(now / 37) * 4 : 0));
    $("stressBar").style.height = `${Math.max(2, Math.min(100, shown))}%`;
    $("stressN").textContent = Math.max(0, Math.min(99, shown));
    $("stress").classList.toggle("hi", stress > 60);
    if (predictOn && window.STAGE) {
      const h = STAGE.headScreen();
      if (h) {
        const p = $("predict");
        p.style.left = `${Math.max(90, Math.min(app().clientWidth - 90, h.x))}px`;
        p.style.top = `${Math.max(156, h.y - 8)}px`;
      }
    }
    requestAnimationFrame(follow);
  }

  // =========================================================
  //  記録（見る・重ねる）とメモ
  // =========================================================
  function openSheet(mode) {
    S.mode = mode;
    S.pick = [];
    S.target = null;
    renderSheet();
    $("sheet").classList.add("on");
    hidePredict();
  }
  function closeSheet() {
    $("sheet").classList.remove("on");
    S.mode = null;
  }
  function renderSheet() {
    const sh = $("sheet");
    sh.className = `on ${S.mode}`;
    $("shTitle").textContent = { show: "重ねる", rec: "記録", memo: "メモ" }[S.mode];
    $("shTabs").innerHTML = S.mode === "show" ? `<span class="sh-hint">記録を1つか2つ</span>` : "";
    const body = $("shBody");
    if (S.mode === "memo") {
      const ord = t => (t === "?" ? 99 : (([h, m]) => (h < 12 ? h + 24 : h) + m / 60)(t.split(":").map(Number)));
      const rows = [...S.memo].sort((a, b) => ord(a.t) - ord(b.t));
      body.innerHTML = `<div class="grp">あの夜の時系列</div><div class="tl">${rows
        .map(r => `<div class="tl-row${r.t === "?" || r.text.includes("？") ? " q" : ""}"><b>${r.t === "?" ? "？" : esc(r.t)}</b>${esc(r.text)}</div>`)
        .join("")}</div>`;
      return;
    }
    const kinds = [["ev", "記録"], ["say", "証言"], ["idea", "推理"]];
    body.innerHTML = kinds
      .map(([k, label]) => {
        const ids = [...S.have].filter(id => D.records[id].kind === k);
        if (!ids.length) return "";
        return (
          `<div class="grp">${label}</div>` +
          ids
            .map(id => {
              const sel = S.pick.includes(id);
              return `<button type="button" class="card ${k}${sel ? " pick" : ""}${S.mode === "show" ? " show" : ""}${S.freshRec.has(id) ? " fresh" : ""}" data-id="${id}"><b>${esc(D.records[id].name)}</b><span>${esc(D.records[id].text)}</span></button>`;
            })
            .join("")
        );
      })
      .join("");
    S.freshRec.clear();
    body.querySelectorAll(".card").forEach(b => (b.onclick = () => tapCard(b.dataset.id)));
    // 重ねる：上の2つの枠と、下の決定
    const slots = $("tray").querySelectorAll(".slot");
    slots.forEach((s, i) => (s.textContent = S.pick[i] ? D.records[S.pick[i]].name : ""));
    if (S.mode === "show") {
      $("shFoot").innerHTML = `<div class="to">→ 「<b>${esc(curLine().t)}</b>」に</div><button type="button" id="doShow" ${S.pick.length ? "" : "disabled"}>重ねる</button>`;
      $("doShow").onclick = () => S.pick.length && present(S.pick);
    }
  }
  function tapCard(id) {
    if (S.mode !== "show") return;
    if (S.pick.includes(id)) S.pick = S.pick.filter(x => x !== id);
    else S.pick = [...S.pick, id].slice(-2);
    renderSheet();
  }

  // =========================================================
  //  おわり
  // =========================================================
  async function ending() {
    S.ended = true;
    STAGE.mood("final");
    await run(D.ending);
    const left = S.memo.filter(m => m.text.includes("？")).map(m => m.text);
    if (!S.have.has("t_stairs")) left.push("航は、会社に戻ったとき何を見た？（まだ聞いていない）");
    const el = document.createElement("div");
    el.id = "end";
    el.innerHTML = `<div class="en-in"><div class="k">EPISODE CLEAR</div><h2>安藤の一話</h2><div class="ok">安藤 樹里の疑いは、晴れた。</div>
      <div class="left">まだ合わないこと</div><ul>${left.map(t => `<li>${esc(t)}</li>`).join("")}</ul>
      <div class="stat"><span>視線 <b>${S.trace}%</b></span><span>聞いた数 <b>${S.count.ask}</b></span><span>予測の外 <b>${S.count.blind}</b></span></div>
      <button type="button" id="again">もう一度</button></div>`;
    app().appendChild(el);
    $("again").onclick = () => restart();
  }
  async function gameover() {
    S.ended = true;
    await say(["*:視線 100% ── 写しが、こちらを記憶した", "師:……見られすぎた。回線、切るぞ。", "師:向こうに顔を覚えられた。……次は、もう少しうまくやれ。"]);
    const el = document.createElement("div");
    el.id = "end";
    el.className = "over";
    el.innerHTML = `<div class="en-in"><div class="k">YOU ARE SEEN</div><h2>見つかった</h2><button type="button" id="again">最初から</button></div>`;
    app().appendChild(el);
    $("again").onclick = () => restart();
  }

  // =========================================================
  //  画面
  // =========================================================
  function render(justHuman) {
    if (!S || !S.cur) return;
    const m = curMind();
    $("minds").innerHTML = Object.entries(D.minds)
      .filter(([id, x]) => !x.locked || S.unlocked.has(id))
      .map(([id, x]) => `<button type="button" data-id="${id}" class="${id === S.cur ? "on" : ""}${S.fresh === id && id !== S.cur ? " new" : ""}"><i></i>${esc(x.name)}</button>`)
      .join("");
    $("minds").querySelectorAll("button").forEach(b => (b.onclick = () => switchMind(b.dataset.id)));
    $("trace").style.width = `${S.trace}%`;
    $("traceN").textContent = `${S.trace}%`;
    $("traceBox").classList.toggle("hot", S.trace >= 70);
    $("addrCode").textContent = m.code;
    $("frTag").textContent = `SUBJECT ${m.code}`;
    $("plCode").textContent = `${m.code} ／ 人格モデル`;
    $("plName").textContent = m.name;
    $("plSync").textContent = m.sync;
    const n = S.human[S.cur] || 0;
    $("plHuman").querySelectorAll("i").forEach((el, i) => {
      el.classList.toggle("on", i < n);
      if (justHuman && i === justHuman - 1) flashCls(el, "just", 1500);
    });
    const t = curTest(), tid = curTestId(), i = S.sel[S.cur] || 0;
    $("tsTitle").textContent = t.title;
    const vis = visIdx(t);
    $("tsCount").textContent = `${vis.indexOf(i) + 1} / ${vis.length}`;
    const items = needItems(t), got = items.filter(x => needOk(tid, x)).length;
    $("tsNeed").textContent = items.length ? `BREAK ${got}/${items.length}` : "";
    $("tsNeed").classList.toggle("ok", items.length > 0 && got === items.length);
    const tl = $("tsLine");
    const txt = `「${t.lines[i].t}」`;
    const unheard = !S.reciting && !S.recited.has(`${S.cur}:${tid}`);
    $("testimony").classList.toggle("unheard", unheard);
    if (unheard) tl.textContent = "── 証言前 ──";
    else if (!S.reciting && tl.textContent !== txt) { tl.textContent = txt; flashCls(tl, "swap", 400); }
    tl.classList.toggle("broke", S.broke.has(key(tid, i)));
    $("testimony").classList.toggle("done", S.doneTests.has(`${S.cur}:${tid}`));
    // 隠れた行は「？」の点（まだ聞いていない一文がある、という印）
    $("tsDots").innerHTML = t.lines.map((_, j) => (lineVisible(t, j) ? `<i class="${j === i ? "on" : ""}${S.broke.has(key(tid, j)) ? " x" : ""}"></i>` : `<i class="q"></i>`)).join("");
    $("prev").disabled = $("next").disabled = vis.length < 2;
    $("recN").textContent = S.have.size;
    $("memoN").textContent = S.memo.length;
    $("ps1").textContent = `${handle()}>`;
    app().classList.toggle("ended", !!S.ended);
  }
  async function switchMind(id) {
    if (S.busy || id === S.cur) return;
    lock(true);
    S.fresh = null;
    await go(id);
    await recite();
    lock(false);
    render();
  }
  function step(d) {
    const v = visIdx(curTest()), at = Math.max(0, v.indexOf(S.sel[S.cur] || 0));
    S.sel[S.cur] = v[(at + d + v.length) % v.length];
    render();
    // 行を選ぶときは、読み上げない（2026/12/22 nitoka「証言の場所を選ぶ時には読み上げいらないです」）
    VOICE.stop();
  }
  function openLog() {
    $("blBody").innerHTML = S.backlog
      .map(b => `<div class="bl-row ${b.cls}">${b.cls === "sys" ? "" : `<i>${esc(b.who)}</i>`}${esc(b.text)}</div>`)
      .join("");
    $("backlog").classList.add("on");
    $("blBody").scrollTop = $("blBody").scrollHeight;
  }

  function bind() {
    $("tsAgain").onclick = async () => { if (S.busy || S.ended) return; lock(true); await recite(true); lock(false); render(); };
    $("prev").onclick = () => step(-1);
    $("next").onclick = () => step(1);
    $("aPress").onclick = press;
    $("aShow").onclick = () => !S.busy && openSheet("show");
    $("aRec").onclick = () => !S.busy && openSheet("rec");
    $("aMemo").onclick = () => !S.busy && openSheet("memo");
    $("shClose").onclick = closeSheet;
    $("sheet").onclick = e => e.target.id === "sheet" && closeSheet();
    $("tray").querySelectorAll(".slot").forEach((s, i) => (s.onclick = () => { S.pick.splice(i, 1); renderSheet(); }));
    $("prompt").onsubmit = e => {
      e.preventDefault();
      const v = $("q").value;
      $("q").value = "";
      $("q").blur();
      ask(v);
    };
    $("q").oninput = () => { onType(); if ($("q").value.trim()) clearChips(); else if (!S.busy) showChips(askable(), "聞けそうなこと"); };
    $("q").onfocus = () => { if (!S.busy && !$("q").value.trim()) showChips(askable(), "聞けそうなこと"); };
    $("q").onblur = () => setTimeout(() => { hidePredict(); if (!S.busy && $("chips").dataset.k === "聞けそうなこと") clearChips(); }, 180);
    $("dialog").onclick = tap;
    // 上をスライドすると写しが回る。動かさずに離したら、タップ（会話を進める）
    let sx = null, moved = 0, pid = null;
    const st = $("stage");
    st.addEventListener("pointerdown", e => { sx = e.clientX; moved = 0; pid = e.pointerId; st.setPointerCapture?.(pid); });
    st.addEventListener("pointermove", e => {
      if (sx === null || e.pointerId !== pid) return;
      const dx = e.clientX - sx;
      sx = e.clientX;
      moved += Math.abs(dx);
      if (moved > 6) { STAGE.spin?.(dx); $("swipeHint").classList.add("gone"); }
    });
    const up = e => {
      if (sx === null) return;
      if (moved <= 6) tap();
      else STAGE.spin?.(0, true);
      sx = null;
    };
    st.addEventListener("pointerup", up);
    st.addEventListener("pointercancel", up);
    document.addEventListener("keydown", e => {
      if (document.activeElement === $("q")) return;
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tap(); }
      if (!S.busy && e.key === "ArrowLeft") step(-1);
      if (!S.busy && e.key === "ArrowRight") step(1);
    });
    $("bLog").onclick = openLog;
    $("blClose").onclick = () => $("backlog").classList.remove("on");
    $("backlog").onclick = e => e.target.id === "backlog" && $("backlog").classList.remove("on");
    $("bVoice").classList.toggle("off", !VOICE.on);
    $("bVoice").hidden = !VOICE.ok;
    $("bVoice").onclick = () => $("bVoice").classList.toggle("off", !VOICE.toggle());
    $("bSound").classList.toggle("off", !SND.on);
    $("bSound").onclick = () => $("bSound").classList.toggle("off", !SND.toggle());
    requestAnimationFrame(follow);
  }

  function fresh() {
    askers = {};
    S = {
      cur: null, test: {}, sel: {}, have: new Set(D.have), freshRec: new Set(), broke: new Set(), doneTests: new Set(), human: {}, trace: 0,
      memo: [...D.memo], wrong: {}, idle: {}, unlocked: new Set(), entered: new Set(), asked: new Set(), mode: null, pick: [], target: null,
      busy: false, ended: false, fresh: null, recited: new Set(), revealed: new Set(), reciting: false, crossed: false, backlog: [], count: { press: 0, show: 0, ask: 0, blind: 0 },
    };
    for (const [id, m] of Object.entries(D.minds)) S.test[id] = m.first;
  }
  async function begin() {
    lock(true);
    await go(D.start, true);
    render();
    await say(D.intro);
    await recite();
    lock(false);
    render();
  }
  async function restart() {
    $("end")?.remove();
    fresh();
    await begin();
  }

  // ---------------- 最初の画面 ----------------
  async function boot(data) {
    D = data;
    for (const [id, m] of Object.entries(D.minds)) m.id = id;
    $("btCredit").textContent = [VV.credit ? `音声：${VV.credit}` : "", BGM.SONGS[BGM.pick()]?.file ? BGM.CREDIT : ""].filter(Boolean).join("　");
    fresh();
    bind();
    const log = $("btLog"), btn = $("btGo");
    btn.disabled = true;
    const ready = STAGE.init($("stage"));
    for (const l of ["> tor --circuit 3", "  relay ... ok", "> mount subjects.mind", "  52 bones / 2 skins", "> handshake uzu://mind"]) {
      log.textContent += l + "\n";
      await wait(140);
    }
    await ready.catch(e => (log.textContent += `  error: ${e.message}\n`));
    log.textContent += "  ready.";
    btn.disabled = false;
    btn.onclick = async () => {
      SND.start();
      VOICE.unlock();
      $("boot").classList.add("off");
      await begin();
    };
  }

  return { boot };
})();
