// 二部の試作④：見回りのすき間（掃除ロボットを借りて、夜の会社の床を走る）。台詞・設定は Claude の叩き台
//   一手ごとに、向こうも一手動く。守衛の歩き方・カメラの首ふりには決まりがある → 読んで、すき間を抜ける
//     守衛：決まった道を回る。自販機の前で止まる。物音がすると、見に来る／カメラ：決まった順に首をふる
//   地図：# 壁　. 床　o 机（通れない・光は通る）　v 自販機　S はじめ　G 行き先　c カメラ
//   しくみ（MAWARI.step・solve）は画面と別。node tools/nibu-test.mjs で、どの階も解けることを確かめている
var MAWARI = (() => {
  const D = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
  const LV = [
    {
      name: "12階　廊下", get: "jihan",
      map: [
        "#########",
        "#S......#",
        "#.#####.#",
        "#.#...#.#",
        "#...#...#",
        "#.#.#.#.#",
        "#.v...#.#",
        "#.#.#.#.#",
        "#...#...#",
        "#.#...#.#",
        "#......G#",
        "#########",
      ],
      // 守衛：外まわりを、ずっと同じ向きに歩く。自販機の前で、3手止まる
      guards: [{ walk: [[1, 6], { wait: 3, look: "E" }, [1, 10], [7, 10], [7, 1], [1, 1]], from: 16 }],
      cams: [],
    },
    {
      name: "総務の前", get: "yakan",
      map: [
        "#########",
        "#S.....c#",
        "###.###.#",
        "#.......#",
        "#.#o.o#.#",
        "#.#...#.#",
        "#c.....##",
        "#.##.##.#",
        "#......c#",
        "##.###.##",
        "#..#G...#",
        "#########",
      ],
      guards: [{ walk: [[1, 3], [7, 3], { wait: 1, look: "S" }, [1, 3], { wait: 1, look: "S" }], from: 2 }],
      cams: [{ x: 7, y: 1, turn: ["W", "W", "S", "S"] }, { x: 1, y: 6, turn: ["E", "E", "N", "S", "S"] }, { x: 7, y: 8, turn: ["W", "W", "N", "N", "N"] }],
    },
    {
      name: "守衛室", get: "camera", noise: true,
      map: [
        "#########",
        "#G..o...#",
        "###.###.#",
        "#...#...#",
        "#.#.#.#.#",
        "#.......#",
        "#.#o#o#.#",
        "#.......#",
        "#.#.#.#.#",
        "#...S...#",
        "#########",
      ],
      // 守衛は、部屋の入口にすわって、廊下を見ている。物音がすると、見に行って、もどる
      guards: [{ sit: [3, 3], look: "S" }],
      cams: [{ x: 4, y: 5, turn: ["E", "E", "W", "W", "W", "E"], far: 3 }],
    },
  ];
  const wall = (L, x, y) => (L.map[y]?.[x] ?? "#") === "#";
  const solid = (L, x, y) => "#ov".includes(L.map[y]?.[x] ?? "#");
  const find = (L, c) => { for (let y = 0; y < L.map.length; y++) { const x = L.map[y].indexOf(c); if (x >= 0) return [x, y]; } };
  // 道のり（最短）
  function path(L, a, b) {
    const q = [a], from = { [a]: null };
    while (q.length) { const p = q.shift(); if (p[0] === b[0] && p[1] === b[1]) { const r = []; for (let c = p; from[c]; c = from[c]) r.unshift(c); return r; } for (const d of "NESW") { const n = [p[0] + D[d][0], p[1] + D[d][1]]; if (!solid(L, ...n) && !(n in from)) { from[n] = p; q.push(n); } } }
    return [];
  }
  const dirOf = (a, b) => (b[0] > a[0] ? "E" : b[0] < a[0] ? "W" : b[1] > a[1] ? "S" : "N");
  // 歩き方を、一手ずつの並びに開く
  function open(L, g) {
    if (g.sit) return [{ x: g.sit[0], y: g.sit[1], d: g.look }];
    const out = [];
    const pts = g.walk.filter(Array.isArray);
    let p = pts[pts.length - 1];
    for (const w of g.walk) {
      if (!Array.isArray(w)) { for (let i = 0; i < w.wait; i++) out.push({ x: p[0], y: p[1], d: w.look }); continue; }
      while (p[0] !== w[0] || p[1] !== w[1]) { const d = dirOf(p, w); p = [p[0] + D[d][0], p[1] + D[d][1]]; out.push({ x: p[0], y: p[1], d }); }
    }
    return out;
  }
  const RUN = LV.map(L => L.guards.map(g => open(L, g)));
  // 見えているます（まっすぐ。壁で止まる。机の上は通る）
  function ray(L, x, y, d, n) { const r = []; for (let i = 1; i <= n; i++) { const a = x + D[d][0] * i, b = y + D[d][1] * i; if (wall(L, a, b)) break; r.push([a, b]); } return r; }
  function begin(k) {
    const L = LV[k], s = find(L, "S");
    return { k, t: 0, x: s[0], y: s[1], g: L.guards.map((g, i) => ({ i: g.from || 0, ...RUN[k][i][g.from || 0], go: null })), n: 0 };
  }
  function eyes(s) {
    const L = LV[s.k], out = [];
    s.g.forEach(g => out.push([g.x, g.y], ...ray(L, g.x, g.y, g.d, 4)));
    L.cams.forEach(c => out.push(...ray(L, c.x, c.y, c.turn[s.t % c.turn.length], c.far || 5)));
    return out;
  }
  // a：N E S W（動く）・"."（待つ）・"!"（音を出す）→ 次の状態。seen … 見つかった
  function step(s, a) {
    const L = LV[s.k], o = { ...s, t: s.t + 1, g: s.g.map(g => ({ ...g })), hit: false, seen: false, goal: false };
    if (D[a]) { const x = s.x + D[a][0], y = s.y + D[a][1]; if (solid(L, x, y)) return { ...s, hit: true }; o.x = x; o.y = y; }
    if (a === "!") o.n = s.n + 1;
    o.g.forEach((g, i) => {
      const run = RUN[s.k][i];
      if (a === "!" && L.noise) g.go = { path: path(L, [g.x, g.y], [s.x, s.y]).slice(0, -1), wait: 3 }; // 物音：すぐ手前まで見に来て、3手さがす
      if (g.go) {
        const p = g.go.path[0];
        if (p) { g.go = { ...g.go, path: g.go.path.slice(1) }; g.d = dirOf([g.x, g.y], p); g.x = p[0]; g.y = p[1]; }
        else if (g.go.wait) { g.go = { ...g.go, wait: g.go.wait - 1 }; g.d = "NESW"["NESW".indexOf(g.d) + 1] || "N"; }
        else if (!g.go.back) { g.go = { path: path(L, [g.x, g.y], [run[g.i].x, run[g.i].y]), wait: 0, back: true }; const q = g.go.path[0]; if (q) { g.go.path = g.go.path.slice(1); g.d = dirOf([g.x, g.y], q); g.x = q[0]; g.y = q[1]; } }
        else { g.go = null; g.d = run[g.i].d; }
        return;
      }
      g.i = (g.i + 1) % run.length;
      Object.assign(g, run[g.i]);
    });
    const cross = o.g.some((g, i) => g.x === s.x && g.y === s.y && s.g[i].x === o.x && s.g[i].y === o.y);
    o.seen = cross || eyes(o).some(([x, y]) => x === o.x && y === o.y);
    o.goal = !o.seen && L.map[o.y][o.x] === "G";
    return o;
  }
  // 解けるか：いちばん短い手順
  function solve(k, max = 90, from = begin(k)) {
    const key = s => [s.x, s.y, s.t % 60, ...s.g.map(g => `${g.x},${g.y},${g.d},${g.i},${g.go ? g.go.path.length + "/" + g.go.wait + (g.go.back ? "b" : "") + g.go.path : ""}`)].join("|");
    let q = [[from, ""]];
    const seen = new Set([key(q[0][0])]);
    for (let n = 0; n < max && q.length; n++) {
      const next = [];
      for (const [s, h] of q) for (const a of LV[k].noise ? "NESW.!" : "NESW.") { const o = step(s, a); if (o.hit || o.seen) continue; if (o.goal) return h + a; const kk = key(o); if (seen.has(kk)) continue; seen.add(kk); next.push([o, h + a]); }
      q = next;
    }
    return null;
  }
  return { D, LV, begin, step, eyes, solve, ray, wall, solid, find, path };
})();
NIBU.push({
  id: "mawari", no: 4, kind: "しのびこみ", name: "そうじ3号",
  lead: "夜の掃除ロボットを借りて、会社の床を走る。守衛とカメラの動きの決まりを読んで、すき間を抜ける。",
  get: ["jihan", "yakan", "camera"],
  async run(root, nb) {
    const { wait, say, got, SND, cast, FAST } = nb, M = MAWARI, { D, LV } = M;
    cast["守"] = "守衛　長谷部";
    root.innerHTML = `<div class="mw"><canvas></canvas><p class="flr"></p><div class="ctl"><button type="button" class="w">待つ</button><button type="button" class="n">音を出す</button></div></div>`;
    const cv = root.querySelector("canvas"), x = cv.getContext("2d"), flr = root.querySelector(".flr"), bN = root.querySelector(".n"), bW = root.querySelector(".w");
    let k = 0, s = null, prev = null, t0 = 0, MS = FAST ? 1 : 190, busy = true, queue = null, C = 40, ox = 0, oy = 0, W = 0, H = 0, back = null, clean = new Set(), flash = 0, noiseAt = null, raf = 0, face = "S", done = null, prints = [];
    const L = () => LV[k];
    function size() {
      const r = cv.parentElement.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2.5), rows = L().map.length, cols = L().map[0].length;
      W = r.width; H = r.height;
      cv.width = W * dpr; cv.height = H * dpr;
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      C = Math.min((W - 12) / cols, (H - 30 - 66) / rows, 62);
      ox = (W - C * cols) / 2; oy = 30 + (H - 30 - 66 - C * rows) / 2;
      back = ground(dpr);
    }
    // 床・壁・机・自販機（動かないもの）
    function ground(dpr) {
      const c = document.createElement("canvas"), g = c.getContext("2d"), lv = L();
      c.width = W * dpr; c.height = H * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const at = (i, j) => lv.map[j]?.[i] ?? "#";
      lv.map.forEach((row, j) => [...row].forEach((ch, i) => {
        const X = ox + i * C, Y = oy + j * C;
        if (ch === "#") return;
        g.fillStyle = (i + j) % 2 ? "#141d1a" : "#121a17";
        g.fillRect(X, Y, C + 0.5, C + 0.5);
        g.strokeStyle = "rgba(120,170,150,.07)"; g.lineWidth = 1; g.strokeRect(X + 0.5, Y + 0.5, C - 1, C - 1);
        if (at(i, j - 1) === "#") { const q = g.createLinearGradient(0, Y, 0, Y + C * 0.55); q.addColorStop(0, "rgba(0,0,0,.6)"); q.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = q; g.fillRect(X, Y, C + 0.5, C * 0.55); }
      }));
      // 壁：上の面と、手前の面
      const h = C * 0.3;
      lv.map.forEach((row, j) => [...row].forEach((ch, i) => {
        if (ch !== "#") return;
        const X = ox + i * C, Y = oy + j * C;
        g.fillStyle = "#24332d"; g.fillRect(X, Y - h * 0.0, C + 0.5, C + 0.5);
        if (at(i, j + 1) !== "#" && j + 1 < lv.map.length) { const q = g.createLinearGradient(0, Y + C - h, 0, Y + C); q.addColorStop(0, "#1c2924"); q.addColorStop(1, "#0f1714"); g.fillStyle = q; g.fillRect(X, Y + C - h, C + 0.5, h + 0.5); g.fillStyle = "#3f5a4f"; g.fillRect(X, Y + C - h, C + 0.5, 1.2); }
        g.fillStyle = "rgba(190,240,215,.16)";
        if (at(i, j - 1) !== "#" && j) g.fillRect(X, Y, C + 0.5, 1.2);
        if (at(i - 1, j) !== "#" && i) g.fillRect(X, Y, 1.2, C - (at(i, j + 1) !== "#" ? h : 0));
        if (at(i + 1, j) !== "#" && i + 1 < row.length) g.fillRect(X + C - 1.2, Y, 1.2, C - (at(i, j + 1) !== "#" ? h : 0));
      }));
      lv.map.forEach((row, j) => [...row].forEach((ch, i) => {
        const X = ox + i * C, Y = oy + j * C;
        if (ch === "o") { g.fillStyle = "#0b100e"; g.fillRect(X + C * 0.1, Y + C * 0.72, C * 0.8, C * 0.22); g.fillStyle = "#5d6f64"; g.fillRect(X + C * 0.06, Y + C * 0.16, C * 0.88, C * 0.58); g.fillStyle = "#73877b"; g.fillRect(X + C * 0.06, Y + C * 0.16, C * 0.88, 1.5); g.fillStyle = "#1a2420"; g.fillRect(X + C * 0.3, Y + C * 0.24, C * 0.4, C * 0.24); g.fillStyle = "#4fe0ab"; g.fillRect(X + C * 0.34, Y + C * 0.3, C * 0.2, 1.5); g.fillRect(X + C * 0.34, Y + C * 0.37, C * 0.28, 1.5); g.fillStyle = "#cfd9d2"; g.fillRect(X + C * 0.16, Y + C * 0.54, C * 0.2, C * 0.13); }
        if (ch === "v") { g.fillStyle = "#c33d2f"; g.fillRect(X + C * 0.04, Y + C * 0.02, C * 0.92, C * 0.96); g.fillStyle = "#ffe9c4"; g.fillRect(X + C * 0.14, Y + C * 0.1, C * 0.72, C * 0.4); g.fillStyle = "#7a5a3a"; for (let n = 0; n < 5; n++) g.fillRect(X + C * (0.18 + n * 0.135), Y + C * 0.18, C * 0.085, C * 0.24); g.fillStyle = "#3a120d"; g.fillRect(X + C * 0.2, Y + C * 0.66, C * 0.6, C * 0.18); }
        if (ch === "G") { g.save(); g.translate(X + C / 2, Y + C / 2); g.rotate(-0.12); g.fillStyle = "#f1ece3"; g.fillRect(-C * 0.24, -C * 0.31, C * 0.48, C * 0.62); g.fillStyle = "#a99d92"; for (let n = 0; n < 5; n++) g.fillRect(-C * 0.17, -C * 0.2 + n * C * 0.1, C * (n % 2 ? 0.22 : 0.34), 1.6); g.restore(); }
        if (ch === "S") { g.strokeStyle = "rgba(77,224,171,.6)"; g.lineWidth = 1.5; g.setLineDash([4, 4]); g.strokeRect(X + C * 0.12, Y + C * 0.12, C * 0.76, C * 0.76); g.setLineDash([]); }
      }));
      return c;
    }
    const mid = (i, j) => [ox + (i + 0.5) * C, oy + (j + 0.5) * C], lerp = (a, b, t) => a + (b - a) * t;
    const ANG = { N: -Math.PI / 2, E: 0, S: Math.PI / 2, W: Math.PI };
    const turnTo = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; };
    // 光：壁で止まる長さまで、通路の幅いっぱいに
    function beam(px, py, ang, len, col, wide) {
      x.save(); x.translate(px, py); x.rotate(ang);
      const e = (len + 0.5) * C, q = x.createLinearGradient(0, 0, e, 0);
      q.addColorStop(0, `rgba(${col},.62)`); q.addColorStop(0.75, `rgba(${col},.3)`); q.addColorStop(1, `rgba(${col},.1)`);
      x.fillStyle = q; x.beginPath(); x.moveTo(0, -C * 0.1); x.lineTo(C * 0.7, -C * wide); x.lineTo(e, -C * wide); x.lineTo(e, C * wide); x.lineTo(C * 0.7, C * wide); x.lineTo(0, C * 0.1); x.fill();
      x.restore();
    }
    function draw(now) {
      if (!cv.isConnected) return;
      raf = requestAnimationFrame(draw);
      if (!s) return;
      const t = Math.min(1, (now - t0) / MS), e = 1 - (1 - t) ** 3, a = prev || s;
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height); x.drawImage(back, 0, 0);
      const dpr = cv.width / W; x.setTransform(dpr, 0, 0, dpr, 0, 0);
      // 掃除した床は、ぴかぴか
      for (const c of clean) { const [i, j] = c.split(",").map(Number), [cx, cy] = mid(i, j); x.fillStyle = "rgba(120,235,195,.085)"; x.fillRect(cx - C / 2, cy - C / 2, C, C); x.strokeStyle = "rgba(170,255,220,.2)"; x.lineWidth = 1.2; x.beginPath(); x.moveTo(cx - C * 0.24, cy + C * 0.1); x.lineTo(cx + C * 0.08, cy - C * 0.22); x.stroke(); }
      x.globalCompositeOperation = "lighter";
      L().map.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== "v" && ch !== "G") return; const [cx, cy] = mid(i, j), q = x.createRadialGradient(cx, cy, 0, cx, cy, C * 1.7); q.addColorStop(0, ch === "v" ? "rgba(255,190,120,.3)" : `rgba(120,255,205,${0.24 + 0.12 * Math.sin(now / 500)})`); q.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = q; x.fillRect(cx - C * 2, cy - C * 2, C * 4, C * 4); }));
      // カメラ
      L().cams.forEach(c => {
        const d1 = c.turn[s.t % c.turn.length], d0 = prev ? c.turn[prev.t % c.turn.length] : d1, [cx, cy] = mid(c.x, c.y);
        beam(cx, cy, turnTo(ANG[d0], ANG[d1], e), lerp(M.ray(L(), c.x, c.y, d0, c.far || 5).length, M.ray(L(), c.x, c.y, d1, c.far || 5).length, e), "255,96,72", 0.4);
      });
      s.g.forEach((g, n) => {
        const p = a.g[n], gx = lerp(p.x, g.x, e), gy = lerp(p.y, g.y, e), [cx, cy] = mid(gx, gy);
        beam(cx, cy, turnTo(ANG[p.d], ANG[g.d], e), lerp(M.ray(L(), p.x, p.y, p.d, 4).length, M.ray(L(), g.x, g.y, g.d, 4).length, e), "255,226,160", 0.42);
      });
      if (noiseAt) { const u = (now - noiseAt.t) / 900; if (u < 1) for (let n = 0; n < 3; n++) { const r = (u - n * 0.12) * C * 4; if (r > 0) { x.strokeStyle = `rgba(120,255,205,${0.5 * (1 - u)})`; x.lineWidth = 2; x.beginPath(); x.arc(...mid(noiseAt.x, noiseAt.y), r, 0, 7); x.stroke(); } } else noiseAt = null; }
      x.globalCompositeOperation = "source-over";
      // 足あと（歩き方の決まりが、あとから読める）
      prints.forEach(p => { const o = 1 - (s.t - p.t) / 7; if (o <= 0) return; const [cx, cy] = mid(p.x, p.y); x.save(); x.translate(cx, cy); x.rotate(ANG[p.d]); x.fillStyle = `rgba(255,226,160,${0.3 * o})`; for (const q of [-1, 1]) { x.beginPath(); x.ellipse(q * C * 0.12, q * C * 0.11, C * 0.1, C * 0.05, 0, 0, 7); x.fill(); } x.restore(); });
      L().cams.forEach(c => { const [cx, cy] = mid(c.x, c.y), d = c.turn[s.t % c.turn.length], d0 = prev ? c.turn[prev.t % c.turn.length] : d; x.save(); x.translate(cx, cy); x.rotate(turnTo(ANG[d0], ANG[d], e)); x.fillStyle = "#0c1210"; x.beginPath(); x.arc(0, 0, C * 0.24, 0, 7); x.fill(); x.strokeStyle = "#8fa79b"; x.lineWidth = 1.5; x.stroke(); x.fillStyle = "#cfe0d6"; x.fillRect(-C * 0.1, -C * 0.09, C * 0.34, C * 0.18); x.fillStyle = "#ff5a44"; x.beginPath(); x.arc(C * 0.24, 0, C * 0.06, 0, 7); x.fill(); x.restore(); });
      // 守衛（上から見た形）
      s.g.forEach((g, n) => {
        const p = a.g[n], [cx, cy] = mid(lerp(p.x, g.x, e), lerp(p.y, g.y, e)), step = Math.sin(t * Math.PI) * (p.x !== g.x || p.y !== g.y ? 1 : 0) * (g.i % 2 ? 1 : -1);
        x.save(); x.translate(cx, cy); x.rotate(turnTo(ANG[p.d], ANG[g.d], e));
        x.fillStyle = "rgba(0,0,0,.45)"; x.beginPath(); x.ellipse(C * 0.03, C * 0.05, C * 0.27, C * 0.36, 0, 0, 7); x.fill();
        x.fillStyle = "#0e1512"; for (const q of [-1, 1]) { x.beginPath(); x.ellipse(q * step * C * 0.13, q * C * 0.12, C * 0.13, C * 0.07, 0, 0, 7); x.fill(); }
        x.fillStyle = "#39506b"; x.beginPath(); x.ellipse(0, 0, C * 0.17, C * 0.33, 0, 0, 7); x.fill();
        x.fillStyle = "#4d698a"; x.beginPath(); x.ellipse(C * 0.14, C * 0.24, C * 0.14, C * 0.07, 0.2, 0, 7); x.fill();
        x.fillStyle = "#e6d9b0"; x.fillRect(C * 0.22, C * 0.19, C * 0.14, C * 0.08);
        x.fillStyle = "#1c2b3d"; x.beginPath(); x.arc(0, 0, C * 0.17, 0, 7); x.fill(); x.beginPath(); x.ellipse(C * 0.13, 0, C * 0.09, C * 0.14, 0, 0, 7); x.fill(); x.fillStyle = "#e2c25a"; x.beginPath(); x.arc(C * 0.07, 0, C * 0.035, 0, 7); x.fill();
        x.restore();
      });
      // そうじ3号
      const [rx, ry] = mid(lerp(a.x, s.x, e), lerp(a.y, s.y, e));
      x.save(); x.translate(rx, ry);
      x.fillStyle = "rgba(0,0,0,.5)"; x.beginPath(); x.arc(1, C * 0.05, C * 0.34, 0, 7); x.fill();
      x.rotate(ANG[face]);
      x.strokeStyle = "rgba(200,255,232,.7)"; x.lineWidth = 1.3; for (let n = 0; n < 5; n++) { const q = now / 90 + n * 1.257; x.beginPath(); x.moveTo(C * 0.24, -C * 0.24); x.lineTo(C * 0.24 + Math.cos(q) * C * 0.13, -C * 0.24 + Math.sin(q) * C * 0.13); x.stroke(); }
      const q = x.createRadialGradient(-C * 0.08, -C * 0.1, C * 0.02, 0, 0, C * 0.34); q.addColorStop(0, "#f7fffb"); q.addColorStop(1, "#a9bdb3"); x.fillStyle = q; x.beginPath(); x.arc(0, 0, C * 0.31, 0, 7); x.fill();
      x.fillStyle = "#16211d"; x.beginPath(); x.roundRect(C * 0.03, -C * 0.17, C * 0.17, C * 0.34, C * 0.07); x.fill();
      x.fillStyle = flash ? "#ff7a5e" : "#4dffb9"; const bl = Math.sin(now / 700) > 0.985 ? 0.2 : 1; for (const p of [-1, 1]) { x.beginPath(); x.ellipse(C * 0.115, p * C * 0.085, C * 0.035 * bl, C * 0.035, 0, 0, 7); x.fill(); }
      x.restore();
      if (flash) { x.fillStyle = `rgba(255,236,190,${0.34 * Math.max(0, 1 - (now - flash) / 700)})`; x.fillRect(0, 0, W, H); }
    }
    const LOST = [["守:おっ、また迷子か。よしよし、充電だぞ。", "師:……もとの場所に、もどされた。"], ["守:お前、さっきも、ここにいなかったか。", "我:気づかれました？", "師:機械は、疑われない。いい身分だな。"], ["守:働きものだなあ。おれも、見習わないとな。"], ["守:おれより、歩いてるよ。お前は。"], ["守:まあ、そうあわてるな。夜は、長いんだ。"]];
    let lost = 0, sat = false;
    async function act(a) {
      if (!s || $app("saying")) return;
      if (busy) { queue = a; return; }
      if (a === "!" && !L().noise) return;
      const o = M.step(s, a);
      if (D[a]) face = a;
      if (o.hit) { SND.tick(150, 0.09, 0.07); return; }
      busy = true; prev = s; s = o; t0 = performance.now();
      clean.add(s.x + "," + s.y);
      prev.g.forEach(g => prints.push({ x: g.x, y: g.y, d: g.d, t: prev.t }));
      prints = prints.filter(p => s.t - p.t < 7);
      if (a === "!") { noiseAt = { x: s.x, y: s.y, t: t0 }; SND.tick(420, 0.2, 0.35); setTimeout(() => SND.tick(360, 0.16, 0.3), 160); } else SND.tick(D[a] ? 520 : 260, 0.035, 0.06);
      if (s.g.some((g, i) => g.x !== prev.g[i].x || g.y !== prev.g[i].y)) setTimeout(() => SND.tick(110, Math.max(0.02, 0.1 - 0.014 * Math.hypot(s.g[0].x - s.x, s.g[0].y - s.y)), 0.05), 90);
      await wait(MS);
      if (s.seen) {
        flash = performance.now(); queue = null; SND.play("miss");
        await wait(700);
        const near = s.g.some(g => g.x === s.x && g.y === s.y || M.ray(L(), g.x, g.y, g.d, 4).some(([i, j]) => i === s.x && j === s.y));
        await say([...(near ? [] : ["師:カメラに映った。……守衛が、迎えに来るぞ。"]), ...LOST[lost++ % LOST.length]]);
        flash = 0;
        reset();
        return;
      }
      if (s.goal) { queue = null; SND.play("show"); await wait(500); return done(); }
      busy = false;
      if (queue) { const n = queue; queue = null; act(n); }
    }
    const $app = c => nb.$("nApp").classList.contains(c);
    function reset() { s = M.begin(k); prev = null; clean = new Set([s.x + "," + s.y]); prints = []; face = "S"; busy = false; queue = null; }
    async function floor(n) {
      k = n; busy = true;
      size(); reset();
      flr.textContent = L().name;
      bN.hidden = !L().noise;
      return new Promise(ok => (done = ok));
    }
    // さわった方向・なぞった方向へ、ひとます
    let sx, sy, moved = false;
    cv.onpointerdown = e => { sx = e.clientX; sy = e.clientY; moved = false; };
    cv.onpointermove = e => { if (sx == null || moved) return; const dx = e.clientX - sx, dy = e.clientY - sy; if (Math.max(Math.abs(dx), Math.abs(dy)) > 24) { moved = true; act(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "E" : "W") : dy > 0 ? "S" : "N"); } };
    cv.onpointerup = e => { if (sx == null) return; sx = null; if (moved || !s) return; const r = cv.getBoundingClientRect(), [cx, cy] = mid(s.x, s.y), dx = e.clientX - r.left - cx, dy = e.clientY - r.top - cy; if (Math.hypot(dx, dy) < C * 0.5) return act("."); act(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "E" : "W") : dy > 0 ? "S" : "N"); };
    cv.onpointercancel = () => (sx = null);
    bW.onclick = () => act("."); bN.onclick = () => act("!");
    const key = e => { if (!cv.isConnected) return removeEventListener("keydown", key); const a = { ArrowUp: "N", ArrowRight: "E", ArrowDown: "S", ArrowLeft: "W", w: "N", d: "E", s: "S", a: "W", " ": ".", Enter: "!" }[e.key]; if (a && !$app("saying")) { e.preventDefault(); act(a); } };
    addEventListener("keydown", key);
    const onsize = () => (cv.isConnected ? s && size() : removeEventListener("resize", onsize));
    addEventListener("resize", onsize);
    nb.mw = { act, get s() { return s; }, get busy() { return busy; }, get k() { return k; } }; // テスト用
    nb.hints(() => [
      { k: "a", h: [["師:あの守衛、ずっと同じ向きに歩いてるな。"], ["師:自販機の前で、かならず3つ止まる。……何を買うか、毎晩迷うらしい。"], ["師:外まわりで競走するな。まん中の部屋は、通り抜けられる。"]] },
      { k: "b", h: [["師:カメラは、首をふる順番が決まってる。見てろ。"], ["師:動かなくてもいい。「待つ」のも、手のうちだ。……カメラの真下は、カメラからは見えない。"], ["師:奥まった所に入って、首がそっぽを向くまで待て。通路に出るのは、それからだ。"]] },
      { k: "c", h: [["師:守衛室の前に、すわってる。……正面からは、無理だな。"], ["師:掃除機の音を出してみろ。あいつ、かならず見に来るぞ。"], ["師:右の上のほうで音を出して、守衛がこっちへ来るあいだに、下をぐるっと回って、左から上がれ。"]] },
    ][k]);
    raf = requestAnimationFrame(draw);
    let p = floor(0);
    busy = true;
    await say(["師:総務が、夜の掃除ロボットを入れた。「そうじ3号」だ。", "師:カメラがついてる。……借りるぞ。", "我:かわいい。", "師:一ます動くと、向こうも一ます動く。守衛の明かりに入ったら、連れもどされる。", "師:光ってる紙まで行け。さわった方へ動く。"]);
    busy = false;
    await p;
    await say(["我:自販機の、明細です。だれが何を買ったか、全部。", "師:業者が、置いていくやつだな。……掃除のついでに、写真を撮るロボットか。いやな時代だ。"]);
    await got("jihan");
    SND.stage(0.35);
    p = floor(1);
    busy = true;
    await say(["師:次は、総務の前の掲示板だ。夜に作業するやつの届けが、貼ってある。", "師:赤いのは、カメラだ。首をふる。", "我:守衛さんも、います。", "師:両方、よく見ろ。……急いでるやつから、捕まる。"]);
    busy = false;
    await p;
    await say(["我:夜間作業の、届です。", "師:あの夜、機械の部屋で作業するって、自分で書いてる。律儀だな。"]);
    await got("yakan");
    SND.stage(0.7);
    p = floor(2);
    busy = true;
    await say(["師:最後だ。守衛室の、中。録画の一覧がある。", "我:守衛さんが、入口に座ってます。", "師:仕事熱心だな。……こいつは、音も出せるぞ。掃除機だからな。"]);
    busy = false;
    await p;
    await say(["我:撮れました。非常階段の、カメラの記録。", "師:1時30分から、2時。……録画なし。", "我:いちばん見たいところが、ないんですね。", "師:だから、見たいんだろ。だれが止めたのか。"]);
    await got("camera");
    s = null;
    SND.stage(0);
    await say(["守:お、ここにいたのか。……お前、よく働くなあ。", "我:見つかってます。", "師:連れもどされるだけだ。……もう、撮った。", "守:よし、今日はもう終わり。おやすみ、ポチ。", "師:…………", "我:名前、つけられてますね。", "師:3号だぞ。"]);
    cancelAnimationFrame(raf);
  },
});
