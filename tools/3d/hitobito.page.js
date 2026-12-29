// hitobito.mjs が、画面のない Chromium の中で動かす。一人ずつ、しぐさをつけて、面の向き・形・明るさ・奥行きを焼く
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const W = 208, H = 320, SS = 3, WORLD = 1.12; // 一人ぶんの絵の大きさと、写す幅（メートル）
const BOTTOM = 0.34; // 写す下の端（ひざの上）
const VERT = `
  #include <common>
  #include <skinning_pars_vertex>
  varying vec3 vN; varying vec2 vT; varying float vZ;
  void main() {
    vT = uv;
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vec4 v = modelViewMatrix * vec4(transformed, 1.0);
    vN = normalize(mat3(modelViewMatrix) * objectNormal);
    vZ = v.z;
    gl_Position = projectionMatrix * v;
  }`;
const FRAG = `
  uniform sampler2D uTex; uniform float uPass, uCut, uFlat, uMid; uniform vec2 uTone; varying vec3 vN; varying vec2 vT; varying float vZ;
  void main() {
    vec4 t = texture2D(uTex, vT);
    if (t.a < uCut) discard;
    vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
    float g = mix(dot(t.rgb, vec3(0.3, 0.59, 0.11)), 1.0, uFlat);
    if (uPass < 0.5) gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
    else gl_FragColor = vec4(clamp(uTone.x + g * uTone.y, 0.0, 1.0), clamp((vZ - uMid) * 1.4 + 0.5, 0.0, 1.0), 0.0, 1.0);
  }`;
// 腕の向き（x：その人の左が＋、z：前が＋）。上腕・前腕の順。r だけ書いた側は、下ろした腕
const DOWN = [[0.2, -1, 0.03], [0.1, -1, 0.16]];
const POSE = {
  down: {},
  phone: { r: [[-0.22, -1, 0.3], [0.32, 0.42, 1]], nod: 0.36, hold: ["r", 0.075, 0.15] },
  arms: { l: [[0.22, -1, 0.42], [-1, 0.12, 0.42]], r: [[-0.22, -1, 0.42], [1, 0.02, 0.5]] },
  back: { l: [[0.3, -1, -0.28], [-0.4, -1, -0.45]], r: [[-0.3, -1, -0.28], [0.4, -1, -0.45]], nod: -0.05 },
  hip: { r: [[-0.75, -1, -0.2], [0.85, -0.6, 0.3]], lean: 0.05 },
  clasp: { l: [[0.22, -1, 0.2], [-0.6, -0.8, 0.62]], r: [[-0.22, -1, 0.2], [0.6, -0.8, 0.62]], nod: 0.06 },
  pocket: { l: [[0.38, -1, -0.12], [-0.12, -1, 0.3]], r: [[-0.38, -1, -0.12], [0.12, -1, 0.3]], lean: -0.03 },
  book: { l: [[0.2, -1, 0.35], [-0.35, 0.3, 1]], r: [[-0.2, -1, 0.35], [0.35, 0.3, 1]], nod: 0.32, hold: ["both", 0.24, 0.17] },
  stretch: { l: [[0.55, 1, 0.05], [-0.75, 0.75, 0]], r: [[-0.55, 1, 0.05], [0.75, 0.75, 0]], nod: -0.12 },
  wave: { r: [[-0.85, -0.3, 0.3], [-0.12, 1, 0.3]], lean: 0.03 },
  tie: { r: [[-0.3, -1, 0.42], [0.68, 0.85, 0.55]], nod: 0.05 },
  ear: { r: [[-0.62, -0.75, 0.4], [0.36, 1, 0.02]], tilt: -0.1, hold: ["r", 0.07, 0.14] },
};

const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
const scene = new THREE.Scene(), rt = new THREE.WebGLRenderTarget(W * SS, H * SS);
const worldH = WORLD * H / W;
const cam = new THREE.OrthographicCamera(-WORLD / 2, WORLD / 2, worldH / 2, -worldH / 2, 0.1, 20);
const TILT = 0.1; // すこし上から見下ろす
cam.position.set(0, BOTTOM + worldH / 2 + Math.sin(TILT) * 6, Math.cos(TILT) * 6);
cam.lookAt(0, BOTTOM + worldH / 2, 0);
const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
white.needsUpdate = true;
const texLoader = new THREE.TextureLoader(), texs = {};
const tex = async f => (texs[f] ||= await texLoader.loadAsync(f).then(t => { t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }));
const mat = (map, tone, cut = 0.01, flat = 0) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, uniforms: { uTex: { value: map || white }, uPass: { value: 0 }, uCut: { value: cut }, uFlat: { value: flat }, uTone: { value: new THREE.Vector2(...tone) }, uMid: { value: -6 } } });

