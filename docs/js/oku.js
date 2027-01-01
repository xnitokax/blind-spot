// =========================================================
//  oku：はじまりの画面。「奥」のファイルを並べたら、終わらない
//    2026/12/31 nitoka「ここ、12億件をもっと目立たせたい。」「早くなくてもいい。ゆっくり、異常さがあってもいいかなって。終わらないとか。」「任せるけど、1から作り替えてみる？ここだけ。」
//    2026/12/31 nitoka「おしゃれでよかったけど、筋が通ってないね。止まらない理由もないし。」→ 止めても勝手に動き出すのをやめた。終わらないのは、数が多すぎるから。それだけ
//    流れ（台本は koe-mochizuki.js の { oku }）：
//      start … $ ls と打つ。名前が、番号の順に、一つずつ並ぶ。ふつうに終わりそうに見えて、終わらない
//      slide … パソコンだけ。左に出ていた名前が、上の行から順に右へすべって、空いた左に会話が出る
//              （2027/1/1 nitoka「ここ、真ん中から始まるの気持ち悪いから、左に出てて、右にSE込みでスライドして、左にチャットかな」。スマホは上が名前・下が会話なので、すべらない）
//      more  … だんだん速くなって、画面が引いていく（字が小さくなって、もっと入る）
//      stop  … ^C。ぴたっと止まる
//      count … 「何件ある。」と聞かれて、数える（$ watch -n 1 "ls … | wc -l" ＝ 1秒ごとに数え直す）。数えるあいだ、全部の名前が流れて、画面が埋まる → 名前の集まりが、そのまま答え（件数の字）になる
//              字がそろったら、1秒ごとに増えたり減ったりし続ける（2027/1/1 nitoka「数が1秒ごとに変わるのはどう？死んだり、生まれたりでどんどん更新されてるみたいな感じで。」「適当に増減させるとか。この最新情報から」）
//              はじめの数は、総務省統計局の人口推計（2026年12月1日・概算値 1億2239万人）。万より下は、作った数
//      open  … 一つ開こうとして、開けない
//      off   … 消える
//    字は全部、canvas に描く。名前の行は、前もって焼いた帯を貼るだけなので軽い。使わないときは止めて、メモリも手放す
//    音は koe.js の SND.oku（tools/beat/oku_sfx.py）
// =========================================================
window.Oku = c => {
  const x = c.getContext("2d");
  const FONT = '"Zero", "M PLUS 1 Code", "Hiragino Sans", sans-serif', CMD = "ls //監視システム/奥", CMD2 = `watch -n 1 "${CMD} | wc -l"`, MAN = "1億2239万", HAJIME = 4817, OPEN = "open S-0001.mind", NG = "このファイルを開くアプリは、ありません。";
  const clamp = v => Math.max(0, Math.min(1, v)), soft = v => { const t = clamp(v); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a + (b - a) * t;
  const h1 = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const NAMES = 8, STRIPS = 24, SHAIN = 640; // 帯1本の名前の数・帯の種類・社員の数（S- のあとに、C- が続く）
  let W = 0, H = 0, R = 1, wide = false, px = 15, row = 28, col = 120, V = null; // V … 名前が流れる所
  let on = false, raf = 0, last = 0, t0 = 0, now = 0, cb = null;
  let strip = null, mini = null, tex = null, dig = null, hikari = null, M = null; // 帯・小さい帯・画面いっぱいの名前・件数の字・字のまわりの光
  let ring = null, own = [], SLOT = 0, NSEQ = 0, run = 1; // 番号の順に並ぶ行。出てきたときに一度だけ描いて、使い回す　run … 次の番号
  // 流れ：head … 何行出たか　rate … 1秒に何行　zoom … 画面の引き具合（1 が、ふつうの大きさ）
  let head = 0, rate = 0, want = 0, slow = 3, zoom = 1, zwant = 1, sc = 0, ticked = 0, halt = 0, kc = 0, tk = 0, to = 0;

  // 右へすべる動き：だんだん速くなって、やわらかく止まる。音（tools/beat/suberu_sfx.py）も、同じ速さの山で作ってある
  const T_S = 1.5, LAG = 0.24, CURVE = (() => { const n = 240, a = [0]; for (let i = 1; i <= n; i++) { const u = (i - 0.5) / n; a.push(a[i - 1] + u ** 2.4 * (1 - u) ** 0.9); } return a.map(v => v / a[n]); })();
  const ease = u => { const i = clamp(u) * 240, k = Math.min(239, Math.floor(i)); return lerp(CURVE[k], CURVE[k + 1], i - k); };
  let st = 0; // すべり始めた時刻（0 … まだ。-1 … もう右にある）
  // 上から r 行目が、いまどれだけ左にあるか（px）。下の行ほど、少し遅れてついてくる
  const off = (r, back = 0) => (!wide || st < 0 ? 0 : (V.x0 - V.x) * (1 - (st ? ease(((now - st) / 1000 - back - LAG * clamp(r / 20)) / T_S) : 0)));

  // 番号の順。社員（S-0001〜）が終わると、社員ではない番号（C-0001〜）が、いつまでも続く
  const name = id => (id <= SHAIN ? "S-" + String(id).padStart(4, "0") : "C-" + String(id - SHAIN).padStart(4, "0")) + ".mind";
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
    for (let i = 0; i < STRIPS; i++) for (let j = 0; j < NAMES; j++) g.fillText(name(SHAIN + 11000000 + Math.floor((i + h1(i + 4.1)) * 4500000) + j), j * col, (i + 0.5) * row);
    mini = document.createElement("canvas");
    const half = document.createElement("canvas");
    half.width = strip.width >> 1; half.height = strip.height >> 1;
    let q = half.getContext("2d"); q.imageSmoothingQuality = "high"; q.drawImage(strip, 0, 0, half.width, half.height);
    mini.width = strip.width >> 2; mini.height = strip.height >> 2;
    q = mini.getContext("2d"); q.imageSmoothingQuality = "high"; q.drawImage(half, 0, 0, mini.width, mini.height);
    half.width = 0;
    // 番号の順に並ぶ行の置き場所
    SLOT = Math.ceil((V.base - V.top) / (row * 0.5)) + 4; NSEQ = Math.min(14, Math.ceil((W - V.x + 24) / (col * 0.5)) + 1);
    ring = document.createElement("canvas"); ring.width = Math.ceil(NSEQ * col * R); ring.height = Math.ceil(SLOT * row * R);
    const old = own; own = [];
    for (const o of old) if (o && o.k > ticked - SLOT) write(o.k, o.id);
  }
  function write(k, id) {
    const g = ring.getContext("2d"), i = k % SLOT;
    g.setTransform(R, 0, 0, R, 0, 0); g.clearRect(0, i * row, NSEQ * col, row);
    g.font = `500 ${px}px ${FONT}`; g.textBaseline = "middle"; g.fillStyle = "#f6eee6";
    for (let j = 0; j < NSEQ; j++) g.fillText(name(id + j), j * col, (i + 0.5) * row);
    own[i] = { k, id };
  }
  function lay() {
    W = c.clientWidth || innerWidth; H = c.clientHeight || innerHeight; R = Math.min(devicePixelRatio || 1, 2); wide = innerWidth >= 900;
    c.width = Math.round(W * R); c.height = Math.round(H * R);
    px = wide ? 18 : 15; row = px * 1.85; col = px * 8.3;
    const cs = getComputedStyle(document.documentElement), st = parseFloat(cs.getPropertyValue("--st")) || 0;
    const dk = document.getElementById("deck")?.getBoundingClientRect();
    V = wide ? { x: Math.max(W * 0.47, 470, (dk?.right || 0) + 40), x0: dk?.left || 48, top: 84 + row, base: H * 0.82, r: W - 48 } : { x: 18, top: 62 + row + st, base: H * 0.545, r: W - 18 };
    bake();
    if (tex) { tex = dig = hikari = M = null; big(); }
  }
  // 件数の字：大きさを幅に合わせて、型を作る
  function big() {
    const mk = () => { const s = document.createElement("canvas"); s.width = c.width; s.height = c.height; return s; };
    tex = mk(); dig = mk();
    x.font = `800 100px ${FONT}`;
    const w = x.measureText(MAN).width / 100, fs = Math.min((V.r - V.x) / w, H * 0.2), lh = fs * 1.13;
    const mid = wide ? H * 0.40 : lerp(V.top, V.base, 0.40);
    M = { fs, x: V.x - fs * 0.02, y: [mid - lh * 0.5, mid + lh * 0.5], top: mid - lh, bottom: mid + lh };
    akari();
  }
  function akari() {
    const fs = M.fs;
    // 字のまわりの光は、小さい絵を自分でぼかして作る。iPhone の Safari は、canvas の影（shadowBlur）を、ずれた所に・四角く切って描く（2026/12/31 nitoka の写真）
    const Q = 4, w4 = Math.ceil(W / Q), h4 = Math.ceil(H / Q), rr = Math.max(1, Math.round((Math.sqrt(4 * (fs * 0.21 / Q) ** 2 + 1) - 1) / 2));
    hikari ||= document.createElement("canvas"); hikari.width = w4; hikari.height = h4;
    const g = hikari.getContext("2d", { willReadFrequently: true });
    g.setTransform(1 / Q, 0, 0, 1 / Q, 0, 0); g.font = `800 ${fs}px ${FONT}`; g.textBaseline = "middle"; g.fillStyle = "#fff";
    g.fillText(MAN, M.x, M.y[0]); g.fillText(kazu + "件", M.x, M.y[1]);
    const im = g.getImageData(0, 0, w4, h4), n = w4 * h4; let a = new Float32Array(n), b = new Float32Array(n);
    for (let i = 0; i < n; i++) a[i] = im.data[i * 4 + 3];
    const pass = (dx, len, lines, step) => { for (let l = 0; l < lines; l++) { let sum = 0; const o = l * step; for (let i = -rr; i < len + rr; i++) { if (i + rr < len) sum += a[o + (i + rr) * dx]; if (i - rr - 1 >= 0) sum -= a[o + (i - rr - 1) * dx]; if (i >= 0 && i < len) b[o + i * dx] = sum / (rr * 2 + 1); } } [a, b] = [b, a]; };
    for (let i = 0; i < 3; i++) { pass(1, w4, h4, w4); pass(w4, h4, w4, 1); }
    for (let i = 0; i < n; i++) { im.data[i * 4] = 255; im.data[i * 4 + 1] = 122; im.data[i * 4 + 2] = 31; im.data[i * 4 + 3] = a[i]; }
    g.putImageData(im, 0, 0);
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
    g.imageSmoothingQuality = "high";
    for (let k = shown - 1; k >= 0; k--) {
      const y = V.top + (k - sc) * P - (full > 0 ? soft(full) * (V.top + P) : 0);
      if (y < top - P) break;
      if (y > base + P) continue;
      const age = head - k, near = Math.max(clamp((y - top) / (base - top)), 1 - clamp(sc / 4)), a = al * (0.36 + 0.6 * near) * clamp(age * 3);
      g.globalAlpha = lerp(a, al * 0.86, soft(full));
      const n = Math.min(max, Math.round(lerp(many(k), max, soft(full))));
      const o1 = own[k % SLOT];
      if (o1?.k === k && src === strip) {
        const m = Math.min(n, NSEQ), put = o => g.drawImage(ring, 0, (k % SLOT) * row * R, m * col * R, row * R, left + o, y, m * colW, P), r = k - sc, o = off(r);
        if (st > 0) { // すべるあいだは、うすい尾を引く
          const al1 = g.globalAlpha;
          for (let i = 5; i; i--) { const q = off(r, i * 0.011); if (o - q > 3) { g.globalAlpha = al1 * 0.2 * (1 - i / 6.5); put(q); } }
          g.globalAlpha = al1;
        }
        put(o);
        continue;
      }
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
    if (Math.floor(head) > ticked) {
      const n = Math.floor(head) - ticked;
      for (; ticked < Math.floor(head); ticked++) { if (!to) write(ticked, run); run += Math.min(many(ticked), 400); }
      cb?.(rate, n);
    }
  }
  // 長い命令が、せまい画面でもはみ出さない大きさ
  const fit = s => { x.font = `500 ${px}px ${FONT}`; return Math.min(px, (px * (V.r - V.x - px)) / x.measureText(s).width); };
  const type = (s, t, per) => s.slice(0, Math.floor(clamp(t / (s.length * per)) * s.length));
  function draw(n) {
    if (!on) return;
    raf = requestAnimationFrame(draw);
    const ms = n - last; last = n; now = n;
    if (st > 0 && n - st > (T_S + LAG) * 1000 + 200) st = -1;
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
      const X = V.x + off(-0.6);
      x.fillText(s, X, cy);
      if (head < 1 && cu) { x.fillStyle = "#ff7a1f"; x.fillRect(X + x.measureText(s).width + 2, cy - px * 0.62, px * 0.52, px * 1.2); }
      x.globalAlpha = 1;
    }
    if (!tk) {
      dim += ((halt ? 0.6 : 1) - dim) * (1 - Math.exp(-ms / 90));
      const v = flow(x, dim);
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
      if (ct) { // 数える命令
        const u = (n - ct) / 1000, y = V.base + row * 2.1, q = "$ " + type(CMD2, u - 0.25, 0.032);
        x.globalAlpha = 1 - soft(to * 4); x.font = `500 ${fit("$ " + CMD2)}px ${FONT}`; x.fillStyle = "#f6eee6"; x.fillText(q, V.x, y);
        if (cu) { x.fillStyle = "#ff7a1f"; x.fillRect(V.x + x.measureText(q).width + 2, y - px * 0.62, px * 0.52, px * 1.2); }
        x.globalAlpha = 1;
      }
    } else count((n - tk) / 1000, cu);
    if (to > 0 || tk) to = clamp(to + ms / 2600);
  }
  let halted = 0, op = 0, ngAt = 0, ct = 0, dim = 1;
  // 1秒ごとの増え減り。減るほうが少し多い（この国の人口と同じ）
  let kazu = HAJIME, mae = HAJIME, kawari = 0;
  const FURE = [-3, -2, -2, -1, -1, -1, 1, 1, 2];
  function fueheru(s) {
    if (s < 2.6 || now - kawari < 1000) return;
    kawari = now - kawari < 1400 ? kawari + 1000 : now;
    mae = kazu; kazu += FURE[Math.floor(Math.random() * FURE.length)];
    akari();
  }
  // 件数の字。下の行は、変わった桁だけが転がる（増えたら下から、減ったら上から）　only … 変わった桁だけ描く
  function ji(g, only) {
    if (!only) g.fillText(MAN, M.x, M.y[0]);
    const a = String(mae), b = String(kazu), w = g.measureText("1").width, L = M.fs * 1.13, y = M.y[1], e = 1 - (1 - clamp((now - kawari) / 420)) ** 3, d = kazu > mae ? -1 : 1;
    for (let i = 0; i < b.length; i++) {
      const X = M.x + i * w;
      if (a[i] === b[i] || e >= 1) { if (!only || a[i] !== b[i]) g.fillText(b[i], X, y); continue; }
      g.save(); g.beginPath(); g.rect(X, y - L * 0.5, w, L); g.clip();
      g.fillText(a[i] || "", X, y + d * e * L); g.fillText(b[i], X, y - d * (1 - e) * L);
      g.restore();
    }
    if (!only) g.fillText("件", M.x + b.length * w, y);
  }
  // 名前の集まりが、件数の字になる
  function count(s, cu) {
    const g = tex.getContext("2d"), d = dig.getContext("2d");
    fueheru(s);
    g.setTransform(R, 0, 0, R, 0, 0); g.clearRect(0, 0, W, H);
    flow(g, 1);
    const out = 1 - soft(s / 2.4), inn = soft((s - 0.25) / 1.7), glow = soft((s - 0.5) / 1.6) * (0.72 + 0.28 * Math.exp(-Math.max(0, s - 2.1) / 1.4));
    x.globalAlpha = out * 0.9; x.drawImage(tex, 0, 0, W, H); x.globalAlpha = 1;
    // 字の中：うすいオレンジの地に、名前が流れ続ける
    d.setTransform(R, 0, 0, R, 0, 0); d.globalCompositeOperation = "source-over"; d.clearRect(0, 0, W, H);
    d.font = `800 ${M.fs}px ${FONT}`; d.textBaseline = "middle"; d.fillStyle = "#000";
    ji(d);
    d.globalCompositeOperation = "source-in"; d.drawImage(tex, 0, 0, W, H);
    const b = Math.max(0, M.top - 10), hh = Math.min(H, M.bottom + 10) - b;
    // にじむ光
    x.save(); x.font = `800 ${M.fs}px ${FONT}`; x.textBaseline = "middle";
    const lg = x.createLinearGradient(0, M.top, 0, M.bottom); lg.addColorStop(0, "#ffa35c"); lg.addColorStop(1, "#ff6a10");
    x.globalAlpha = inn * glow * 0.5; x.imageSmoothingQuality = "high"; x.drawImage(hikari, 0, 0, hikari.width * 4, hikari.height * 4);
    x.globalAlpha = inn * 0.62; x.fillStyle = lg;
    ji(x);
    x.restore();
    x.globalAlpha = inn; x.globalCompositeOperation = "lighter"; x.drawImage(dig, 0, b * R, c.width, hh * R, 0, b, W, hh);
    x.globalCompositeOperation = "source-over"; x.globalAlpha = 1;
    // 増えた桁は、ともる。減った桁は、一度かげる
    const k = kawari ? clamp(1 - (now - kawari) / 850) : 0;
    if (k > 0) { x.save(); x.font = `800 ${M.fs}px ${FONT}`; x.textBaseline = "middle"; if (kazu > mae) { x.globalCompositeOperation = "lighter"; x.fillStyle = "#ffb978"; x.globalAlpha = k * 0.55; } else { x.fillStyle = "#050302"; x.globalAlpha = k * 0.6; } ji(x, true); x.restore(); }
    const la = soft((s - 1.5) / 0.9);
    x.font = `500 ${fit("$ " + CMD2)}px ${FONT}`; x.fillStyle = "#b3a599"; x.globalAlpha = la; x.fillText("$ " + CMD2, V.x, M.top - row * 0.35); x.globalAlpha = 1;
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
    load() { for (const w of [500, 700, 800]) document.fonts?.load(`${w} 40px "M PLUS 1 Code"`, "1234567890億万件$ls//監視システム奥|wcwatchn\"openSC-mind^このファイルを開くアプリは、ありません。").catch(() => {}); },
    start() {
      on = true; head = rate = want = sc = ticked = halt = kc = tk = to = op = ngAt = halted = ct = kawari = 0; kazu = mae = HAJIME; run = dim = zoom = zwant = 1; slow = 3; st = 0; own = []; tex = dig = hikari = M = null;
      lay(); c.classList.add("on");
      t0 = last = performance.now(); raf = requestAnimationFrame(draw);
    },
    typed: 0.5 + CMD.length * 0.052, typed2: 0.25 + CMD2.length * 0.032, // 打ち終わる秒
    // r … 1秒に何行　z … 引き具合　s … そこへ近づく速さ（秒）
    go(r, z, s, jump) { want = r; zwant = z; slow = s; if (jump) rate = r; },
    // 右へすべる。何秒かかるかを返す（すべらない画面では 0）
    slide() { st = wide ? performance.now() : -1; return wide ? T_S + LAG : 0; },
    stop() { halt = 1; kc = performance.now(); rate = want = 0; },
    // 数える命令を打つ
    ask() { ct = performance.now(); },
    count() { big(); if (halt) { halt = 0; halted = performance.now(); } to = 0.001; want = 150; slow = 0.8; zwant = wide ? 0.21 : 0.2; },
    // 字があらわれ始める
    form() { tk = performance.now(); want = 9; slow = 1.3; },
    open() { op = performance.now(); },
    ng() { ngAt = performance.now(); },
    off() { if (!on) return; c.classList.remove("on"); setTimeout(() => { if (c.classList.contains("on")) return; on = false; cancelAnimationFrame(raf); strip = mini = ring = tex = dig = hikari = M = null; own = []; c.width = c.height = 1; }, 1300); },
    kill() { on = false; cancelAnimationFrame(raf); c.classList.remove("on"); strip = mini = ring = tex = dig = hikari = M = null; own = []; c.width = c.height = 1; },
  };
};
