// =========================================================
//  三部の写しの 3D（書き出し先：docs/3d/stage.js。tools/3d で `node build.mjs`）
//    人形は Mixamo の Y Bot（docs/3d/mannequin.glb）、動きは docs/3d/motion/*.glb
//    写しは、オレンジの光（ホログラム）でできている（2026/12/22 基本色をオレンジに）。うそを崩すたびに、体の一部ずつ「人の形」になる
//      段：1 手足 → 2 頭 → 3 体つき → 4 顔（目が入って、全身が落ち着いた白になる）
//      どこが手足・頭・体かは、頂点についている骨（skinIndex）で決める（シェーダーの中で）
//    呼び出し口：window.STAGE（init・show・human・mood・headScreen・focus・spin）
//    spin：上をスライドすると、写しが回る（はなすと、しばらくして正面へ戻る）
// =========================================================

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const HOLO = 0xff8a2e, HOLO_CRUDE = 0xffc078, HOLO_CSS = "255,122,31";
const BASE = (document.currentScript?.src || location.href).replace(/[^/]*$/, ""); // docs/3d/
const loader = new GLTFLoader();
const load = url => new Promise((res, rej) => loader.load(url, res, undefined, rej));
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = x => Math.max(0, Math.min(1, x));
const ease = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

// 骨 → 区分（0 手足・1 頭・2 体）
const regionOfBone = name => {
  const n = name.replace(/^mixamorig:?/, ""); // 読みこむと「:」が消える（mixamorigHead）
  if (n === "Neck" || n === "Head") return 1;
  if (/^(Hips|Spine|Spine1|Spine2|LeftShoulder|RightShoulder)$/.test(n)) return 2;
  return 0;
};

