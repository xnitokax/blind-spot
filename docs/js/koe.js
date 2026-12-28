// =========================================================
//  koe：三部の試作・2つ目を動かす（docs/trial-test.html。台本は js/koe-ando.js）
//    2026/12/27 nitoka「試作を作ってみて」「BREAKってシステムすらいっしんしていいかな」「いろいろ読んだんでしょ？それを参考して」
//  しくみ
//    写しの言い分を一文ずつ読む。「潜る」＝その一文を問いつめる　「暴く」＝記録の中の一か所を、その一文にぶつける
//      記録は、どの紙の・どの字かまで選ぶ。紙は指で回せる
//    合うと、言い分が線で消され、写しが描き直されて鮮明になる。写しは次の言い分を作り直す（逆転裁判の学び.md の2）
//      消された言い分は、画面に積もっていく。最後に、本当だったものだけ線が外れる
//      （「BREAK」の字・崩した数・緊張の目盛り・自由入力は、なくした）
//      「暴く」は、前の「重ねる」（同日 nitoka「重ねるって言葉あんまりしっくり来てないんだよね、なんかいいのあれば」→ 仮の「突く」をへて、同日「暴くかなぁ。案の中だと」）
//    潜る・相談する・暴くあいだは、どの言い分の話かを、会話の上に出しておく（同日 nitoka「何に対して聞いてるのかをしっかり出した方が良い」）
//    （先読みは、なくした。同日 nitoka「先読みの話消そうか。意味ないもんね」）
//    外すと、写しに見返されて、回線が1本細くなる。5本なくなると切れて、同じところからつなぎ直す
//      （前は「視線」の目盛り。2026/12/27 nitoka「視線もよく分からん」で、電波の強さの形に変えた）
//    写しは声と大きな字、師匠は緑のチャット（本編の safehouse と同じ。声はなし：同日 nitoka「師匠はチャットでやり取りしてるからいらんかな」）
//    暴くときに、証拠のどこかを選ぶしくみは絶対採用（同日 nitoka「システムの選択システムは絶対採用。」「重ねるって文字じゃなくて、証拠のどこを選ぶのかって話ね」）
//    「師匠」＝つぶやき。相談した場所（言い分・問い）ごとにちがう（2026/12/27 nitoka）。1・2回目は独り言、3回目から本当のヒント（2026/12/10 nitoka）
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
    let ac, master, bus, deep, player, files, synth, text, bare, bareG, bareUrl, bareAt = 0, lv = 0, stale = false, busy = [0, 0], on = localStorage.getItem("uzu-muted") !== "1", vol = 1;
    const LEVEL = 0.44; // 曲は、効果音より後ろに
    // 効果音が「落ちる」秒と、声を始めてよい秒（鳴り始めから）。声や文字が、効果音の途中にかぶらないように待つ
    const LAND = { press: [0.42, 1.55], show: [0.7, 1.3], add: [0.35, 1.0], break: [1.1, 2.6], blind: [2.2, 3.5], miss: [0.45, 0.9], human: [2.6, 3.4], extract: [2.05, 2.7] };
    // 戻ってきた iPhone では、音の仕組みが止まったまま戻らない（"running" のまま無音になることもある）ので、作り直す（本編の sound.js と同じ）
    const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const resume = () => { if (ac && ac.state !== "running" && ac.state !== "closed") ac.resume().catch(() => {}); };
    const api = {
      start(stage) {
        if (ac) return;
        lv = stage;
        api.build(0);
      },
      // at：曲のどこ（秒）から
      build(at) {
        try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
        master = ac.createGain();
        master.gain.value = on ? 1 : 0;
        // 声・曲・効果音が重なっても、割れないように
        const lim = ac.createDynamicsCompressor();
        lim.threshold.value = -5;
        lim.knee.value = 3;
        lim.ratio.value = 14;
        lim.attack.value = 0.002;
        lim.release.value = 0.12;
        master.connect(lim).connect(ac.destination);
        bus = ac.createGain();
        bus.gain.value = LEVEL * vol;
        bus.connect(master);
        // 潜るときに、曲がこもる所（ふだんは素通り）
        deep = ac.createBiquadFilter();
        deep.type = "lowpass";
        deep.Q.value = 0.5;
        deep.frequency.value = 20000;
        deep.connect(bus);
        player = BGM.create(ac, deep, D.song, { stage: lv * 3, at });
        files = SFX.player(ac, master);
        files.preload();
        synth = SFX.synth(ac, master);
        text = SFX.text(ac, master);
        text.preload();
      },
      // 別のタブやアプリから戻ってきた：まず動かし直してみる。iPhone は、次にさわったときに作り直す
      back() { if (!ac) return; stale = true; resume(); },
      // さわったとき（音より先に呼ぶ）
      wake() {
        if (!ac) return;
        if (stale) {
          stale = false;
          if (IOS || ac.state === "closed") {
            const old = ac, at = player.at || 0, song = bareUrl, sat = song ? bareAt && ac.currentTime - bareAt : 0;
            VO.stop();
            api.build(at);
            old.close().catch(() => {});
            bare = bareG = null;
            if (song) api.bare(song, sat);
          }
        }
        if (ac.state === "running") return;
        resume();
        // 通話や Siri で止まったときは、画面は裏に回らない。動かし直せなければ、次にさわったときに作り直す
        const a = ac;
        setTimeout(() => { if (a === ac && a.state !== "running") stale = true; }, 500);
      },
      // 潜る：水に入ったように曲がこもって、ゆっくり晴れる
      sink() {
        if (!ac) return;
        const f = deep.frequency, t = ac.currentTime;
        f.cancelScheduledValues(t);
        f.setValueAtTime(9000, t);
        f.exponentialRampToValueAtTime(320, t + 0.6);
        f.setValueAtTime(320, t + 1.3);
        f.exponentialRampToValueAtTime(20000, t + 4.2);
      },
      // from：音の途中（秒）から鳴らす
      play(k, from = 0) {
        window.KOE_LOG?.push([performance.now(), "音", k, from]);
        if (!ac || !on) return;
        files.play(SFX.fileOf(k), 1, from) || synth[k]?.();
        const [a, b] = LAND[k], t = performance.now() - from * 1000;
        busy = [t + a * 1000, t + b * 1000];
      },
      // いまの効果音が落ちる（声なら、鳴り終わりかける）まで、あと何ミリ秒か
      left(voice) { return FAST ? 0 : Math.max(0, busy[voice ? 1 : 0] - performance.now()); },
      fade(sec = 0.35) { busy = [0, 0]; files?.fade(sec); },
      get ringing() { return !!files?.busy; },
      send(who, quiet) { if (ac && on && !FAST) text.send(who, quiet); },
      stage(x) { lv = x; player?.setStage?.(x * 3); }, // 言い分が消えるたびに、曲の楽器が増える
      music(v, sec = 0.9) { vol = v; if (ac) bus.gain.setTargetAtTime(LEVEL * v, ac.currentTime, sec); },
      // 最後：飾りが取れて、同じ節がピアノ一本になる
      async bare(url, at = 0) {
        if (!ac) return;
        bareUrl = url;
        const b = await (api.bareBuf ||= fetch(url).then(r => r.arrayBuffer()).then(a => ac.decodeAudioData(a)).catch(() => (api.bareBuf = null)));
        if (!b) return;
        bare = ac.createBufferSource();
        bare.buffer = b;
        bare.loop = true;
        const bg = ac.createGain();
        bg.gain.value = 0.72;
        bareG = bg;
        bare.connect(bg).connect(master);
        bare.start(0, at % b.duration);
        bareAt = ac.currentTime - at;
      },
      duck(v) { if (ac) bus.gain.setTargetAtTime(LEVEL * vol * v, ac.currentTime, 0.2); bareG?.gain.setTargetAtTime(v < 1 ? 0.34 : 0.72, ac.currentTime, v < 1 ? 0.1 : 0.5); }, // 写しが話すあいだ、曲を少し下げる
      get ac() { return ac; },
      get out() { return master; },
      hush(ms) { if (!ac) return; bus.gain.setTargetAtTime(0.0001, ac.currentTime, 0.05); setTimeout(() => bus.gain.setTargetAtTime(LEVEL * vol, ac.currentTime, 0.5), ms); },
      toggle() { on = !on; localStorage.setItem("uzu-muted", on ? "0" : "1"); if (ac) master.gain.setTargetAtTime(on ? 1 : 0, ac.currentTime, 0.1); return on; },
      get on() { return on; },
    };
    return api;
  })();

  // ---------------- 写しの声（VOICEVOX で前もって作った音。tools/voice/koe.mjs） ----------------
  //   言い分が消えるたびに、棒読み → 人の話し方になり、こもった音も晴れていく
  const VO = (() => {
    const list = new Set(window.KOE_VOICE?.list || []), bufs = new Map();
    let on = localStorage.getItem("uzu-voice") !== "0", now = null, turn = 0, from = 0;
    const hash = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); };
    const key = text => `${hash(text)}_${S.lies}`;
    const load = k => {
      if (!bufs.has(k)) bufs.set(k, fetch(`voice/koe/${k}.mp3`).then(r => r.arrayBuffer()).then(a => SND.ac.decodeAudioData(a)).catch(() => (bufs.delete(k), null)));
      return bufs.get(k);
    };
    const stop = () => { turn++; if (now) { try { now.stop(); } catch {} now = null; SND.duck(1); } };
    return {
      get on() { return on; },
      has(text) { return !!SND.ac && on && SND.on && !FAST && list.has(key(text)); },
      // これから言いそうな台詞を、先に読んでおく
      warm(texts) { if (SND.ac && on && !FAST) for (const t of texts) { const k = key(t); if (list.has(k)) load(k); } },
      async play(text) {
        stop();
        const k = key(text), id = turn;
        if (!SND.ac || !on || !SND.on || FAST || !list.has(k)) return;
        const b = await load(k);
        if (!b || id !== turn) return;
        const ac = SND.ac;
        const src = ac.createBufferSource(), lo = ac.createBiquadFilter(), hi = ac.createBiquadFilter(), g = ac.createGain(), t = S.lies / S.total;
        src.buffer = b;
        lo.type = "lowpass";
        lo.frequency.value = 2300 * Math.pow(5.2, t);
        hi.type = "highpass";
        hi.frequency.value = 380 - 300 * t;
        g.gain.value = 0.68 - 0.08 * t;
        src.connect(lo).connect(hi).connect(g).connect(SND.out);
        // 前の効果音がまだ鳴っていたら、引かせてから話し始める（2026/12/28 録って測ったら、声の頭 0.2 秒に重なっていた）
        const gap = SND.ringing ? 0.17 : 0;
        SND.fade();
        src.start(ac.currentTime + gap);
        window.KOE_LOG?.push([performance.now(), "声", text]);
        now = src;
        from = ac.currentTime + gap;
        SND.duck(0.6);
        src.onended = () => { if (now === src) { now = null; SND.duck(1); } };
      },
      stop,
      // いま鳴っている声の大きさ（0〜1）。写しの口を動かす
      level() {
        if (!now) return 0;
        const d = now.buffer.getChannelData(0), r = now.buffer.sampleRate, i = Math.max(0, Math.floor((SND.ac.currentTime - from) * r));
        let v = 0;
        for (let k = 0; k < 900; k += 3) v += (d[i + k] || 0) ** 2;
        return Math.min(1, Math.sqrt(v / 300) * 6);
      },
      toggle() { on = !on; localStorage.setItem("uzu-voice", on ? "1" : "0"); if (!on) stop(); return on; },
    };
  })();

  // ---------------- 一文を出す ----------------
  const deck = $("deck");
  new ResizeObserver(() => ($("talk").scrollTop = 1e9)).observe($("talk")); // 箱の大きさが変わったら、いちばん下へ
  const mode = m => {
    // 会話は、いまの話題のぶんだけ。話題の中は全部さかのぼれて、次の話題になったら前のは消す（2026/12/28 nitoka「その時の話題だけ遡れればいいんだって」）
    if (m === "wait" && !deck.classList.contains("wait")) $("talk").innerHTML = "";
    for (const c of ["exam", "asking", "choosing", "wait"]) deck.classList.toggle(c, c === m);
    $("frame").classList.toggle("tight", m === "exam" || m === "asking");
    if (m === "exam" || m === "asking" || m === "choosing") about();
  };
  // いま、何の話をしているか：会話の上に、言い分（問い）を出しておく
  function about(tag, text, sub) {
    const el = $("about");
    el.classList.toggle("on", !!tag);
    $("app").classList.toggle("diving", !!tag);
    if (!tag) return;
    el.querySelector("small").textContent = tag;
    el.querySelector("i").textContent = sub || "";
    words(el.querySelector("b"), text);
  }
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
      else if (last != null && (/^[「『（]+$/.test(last) || (/[0-9]$/.test(last) && /^([階時分日月年人名台回枚つ万]|センチ)/.test(w)) || /^[様会]$/.test(w))) out[out.length - 1] += w; // 「5／階」と折れないように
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
  // 札の一文（言い分・問い）
  function put(tag, title, text, ask) {
    $("pAsk").textContent = ask || "";
    $("pTag").textContent = tag;
    $("pTitle").textContent = title || "";
    $("line").setAttribute("aria-label", text);
    words($("line"), text);
  }
  // 会話を一つ足す。前の会話は、薄くなって上へ送られる
  function bubble(v, who, text) {
    const m = document.createElement("div"), w = document.createElement("span"), p = document.createElement("p");
    m.className = "m " + v + (v === "you" && /！/.test(text) ? " loud" : "");
    w.className = "w";
    w.textContent = who;
    if (who) m.append(w);
    m.append(p);
    return [m, p];
  }
  function talk(v, who, text) {
    const [m, p] = bubble(v, who, text), box = $("talk");
    for (const x of box.children) x.classList.add("past");
    box.append(m);
    const step = FAST ? 0 : v === "you" ? 38 : 20;
    let t = 0;
    for (const w of phrases(text)) {
      const s = document.createElement("span");
      for (const ch of w) {
        const b = document.createElement("b");
        b.textContent = ch;
        b.style.animationDelay = t + "ms";
        s.append(b);
        t += /[、。,.？！?!]/.test(ch) ? step * 5 : ch === "…" ? step * 4 : step;
      }
      p.append(s);
    }
    follow(); // 文字の場所は先に空いているので、並び終わるまで動かない
    // 師匠と自分の吹き出しは、送られたときに1回鳴る
    if (v === "shisho" || v === "me") SND.send(v === "shisho" ? "s" : "m", !/[^、。,.\s…！？!?─]/.test(text));
    window.KOE_LOG?.push([performance.now(), "文字", v, text]);
    const end = performance.now() + t + 60;
    typing = () => {
      if (performance.now() >= end) return false;
      p.querySelectorAll("b").forEach(b => { b.style.animation = "none"; b.style.opacity = 1; });
      return true;
    };
  }
  function parse(raw) {
    const k = raw[0], [v, w] = VOICE[k], body = raw.slice(2).replace(/\{handle\}/g, handle());
    return { v, who: typeof w === "function" ? w() : w, text: v === "shisho" ? shishou(body) : body };
  }
  // ms 待つ。さわったら、すぐ先へ（はじめの deaf ミリ秒は、前の台詞を送ったさわりとして数えない）
  function hold(ms, deaf = 500) {
    if (FAST) return wait(30);
    return new Promise(ok => {
      const t0 = performance.now(), end = () => { clearTimeout(id); tapped = null; ok(); };
      const id = setTimeout(end, ms);
      typing = null;
      tapped = () => { if (performance.now() - t0 > deaf) end(); };
    });
  }
  // 写しを取り出す：音が駆けあがるあいだに、足もとから描かれて、「とーん」で立つ。話し始めるのは、そのあと
  //   title があれば、言い分の題も、いっしょに落ちる
  //   線も写しも、音と同じに加速する（2026/12/27 nitoka「等速はださい。音が加速度的な感じだから、加速度的に頼むわ」）
  const rush = t => (Math.exp(9 * t) - 1) / (Math.exp(9) - 1); // 半分の時間でも1%、9割の時間で4割。最後の一瞬で走りきる（2026/12/28 nitoka「もっともっと加速度的でいい」）
  async function wake(title) {
    S.awake = true;
    S.opened = S.act;
    const el = $("open");
    deck.classList.add("hide");
    el.querySelector("b").textContent = title || "";
    if (title) el.classList.add("on");
    SND.play("extract");
    SLICE.dim(1, FAST ? 1 : 500);
    SLICE.show(FAST ? 1 : 2000, rush);
    const line = el.querySelector("i"), run = Array.from({ length: 121 }, (_, i) => rush(i / 120));
    const a = line.animate(run.map(v => ({ width: `${v * 100}%`, height: `${2 + 8 * v}px` })), { duration: FAST ? 1 : 2000, fill: "both" });
    await hold(2000);
    a.cancel();
    SLICE.jolt();
    el.classList.add("land");
    await hold(title ? 1000 : 750, 350);
    el.classList.remove("on", "land");
    deck.classList.remove("hide");
  }
  // 話の続きの言い分：音は鳴らさず、題だけ静かに出す
  async function titled(title) {
    const el = $("open");
    deck.classList.add("hide");
    el.querySelector("b").textContent = title;
    el.classList.add("on", "calm");
    await hold(1500);
    el.classList.remove("on", "calm");
    deck.classList.remove("hide");
  }
  async function say(raw) {
    const { v, who, text } = parse(raw), voiced = v === "you" && VO.has(raw.slice(2));
    S.log.push([v, who, text]);
    mode("wait");
    if (v !== "you") VO.stop();
    else if (!S.awake) { VO.warm([raw.slice(2)]); await wake(); }
    // 前の効果音が落ちてから（声なら、鳴り終わりかけてから）話し始める。急ぐ人は、さわれば待たない
    const left = SND.left(voiced);
    if (left > 60) await hold(left, 250);
    talk(v, who, text);
    if (v === "you") VO.play(raw.slice(2));
    if (v === "you" && /！/.test(text)) SLICE.jolt();
    await new Promise(ok => (tapped = ok));
    tapped = null;
  }
  // ---------------- 会話をさかのぼる ----------------
  //   どこでホイールを回しても・3D の上を指でなぞっても、なめらかに動く（2026/12/28 nitoka「スムーズに戻れない、戻れる時と戻れないときがある」）
  let gliding = 0, glideTo = 0;
  const edge = () => $("talk").scrollHeight - $("talk").clientHeight, back = () => edge() - $("talk").scrollTop;
  const halt = () => { cancelAnimationFrame(gliding); gliding = 0; };
  const jump = () => { halt(); $("talk").scrollTop = edge(); };
  // 新しい台詞を、いちばん下に出す。スマホで指の動きと重なって下まで行かないことがあるので、少しのあいだ確かめ続ける
  //   （2026/12/28 nitoka の画面で、次の吹き出しが下に隠れていた）。自分でさかのぼり始めたら、やめる
  let chase = 0;
  function follow() {
    const id = ++chase, end = performance.now() + 700;
    jump();
    const f = () => {
      if (id !== chase || gliding) return;
      if (back() > 1) $("talk").scrollTop = edge();
      if (performance.now() < end) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }
  for (const e of ["wheel", "touchmove"]) addEventListener(e, () => chase++, { passive: true });
  function glide(to, ms = 220) {
    halt();
    const box = $("talk"), from = box.scrollTop, t0 = performance.now();
    glideTo = Math.max(0, Math.min(edge(), to));
    const f = now => {
      const t = Math.min(1, Math.max(0, now - t0) / ms);
      box.scrollTop = from + (glideTo - from) * (1 - (1 - t) ** 3);
      gliding = t < 1 ? requestAnimationFrame(f) : 0;
    };
    gliding = requestAnimationFrame(f);
  }
  const nudge = d => glide((gliding ? glideTo : $("talk").scrollTop) + d);
  const canBack = () => S && deck.classList.contains("wait") && !F && !$("logs").classList.contains("on");
  // さわったら：出ている途中なら全部出す。出終わっていたら次へ
  function tap() {
    // さかのぼっていたら、まず今の台詞へ戻る。戻る途中でもう一度さわったら、すぐ戻りきる
    if (back() > 24) return gliding && glideTo >= edge() ? jump() : glide(edge(), 280);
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
  const resOf = n => (n / S.total) * 8; // 写しの段（slice.src.js の LOOK。0〜8）
  function stackLie(text, still) {
    const p = document.createElement("p"), s = document.createElement("span");
    for (const w of phrases(text)) { const u = document.createElement("u"); u.textContent = w; s.append(u); }
    p.append(s);
    p.dataset.t = text;
    if (still) p.style.animation = "none";
    $("lies").append(p);
    const all = [...$("lies").children];
    all.forEach((x, i) => x.classList.toggle("old", i < all.length - 3));
  }
  const anim = (el, kf, ms, easing = "ease", delay = 0) => el.animate(kf, { duration: FAST ? 1 : ms, delay: FAST ? 0 : delay, easing, fill: "both" }).finished;
  async function strike(text) {
    const lay = $("lay"), [a, b] = lay.querySelectorAll(".li"), bar = lay.querySelector(".bar"), slash = lay.querySelector(".slash");
    const deg = -Math.atan2(28, Math.min(innerWidth - 36, 900)) * 57.3;
    deck.classList.add("hide");
    $("plate").classList.add("hide");
    VO.stop();
    words(a, text);
    words(b, text);
    lay.classList.add("on");
    SND.fade(0.3);
    SND.hush(2500);
    SND.play("break"); // 1.0秒で、いちばん大きく鳴る（逆回しで吸いこんで、落ちる）
    // 「人に近づいた」は 2.6秒かけて満ちる。描き直しの線が顔に届くとき（切れてから 1.8秒）に、いちばん大きくなるように
    setTimeout(() => SND.play("human"), FAST ? 1 : 200);
    SLICE.freeze(FAST ? 1 : 1500);
    SLICE.dim(0.5, FAST ? 1 : 800);
    for (const x of [a, b]) anim(x, [{ opacity: 0, transform: "scale(1.12)" }, { opacity: 1, transform: "none" }], 700, "cubic-bezier(.2,.7,.1,1)");
    bar.style.rotate = slash.style.rotate = deg + "deg";
    await anim(bar, [{ scale: "0 1" }, { scale: "1 1" }], 1000, "cubic-bezier(.8,0,.9,.4)");
    // 線に沿って、斜めに切れて、ずれて落ちる
    const r = resOf(++S.lies);
    SLICE.dim(1, FAST ? 1 : 200);
    const done = SLICE.cut(r, S.lies === S.total ? 1.25 : 1);
    SLICE.mood(S.lies === S.total ? "final" : S.cry ? "cry" : "hurt");
    SND.stage(S.lies / S.total);
    anim(slash, [{ scale: "1 .02", opacity: 1 }, { scale: "1 1", opacity: 0.9, offset: 0.25 }, { scale: "1 0", opacity: 0.9 }], 420, "cubic-bezier(.2,.8,.2,1)");
    anim(a, [{ transform: "none", opacity: 1 }, { transform: "translate(-26px,-12px)", opacity: 1, offset: 0.35 }, { transform: "translate(-70px,-46px)", opacity: 0 }], 900, "cubic-bezier(.1,.8,.3,1)");
    anim(b, [{ transform: "none", opacity: 1 }, { transform: "translate(26px,14px)", opacity: 1, offset: 0.35 }, { transform: "translate(70px,90px) rotate(4deg)", opacity: 0 }], 900, "cubic-bezier(.1,.8,.3,1)");
    anim(bar, [{ opacity: 1 }, { opacity: 0 }], 500, "ease", 260);
    await wait(900);
    stackLie(text);
    plate(true);
    $("plate").classList.remove("hide");
    if (!FAST) await done; else await wait(30);
    lay.classList.remove("on");
    for (const x of [a, b, bar, slash]) x.getAnimations().forEach(y => y.cancel());
    deck.classList.remove("hide");
  }
  // 名札：言い分が一つ消えるごとに、目盛りが一つ点く
  function plate(fresh) {
    $("plSeg").innerHTML = "";
    // 点いた分だけ見せる。あといくつあるかは、見せない（2026/12/27 nitoka「後何個謎があるか分かるのは好きくない」「光の部分だけ表示して」）
    for (let i = 0; i < S.lies; i++) {
      const x = document.createElement("i");
      x.className = "on" + (fresh && i === S.lies - 1 ? " new" : "");
      $("plSeg").append(x);
    }
  }
  // 記録を、言い分にぶつける：斜めの帯で切りこむ（2026/12/22 nitoka「あの突きつけるのカットインとかよかった」）
  //   当たると、帯が白く光って、写しの動きが止まる
  async function overlay(act, liText, good) {
    const el = $("cut"), band = el.querySelector(".band"), to = el.querySelector(".to");
    deck.classList.add("hide");
    band.querySelector("small").textContent = handle();
    words(band.querySelector("b"), act.text);
    words(to, liText || "");
    el.classList.add("on");
    SND.play("show");
    SLICE.freeze(FAST ? 1 : 900);
    SLICE.zoom(true, 0.8);
    anim(el.querySelector(".bk"), [{ opacity: 0 }, { opacity: 1 }], 160);
    if (liText) anim(to, [{ opacity: 0, transform: "translateX(40px)" }, { opacity: 1, transform: "none" }], 420, "cubic-bezier(.1,.8,.1,1)", 220);
    await anim(band, [{ translate: "-110% 0" }, { translate: "0 0" }], 300, "cubic-bezier(.1,.9,.2,1)");
    await wait(850);
    if (good) {
      SND.play("blind", 0.9); // 静かな出だしを飛ばして、1.3秒で満ちる
      await wait(500);
      band.classList.add("hit");
      SLICE.jolt();
      await wait(1100);
    }
    await anim(band, good ? [{ scale: "1 1" }, { scale: "1 .01" }] : [{ translate: "0 0" }, { translate: "110% 0" }], 260, "cubic-bezier(.7,0,.9,.3)");
    el.classList.remove("on");
    band.classList.remove("hit");
    for (const x of [band, to, el.querySelector(".bk")]) x.getAnimations().forEach(y => y.cancel());
    SLICE.zoom(false);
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

  // ---------------- 回線（外すと1本ずつ細くなる） ----------------
  const LINK = 5;
  function link(n, hit) {
    S.link = n;
    const box = $("link");
    box.classList.toggle("low", n <= 2);
    box.classList.toggle("hit", !!hit);
    box.querySelectorAll("i").forEach((x, i) => { x.classList.toggle("off", i >= n); x.classList.toggle("gone", !!hit && i === n); });
  }
  async function miss(list) {
    mode("wait"); // 待つあいだは、手のボタンを押せないように
    SND.play("miss");
    SLICE.stare();
    link(S.link - 1, true);
    await wait(700); // 「外れ」の音と、見返す動きを見せてから、口を開く
    if (S.link <= 0) {
      SND.music(0, 0.1);
      await wait(900);
      $("caught").classList.add("on");
      await new Promise(ok => ($("cGo").onclick = ok));
      $("caught").classList.remove("on");
      SND.music(1);
      // つなぎ直す：音が駆けあがるあいだに、回線が1本ずつ戻る
      const w = wake();
      for (let i = 1; i <= LINK; i++) { await wait([800, 510, 330, 215, 145][i - 1]); link(i); } // 間も、音に合わせて詰まっていく
      await w;
      return run(D.relink);
    }
    if (!S.warned) { S.warned = true; return run(D.firstMiss); }
    const pool = list || D.miss;
    await run(pool[S.missN++ % pool.length]);
  }

  // ---------------- 言い分を調べる・示す・選ぶ ----------------
  // 記録の一か所（pick）が、答え（ans）に合うか
  function hit(ans, pick, line) {
    return ans.some(a => a.f === pick.f && (!a.s || a.s.includes(pick.s)) && (a.l == null || line == null || a.l.includes(line)) && (!a.turn || Math.abs(((pick.rot % 360) + 360) % 360 - 180) < 50));
  }
  const nearOf = (near, pick, line) => near && (near[`${line}|${pick.f}|${pick.s}`] || near[`${pick.f}|${pick.s}`] || near[pick.f]);
  // 師匠に相談：場所（言い分・問い）ごとに、別の話をする。同じ場所の1・2回目はつぶやき、3回目から本当のヒント
  async function hint(place, text) {
    const list = place.hint || [], n = (S.hints.get(place) || 0);
    S.hints.set(place, n + 1);
    if (text) about("師匠に相談", text);
    await run([].concat(list[Math.min(n, list.length - 1)] || "師:……考えてる。"));
  }
  async function test(t) {
    VO.warm(t.lines.map(l => l.t));
    if (S.opened !== S.act) await wake(t.title);
    else await titled(t.title);
    for (const l of t.lines) await say("安:" + l.t);
    await run(t.after);
    VO.warm(t.lines.flatMap(l => l.dive).filter(x => x.startsWith?.("安:")).map(x => x.slice(2)));
    let i = 0;
    const seen = new Set();
    for (;;) {
      const act = await new Promise(ok => {
        const draw = () => {
          mode("exam");
          seen.add(i);
          const rail = $("rail");
          rail.innerHTML = "";
          t.lines.forEach((l, k) => {
            const b = document.createElement("button");
            b.type = "button";
            b.setAttribute("aria-label", `${k + 1}つ目の言い分`);
            b.className = (seen.has(k) ? "seen " : "") + (k === i ? "on" : "");
            const tx = document.createElement("span"); // パソコンでは、言い分を全部並べて見せる
            tx.textContent = l.t;
            b.append(tx);
            b.onclick = () => go(k);
            rail.append(b);
          });
          put("言い分", t.title, t.lines[i].t);
          $("pN").textContent = `${i + 1} / ${t.lines.length}`;
        };
        const go = k => { i = (k + t.lines.length) % t.lines.length; draw(); };
        S.go = d => go(i + d);
        $("hDive").onclick = () => ok("dive");
        $("hShow").onclick = async () => { const p = await openFiles(t.lines[i].t); if (p) ok(p); };
        $("hHint").onclick = () => ok("hint");
        draw();
      });
      S.go = null;
      const line = t.lines[i];
      if (act === "hint") { await hint(line, line.t); continue; }
      if (act === "dive") {
        about("潜っている言い分", line.t);
        SND.play("press");
        SND.sink();
        SLICE.zoom(true);
        if (!S.cry) SLICE.mood("guard");
        await run(line.dive);
        SLICE.zoom(false);
        continue;
      }
      const good = hit(t.ans, act, i);
      await overlay(act, line.t, good);
      if (good) { mode("wait"); return run(t.then); }
      about("疑った言い分", line.t, act.text);
      const n = nearOf(t.near, act, i);
      n ? await run(n) : await miss(t.miss);
    }
  }
  async function point(t) {
    for (;;) {
      const act = await new Promise(ok => {
        mode("asking");
        put(t.tag, "", t.q, t.ask);
        $("hShow").onclick = async () => { const p = await openFiles(t.q); if (p) ok(p); };
        $("hHint").onclick = () => ok("hint");
      });
      if (act === "hint") { await hint(t, t.q); continue; }
      const good = hit(t.ans, act);
      await overlay(act, t.q, good);
      if (good) { mode("wait"); return run(t.then); }
      const n = nearOf(t.near, act);
      n ? await run(n) : await miss(t.miss);
    }
  }
  async function choose(t) {
    const used = new Set();
    for (;;) {
      const o = await new Promise(ok => {
        mode("choosing");
        put(t.tag, "", t.q, t.ask);
        if (t.paper) paper(t.paper);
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
      if (o === "hint") { await hint(t, t.q); continue; }
      used.add(o);
      if (o.flag) S.flags.add(o.flag);
      if (t.paper) await write(o.write, !!o.ok, o.t);
      if (o.pin) pin(o.pin);
      if (o.say) await run(o.say);
      if (t.paper && o.ok) setTimeout(() => $("paper").classList.remove("on"), 1200);
      if (o.ok) return run(t.then);
      if (o.cost) await miss([[]]);
    }
  }

  // 電話の再現：言ったとおりに、守衛のメモが一字ずつ書かれる。本物の一行と同じになるか
  function paper(real) {
    $("paper").querySelector(".real b").textContent = real;
    $("paper").classList.add("on");
  }
  async function write(text, ok, said) {
    const el = $("paper"), b = el.querySelector(".mine b");
    mode("wait");
    S.log.push(["me", handle(), said]);
    talk("me", handle(), said);
    el.classList.remove("ok", "ng");
    b.textContent = "";
    await wait(500);
    for (const ch of text) { b.textContent += ch; await wait(ch === "　" ? 200 : 75); }
    await wait(350);
    el.classList.add(ok ? "ok" : "ng");
    SND.play(ok ? "show" : "press");
    await wait(650);
  }
  // 当てた読みを、「保留」で残しておく
  function pin(text) {
    $("pin").querySelector("b").textContent = text;
    $("pin").className = "on";
    SND.play("add");
  }
  async function pinHit() {
    deck.classList.add("hide");
    SND.play("human", 1.3); // 1.3秒で満ちる。そこで「当たり」に変わる
    await wait(1200);
    $("pin").classList.add("hit");
    SLICE.jolt();
    await wait(1100);
    deck.classList.remove("hide");
    setTimeout(() => ($("pin").className = ""), FAST ? 60 : 4000); // 役目が終わったら、しまう
  }

  // ---------------- 記録 ----------------
  let F = null; // { f, rot, pick, ok, view }
  function openFiles(q, only) {
    return new Promise(ok => {
      F = { f: only || (S.files.includes(S.lastFile) ? S.lastFile : S.files[0]), rot: 0, pick: null, ok, view: !!only };
      words($("fQ"), only ? "" : q);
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
  const paperOf = (id, sub) => { const d = D.files[id]; return `<div class="doc ${d.cls || ""}">${typeof d.html === "function" ? d.html(sub) : d.html}</div>`; };
  // パソコンの画面の左上：手もとの記録を、小さく並べておく（2026/12/27 nitoka「パソコンだと、画面寂しいかも？」）
  function tray() {
    const box = $("tray").querySelector("div");
    box.innerHTML = "";
    for (const id of S.files) {
      const b = document.createElement("button"), m = document.createElement("span"), n = document.createElement("small");
      b.type = "button";
      m.innerHTML = paperOf(id, D.files[id].find || 0);
      n.textContent = D.files[id].name;
      b.append(m, n);
      // 暴けるときは、その記録を開いて選べる。話の途中なら、見るだけ
      b.onclick = () => {
        if (F || deck.classList.contains("hide")) return;
        if (deck.classList.contains("exam") || deck.classList.contains("asking")) { S.lastFile = id; $("hShow").click(); } else openFiles("", id);
      };
      box.append(b);
    }
  }
  function drawFile() {
    const d = D.files[F.f], turn = $("turn");
    for (const b of $("fTabs").children) b.classList.toggle("on", b.dataset.id === F.f);
    turn.innerHTML = paperOf(F.f, d.find ? found() : S.sub[F.f] || 0);
    $("fFind").classList.toggle("on", !!d.find);
    if (d.find && document.activeElement !== $("fName")) $("fName").value = found().name;
    if (d.find) $("fHour").value = found().hour;
    $("fSrc").textContent = d.src + (F.view || d.find ? "" : "\n紙は指で回せる。");
    layFile();
    drawGo();
  }
  // 検索できる記録（社員証）：名前と時刻でしぼる
  const found = () => (S.sub[F.f] ||= { ...D.files[F.f].find });
  function findEvents() {
    const h = $("fHour");
    h.innerHTML = `<option value="">時刻　すべて</option>` + [...Array(25)].map((_, i) => { const t = (i + 8) % 24, d = i < 16 ? 11 : 12; return `<option value="${d}-${String(t).padStart(2, "0")}">9/${d}　${t}時台</option>`; }).join("");
    const go = () => { if (!F) return; Object.assign(found(), { name: $("fName").value.trim(), hour: h.value }); F.pick = null; F.rot = 0; drawFile(); };
    $("fName").oninput = go;
    $("fName").onkeydown = e => { if (e.key === "Enter" && !e.isComposing) e.target.blur(); };
    h.onchange = go;
    $("fClr").onclick = () => { $("fName").value = ""; go(); };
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
    g.innerHTML = F.pick ? `<span></span>で、暴く` : "証拠になるところにふれる";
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
      if (s.file && !S.files.includes(s.file)) { S.files.push(s.file); S.lastFile = s.file; SND.play("add"); tray(); }
      if (s.pause) { deck.classList.add("hide"); await wait(s.pause); deck.classList.remove("hide"); }
      if (s.flag) S.flags.add(s.flag);
      if (s.if) { if (S.flags.has(s.if)) await run(s.then); }
      if (s.test) await test(s.test);
      if (s.point) await point(s.point);
      if (s.choose) await choose(s.choose);
      if (s.truth) await truth(s.truth);
      if (s.pinHit) await pinHit();
      if (s.bare) SND.bare(s.bare);
      if (s.leave) { deck.classList.add("hide"); $("plate").classList.add("hide"); $("frame").classList.add("hide"); $("tray").classList.add("hide"); await Promise.race([SLICE.hide(2800), wait(3000)]); deck.classList.remove("hide"); }
      if (s.doc) { if (!s.file) SND.play("add"); await openFiles("", s.doc); }
    }
  }
  // 幕の変わり目：幕の名前を出す（2026/12/27 nitoka が斜めの帯に「オレンジのが斜めにかかったんだけど。あれなに？？」→ 帯をやめて、章の題だと分かる形に）
  async function card({ no, title }, mid) {
    deck.classList.add("hide");
    VO.stop();
    mode("wait");
    $("talk").innerHTML = "";
    $("card").querySelector("small").textContent = `第${no}幕`;
    $("card").querySelector("b").textContent = title;
    $("card").classList.add("on");
    SND.play("press");
    await wait(900);
    mid?.();
    await wait(1300);
    $("card").classList.remove("on");
    await wait(450);
    deck.classList.remove("hide");
  }
  async function play(from) {
    S = { log: [], files: [...D.have], lies: 0, truth: new Set(), flags: new Set(), hints: new Map(), sub: {}, link: LINK, missN: 0, warned: from > 0, lastFile: D.have[0], cry: false, total: 0 };
    S.total = total();
    $("lies").innerHTML = "";
    $("pin").className = $("paper").className = "";
    // 途中の幕から：それまでに消した言い分と、手に入れた記録をそろえる
    walk(D.acts.slice(0, from).flatMap(a => a.steps), s => {
      if (s.lie) { S.lies++; stackLie(s.lie, true); }
      if (s.file && !S.files.includes(s.file)) S.files.push(s.file);
    });
    const setup = () => { SLICE.show(1); SLICE.top(0.2); SLICE.res(resOf(S.lies)); SLICE.mood("calm"); };
    SND.start(S.lies / S.total);
    SND.stage(S.lies / S.total);
    SND.music(1);
    link(LINK);
    plate();
    tray();
    $("boot").style.opacity = 0;
    $("boot").style.pointerEvents = "none";
    await wait(700);
    $("boot").style.display = "none";
    for (let a = from; a < D.acts.length; a++) {
      link(LINK);
      S.act = a;
      await card(D.acts[a], a === from ? setup : null);
      if (a === from) {
        for (const x of ["top", "plate", "frame", "tray"]) $(x).classList.remove("hide");
        // はじめは暗い影だけ。写しが話し始めるときに、音といっしょに描かれる（wake）
        // （四幕は、問いから始まって写しがなかなか話さないので、はじめから明るく）
        S.awake = a === 3;
        SLICE.dim(S.awake ? 1 : 0.3, 1);
        SLICE.show(FAST ? 1 : 1200);
        await wait(700);
      }
      await run(D.acts[a].steps);
    }
    for (const x of ["top", "plate", "frame", "pin", "tray"]) $(x).classList.add("hide");
    deck.classList.add("hide");
    VO.stop();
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
    if (w >= 900) SLICE.view(0.215, -0.02, 3.9);
    else SLICE.view(w < 600 ? 0.15 : 0, h < 720 ? 0.145 : 0.13, h < 720 ? 5.1 : 4.8);
  }
  function boot(data) {
    D = data;
    $("tCode").textContent = D.code;
    $("plRole").textContent = D.role;
    $("plName").textContent = D.name;
    $("bCr").textContent = `音が出ます。写しの声：${window.KOE_VOICE?.credit || "なし"}　${BGM.creditOf(D.song)}`;
    place();
    addEventListener("resize", () => { place(); F && layFile(); });
    SLICE.res(1);
    SLICE.voice = VO.level;
    const ready = SLICE.init($("stage")).then(() => S || SLICE.show(3200)).catch(e => console.error("3D", e));
    document.fonts?.load?.('17px "Yomogi"');
    document.fonts?.load?.('600 17px "Klee One"');
    const start = async a => { SND.start(0); await ready; play(a); };
    // 別のタブやアプリから戻ってきたら、止まった音を動かし直す（2026/12/28 nitoka「スマホで入り直したら音消えちゃうんだけどなんで？」）
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") SND.back(); });
    addEventListener("pageshow", () => SND.back());
    for (const e of ["pointerdown", "touchend", "click", "keydown"]) document.addEventListener(e, () => SND.wake(), { capture: true });
    let started = false;
    const once = a => { if (!started) { started = true; $("bGo").textContent = "接続中"; start(a); } };
    $("bGo").onclick = () => once(0);
    document.querySelectorAll("#boot .acts button").forEach(b => (b.onclick = () => once(+b.dataset.a)));
    $("eGo").onclick = () => location.reload();
    $("talk").addEventListener("click", tap);
    addEventListener("wheel", e => {
      if (!canBack() || e.ctrlKey) return;
      if ($("talk").contains(e.target)) return halt(); // 会話の上では、ブラウザの動きにまかせる
      nudge(e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? $("talk").clientHeight : 1));
    }, { passive: true });
    $("talk").addEventListener("touchstart", halt, { passive: true });
    $("bPrev").onclick = () => S?.go?.(-1);
    $("bNext").onclick = () => S?.go?.(1);
    deskEvents();
    findEvents();
    // 写し：さわると次へ、横に動かすと回る
    let p = null;
    const st = $("stage");
    // 指で縦に動かしたら、会話をさかのぼる
    st.addEventListener("pointerdown", e => { halt(); p = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, v: 0, way: "" }; st.setPointerCapture(e.pointerId); });
    st.addEventListener("pointermove", e => {
      if (!p) return;
      const dx = Math.abs(e.clientX - p.x0), dy = Math.abs(e.clientY - p.y0);
      if (!p.way && Math.max(dx, dy) > 8) p.way = dy > dx && e.pointerType !== "mouse" && canBack() ? "talk" : "spin";
      if (p.way === "spin") SLICE.spin(e.clientX - p.x);
      if (p.way === "talk") { $("talk").scrollTop -= e.clientY - p.y; p.v = p.v * 0.6 + 0.4 * (e.clientY - p.y) / Math.max(1, e.timeStamp - p.t); }
      p.x = e.clientX; p.y = e.clientY; p.t = e.timeStamp;
    });
    const up = e => { if (!p) return; SLICE.spin(0, true); if (!p.way && e.type === "pointerup") tap(); if (p.way === "talk" && Math.abs(p.v) > 0.1) glide($("talk").scrollTop - p.v * 260, 600); p = null; };
    st.addEventListener("pointerup", up);
    st.addEventListener("pointercancel", up);
    // 一文を横にはらうと、前・次の言い分
    let sx = null;
    $("panel").addEventListener("touchstart", e => (sx = e.touches[0].clientX), { passive: true });
    $("panel").addEventListener("touchend", e => { if (sx == null || !S?.go) return; const d = e.changedTouches[0].clientX - sx; if (Math.abs(d) > 40) S.go(d < 0 ? 1 : -1); sx = null; });
    addEventListener("keydown", e => {
      if (e.target.closest?.("button") && (e.key === "Enter" || e.key === " ")) return;
      if (e.key === "Enter" || e.key === " ") tap();
      if (canBack() && (e.key === "ArrowUp" || e.key === "ArrowDown")) nudge(e.key === "ArrowUp" ? -140 : 140);
      if (e.key === "ArrowRight") S?.go?.(1);
      if (e.key === "ArrowLeft") S?.go?.(-1);
      if (e.key === "Escape") { closeFiles(null); $("logs").classList.remove("on"); }
    });
    const snd = () => { $("bSnd").classList.toggle("off", !SND.on); $("bVo").classList.toggle("off", !VO.on); };
    snd();
    $("bSnd").onclick = () => { SND.toggle(); snd(); };
    $("bVo").onclick = () => { VO.toggle(); snd(); };
    $("bLog").onclick = () => {
      $("lB").innerHTML = "";
      for (const [v, w, t] of S.log) {
        const [m, p] = bubble(v, w, t);
        p.textContent = t;
        $("lB").append(m);
      }
      $("logs").classList.add("on");
      $("lB").scrollTop = 1e9;
    };
    $("lX").onclick = () => $("logs").classList.remove("on");
  }
  return { boot, get state() { return S; }, get data() { return D; } };
})();
