// =========================================================
//  三部の写しの 3D・2つ目の作り（書き出し先：docs/3d/slice.js。tools/3d で `node build.mjs`）
//    2026/12/27 試作の作り直し（nitoka「シックな最先端なオシャレな感じで」「オレンジが基調」「break って感じも全部1から」）
//    写しは、体を水平に切った「線」だけで描く。明るい所ほど線が太い（版画のような陰影）
//    うそを崩すたびに、線の数が増えて、全身がいっしょに鮮明になる（途切れた数十本 → 白い人の形）
//    呼び出し口：window.SLICE（init・show・hide・res・freeze・cut・sweep・mood・stare・zoom・spin・view）
//      res(r)     … 細かさ 0〜1（すぐ変える）
//      cut(r)     … 体が横にずれて割れ、下から上へ線が走って、細かさ r に描き直される
//      view(x, y) … 写しを画面のどこに置くか（中心からのずれ。画面の幅・高さに対する割合）
// =========================================================
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const BASE = (document.currentScript?.src || location.href).replace(/[^/]*$/, "");
const loader = new GLTFLoader();
const load = u => new Promise((ok, ng) => loader.load(u, ok, undefined, ng));
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = x => Math.max(0, Math.min(1, x));
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const U = {
  uTime: { value: 0 },
  uA: { value: 0 }, // 前の細かさ
  uB: { value: 0 }, // 新しい細かさ（uSweep より下）
  uSweep: { value: 3 }, // 描き直しの線の高さ（m）
  uTop: { value: -0.2 }, // この高さより上は、まだ写っていない
  uEdge: { value: 0 }, // 走る線の明るさ
  uWave: { value: 0 }, // 線の乱れ（動揺）
};
const P = {
  tMap: { value: null },
  uTime: U.uTime,
  uShear: { value: 0 },
  uSeed: { value: 0 },
  uDim: { value: 1 },
  uGlow: { value: new THREE.Vector2(0.5, 0.6) },
  uPx: { value: new THREE.Vector2(1, 1) },
  uBand: { value: 0.2 }, // うしろの斜めの帯の濃さ（鮮明になるほど濃い）
};
const st = { frozen: 0, camZ: 5.1, camZGoal: 5.1, lookY: 1.27, lookYGoal: 1.27, bow: 0, bowGoal: 0, shake: 0, shakeGoal: 0, stare: 0, stareGoal: 0, yaw: 0, vel: 0, drag: false, last: 0, vx: 0, vy: 0, back: null, calm: "idle_neutral" };
let renderer, scene, camera, root, mixer, model, target, post, postCam, el;
let current = null, head = null, neck = null, spine = null;
const clips = {};