window.bake = async (i, o, url) => {
  const g = await new GLTFLoader().loadAsync(url), m = g.scene, bone = {};
  scene.clear();
  scene.add(m);
  m.traverse(b => { if (b.isBone || /mixamorig/.test(b.name)) bone[b.name.replace(/^mixamorig:?/, "")] = b; });
  m.updateMatrixWorld(true);
  const P = new THREE.Vector3(), Q = new THREE.Vector3(), q = new THREE.Quaternion(), a = new THREE.Quaternion(), b = new THREE.Quaternion();
  const turn = (nm, k) => { const x = bone[nm]; if (!x) return; x.getWorldQuaternion(a); x.parent.getWorldQuaternion(b); x.quaternion.copy(b.invert().multiply(k.clone().multiply(a))); m.updateMatrixWorld(true); };
  const kid = { LeftArm: "LeftForeArm", LeftForeArm: "LeftHand", RightArm: "RightForeArm", RightForeArm: "RightHand" };
  const aim = (nm, v) => { bone[nm].getWorldPosition(P); bone[kid[nm]].getWorldPosition(Q); turn(nm, q.clone().setFromUnitVectors(Q.sub(P).normalize(), new THREE.Vector3(...v).normalize())); };
  const p = POSE[o.pose], r = n => (((i + 1) * 7331 + n * 997) % 1000) / 1000 - 0.5; // 人ごとの、ちょっとしたちがい
  const e = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
  const L = p.l || DOWN, R = p.r || DOWN.map(v => [-v[0], v[1], v[2]]);
  // 腕は、体の向きを変える前に決める
  aim("LeftArm", L[0]); aim("LeftForeArm", L[1]); aim("RightArm", R[0]); aim("RightForeArm", R[1]);
  if (o.old > 0.85) { turn("Spine", e(0.13, 0, 0)); turn("Spine1", e(0.12, 0, 0)); turn("Neck", e(-0.1, 0, 0)); }
  turn("Spine", e(0, r(1) * 0.16, (p.lean || 0) + r(2) * 0.05));
  turn("Neck", e((p.nod || 0) * 0.45, r(3) * 0.3, (p.tilt || 0) * 0.5 + r(4) * 0.05));
  turn("Head", e((p.nod || 0) * 0.55, r(3) * 0.45, (p.tilt || 0) * 0.5 + r(5) * 0.1));
  const props = [];
  if (p.hold) { // 手に持っている物（スマホ・本）
    const [side, w, h] = p.hold, box = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.012), mat(null, [1, 0], 0, 1)), h1 = new THREE.Vector3(), h2 = new THREE.Vector3(), hd = new THREE.Vector3();
    (bone.RightHandMiddle1 || bone.RightHand).getWorldPosition(h1);
    (bone.LeftHandMiddle1 || bone.LeftHand).getWorldPosition(h2);
    bone.Head.getWorldPosition(hd);
    box.position.copy(side === "both" ? h1.add(h2).multiplyScalar(0.5) : h1);
    if (o.pose === "ear") box.rotation.set(0, 1.2, 0.25); else { box.position.y += 0.05; box.lookAt(hd); }
    props.push(box);
    scene.add(box);
  }
  m.rotation.y = r(6) * 0.75;
  if (o.pose === "phone" || o.pose === "ear") m.rotation.y = 0.15 + r(6) * 0.4;
  for (const x of props) { m.updateMatrixWorld(true); m.attach(x); }
  scene.updateMatrixWorld(true);
  const T = "/assets/textures/", list = [];
  const files = { suit: [o.suitTex, [0.1, 0.85], 0.3], hair: [o.hairTex, [0.03, 0.55], 0.42], bang: [o.hairTex, [0.03, 0.55], 0.42], hat: [o.hatTex, [0.08, 0.8], 0.3], brow: ["eyebrows_eyebrow001.png", [0.1, 0], 0.4], lash: ["eyelashes_eyelashes01.png", [0.02, 0], 0.4], eyes: ["eyes_blackbrown.png", [0.05, 0.9], 0.01], glass: [null, [0.05, 0], 0], skin: [null, [0.78, 0], 0], face: [null, [0.78, 0], 0] };
  const all = [];
  m.traverse(x => x.isMesh && all.push(x));
  for (const x of all) {
    const f = files[x.name] || files[x.name.replace(/_\d+$/, "")];
    x.frustumCulled = false;
    if (f && !props.includes(x)) x.material = mat(f[0] && (await tex(T + f[0])), f[1], f[2]);
    list.push(x.material);
  }
  const buf = new Uint8Array(W * SS * H * SS * 4), out = [];
  for (const pass of [0, 1]) {
    for (const x of list) x.uniforms.uPass.value = pass;
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, W * SS, H * SS, buf);
    const s = new Float32Array(W * H * 4);
    for (let y = 0; y < H * SS; y++) for (let x = 0; x < W * SS; x++) {
      const k = (y * W * SS + x) * 4, al = buf[k + 3] / 255, d = ((H - 1 - (y / SS | 0)) * W + (x / SS | 0)) * 4;
      s[d] += buf[k] * al; s[d + 1] += buf[k + 1] * al; s[d + 2] += buf[k + 2] * al; s[d + 3] += al;
    }
    for (let k = 0; k < s.length; k += 4) { const c = s[k + 3]; if (c > 0) { s[k] /= c; s[k + 1] /= c; s[k + 2] /= c; } s[k + 3] = c / (SS * SS); }
    out.push(s);
  }
  // 形の外にも、となりの色を広げておく（ふちが黒くにじまないように）
  for (const s of out) {
    const has = Uint8Array.from({ length: W * H }, (_, k) => (s[k * 4 + 3] > 0 ? 1 : 0));
    for (let t = 0; t < 14; t++) {
      const add = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const k = y * W + x; if (has[k]) continue;
        let n = 0, c = [0, 0, 0];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = Y * W + X; if (has[j]) { n++; for (let u = 0; u < 3; u++) c[u] += s[j * 4 + u]; } }
        if (n) add.push([k, c.map(v => v / n)]);
      }
      for (const [k, c] of add) { has[k] = 1; for (let u = 0; u < 3; u++) s[k * 4 + u] = c[u]; }
    }
  }
  return { n: Array.from(out[0], v => Math.round(v * 1000) / 1000 | 0), a: Array.from({ length: W * H }, (_, k) => Math.round(out[0][k * 4 + 3] * 255)), g: Array.from({ length: W * H }, (_, k) => Math.round(out[1][k * 4])), z: Array.from({ length: W * H }, (_, k) => Math.round(out[1][k * 4 + 1])) };
};
window.SIZE = [W, H];
// 焼いた人を、一枚に並べる。上から：面の向き（r g）と奥行き（b）／形／明るさ
window.sheet = (list, cols) => {
  const rows = Math.ceil(list.length / cols), c = document.createElement("canvas"), x = c.getContext("2d");
  c.width = W * cols; c.height = H * rows * 3;
  const put = (d, ox, oy) => x.putImageData(new ImageData(d, W, H), ox, oy);
  x.fillStyle = "#000"; x.fillRect(0, 0, c.width, c.height);
  list.forEach((o, i) => {
    const ox = (i % cols) * W, oy = (i / cols | 0) * H, d0 = new Uint8ClampedArray(W * H * 4), d1 = d0.slice(), d2 = d0.slice();
    for (let k = 0; k < W * H; k++) {
      const has = o.n[k * 4] || o.n[k * 4 + 1];
      d0.set(has ? [o.n[k * 4], o.n[k * 4 + 1], o.z[k], 255] : [128, 128, 128, 255], k * 4);
      d1.set([o.a[k], o.a[k], o.a[k], 255], k * 4);
      d2.set([o.g[k], o.g[k], o.g[k], 255], k * 4);
    }
    put(d0, ox, oy); put(d1, ox, oy + H * rows); put(d2, ox, oy + H * rows * 2);
  });
  return c.toDataURL("image/png");
};
window.READY = true;