let renderer, scene, camera, root, model, mixer, clips = {}, current = null, headBone = null, eyes = null;
let mats = [], motes, pad, rings;
const U = {
  uTime: { value: 0 },
  uProg: { value: new THREE.Vector3(0, 0, 0) }, // 手足・頭・体の「人の形」の度合い
  uFace: { value: 0 },
  uReveal: { value: -1 }, // この高さ（m）より上は、まだ写っていない
  uGlitch: { value: 0 },
  uCrude: { value: 0 },
  uHolo: { value: new THREE.Color(HOLO) },
  uUnit: { value: 1 },
};
const st = {
  mind: null,
  prog: [0, 0, 0, 0], // 表示中の度合い（手足・頭・体・顔）
  goal: [0, 0, 0, 0],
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

function holoMaterial(base) {
  const m = new THREE.MeshStandardMaterial({ color: base, roughness: 0.62, metalness: 0.0, transparent: true, depthWrite: true });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, { uRegion: { value: new Array(64).fill(0) } });
    m.userData.shader = sh;
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uRegion[64]; uniform float uTime; uniform float uGlitch; uniform float uUnit;
        varying vec3 vReg; varying float vWY;`,
      )
      .replace(
        "#include <skinning_vertex>",
        `#include <skinning_vertex>
        vec3 reg = vec3(0.0);
        for (int k = 0; k < 4; k++) {
          float r = uRegion[int(skinIndex[k])];
          float w = skinWeight[k];
          reg += w * vec3(1.0 - step(0.5, r), step(0.5, r) * (1.0 - step(1.5, r)), step(1.5, r));
        }
        vReg = reg;
        float gl = uGlitch * step(0.82, fract(sin(floor(transformed.y / uUnit * 18.0 + uTime * 22.0)) * 43758.5));
        transformed.x += gl * 0.06 * uUnit;`,
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vWY = (modelMatrix * vec4(transformed, 1.0)).y;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform vec3 uProg; uniform float uFace; uniform float uTime; uniform float uReveal; uniform float uCrude; uniform vec3 uHolo;
        varying vec3 vReg; varying float vWY;`,
      )
      .replace(
        "#include <dithering_fragment>",
        `#include <dithering_fragment>
        float sumR = max(vReg.x + vReg.y + vReg.z, 0.001);
        float h = clamp(dot(vReg, uProg) / sumR, 0.0, 1.0);
        vec3 Vd = normalize(vViewPosition);
        float fres = pow(1.0 - clamp(abs(dot(normalize(normal), Vd)), 0.0, 1.0), 2.0);
        float scan = 0.62 + 0.38 * sin(vWY * 170.0 - uTime * 3.5);
        float flick = 0.92 + 0.08 * sin(uTime * 31.0) * sin(uTime * 7.3);
        vec3 holo = uHolo * (0.22 + fres * 2.1) * scan * flick;
        float a = clamp(0.07 + fres * 0.8, 0.0, 1.0) * (0.7 + 0.3 * scan);
        if (uCrude > 0.5) {
          float band = step(0.45, fract(vWY * 21.0 + floor(uTime * 4.0) * 0.37));
          a *= 0.35 + 0.65 * band;
          holo *= 0.6 + 0.4 * band;
        }
        // 人の形になった部分：光から、落ち着いた白へ。境目は少し光る
        vec3 solid = gl_FragColor.rgb * mix(vec3(0.93, 0.95, 0.96), vec3(1.0, 0.975, 0.955), uFace);
        float seam = smoothstep(0.0, 0.5, h) * (1.0 - smoothstep(0.5, 1.0, h));
        vec3 col = mix(holo, solid, h) + uHolo * seam * 0.6;
        float alpha = mix(a, 1.0, h);
        float edge = uReveal - vWY;
        if (edge < 0.0) discard;
        col += uHolo * smoothstep(0.08, 0.0, edge) * 2.2;
        alpha = max(alpha, smoothstep(0.08, 0.0, edge));
        gl_FragColor = vec4(col, alpha);`,
      );
  };
  mats.push(m);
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

  const gltf = await load(BASE + "mannequin.glb");
  model = gltf.scene;
  root = new THREE.Group();
  scene.add(root);
  root.add(model);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  const scale = 1.72 / (box.max.y - box.min.y);
  model.scale.multiplyScalar(scale);
  model.position.y = -box.min.y * scale;
  U.uUnit.value = 1 / scale;
  model.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const joints = o.name.includes("Joints");
    o.material = holoMaterial(joints ? 0x9aa3a8 : 0xe9ecee);
    o.frustumCulled = false;
    const reg = o.skeleton.bones.map(b => regionOfBone(b.name));
    o.material.userData.region = reg;
    const set = () => {
      const sh = o.material.userData.shader;
      if (sh) for (let i = 0; i < reg.length; i++) sh.uniforms.uRegion.value[i] = reg[i];
    };
    o.onBeforeRender = set;
  });
  model.traverse(o => {
    if (o.isBone && /^mixamorig:?Head$/.test(o.name)) headBone = o;
  });
  mixer = new THREE.AnimationMixer(model);
  addEyes();
  requestAnimationFrame(loop);
}

// 目：顔の段で、ふっと入る（Y Bot には顔がない）
function addEyes() {
  model.updateMatrixWorld(true);
  const hp = new THREE.Vector3();
  headBone.getWorldPosition(hp);
  const mat = new THREE.MeshBasicMaterial({ color: 0x0b1214, transparent: true, opacity: 0 });
  eyes = new THREE.Group();
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 12, 8), mat);
    const wp = new THREE.Vector3(hp.x + sx * 0.031, hp.y + 0.075, hp.z + 0.083);
    headBone.worldToLocal(wp);
    e.position.copy(wp);
    e.scale.setScalar(1 / headBone.getWorldScale(new THREE.Vector3()).x);
    headBone.add(e);
  }
  eyes.userData.mat = mat;
}

async function clip(name) {
  if (!clips[name]) clips[name] = (await load(`${BASE}motion/${name}.glb`)).animations[0];
  return clips[name];
}
async function play(name, fade = 0.6) {
  if (!name) return;
  const c = await clip(name);
  const a = mixer.clipAction(c);
  if (current === a) return;
  a.reset().setEffectiveWeight(1).play();
  if (current) current.crossFadeTo(a, fade, false);
  current = a;
}

