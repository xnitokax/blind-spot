// =========================================================
//  三部の写しの 3D（書き出し先：docs/3d/stage.js。tools/3d で `node build.mjs`）
//    写しは、オレンジの光（ホログラム）でできている（2026/12/22 基本色をオレンジに）
//    うそを崩すたびに、全身がいっしょに切りかわって、鮮明になっていく（2026/12/22 nitoka
//    「部位が段階的に開放じゃなくて、全体がどんどん切り替わる想定だった。最初は荒い感じのなにかだったり、
//      いろいろ取ってきたじゃん？それが切り替わってより鮮明になってく」）
//      段0 目じるしの人（docs/3d/marker.glb）：目じるしの点だけが光る、荒いなにか
//      段1 白い人形（mannequin.glb）の荒い光：頂点が格子に寄ってカクカク、光が途切れる
//      段2 白い人形の、鮮明な光
//      段3 白い人形（光がほとんど抜けて、白い人の形）
//      段4 人（写しごとに決める。人の人形はまだない（Meshy などで作る）ので、今は白い人形がくっきりするだけ。
//          人形を足したら FILES に足し、台本の figure で名前を指す。白黒の写真のような質感で、最後に色がにじむ）
//    人形は Mixamo のもの。骨の名前が同じなので、同じ動き（docs/3d/motion/*.glb）がどれにも使える
//    人形の作り方は tools/3d/figures.mjs の先頭
//    呼び出し口：window.STAGE（init・show・human・mood・headScreen・focus・spin）
//    spin：上をスライドすると、写しが回る（はなすと、しばらくして正面へ戻る）
// =========================================================

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const HOLO = 0xff8a2e, HOLO_CRUDE = 0xffc078, HOLO_CSS = "255,138,46";
const BASE = (document.currentScript?.src || location.href).replace(/[^/]*$/, ""); // docs/3d/
const loader = new GLTFLoader();
const load = url => new Promise((res, rej) => loader.load(url, res, undefined, rej));
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = x => Math.max(0, Math.min(1, x));
const ease = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const wait = ms => new Promise(r => setTimeout(r, ms));

// 段ごとの見え方（全身がいっしょに切りかわる）
//   fig：人形（human は写しごとの「人」）　rough：光の荒さ　grid：形の荒さ（頂点を寄せる格子の幅 m）　solid：光 → 白　dots：目じるしの点だけ光る
const LOOK = [
  { fig: "marker", rough: 1.0, grid: 0.06, solid: 0, dots: 1 },
  { fig: "ybot", rough: 0.8, grid: 0.022, solid: 0, dots: 0 },
  { fig: "ybot", rough: 0.12, grid: 0, solid: 0.08, dots: 0 },
  { fig: "ybot", rough: 0, grid: 0, solid: 0.88, dots: 0 },
  { fig: "human", rough: 0, grid: 0, solid: 1, dots: 0 },
];
const FILES = { marker: "marker.glb", ybot: "mannequin.glb" };

let renderer, scene, camera, root, motes, pad, rings;
const figs = {}; // 名前 → { group, mixer, head, meshes, current, currentName }
let active = null;
const clips = {};
const U = {
  uTime: { value: 0 },
  uRough: { value: 1 },
  uGrid: { value: 0.06 },
  uSolid: { value: 0 },
  uDots: { value: 1 },
  uColor: { value: 0 },
  uReveal: { value: -1 }, // この高さ（m）より上は、まだ写っていない
  uGlitch: { value: 0 },
  uCrude: { value: 0 },
  uHolo: { value: new THREE.Color(HOLO) },
};
const st = {
  mind: null,
  opt: {},
  look: { rough: 1, grid: 0.06, solid: 0, dots: 1 },
  goal: { rough: 1, grid: 0.06, solid: 0, dots: 1 },
  glitch: 0,
  twitch: 0,
  freezeUntil: 0,
  camZ: 4.3,
  camZGoal: 4.3,
  lookY: 1.24,
  lookYGoal: 1.24,
  motionBack: null,
  motions: {},
  minds: {}, // 写しごとの段
  yaw: 0, // スライドで回す
  yawVel: 0,
  dragging: false,
  lastSpin: 0,
};

// ---------------- 頂点：乱れ（横にずれる）と、荒さ（格子に寄る） ----------------
const VERT_HEAD = `uniform float uTime; uniform float uGlitch; uniform float uUnit; uniform float uGrid;
  varying float vWY;`;