const VERT = `
  #include <common>
  #include <skinning_pars_vertex>
  varying vec3 vW; varying vec3 vN; varying vec3 vV;
  void main() {
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vec4 w = modelMatrix * vec4(transformed, 1.0);
    vW = w.xyz;
    vN = normalize(mat3(modelMatrix) * objectNormal);
    vV = normalize(cameraPosition - w.xyz);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const FRAG = `
  uniform float uTime, uA, uB, uSweep, uTop, uEdge, uWave;
  varying vec3 vW; varying vec3 vN; varying vec3 vV;
  float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    if (vW.y > uTop) discard;
    float r = vW.y < uSweep ? uB : uA;
    vec3 n = normalize(vN);
    if (!gl_FrontFacing) n = -n;
    // 光：左上の白い光と、右うしろのオレンジの光。陰は深く落とす
    float key = pow(max(dot(n, normalize(vec3(-0.62, 0.55, 0.72))), 0.0), 1.35);
    float rim = pow(max(dot(n, normalize(vec3(0.92, 0.18, -0.42))), 0.0), 1.1);
    float fr = pow(1.0 - max(dot(n, normalize(vV)), 0.0), 2.6);
    float lum = clamp(key * 0.95 + rim * 0.75 + fr * 0.35 + 0.05, 0.0, 1.0);
    // 切る面は少し傾ける（丸みが出る）
    float dens = mix(46.0, 235.0, pow(r, 1.3));
    float wob = sin(vW.x * 21.0 + uTime * 2.1) * sin(vW.y * 9.0 - uTime * 1.3);
    float s = (vW.y + vW.z * 0.34 + wob * (0.0025 + 0.03 * uWave)) * dens;
    float fw = max(fwidth(s), 1e-4);
    float d = abs(fract(s) - 0.5) / fw;            // 線の中心からの距離（画素）
    float half_ = 0.5 / fw;                        // 線の間隔の半分（画素）
    float th = mix(0.3, half_ * 0.74, pow(smoothstep(0.04, 1.0, lum), 1.35)) * mix(0.5, 1.0, r);
    float line = 1.0 - smoothstep(th - 0.55, th + 0.55, d);
    // 荒いうちは、線が途切れる
    float cell = floor(s);
    float ang = atan(vW.x, vW.z + 0.02);
    float dash = h2(vec2(cell, floor(ang * (5.0 + 5.0 * h1(cell)) + h1(cell + 3.0) * 9.0 + uTime * (h1(cell + 7.0) - 0.5) * 1.6)));
    float gap = mix(0.52, 0.0, smoothstep(0.0, 0.55, r));
    line *= step(gap, dash);
    vec3 orange = vec3(1.0, 0.42, 0.09), white = vec3(1.0, 0.94, 0.87);
    vec3 col = mix(orange, white, clamp(key * 1.25 * smoothstep(0.05, 0.75, r) + key * 0.2, 0.0, 1.0));
    float bright = mix(0.5, 1.05, lum) * mix(0.8, 1.0, r);
    vec3 body = vec3(0.020, 0.016, 0.013) + vec3(0.03, 0.013, 0.004) * fr;
    vec3 c = mix(body, col * bright, line);
    // ほぼ全部そろうと、線のあいだも埋まって、白い肌のような面になる
    float fill = smoothstep(0.86, 1.0, r);
    vec3 skin = white * (key * 0.92 + 0.03) + orange * (rim * 0.8 + fr * 0.16);
    c = mix(c, skin * (0.86 + 0.14 * line), fill * 0.88);
    // 走る線
    float e = abs(vW.y - uSweep) , t = abs(vW.y - uTop);
    c += (orange * 1.6 + 0.35) * uEdge * exp(-e * e * 9000.0);
    c += (orange * 1.6 + 0.35) * exp(-t * t * 9000.0) * step(uTop, 1.95);
    gl_FragColor = vec4(c, 1.0);
  }`;
const POST = `
  uniform sampler2D tMap; uniform float uTime, uShear, uSeed, uDim; uniform vec2 uGlow, uPx; uniform float uBand;
  varying vec2 vUv;
  float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  void main() {
    vec2 uv = vUv;
    // 割れる：太さのちがう横の帯ごとに、左右へずれる
    float y = uv.y * 13.0 + h1(uSeed) * 7.0;
    float slab = floor(y + 0.35 * sin(y * 2.3 + uSeed));
    float k = (h1(slab + uSeed * 3.1) - 0.5);
    float off = sign(k) * pow(abs(k) * 2.0, 1.4) * uShear;
    uv.x += off;
    vec4 a = texture2D(tMap, uv);
    vec3 c = a.rgb * a.a;
    // にじみ：横に薄く流れる
    vec3 g = vec3(0.0);
    for (int i = 1; i <= 6; i++) {
      float o = float(i) * float(i) * 1.7 * uPx.x * (1.0 + abs(off) * 22.0);
      vec4 p = texture2D(tMap, uv + vec2(o, 0.0)), q = texture2D(tMap, uv - vec2(o, 0.0));
      g += (p.rgb * p.a + q.rgb * q.a) / (float(i) + 1.5);
    }
    c += g * vec3(0.12, 0.07, 0.04);
    // 背景：ほとんど黒。写しのうしろに、ごく薄い暖かい光
    vec2 b = (vUv - uGlow) * vec2(uPx.y / uPx.x, 1.0);
    vec3 bg = vec3(0.030, 0.027, 0.026) + vec3(0.062, 0.027, 0.009) * exp(-dot(b, b) * 7.0);
    // うしろを斜めに横切る帯と、細い斜線
    vec2 q = (vUv - uGlow) * vec2(uPx.y / uPx.x, 1.0);
    float along = q.x * 0.99 + q.y * 0.14, acr = q.y - q.x * 0.14 + 0.03, aa = uPx.y * 1.2;
    float fade_ = smoothstep(0.95, 0.1, abs(along));
    float band = smoothstep(0.105 + aa, 0.105, abs(acr)) + (smoothstep(aa * 1.6, aa * 0.6, abs(abs(acr) - 0.118)));
    float hatch = 0.55 + 0.45 * step(0.5, fract((q.x + q.y * 0.5) * 34.0 - uTime * 0.12));
    bg += vec3(0.62, 0.20, 0.035) * band * hatch * fade_ * uBand;
    bg += vec3(0.05, 0.02, 0.007) * smoothstep(0.93, 1.0, fract((q.x + q.y * 0.47) * 15.0)) * (0.4 + 0.6 * vUv.y);
    c = bg * (1.0 - a.a) + c;
    c *= uDim;
    c += (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.016;
    gl_FragColor = vec4(c, 1.0);
  }`;

async function clip(name) {
  return (clips[name] ||= (await load(`${BASE}motion/${name}.glb`)).animations[0]);
}
async function play(name, fade = 0.8) {
  const a = mixer.clipAction(await clip(name));
  if (current === a) return;
  a.reset().setEffectiveWeight(1).play();
  if (current) current.crossFadeTo(a, fade, false);
  current = a;
}
function back(ms) {
  clearTimeout(st.back);
  st.back = setTimeout(() => play(st.calm, 1.2), ms);
}

async function init(container) {
  el = container;
  renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.autoClear = true;
  container.appendChild(renderer.domElement);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(17, 1, 0.1, 40);
  target = new THREE.WebGLRenderTarget(4, 4, { samples: 4 });
  P.tMap.value = target.texture;
  post = new THREE.Scene();
  postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  post.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: P, vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: POST, depthTest: false })));
  new ResizeObserver(resize).observe(container);

  const gltf = await load(BASE + "mannequin.glb");
  model = gltf.scene;
  root = new THREE.Group();
  root.add(model);
  scene.add(root);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true), k = 1.72 / (box.max.y - box.min.y);
  model.scale.multiplyScalar(k);
  model.position.y = -box.min.y * k;
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
  model.traverse(o => {
    if (o.isSkinnedMesh) { o.material = mat; o.frustumCulled = false; }
    if (o.isBone && /Head$/.test(o.name)) head = o;
    if (o.isBone && /Neck$/.test(o.name)) neck = o;
    if (o.isBone && /Spine2$/.test(o.name)) spine = o;
  });
  // 写しのまわりを、ゆっくり昇る光の粒
  const cnt = 130, pos = new Float32Array(cnt * 3);
  for (let i = 0; i < cnt; i++) { const a = Math.random() * 6.283, d = 0.35 + Math.random() * 0.75; pos.set([Math.cos(a) * d, Math.random() * 1.5, Math.sin(a) * d], i * 3); }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(pg, new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uPr: { value: renderer.getPixelRatio() } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime, uPr; varying float vA; void main(){ vec3 p = position; p.y = 0.45 + mod(p.y + uTime * (0.03 + 0.05 * fract(position.x * 91.7)), 1.5); vA = smoothstep(0.45, 0.8, p.y) * smoothstep(1.95, 1.5, p.y) * (0.35 + 0.65 * fract(position.z * 57.3)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); gl_PointSize = uPr * (1.4 + 2.0 * fract(position.x * 33.1)); }`,
    fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(vec3(1.0, 0.5, 0.16), vA); }`,
  }));
  pts.frustumCulled = false;
  scene.add(pts);
  mixer = new THREE.AnimationMixer(model);
  resize();
  await play(st.calm, 0);
  requestAnimationFrame(loop);
}
function resize() {
  const w = el.clientWidth || 1, h = el.clientHeight || 1, pr = renderer.getPixelRatio();
  renderer.setSize(w, h, false);
  target.setSize(Math.round(w * pr), Math.round(h * pr));
  P.uPx.value.set(1 / w, 1 / h);
  camera.aspect = w / h;
  place();
}
function place() {
  const w = el.clientWidth || 1, h = el.clientHeight || 1;
  camera.setViewOffset(w, h, -st.vx * w, st.vy * h, w, h);
  camera.updateProjectionMatrix();
  P.uGlow.value.set(0.5 + st.vx, 0.5 + st.vy + 0.02);
}
function view(x, y, z) {
  st.vx = x;
  st.vy = y;
  if (z) { st.base = z; st.camZGoal = z; st.camZ = z; }
  if (renderer) place();
}

const tw = {};
function tween(name, set, a, b, ms, e = ease) {
  tw[name] = (tw[name] || 0) + 1;
  const id = tw[name];
  return new Promise(ok => {
    const t0 = performance.now();
    const f = () => {
      if (tw[name] !== id) return ok();
      const t = clamp01((performance.now() - t0) / ms);
      set(lerp(a, b, e(t)));
      t < 1 ? requestAnimationFrame(f) : ok();
    };
    f();
  });
}
const show = (ms = 2200, e) => tween("top", v => (U.uTop.value = v), 0.3, 2.0, ms, e); // e：動きの加速のしかた（0〜1 → 0〜1）
const top = v => { tw.top = (tw.top || 0) + 1; U.uTop.value = v; };
const hide = (ms = 2600) => tween("top", v => (U.uTop.value = v), 2.0, 0.3, ms);
function res(r) {
  P.uBand.value = 0.16 + 0.34 * r;
  U.uA.value = U.uB.value = r;
}
const freeze = ms => (st.frozen = performance.now() + ms);
// 割れて、描き直される
async function cut(r, big = 1) {
  U.uA.value = U.uB.value;
  P.uSeed.value = Math.random() * 90 + 1;
  freeze(620);
  P.uShear.value = 0.34 * big;
  tween("shear", v => (P.uShear.value = v), 0.34 * big, 0, 1050, t => (t < 0.38 ? t * 0.16 : ease((t - 0.38) / 0.62) * 0.94 + 0.06));
  U.uWave.value = 1;
  tween("wave", v => (U.uWave.value = v), 1, 0, 1700);
  await new Promise(k => setTimeout(k, 420));
  U.uSweep.value = 0.55;
  U.uB.value = r;
  tween("band", v => (P.uBand.value = v), 1, 0.16 + 0.34 * r, 1300);
  U.uEdge.value = 1;
  await tween("sweep", v => (U.uSweep.value = v), 0.55, 1.95, 1500);
  U.uA.value = r;
  U.uEdge.value = 0;
  U.uSweep.value = 3;
}
function zoom(on, amt = 0.72) {
  st.camZGoal = (st.base || 5.1) * (on ? amt : 1);
  st.lookYGoal = on ? 1.42 : 1.27;
}
// mood：calm・guard（問いつめられる）・hurt（崩れる）・cry（うつむいて震える）・still（黙る。動きが止まる）・final
function mood(m) {
  st.bowGoal = m === "cry" ? 1 : m === "still" ? 0.35 : m === "final" ? 0.6 : 0;
  st.shakeGoal = m === "cry" ? 1 : 0;
  if (m === "guard") { play("idle_guard", 0.5); back(4200); }
  else if (m === "hurt") { play("idle_injured", 0.35); back(3400); }
  else if (m === "final" || m === "cry" || m === "still") { clearTimeout(st.back); play("idle_breathing", 1.2); st.calm = "idle_breathing"; }
  else if (m === "calm") { st.calm = "idle_neutral"; play(st.calm, 1); }
  st.slow = m === "still" ? 0.15 : 1;
}
// 見返される：顔がこちらを向き、寄ってくる
function stare() {
  st.vel = 0;
  st.last = 0;
  st.stareGoal = 1;
  zoom(true, 0.62);
  U.uWave.value = 0.5;
  tween("wave", v => (U.uWave.value = v), 0.5, 0, 1200);
  setTimeout(() => { st.stareGoal = 0; zoom(false); }, 1500);
}
// びくっとする：横に一瞬ずれて、線が乱れる
function jolt() {
  P.uSeed.value = Math.random() * 90 + 1;
  tween("shear", v => (P.uShear.value = v), 0.13, 0, 420);
  U.uWave.value = 0.55;
  tween("wave", v => (U.uWave.value = v), 0.55, 0, 900);
}
function spin(dx, end) {
  st.last = performance.now();
  if (end) return (st.drag = false);
  st.drag = true;
  st.yaw += dx * 0.009;
  st.vel = (dx * 0.009) / 0.016;
}
const dim = (v, ms = 500) => tween("dim", x => (P.uDim.value = x), P.uDim.value, v, ms);

const q = new THREE.Quaternion(), e = new THREE.Euler(), v3 = new THREE.Vector3(), m4 = new THREE.Matrix4(), q2 = new THREE.Quaternion();
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  U.uTime.value += dt;
  mixer.update(now < st.frozen ? 0 : dt * (st.slow ?? 1));
  const k = 1 - Math.pow(0.12, dt);
  st.bow = lerp(st.bow, st.bowGoal, k * 0.7);
  st.shake = lerp(st.shake, st.shakeGoal, k);
  st.stare = lerp(st.stare, st.stareGoal, 1 - Math.pow(0.01, dt));
  if (neck && st.bow > 0.01) neck.quaternion.multiply(q.setFromEuler(e.set(st.bow * 0.42, 0, 0)));
  if (head && st.bow > 0.01) head.quaternion.multiply(q.setFromEuler(e.set(st.bow * 0.34, 0, 0)));
  if (spine) spine.quaternion.multiply(q.setFromEuler(e.set(st.bow * 0.12 + Math.sin(now * 0.021) * Math.max(0, Math.sin(now * 0.0021)) * 0.022 * st.shake, 0, 0)));
  if (head && st.stare > 0.01) {
    head.updateWorldMatrix(true, false);
    head.getWorldPosition(v3);
    m4.lookAt(camera.position, v3, new THREE.Vector3(0, 1, 0));
    q2.setFromRotationMatrix(m4);
    head.parent.getWorldQuaternion(q).invert();
    head.quaternion.slerp(q.multiply(q2), st.stare);
  }
  if (!st.drag) {
    st.yaw += st.vel * dt;
    st.vel *= Math.pow(0.04, dt);
    if (now - st.last > 2600) st.yaw = lerp(Math.atan2(Math.sin(st.yaw), Math.cos(st.yaw)), 0, 1 - Math.pow(0.3, dt));
  }
  root.rotation.y = st.yaw - 0.32 + Math.sin(U.uTime.value * 0.17) * 0.06;
  st.camZ = lerp(st.camZ, st.camZGoal, 1 - Math.pow(0.16, dt));
  st.lookY = lerp(st.lookY, st.lookYGoal, 1 - Math.pow(0.16, dt));
  camera.position.set(Math.sin(U.uTime.value * 0.11) * 0.12, 1.42, st.camZ);
  camera.lookAt(0, st.lookY, 0);
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  renderer.render(post, postCam);
  requestAnimationFrame(loop);
}

window.SLICE = { init, show, hide, top, res, freeze, cut, mood, stare, jolt, zoom, spin, view, dim, get wave() { return U.uWave.value; } };