// 写しを出す：前の写しを消して、T ポーズのまま下から写しとり、動きに入る
async function show(id, opt = {}) {
  st.minds[id] ||= { n: 0 };
  const prev = st.mind;
  st.mind = id;
  st.motions = opt.motions || {};
  if (prev) await tween(U.uReveal, U.uReveal.value, -0.1, 520);
  // 段をそのまま写す
  const n = st.minds[id].n;
  st.goal = [n >= 1, n >= 2, n >= 3, n >= 4].map(Number);
  st.prog = [...st.goal];
  U.uCrude.value = opt.crude ? 1 : 0;
  U.uHolo.value.set(opt.crude ? HOLO_CRUDE : HOLO);
  // T ポーズ（動きを止めて、骨を元の形に）
  mixer.stopAllAction();
  current = null;
  model.traverse(o => o.isSkinnedMesh && o.skeleton.pose());
  await clip(st.motions.calm);
  U.uGlitch.value = 0.6;
  await tween(U.uReveal, -0.1, 2.05, opt.fast ? 700 : 1500, t => (U.uGlitch.value = 0.6 * (1 - t)));
  await wait(opt.fast ? 120 : 380);
  await play(st.motions.calm, 0.9);
}

function human(n) {
  if (!st.mind) return;
  st.minds[st.mind].n = n;
  st.goal = [n >= 1, n >= 2, n >= 3, n >= 4].map(Number);
  st.glitch = 1;
  st.camZGoal = 3.75;
  setTimeout(() => (st.camZGoal = 4.3), 1800);
}

// 気分：lie（うそ。顔がひきつる）・press（問いつめられる）・blind（予測の外。固まる）・break（崩れる）・calm・final
function mood(m) {
  const M = st.motions;
  if (m === "lie") st.twitch = 1;
  if (m === "press") { play(M.guard || M.calm, 0.4); back(4200); }
  if (m === "blind") { st.freezeUntil = performance.now() + 1700; st.glitch = 0.9; }
  if (m === "break") { st.glitch = 1.2; play(M.hurt || M.guard || M.calm, 0.25); back(3200); st.camZGoal = 3.7; setTimeout(() => (st.camZGoal = 4.3), 1500); }
  if (m === "show") { st.glitch = 0.35; }
  if (m === "calm") play(M.calm, 0.8);
  if (m === "final") { clearTimeout(st.motionBack); play(M.final || M.calm, 1.2); }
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
  if (!headBone) return null;
  const p = new THREE.Vector3();
  headBone.getWorldPosition(p);
  p.y += 0.12;
  p.project(camera);
  const c = renderer.domElement;
  return { x: ((p.x + 1) / 2) * c.clientWidth, y: ((1 - p.y) / 2) * c.clientHeight };
}

const wait = ms => new Promise(r => setTimeout(r, ms));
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
  if (mixer) mixer.update(now < st.freezeUntil ? 0 : dt);
  // うそ：首が、ひくっと動く
  if (headBone && st.twitch > 0.001) {
    headBone.rotation.y += Math.sin(now * 0.045) * 0.09 * st.twitch;
    headBone.rotation.x += Math.sin(now * 0.031) * 0.05 * st.twitch;
    st.twitch *= Math.pow(0.04, dt);
  }
  // 人の形の度合いを、ゆっくり目標へ
  for (let i = 0; i < 4; i++) st.prog[i] = lerp(st.prog[i], st.goal[i], 1 - Math.pow(0.12, dt));
  U.uProg.value.set(st.prog[0], st.prog[1], st.prog[2]);
  U.uFace.value = st.prog[3];
  if (eyes) eyes.userData.mat.opacity = clamp01((st.prog[3] - 0.4) / 0.6);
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
