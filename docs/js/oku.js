// =========================================================
//  oku：はじまりの画面。「奥」のファイルを並べたら、終わらない
//    2026/12/31 nitoka「ここ、12億件をもっと目立たせたい。」「早くなくてもいい。ゆっくり、異常さがあってもいいかなって。終わらないとか。」「任せるけど、1から作り替えてみる？ここだけ。」
//    流れ（台本は koe-mochizuki.js の { oku }）：
//      start … $ ls と打つ。名前が一つずつ並ぶ。ふつうに終わりそうに見えて、終わらない
//      more  … だんだん速くなって、画面が引いていく（字が小さくなって、もっと入る）
//      stop  … ^C。ぴたっと止まる
//      again … 一つ、また一つ、と勝手にまた並び始めて、前より速くなる
//      count … 画面が全部、名前で埋まる → 名前の集まりが、そのまま件数の字になる（字の中は、まだ流れている）
//      open  … 一つ開こうとして、開けない
//      off   … 消える
//    字は全部、canvas に描く。名前の行は、前もって焼いた帯を貼るだけなので軽い。使わないときは止めて、メモリも手放す
//    音は koe.js の SND.oku（tools/beat/oku_sfx.py）
// =========================================================
window.Oku = c => {
  const x = c.getContext("2d");
  const FONT = '"Zero", "M PLUS 1 Code", "Hiragino Sans", sans-serif', CMD = "ls ./持ち帰ったもの/奥", KAZU = ["1億2041万", "994件"], OPEN = "open S-0101.mind", NG = "このファイルを開くアプリは、ありません。";
  const clamp = v => Math.max(0, Math.min(1, v)), soft = v => { const t = clamp(v); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a + (b - a) * t;
  const h1 = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const NAMES = 8, STRIPS = 24, EXACT = 34; // 帯1本の名前の数・帯の種類・ここまでの行は、番号を順に書く
  let W = 0, H = 0, R = 1, wide = false, px = 15, row = 28, col = 120, V = null; // V … 名前が流れる所
  let on = false, raf = 0, last = 0, t0 = 0, now = 0, cb = null;
  let strip = null, mini = null, tex = null, dig = null, M = null; // 帯・小さい帯・画面いっぱいの名前・件数の字
  // 流れ：head … 何行出たか　rate … 1秒に何行　zoom … 画面の引き具合（1 が、ふつうの大きさ）
  let head = 0, rate = 0, want = 0, slow = 3, zoom = 1, zwant = 1, sc = 0, ticked = 0, halt = 0, kc = 0, tk = 0, to = 0;

  const label = k => (k < 90 ? `S-${String(101 + k).padStart(4, "0")}.mind` : "");
  const any = i => (h1(i) < 0.12 ? `S-${String(200 + Math.floor(h1(i + 9.5) * 9000)).padStart(4, "0")}.mind` : `C-${Math.floor(10 ** (4.2 + h1(i + 4.1) * 3.88))}.mind`);
  // その行に、名前がいくつ並ぶか。はじめは一つ。だんだん右へ、あふれていく
  const many = k => (k < 13 ? 1 : Math.max(1, Math.round(1 + ((k - 12) / 9) ** 1.55 * (0.82 + 0.36 * h1(k + 0.3)))));

  function bake() {
    const make = () => { const s = document.createElement("canvas"); s.width = Math.ceil(NAMES * col * R); s.height = Math.ceil(STRIPS * row * R); return s; };
    strip = make();
    const g = strip.getContext("2d");
    g.setTransform(R, 0, 0, R, 0, 0);
    g.font = `500 ${px}px ${FONT}`;
    g.textBaseline = "middle";
    g.fillStyle = "#f6eee6";
    for (let i = 0; i < STRIPS; i++) for (let j = 0; j < NAMES; j++) g.fillText(any(i * NAMES + j + 1), j * col, (i + 0.5) * row);
    mini = document.createElement("canvas");
    const half = document.createElement("canvas");
    half.width = strip.width >> 1; half.height = strip.height >> 1;
    let q = half.getContext("2d"); q.imageSmoothingQuality = "high"; q.drawImage(strip, 0, 0, half.width, half.height);
    mini.width = strip.width >> 2; mini.height = strip.height >> 2;
    q = mini.getContext("2d"); q.imageSmoothingQuality = "high"; q.drawImage(half, 0, 0, mini.width, mini.height);
    half.width = 0;
  }
  function lay() {
    W = c.clientWidth || innerWidth; H = c.clientHeight || innerHeight; R = Math.min(devicePixelRatio || 1, 2); wide = innerWidth >= 900;
    c.width = Math.round(W * R); c.height = Math.round(H * R);
    px = wide ? 18 : 15; row = px * 1.85; col = px * 8.3;
    const cs = getComputedStyle(document.documentElement), st = parseFloat(cs.getPropertyValue("--st")) || 0;
    V = wide ? { x: Math.max(W * 0.47, 470, (document.getElementById("deck")?.getBoundingClientRect().right || 0) + 40), top: 84 + row, base: H * 0.82, r: W - 48 } : { x: 18, top: 62 + row + st, base: H * 0.545, r: W - 18 };
    bake();
    if (tex) { tex = dig = M = null; big(); }
  }
  // 件数の字：大きさを幅に合わせて、型を作る
  function big() {
    const mk = () => { const s = document.createElement("canvas"); s.width = c.width; s.height = c.height; return s; };
    tex = mk(); dig = mk();
    x.font = `800 100px ${FONT}`;
    const w = x.measureText(KAZU[0]).width / 100, fs = Math.min((V.r - V.x) / w, H * 0.2), lh = fs * 1.13;
    const mid = wide ? H * 0.40 : lerp(V.top, V.base, 0.40);
    M = { fs, x: V.x - fs * 0.02, y: [mid - lh * 0.5, mid + lh * 0.5], top: mid - lh, bottom: mid + lh };
  }

  // 名前の流れを、g に描く
  function flow(g, al) {
    const P = row * zoom, colW = col * zoom, full = to, base = lerp(V.base, H + P * 2, soft(full)), left = wide ? lerp(V.x, -6, soft(full)) : lerp(V.x, -6, soft((1 - zoom) * 2.2));
    const top = lerp(V.top, -P, soft(full)), cap = Math.max(1, Math.floor((base - top) / P)), shown = Math.floor(head);
    // 行の置き場所：はじめは上から順に。いっぱいになったら、下に足されて、上へ流れる
    const goal = Math.max(0, (rate > 10 ? head : shown) - cap + 1);
    sc = Math.abs(goal - sc) > 40 ? goal : sc;
    const src = zoom < 0.42 ? mini : strip, q = src === mini ? 0.25 : 1, sh = row * R * q, sw = col * R * q;
    const max = Math.ceil((W + 40 - left) / colW) + 1;
    g.font = `500 ${px * zoom}px ${FONT}`; g.textBaseline = "middle"; g.fillStyle = "#f6eee6"; g.imageSmoothingQuality = "high";
    for (let k = shown - 1; k >= 0; k--) {
      const y = V.top + (k - sc) * P - (full > 0 ? soft(full) * (V.top + P) : 0);
      if (y < top - P) break;
      if (y > base + P) continue;
      const age = head - k, near = Math.max(clamp((y - top) / (base - top)), 1 - clamp(sc / 4)), a = al * (0.36 + 0.6 * near) * clamp(age * 3);
      g.globalAlpha = lerp(a, al * 0.86, soft(full));
      const n = Math.min(max, Math.round(lerp(many(k), max, soft(full))));
      if (k < EXACT) { for (let j = 0, id = k < 13 ? k : 13 + (k - 13) * 7; j < n; j++) g.fillText(j ? label(((id + j * 11) % 77) + 13) : label(k), left + j * colW, y + P / 2); continue; }
      // 同じ並びが近くに出ないように、帯と、帯のどこから読むかを、行ごとにずらす
      for (let j = 0, i = (k * 7 + Math.floor(k / STRIPS) * 5) % STRIPS, o = Math.floor(h1(k + 0.77) * NAMES); j < n; i = (i + 11) % STRIPS, o = 0) {
        const m = Math.min(NAMES - o, n - j);
        g.drawImage(src, o * sw, i * sh, m * sw, sh, left + j * colW, y, m * colW, P);
        j += m;
      }
    }
    g.globalAlpha = 1;
    return { base, top, left };
  }

  function step(ms) {
    const dt = Math.min(ms, 80) / 1000;
    if (halt) return;
    rate += (want - rate) * (1 - Math.exp(-dt / slow));
    head += rate * dt;
    zoom *= Math.exp((Math.log(zwant) - Math.log(zoom)) * (1 - Math.exp(-dt / (slow * 1.1))));
    const P = row * zoom, base = lerp(V.base, H + P * 2, soft(to)), goal = Math.max(0, (rate > 10 ? head : Math.floor(head)) - Math.max(1, Math.floor((base - lerp(V.top, -P, soft(to))) / P)) + 1);
    sc += (goal - sc) * (1 - Math.exp(-dt * (rate > 10 ? 26 : 11)));
    if (Math.floor(head) > ticked) { const n = Math.floor(head) - ticked; ticked = Math.floor(head); cb?.(rate, n); }
  }
  const type = (s, t, per) => s.slice(0, Math.floor(clamp(t / (s.length * per)) * s.length));
  function draw(n) {
    if (!on) return;
    raf = requestAnimationFrame(draw);
    const ms = n - last; last = n; now = n;
    step(ms);
    const t = (n - t0) / 1000;
    x.setTransform(R, 0, 0, R, 0, 0);
    x.clearRect(0, 0, W, H);
    x.textBaseline = "middle";
    const cu = Math.floor(n / 530) % 2 === 0;
    // 打っている命令。名前が流れ始めたら、いっしょに上へ流れる
    const P = row * zoom, cy = V.top - row * 0.6 - sc * P, ca = clamp(1 - sc / 1.6) * (1 - soft(to * 2));
    if (ca > 0.01) {
      x.globalAlpha = ca; x.font = `500 ${px}px ${FONT}`; x.fillStyle = "#f6eee6";
      const s = "$ " + type(CMD, t - 0.5, 0.052);
      x.fillText(s, V.x, cy);
      if (head < 1 && cu) { x.fillStyle = "#ff7a1f"; x.fillRect(V.x + x.measureText(s).width + 2, cy - px * 0.62, px * 0.52, px * 1.2); }
      x.globalAlpha = 1;
    }
    if (!tk) {
      const v = flow(x, halt ? 0.72 : 1);
      // 上のふちと、パソコンの左（会話の所）は、うすく消える
      x.globalCompositeOperation = "destination-in";
      let g = x.createLinearGradient(0, 0, 0, H); const e = lerp(V.top - row, 0, soft(to)) / H;
      g.addColorStop(0, to > 0 ? `rgba(0,0,0,${soft(to)})` : "rgba(0,0,0,0)"); g.addColorStop(clamp(e * 0.55), `rgba(0,0,0,${lerp(0.0, 1, soft(to))})`); g.addColorStop(clamp(e * 0.55 + 0.05), "#000"); g.addColorStop(1, "#000");
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      if (wide && v.left < V.x - 4) { g = x.createLinearGradient(v.left, 0, V.x + 60, 0); g.addColorStop(0, `rgba(0,0,0,${soft(to) * 0.9})`); g.addColorStop(1, "#000"); x.fillStyle = g; x.fillRect(0, 0, W, H); }
      x.globalCompositeOperation = "source-over";
      if (kc) { // ^C
        const a = clamp((n - kc) / 60) * (halt ? 1 : clamp(1 - (n - halted) / 900));
        x.globalAlpha = a; x.font = `800 ${px * 1.5}px ${FONT}`; x.fillStyle = "#ff7a1f";
        x.fillText("^C", V.x, V.base + row * 0.75);
        if (cu && halt) x.fillRect(V.x + x.measureText("^C").width + 5, V.base + row * 0.75 - px * 0.9, px * 0.75, px * 1.75);
        x.globalAlpha = 1;
      }
    } else count((n - tk) / 1000, cu);
    if (to > 0 || tk) to = clamp(to + ms / 2600);
  }
  let halted = 0, op = 0, ngAt = 0;
  // 名前の集まりが、件数の字になる
  function count(s, cu) {
    const g = tex.getContext("2d"), d = dig.getContext("2d");
    g.setTransform(R, 0, 0, R, 0, 0); g.clearRect(0, 0, W, H);
    flow(g, 1);
    const out = 1 - soft(s / 2.4), inn = soft((s - 0.25) / 1.7), glow = soft((s - 0.5) / 1.6) * (0.72 + 0.28 * Math.exp(-Math.max(0, s - 2.1) / 1.4));
    x.globalAlpha = out * 0.9; x.drawImage(tex, 0, 0, W, H); x.globalAlpha = 1;
    // 字の中：うすいオレンジの地に、名前が流れ続ける
    d.setTransform(R, 0, 0, R, 0, 0); d.globalCompositeOperation = "source-over"; d.clearRect(0, 0, W, H);
    d.font = `800 ${M.fs}px ${FONT}`; d.textBaseline = "middle"; d.fillStyle = "#000";
    KAZU.forEach((k, i) => d.fillText(k, M.x, M.y[i]));
    d.globalCompositeOperation = "source-in"; d.drawImage(tex, 0, 0, W, H);
    const b = Math.max(0, M.top - 10), hh = Math.min(H, M.bottom + 10) - b;
    // にじむ光
    x.save(); x.font = `800 ${M.fs}px ${FONT}`; x.textBaseline = "middle";
    const lg = x.createLinearGradient(0, M.top, 0, M.bottom); lg.addColorStop(0, "#ffa35c"); lg.addColorStop(1, "#ff6a10");
    x.shadowColor = "rgba(255,122,31,.75)"; x.shadowBlur = M.fs * 0.42 * glow * R; x.globalAlpha = inn * 0.62; x.fillStyle = lg;
    KAZU.forEach((k, i) => x.fillText(k, M.x, M.y[i]));
    x.restore();
    x.globalAlpha = inn; x.globalCompositeOperation = "lighter"; x.drawImage(dig, 0, b * R, c.width, hh * R, 0, b, W, hh);
    x.globalCompositeOperation = "source-over"; x.globalAlpha = 1;
    const la = soft((s - 1.5) / 0.9);
    x.font = `500 ${px}px ${FONT}`; x.fillStyle = "#b3a599"; x.globalAlpha = la; x.fillText("……ほか", V.x, M.top - row * 0.35); x.globalAlpha = 1;
    if (op) {
      const u = (now - op) / 1000, y = M.bottom + row * 1.0, q = "$ " + type(OPEN, u, 0.05);
      x.fillStyle = "#f6eee6"; x.fillText(q, V.x, y);
      if (cu && !ngAt) { x.fillStyle = "#ff7a1f"; x.fillRect(V.x + x.measureText(q).width + 2, y - px * 0.62, px * 0.52, px * 1.2); }
      if (ngAt) { x.globalAlpha = clamp((now - ngAt) / 180); x.font = `700 ${px}px ${FONT}`; x.fillStyle = "#ff5a4a"; x.fillText(NG, V.x, y + row); x.globalAlpha = 1; }
    }
  }
  addEventListener("resize", () => on && lay());
  return {
    get on() { return on; },
    // 名前が一行出るたびに呼ぶ（音）
    set tick(f) { cb = f; },
    load() { for (const w of [500, 700, 800]) document.fonts?.load(`${w} 40px "M PLUS 1 Code"`, "……ほか1234567890億万件$ls./持ち帰ったもの奥openSC-mind^このファイルを開くアプリは、ありません。").catch(() => {}); },
    start() {
      on = true; head = rate = want = sc = ticked = halt = kc = tk = to = op = ngAt = halted = 0; zoom = zwant = 1; slow = 3; tex = dig = M = null;
      lay(); c.classList.add("on");
      t0 = last = performance.now(); raf = requestAnimationFrame(draw);
    },
    typed: 0.5 + CMD.length * 0.052, // 打ち終わる秒
    // r … 1秒に何行　z … 引き具合　s … そこへ近づく速さ（秒）
    go(r, z, s, jump) { want = r; zwant = z; slow = s; if (jump) rate = r; },
    stop() { halt = 1; kc = performance.now(); rate = want = 0; },
    // 止まったまま、一つだけ足す
    one() { if (halt) { halt = 0; halted = performance.now(); } head = Math.floor(head) + 1; rate = want = 0; },
    count() { big(); to = 0.001; want = 150; slow = 0.8; zwant = wide ? 0.21 : 0.2; },
    // 字があらわれ始める
    form() { tk = performance.now(); want = 9; slow = 1.3; },
    open() { op = performance.now(); },
    ng() { ngAt = performance.now(); },
    off() { if (!on) return; c.classList.remove("on"); setTimeout(() => { if (c.classList.contains("on")) return; on = false; cancelAnimationFrame(raf); strip = mini = tex = dig = M = null; c.width = c.height = 1; }, 1300); },
    kill() { on = false; cancelAnimationFrame(raf); c.classList.remove("on"); strip = mini = tex = dig = M = null; c.width = c.height = 1; },
  };
};