const VERT_SKIN = `
  float gl = uGlitch * step(0.82, fract(sin(floor(transformed.y / uUnit * 18.0 + uTime * 22.0)) * 43758.5));
  transformed.x += gl * 0.06 * uUnit;
  float gq = uGrid * uUnit;
  if (gq > 0.0001) transformed = mix(transformed, floor(transformed / gq + 0.5) * gq, 0.9);`;
const VERT_PROJ = `vWY = (modelMatrix * vec4(transformed, 1.0)).y;`;
function patchVertex(sh) {
  sh.vertexShader = sh.vertexShader
    .replace("#include <common>", `#include <common>\n${VERT_HEAD}`)
    .replace("#include <skinning_vertex>", `#include <skinning_vertex>\n${VERT_SKIN}`)
    .replace("#include <project_vertex>", `#include <project_vertex>\n${VERT_PROJ}`);
}

function holoMaterial(map, unit) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, map: map || null, roughness: 0.6, metalness: 0.0, transparent: true, depthWrite: true });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, { uUnit: unit });
    patchVertex(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uTime; uniform float uReveal; uniform float uCrude; uniform vec3 uHolo;
        uniform float uRough; uniform float uSolid; uniform float uDots; uniform float uColor;
        varying float vWY;`,
      )
      .replace(
        "#include <dithering_fragment>",
        `#include <dithering_fragment>
        vec3 Vd = normalize(vViewPosition);
        float fres = pow(1.0 - clamp(abs(dot(normalize(normal), Vd)), 0.0, 1.0), 2.0);
        // 光（ホログラム）：荒いほど、走査線が太く、ちらつき、横の帯が抜け落ちる
        float rr = clamp(uRough + uCrude * 0.55 * (1.0 - uSolid), 0.0, 1.0);
        float scan = 0.62 + 0.38 * sin(vWY * mix(170.0, 70.0, rr) - uTime * 3.5);
        float flick = 1.0 - (0.06 + 0.4 * rr) * (0.5 + 0.5 * sin(uTime * 31.0) * sin(uTime * 7.3));
        vec3 holo = uHolo * (0.22 + fres * 2.1) * scan * flick;
        float a = clamp(0.07 + fres * 0.8, 0.0, 1.0) * (0.7 + 0.3 * scan);
        float band = step(0.55 * rr, fract(vWY * 19.0 + floor(uTime * 6.0) * 0.37));
        a *= mix(1.0, band, rr);
        holo *= mix(1.0, 0.45 + 0.55 * band, rr);
        // 目じるしの点だけ光る（目じるしの人の模様の、赤い玉）
        #ifdef USE_MAP
          vec3 tx = texture2D(map, vMapUv).rgb;
          float mk = smoothstep(0.45, 0.62, (tx.r - tx.g) / max(tx.r, 0.02)) * step(0.12, tx.r);
        #else
          float mk = 0.0;
        #endif
        holo = mix(holo, uHolo * (5.0 * mk + 0.16 + fres * 1.5) * flick * (0.5 + 0.5 * band), uDots);
        a = mix(a, max(mk, 0.1 + fres * 0.55) * (0.5 + 0.5 * band), uDots);
        // 白い人の形：明るさだけの、白黒の写真のような質感。uColor で模様の色がにじむ
        vec3 lit = gl_FragColor.rgb;
        float gray = dot(lit, vec3(0.3, 0.59, 0.11));
        vec3 solid = mix(vec3(gray * 1.15 + 0.03) * vec3(1.03, 1.0, 0.96), lit * 1.15, uColor);
        vec3 col = mix(holo, solid, uSolid) + uHolo * fres * 1.4 * uSolid * (1.0 - uSolid);
        float alpha = mix(a, 1.0, uSolid);
        float edge = uReveal - vWY;
        if (edge < 0.0) discard;
        col += uHolo * smoothstep(0.08, 0.0, edge) * 2.2;
        alpha = max(alpha, smoothstep(0.08, 0.0, edge));
        gl_FragColor = vec4(col, alpha);`,
      );
  };
  return m;
}
// 深さだけを先に書く（体の中の継ぎ目の球が、透けて見えないように）
function depthMaterial(unit) {
  const m = new THREE.MeshBasicMaterial({ colorWrite: false });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, { uUnit: unit });
    patchVertex(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform float uReveal; varying float vWY;`)
      .replace("void main() {", "void main() {\n  if (vWY > uReveal) discard;");
  };
  return m;
}

function padTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(128, 128, 4, 128, 128, 128);
  grd.addColorStop(0, `rgba(${HOLO_CSS},0.55)`);
  grd.addColorStop(0.35, `rgba(${HOLO_CSS},0.16)`);
  grd.addColorStop(1, `rgba(${HOLO_CSS},0)`);
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}
function dotTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.4, "rgba(255,255,255,0.35)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function buildWorld() {
  // 足もとの光と、同心の輪
  pad = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: padTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.002;
  scene.add(pad);
  rings = new THREE.Group();
  for (const [r, o] of [[0.55, 0.5], [0.9, 0.28], [1.4, 0.16], [2.2, 0.08]]) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r, r + 0.008, 128),
      new THREE.MeshBasicMaterial({ color: HOLO, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.003;
    rings.add(ring);
  }
  // 目盛り（輪の上の刻み）
  const ticks = [];
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2, r0 = 0.9, r1 = i % 6 ? 0.94 : 1.0;
    ticks.push(Math.cos(a) * r0, 0.004, Math.sin(a) * r0, Math.cos(a) * r1, 0.004, Math.sin(a) * r1);
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute("position", new THREE.Float32BufferAttribute(ticks, 3));
  rings.add(new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: HOLO, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending })));
  scene.add(rings);
  // 遠くの床の格子（霧に溶ける）
  const grid = new THREE.GridHelper(30, 60, 0x3a2416, 0x1c120c);
  grid.material.transparent = true;
  grid.material.opacity = 0.5;
  scene.add(grid);
  // 立ちのぼる光の粒（データ）
  const N = 260, pos = new Float32Array(N * 3), spd = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2, r = 0.25 + Math.pow(Math.random(), 0.7) * 1.8;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = Math.random() * 2.6;
    pos[i * 3 + 2] = Math.sin(a) * r;
    spd[i] = 0.05 + Math.random() * 0.14;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  motes = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.028, map: dotTexture(), color: HOLO, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  motes.userData.spd = spd;
  scene.add(motes);
  // 光
  scene.add(new THREE.HemisphereLight(0xfff1e6, 0x140c08, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.0);
  key.position.set(1.4, 3.2, 2.6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(HOLO, 1.6);
  rim.position.set(-2.2, 2.0, -2.4);
  scene.add(rim);
}

// 人形を読みこんで、1.72m にそろえ、光の材質にする
async function loadFig(name) {
  const gltf = await load(BASE + FILES[name]);
  const model = gltf.scene;
  const group = new THREE.Group();
  group.add(model);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  const scale = 1.72 / (box.max.y - box.min.y);
  model.scale.multiplyScalar(scale);
  model.position.y = -box.min.y * scale;
  const unit = { value: 1 / scale };
  const fig = { name, group, model, head: null, pre: [], current: null, currentName: null };
  const skinned = [];
  model.traverse(o => o.isSkinnedMesh && skinned.push(o));
  for (const o of skinned) {
    const map = o.material?.map || null;
    o.material = holoMaterial(map, unit);
    o.frustumCulled = false;
    o.renderOrder = 2;
    // 深さだけを書く写し（同じ骨で動く）
    const d = new THREE.SkinnedMesh(o.geometry, depthMaterial(unit));
    d.bind(o.skeleton, o.bindMatrix);
    d.frustumCulled = false;
    d.renderOrder = 1;
    o.parent.add(d);
    fig.pre.push(d);
  }
  model.traverse(o => {
    if (o.isBone && /^mixamorig:?Head$/.test(o.name)) fig.head = o;
  });
  fig.mixer = new THREE.AnimationMixer(model);
  group.visible = false;
  root.add(group);
  figs[name] = fig;
}

async function init(container) {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  container.appendChild(renderer.domElement);
  scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0a0605, 4.5, 13);
  camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
  const resize = () => {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(container);
  resize();
  buildWorld();
  root = new THREE.Group();
  scene.add(root);
  await Promise.all(Object.keys(FILES).map(loadFig));
  requestAnimationFrame(loop);
}

// ---------------- 動き ----------------
async function clip(name) {
  if (!clips[name]) clips[name] = (await load(`${BASE}motion/${name}.glb`)).animations[0];
  return clips[name];
}
async function play(name, fade = 0.6, fig = active) {
  if (!name || !fig) return;
  const c = await clip(name);
  const a = fig.mixer.clipAction(c);
  if (fig.current === a) return;
  a.reset().setEffectiveWeight(1).play();
  if (fig.current && fade > 0) fig.current.crossFadeTo(a, fade, false);
  else if (fig.current) fig.current.stop();
  fig.current = a;
  fig.currentName = name;
}

// ---------------- 段 ----------------
const figOf = n => {
  const f = LOOK[n].fig;
  return figs[f === "human" ? st.opt.human || "ybot" : f];
};
function setGoal(n, now) {
  const L = LOOK[n];
  st.goal = { rough: L.rough, grid: L.grid, solid: L.solid, dots: L.dots };
  if (now) st.look = { ...st.goal };
}
function activate(fig) {
  for (const f of Object.values(figs)) f.group.visible = f === fig;
  active = fig;
}

// 写しを出す：前の写しを消して、T ポーズのまま下から写しとり、動きに入る
async function show(id, opt = {}) {
  st.minds[id] = { n: opt.n || 0 };
  const prev = st.mind;
  st.mind = id;
  st.opt = opt;
  st.motions = opt.motions || {};
  if (prev) await tween(U.uReveal, U.uReveal.value, -0.1, 520);
  const n = st.minds[id].n;
  setGoal(n, true);
  U.uColor.value = 0;
  U.uCrude.value = opt.crude ? 1 : 0;
  U.uHolo.value.set(opt.crude ? HOLO_CRUDE : HOLO);
  // T ポーズ（動きを止めて、骨を元の形に）
  for (const f of Object.values(figs)) {
    f.mixer.stopAllAction();
    f.current = null;
    f.currentName = null;
    f.model.traverse(o => o.isSkinnedMesh && o.skeleton.pose());
  }
  activate(figOf(n));
  await clip(st.motions.calm);
  U.uGlitch.value = 0.6;
  await tween(U.uReveal, -0.1, 2.05, opt.fast ? 700 : 1500, t => (U.uGlitch.value = 0.6 * (1 - t)));
  await wait(opt.fast ? 120 : 380);
  await play(st.motions.calm, 0.9);
}

// 段が上がる：全身が一瞬乱れて、写し直される（人形が変わるときは、上から消えて、新しい人形を下から写す）
async function human(n) {
  if (!st.mind || st.minds[st.mind].n === n) return;
  st.minds[st.mind].n = n;
  const next = figOf(n);
  st.glitch = 1.5;
  st.camZGoal = 3.75;
  setTimeout(() => (st.camZGoal = 4.3), 1800);
  if (next === active) return setGoal(n);
  const from = active, name = from.currentName || st.motions.calm, time = from.current?.time || 0;
  await tween(U.uReveal, 2.05, -0.1, 360);
  activate(next);
  setGoal(n, true);
  await play(name, 0, next);
  if (next.current) next.current.time = time;
  await tween(U.uReveal, -0.1, 2.05, 900, t => (U.uGlitch.value = 0.8 * (1 - t)));
}

// 気分：lie（うそ。顔がひきつる）・press（問いつめられる）・blind（予測の外。固まる）・break（崩れる）・stare（見返す）・calm・final
function mood(m) {
  const M = st.motions;
  if (m === "lie") st.twitch = 1;
  if (m === "press") { play(M.guard || M.calm, 0.4); back(4200); }
  if (m === "blind") { st.freezeUntil = performance.now() + 1700; st.glitch = 0.9; }
  if (m === "break") { st.glitch = 1.2; play(M.hurt || M.guard || M.calm, 0.25); back(3200); st.camZGoal = 3.7; setTimeout(() => (st.camZGoal = 4.3), 1500); }
  if (m === "show") { st.glitch = 0.35; }
  // stare：外したとき。写しが正面に向き直って、こちらに寄ってくる（視線。見返される）
  if (m === "stare") { st.yawVel = 0; st.lastSpin = 0; st.glitch = 0.5; st.camZGoal = 3.55; st.lookYGoal = 1.42; setTimeout(() => { st.camZGoal = 4.3; st.lookYGoal = 1.24; }, 1400); }
  if (m === "calm") play(M.calm, 0.8);
  if (m === "final") {
    clearTimeout(st.motionBack);
    play(M.final || M.calm, 1.2);
    // 最後の一瞬だけ、色がにじむ（模様のある人形のとき）
    setTimeout(() => tween(U.uColor, 0, 0.85, 2600).then(() => wait(1400)).then(() => tween(U.uColor, 0.85, 0.25, 2200)), 1800);
  }
}
function back(ms) {
  clearTimeout(st.motionBack);
  st.motionBack = setTimeout(() => play(st.motions.calm, 1.0), ms);
}
// スライドで回す：dx は動かした量（px）。end で、はなした勢いのまま少し回って、しばらくして正面へ戻る
function spin(dx, end) {
  if (end) { st.dragging = false; st.lastSpin = performance.now(); return; }
  st.dragging = true;
  const d = dx * 0.011;
  st.yaw += d;
  st.yawVel = d / 0.016;
  st.lastSpin = performance.now();
}
function focus(on) {
  st.camZGoal = on ? 3.8 : 4.3;
  st.lookYGoal = on ? 1.34 : 1.24;
}
// 頭の位置（画面の座標。先読みの吹き出しを置く）
function headScreen() {
  const head = active?.head;
  if (!head) return null;
  const p = new THREE.Vector3();
  head.getWorldPosition(p);
  p.y += 0.12;
  p.project(camera);
  const c = renderer.domElement;
  return { x: ((p.x + 1) / 2) * c.clientWidth, y: ((1 - p.y) / 2) * c.clientHeight };
}

function tween(u, a, b, ms, each) {
  return new Promise(res => {
    const t0 = performance.now();
    const step = () => {
      const t = clamp01((performance.now() - t0) / ms);
      u.value = lerp(a, b, ease(t));
      each && each(t);
      if (t < 1) requestAnimationFrame(step);
      else res();
    };
    step();
  });
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  U.uTime.value += dt;
  // 動き（予測の外では、止まる）
  if (active) active.mixer.update(now < st.freezeUntil ? 0 : dt);
  // うそ：首が、ひくっと動く
  const head = active?.head;
  if (head && st.twitch > 0.001) {
    head.rotation.y += Math.sin(now * 0.045) * 0.09 * st.twitch;
    head.rotation.x += Math.sin(now * 0.031) * 0.05 * st.twitch;
    st.twitch *= Math.pow(0.04, dt);
  }
  // 見え方を、ゆっくり目標へ
  const k = 1 - Math.pow(0.15, dt);
  for (const key of ["rough", "grid", "solid", "dots"]) st.look[key] = lerp(st.look[key], st.goal[key], k);
  U.uRough.value = st.look.rough;
  U.uGrid.value = st.look.grid;
  U.uSolid.value = st.look.solid;
  U.uDots.value = st.look.dots;
  // 深さの先書きは、点だけの段では使わない（床が体の形に抜けて見えるので）
  if (active) for (const d of active.pre) d.visible = st.look.dots < 0.5;
  // 乱れ
  st.glitch *= Math.pow(0.08, dt);
  U.uGlitch.value = Math.max(U.uGlitch.value * Math.pow(0.05, dt), st.glitch * (now < st.freezeUntil ? 1 : 0.6));
  // 光の粒
  if (motes) {
    const p = motes.geometry.attributes.position, s = motes.userData.spd;
    for (let i = 0; i < s.length; i++) {
      let y = p.getY(i) + s[i] * dt;
      if (y > 2.6) y = 0;
      p.setY(i, y);
    }
    p.needsUpdate = true;
    motes.rotation.y += dt * 0.03;
  }
  if (rings) rings.rotation.y -= dt * 0.05;
  // 回す：はなしたあとは勢いが弱まり、2.5秒さわらなければ正面へ
  if (!st.dragging) {
    st.yaw += st.yawVel * dt;
    st.yawVel *= Math.pow(0.04, dt);
    if (now - st.lastSpin > 2500) {
      const wrap = Math.atan2(Math.sin(st.yaw), Math.cos(st.yaw));
      st.yaw = lerp(wrap, 0, 1 - Math.pow(0.25, dt));
    }
  }
  if (root) root.rotation.y = st.yaw;
  // カメラ：ゆっくり漂う
  st.camZ = lerp(st.camZ, st.camZGoal, 1 - Math.pow(0.2, dt));
  st.lookY = lerp(st.lookY, st.lookYGoal, 1 - Math.pow(0.2, dt));
  const t = U.uTime.value;
  camera.position.set(Math.sin(t * 0.13) * 0.1, 1.4 + Math.sin(t * 0.21) * 0.025, st.camZ);
  camera.lookAt(0, st.lookY, 0);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

window.STAGE = { init, show, human, mood, focus, headScreen, spin };
