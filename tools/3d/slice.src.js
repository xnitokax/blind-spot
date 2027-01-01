// =========================================================
//  三部の写しの 3D・2つ目の作り（書き出し先：docs/3d/slice.js。tools/3d で `node build.mjs`）
//    2026/12/27 試作の作り直し（nitoka「シックな最先端なオシャレな感じで」「オレンジが基調」「break って感じも全部1から」）
//    写しは、はじめは体を水平に切った「線」だけ。うそを崩すたびに、全身がいっしょに切りかわる
//    2026/12/27 nitoka「人間に近づいたとき、あんまり３D変わらないよね。がんばりゃ劇的にかえれると思う？」「何段階目だとか、分かるようにできるの？」
//      → 8段（LOOK）。0〜2 顔のない人形の線 → 3 安藤の形になる（髪・服） → 4・5 顔が分かる → 6 石膏の像 → 7 白黒の写真 → 8 色がつく
//      人の形は docs/3d/<だれ>.glb（hito.py・pack.mjs。MakeHuman の CC0 のデータから作った）。person("mochizuki") で入れかえる
//    呼び出し口：window.SLICE（init・show・hide・res・freeze・cut・mood・stare・zoom・spin・view・voice）
//      res(n)     … 段 0〜8（すぐ変える。小数なら、あいだの見た目）
//      cut(n)     … 体が横にずれて割れ、下から上へ線が走って、段 n に描き直される
//      standby()  … 何も映っていない　tune(ms) … 細い光の線が、体の形に集まる　clear(ms, 余韻) … 集まった瞬間。線が太くなり、輪が広がる　gather(ms) → glow(ms) … もう出ているとき。左右からの光が体に吸いこまれて、輪が広がる（写しは消えない）
//      view(x, y) … 写しを画面のどこに置くか（中心からのずれ。画面の幅・高さに対する割合）
//      voice      … いまの声の大きさ 0〜1 を返す関数を入れておくと、口が動く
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
  uLA: { value: new THREE.Vector4() }, uKA: { value: new THREE.Vector4() }, // 前の段の見た目
  uLB: { value: new THREE.Vector4() }, uKB: { value: new THREE.Vector4() }, // 新しい段の見た目（uSweep より下）
  uWho: { value: new THREE.Vector2() }, // どちらの体か（前・新しい）。0 人形　1 安藤
  uFace: { value: new THREE.Vector4() }, // まばたき・口・かなしい・余裕
  uSweep: { value: 3 }, // 描き直しの線の高さ（m）
  uTop: { value: -0.2 }, // この高さより上は、まだ写っていない
  uEdge: { value: 0 }, // 走る線の明るさ
  uWave: { value: 0 }, // 線の乱れ（動揺）
  uExp: { value: 1 }, // 昼の光の強さ（肌だけ、人ごとに。顔が墨でつぶれないように）
  uThin: { value: 1 }, // 線の太さ（出てくるときは、髪の毛ほどに細い）
  uDay: { value: -1 }, // この高さ（画素）より下は、昼の光（白い表紙の前に立つとき）
};
const P = {
  tMap: { value: null },
  uTime: U.uTime,
  uShear: { value: 0 },
  uStat: { value: 0 }, // ノイズの強さ 0〜1
  uSeen: { value: 1 }, // 写しが、ノイズの中からどれだけ見えているか 0〜1
  // 出てくるとき：画面いっぱいにのびた細い光の線が、体の形に集まる
  uRise: { value: 2 }, // どこまで集まったか 0〜1（1 より上は、ふだんの姿）
  uMid: { value: 0.5 }, // 体の真ん中（左右）
  uSolid: { value: 0 }, // 面が埋まっている段か（線だけの段は 0）
  uBloom: { value: 0 }, // 集まった瞬間の、にじむ光
  uRing: { value: 9 }, // 集まってからの秒（輪が、水面のように広がる）
  uAtsu: { value: 2 }, // もう立っている写しへ、左右から光の糸が吸いこまれていく 0〜1（1 より上は、なし）
  uSeed: { value: 0 },
  uDim: { value: 1 },
  uGlow: { value: new THREE.Vector2(0.5, 0.6) },
  uPx: { value: new THREE.Vector3(1, 1, 1) }, // 1px の大きさ（画面の幅・高さに対して）・画素の細かさ
  uBand: { value: 0.2 }, // うしろの斜めの帯の濃さ（鮮明になるほど濃い）
  // シロ・クロの表紙（章の終わり）：uWipe より下が uMode.x、上が uMode.y の見た目（0 いつもの画面　1 白い紙　2 黒い紙　3 まっ黒）
  tWord: { value: null }, uWipe: { value: -0.1 }, uMode: { value: new THREE.Vector2(0, 0) }, uFoot: { value: new THREE.Vector2(0.4, 0.8) }, uFill: { value: 0 }, uLine: { value: 0 },
};
// 段ごとの見た目：[体, 線の細かさ, 線の途切れ, 線の太さ, ゆれ, 面の濃さ, 服や髪の明るさのちがい, つや, 色]
const LOOK = [
  [0, 34, 0.52, 0.55, 1.6, 0, 0, 0, 0],
  [0, 48, 0.36, 0.68, 1.2, 0, 0, 0, 0],
  [0, 84, 0.08, 0.85, 0.8, 0, 0, 0, 0],
  [1, 70, 0.12, 0.95, 0.8, 0, 0.35, 0, 0],
  [1, 118, 0, 1, 0.5, 0, 0.75, 0, 0],
  [1, 215, 0, 1, 0.3, 0.42, 1, 0.25, 0],
  [1, 230, 0, 1, 0.1, 0.96, 0.74, 0.55, 0],
  [1, 250, 0, 1, 0, 1, 1, 0.9, 0],
  [1, 250, 0, 1, 0, 1, 1, 1, 1],
];
function look(n) {
  n = Math.max(0, Math.min(LOOK.length - 1, n));
  const a = LOOK[Math.floor(n)], b = LOOK[Math.ceil(n)], v = a.map((x, i) => lerp(x, b[i], n % 1));
  return { who: LOOK[Math.round(n)][0], L: v.slice(1, 5), K: v.slice(5) };
}
function setLook(k, n) {
  const l = look(n);
  U["uL" + k].value.set(...l.L);
  U["uK" + k].value.set(...l.K);
  U.uWho.value[k === "A" ? "x" : "y"] = l.who;
}
const st = { frozen: 0, camZ: 5.1, camZGoal: 5.1, lookY: 1.27, lookYGoal: 1.27, bow: 0, bowGoal: 0, shake: 0, shakeGoal: 0, stare: 0, stareGoal: 0, yaw: 0, vel: 0, drag: false, last: 0, vx: 0, vy: 0, back: null, next: [], calm: "idle_neutral" };
let renderer, scene, camera, root, target, post, postCam, el;
let bodies = [], current = null; // bodies：人形と安藤（{ model, mixer, act, hip, head, neck, spine }）
const clips = {};

const VERT = `
  #include <common>
  #include <skinning_pars_vertex>
  varying vec3 vW; varying vec3 vN; varying vec3 vV;
  #ifdef HUMAN
    varying vec2 vT;
  #endif
  #ifdef FACE
    attribute vec3 _blink, _talk, _sad, _sly;
    uniform vec4 uFace;
  #endif
  void main() {
    #ifdef HUMAN
      vT = uv;
    #endif
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #ifdef FACE
      transformed += _blink * uFace.x + _talk * uFace.y + _sad * uFace.z + _sly * uFace.w;
    #endif
    #include <skinning_vertex>
    vec4 w = modelMatrix * vec4(transformed, 1.0);
    vW = w.xyz;
    vN = normalize(mat3(modelMatrix) * objectNormal);
    vV = normalize(cameraPosition - w.xyz);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const FRAG = `
  uniform float uTime, uSweep, uTop, uEdge, uWave, uMe, uDay, uExp, uThin;
  uniform vec4 uLA, uLB, uKA, uKB;
  uniform vec2 uWho;
  varying vec3 vW; varying vec3 vN; varying vec3 vV;
  #ifdef HUMAN
    varying vec2 vT;
    uniform sampler2D uTex; uniform vec3 uTint; uniform float uCut, uGloss, uShine, uLate;
  #endif
  float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    if (vW.y > uTop) discard;
    bool low = vW.y < uSweep;
    if (abs((low ? uWho.y : uWho.x) - uMe) > 0.5) discard;
    vec4 L = low ? uLB : uLA, K = low ? uKB : uKA; // L 細かさ・途切れ・太さ・ゆれ　K 面・明るさのちがい・つや・色
    vec3 n = normalize(vN);
    if (!gl_FrontFacing) n = -n;
    vec3 orange = vec3(1.0, 0.42, 0.09), white = vec3(1.0, 0.94, 0.87);
    vec3 v = normalize(vV), kd = normalize(vec3(-0.62, 0.55, 0.72));
    // 光：左上の白い光と、右うしろのオレンジの光。陰は深く落とす
    float key = pow(max(dot(n, kd), 0.0), 1.35);
    float rim = pow(max(dot(n, normalize(vec3(0.92, 0.18, -0.42))), 0.0), 1.1);
    float fr = pow(1.0 - max(dot(n, v), 0.0), 2.6);
    float tone = 1.0, gloss = 0.0;
    vec3 alb = white;
    #ifdef HUMAN
      vec4 tx = texture2D(uTex, vT);
      if (tx.a < uCut || K.y < uLate) discard;
      vec3 dye = min(tx.rgb * uTint, vec3(0.9, 0.87, 0.84));
      float g = dot(dye, vec3(0.3, 0.59, 0.11));
      alb = mix(white * mix(1.0, g * 1.06, K.y), dye, K.w);
      tone = mix(1.0, 0.16 + g * 0.98, K.y);
      // つや：髪は横に流れる光の輪、目はひとつぶの光
      gloss = pow(max(dot(n, normalize(kd + v)), 0.0), uShine) * uGloss * K.z;
    #endif
    float lum = clamp((key * 0.95 + fr * 0.2 + 0.05) * tone + rim * 0.75 + fr * 0.15, 0.0, 1.0);
    // 切る面は少し傾ける（丸みが出る）
    float wob = sin(vW.x * 21.0 + uTime * 2.1) * sin(vW.y * 9.0 - uTime * 1.3);
    float s = (vW.y + vW.z * 0.34 + wob * (0.0025 * L.w + 0.03 * uWave)) * L.x;
    float fw = max(fwidth(s), 1e-4);
    float d = abs(fract(s) - 0.5) / fw;            // 線の中心からの距離（画素）
    float half_ = 0.5 / fw;                        // 線の間隔の半分（画素）
    float th = mix(0.3, half_ * 0.74, pow(smoothstep(0.04, 1.0, lum), 1.35)) * L.z * uThin;
    float line = 1.0 - smoothstep(th - 0.55, th + 0.55, d);
    // 荒いうちは、線が途切れる
    float cell = floor(s);
    float ang = atan(vW.x, vW.z + 0.02);
    float dash = h2(vec2(cell, floor(ang * (5.0 + 5.0 * h1(cell)) + h1(cell + 3.0) * 9.0 + uTime * (h1(cell + 7.0) - 0.5) * 1.6)));
    line *= step(L.y, dash);
    vec3 col = mix(orange, white, clamp(key * 1.25 * smoothstep(0.62, 1.0, L.z) * tone + key * 0.2, 0.0, 1.0));
    float bright = mix(0.5, 1.05, lum) * mix(0.8, 1.0, L.z);
    vec3 body = vec3(0.020, 0.016, 0.013) + vec3(0.03, 0.013, 0.004) * fr;
    vec3 c = mix(body, col * bright, line);
    // 段が上がると、線のあいだが埋まって、面になる
    float soft = pow(max(dot(n, kd) * 0.7 + 0.3, 0.0), 1.6);
    vec3 skin = alb * (mix(key * 0.92 + 0.03, soft * 0.98 + 0.05, K.z)) + orange * (rim * 0.62 + fr * 0.13) * (0.35 + 0.65 * tone) + white * gloss;
    c = mix(c, skin * mix(0.82 + 0.18 * line, 1.0, K.z * K.x), K.x);
    if (gl_FragCoord.y < uDay) {
      float wrap = dot(n, kd) * 0.5 + 0.5;
      c = mix(c, alb * uExp * (0.30 + 0.78 * wrap * wrap) + orange * rim * 0.16 + white * gloss * 0.6, K.x);
    }
    // 走る線
    float e = abs(vW.y - uSweep) , t = abs(vW.y - uTop);
    c += (orange * 1.6 + 0.35) * uEdge * exp(-e * e * 9000.0);
    c += (orange * 1.6 + 0.35) * exp(-t * t * 9000.0) * step(uTop, 1.95);
    gl_FragColor = vec4(c, 1.0);
  }`;
const POST = `
  uniform sampler2D tMap, tWord; uniform float uTime, uShear, uStat, uSeen, uSeed, uDim, uWipe, uFill, uLine, uRise, uMid, uSolid, uBloom, uRing, uAtsu; uniform vec2 uGlow, uMode, uFoot; uniform vec3 uPx; uniform float uBand;
  varying vec2 vUv;
  float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  // 表紙：字も人も、写しと同じ「水平の線」で刷った、2色の印刷物。人は、字の前に立つ
  float bar(float y, float period, float th) { float aa = uPx.z / period; return 1.0 - smoothstep(th - aa, th + aa, abs(fract(y / period) - 0.5) * 2.0); }
  vec3 cover(float mode, vec4 a) {
    vec3 night = vec3(0.043, 0.035, 0.031), pap = vec3(0.957, 0.937, 0.906), orange = vec3(1.0, 0.478, 0.122);
    if (mode > 2.5) return night;
    bool dark = mode > 1.5;
    vec2 w = texture2D(tWord, vUv).rg;
    float y = vUv.y / uPx.y; // 下からの高さ（画面の 1px が 1）
    // 字：線が太って面になる。下へいくほど、線がほどける
    float th = clamp(uFill * 1.5 - 0.5 * h1(floor(y / 7.0) * 1.7), 0.0, 1.0) * mix(0.34, 1.25, smoothstep(uFoot.x, uFoot.y, vUv.y));
    vec3 c = mix(dark ? night : pap, orange, (dark ? w.g : w.r) * bar(y, 7.0, th));
    if (dark) return c * (1.0 - a.a); // クロ：人の形に、穴があく
    // 人：明るさを、墨の線の太さに変える。足もとは、紙に溶ける
    float foot = smoothstep(0.10, 0.36, vUv.y), g = dot(a.rgb, vec3(0.3, 0.55, 0.15)) / max(a.a, 0.01);
    float ink = 1.0 - smoothstep(0.03, 0.84, g);
    float l = bar(y, 3.0, ink * 1.5 * foot) * mix(1.0, 0.0, step(ink * foot, 0.02));
    vec3 p = mix(pap, vec3(0.09, 0.07, 0.06), max(l, smoothstep(0.86, 0.98, ink * foot)));
    return mix(c, p, a.a * smoothstep(0.0, 0.5, foot));
  }
  void main() {
    vec2 uv = vUv;
    // 割れる：太さのちがう横の帯ごとに、左右へずれる
    float y = uv.y * 13.0 + h1(uSeed) * 7.0;
    float slab = floor(y + 0.35 * sin(y * 2.3 + uSeed));
    float k = (h1(slab + uSeed * 3.1) - 0.5);
    float off = sign(k) * pow(abs(k) * 2.0, 1.4) * uShear;
    uv.x += off;
    // ノイズ：細い走査線ごとに揺れて、横長のつぶが光る。引くと、くっきりする
    //   （2026/12/30 nitoka「今トンで横に切れたのが左右に出てるけど、ノイズが走ってクリアになる形で作れんかな？」）
    vec2 px = vUv / uPx.xy; float tick = floor(uTime * 24.0), roll = smoothstep(0.35, 1.0, sin(vUv.y * 8.0 - uTime * 9.0 + sin(uTime * 3.7) * 2.0));
    vec2 cell = floor(px / vec2(9.0, 3.0));
    float snow = h1(cell.x * 0.137 + cell.y * 0.731 + fract(tick * 0.377) * 19.0), keep = 1.0;
    if (uStat > 0.001) {
      uv.x += (h1(floor(px.y / 3.0) * 0.173 + fract(tick * 0.619) * 23.0) - 0.5) * uStat * (0.012 + 0.05 * roll);
      keep = step(h1(cell.x * 0.311 + cell.y * 0.177 + fract(tick * 0.211) * 31.0), uSeen * (1.0 - 0.45 * uStat * roll));
    } else keep = step(0.5, uSeen);
    // 出てくる：一行ずつ、真ん中の一点が画面いっぱいにのびた「細い光の線」から、体の形へ縮む。足もとから順に、最後はいっせいに
    //   （2026/12/31 nitoka「オシャレな感じ」「先進的さも大事かな？」。古いテレビのような砂嵐をやめた）
    float lit = 1.0;
    if (uRise < 1.0) {
      float row = floor(vUv.y / uPx.y / 3.0), d = 0.05 + 0.40 * smoothstep(0.0, 0.95, vUv.y) + 0.20 * h1(row * 0.317), e = clamp((uRise - d) / (1.0 - d), 0.0, 1.0), k = e * e * e, dx = vUv.x - uMid;
      uv.x = uMid + dx * mix(0.003, 1.0, k);
      float wide = dx * uPx.y / uPx.x, reach = mix(1.15, 0.5, k);
      lit = smoothstep(0.0, 0.16, uRise - d) * mix(1.12, 1.0, k) * mix(exp(-wide * wide / (reach * reach)), 1.0, k * k);
      lit *= mix(mix(1.0, bar(vUv.y / uPx.y, 6.0, 0.22), uSolid), 1.0, k * k * k); // 面が埋まっている段でも、はじめは細い線
    }
    vec4 a = texture2D(tMap, uv) * keep;
    a.rgb *= lit; a.a *= uRise < 1.0 ? lit : 1.0;
    vec3 c = a.rgb * a.a;
    // にじみ：横に薄く流れる
    vec3 g = vec3(0.0);
    for (int i = 1; i <= 6; i++) {
      float o = float(i) * float(i) * 1.7 * uPx.x * (1.0 + abs(off) * 22.0);
      vec4 p = texture2D(tMap, uv + vec2(o, 0.0)), q = texture2D(tMap, uv - vec2(o, 0.0));
      g += (p.rgb * p.a + q.rgb * q.a) / (float(i) + 1.5);
    }
    c += g * vec3(0.12, 0.07, 0.04) * uSeen * lit;
    if (uBloom > 0.004) { // 集まった瞬間：桃色がかった、やわらかい光がにじむ（黄色く焼けたり、ざらついたりしないように、細かく拾って足す）
      float h = 0.0;
      for (int i = 1; i <= 14; i++) {
        float x_ = float(i), o = x_ * 0.0052 * uPx.x / uPx.y; // 画面の高さの 0.52% ずつ
        vec4 p = texture2D(tMap, uv + vec2(o, 0.0)), q = texture2D(tMap, uv - vec2(o, 0.0));
        h += (max(p.r, p.g) * p.a + max(q.r, q.g) * q.a) * exp(-x_ * 0.21);
      }
      c = mix(c, vec3(1.0, 0.71, 0.50) * max(c.r, c.g), 0.6 * uBloom * (1.0 - uSolid));
      c += vec3(1.0, 0.50, 0.24) * h * uBloom * mix(0.105, 0.03, uSolid) * (1.0 - 0.7 * min(1.0, max(c.r, c.g)));
    }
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
    if (uRise < 0.5) { // 呼び出す前：細い光の線が一本だけ、水平線のように、静かに息をしている
      float ly = (vUv.y - uGlow.y + 0.05) / uPx.y, w_ = q.x / 0.62;
      c += vec3(1.0, 0.56, 0.24) * (exp(-ly * ly * 1.1) + 0.10 * exp(-abs(ly) * 0.09)) * exp(-w_ * w_ * 2.0) * (0.42 + 0.16 * sin(uTime * 1.5)) * (1.0 - smoothstep(0.06, 0.4, uRise));
    }
    if (uAtsu < 1.0) { // もう立っているとき：はじめと同じ光の糸が、左右から加速して来て、体に吸いこまれる。写しは消えない
      //   （2027/1/1 nitoka「最初左右から出るのはめっちゃいいと思う。だけど、こう言う人になってから、…消えて、また人になるのはあってない感じがする。」「うーん、なんか、合うエフェクト入れて欲しいな」）
      float row = floor(vUv.y / uPx.y / 7.0), r1 = h1(row * 0.731 + 0.3), r2 = h1(row * 1.377 + 4.1), sx = vUv.x - uMid;
      float half_ = (sx < 0.0 ? uMid : 1.0 - uMid) * 1.1, arr = mix(0.55, 1.0, sqrt(r2)), e = clamp((uAtsu - arr) / 0.55 + 1.0, 0.0, 1.0);
      float head = half_ * (1.0 - e * e * e), tail = half_ * 1.35 * (1.0 - pow(e, 8.0)) + 0.001, x_ = abs(sx);
      float th_ = step(head, x_) * clamp((tail - x_) / max(tail - head, 0.001), 0.0, 1.0);
      th_ *= th_ * step(0.42, r1) * bar(vUv.y / uPx.y, 7.0, 0.13 + 0.10 * r1) * smoothstep(0.0, 0.25, e) * (1.0 - smoothstep(0.96, 1.0, e)) * smoothstep(0.02, 0.16, vUv.y) * smoothstep(0.98, 0.80, vUv.y);
      c += mix(vec3(1.0, 0.44, 0.13), vec3(1.0, 0.84, 0.68), th_ * 0.7) * th_ * (1.0 - a.a) * (0.45 + 0.55 * r1);
      float u4 = uAtsu * uAtsu * uAtsu * uAtsu; // 糸が届くほど、体がほんのり明るくなる
      c += vec3(1.0, 0.60, 0.34) * max(a.r, a.g) * a.a * 0.30 * u4 + vec3(1.0, 0.40, 0.09) * 0.10 * u4 * exp(-q.y * q.y * 9.0 - q.x * q.x * 9.0) * (1.0 - a.a);
    }
    if (uRing < 6.0) { // 集まったあと：細い光の輪が、体を通り抜けて、水面のように静かに広がる（奥は体のうしろ、手前は体の前）
      vec2 p_ = vec2(q.x, (q.y - q.x * 0.10 + 0.13) * 4.6);
      float r_ = length(p_), front = step(p_.y, 0.0), gw = fwidth(r_) + 1e-5, ring = 0.0;
      for (int i = 0; i < 3; i++) {
        float t_ = uRing - float(i) * 0.42; if (t_ <= 0.0) continue;
        float R_ = 0.10 + 1.25 * (1.0 - exp(-t_ * 0.62)), w_ = abs(r_ - R_);
        ring += (exp(-w_ * w_ / (gw * gw * 0.7)) + 0.16 * exp(-w_ / (gw * 7.0))) * smoothstep(0.0, 0.25, t_) * exp(-t_ * 0.95) * (1.0 - 0.28 * float(i));
      }
      c += mix(vec3(1.0, 0.45, 0.12), vec3(1.0, 0.86, 0.72), 0.35 * front) * ring * mix(1.0 - a.a, 1.0, front) * 0.62;
      c += vec3(1.0, 0.40, 0.09) * uBloom * 0.15 * exp(-q.y * q.y * 22.0 - q.x * q.x * 2.0) * (1.0 - a.a);
    }
    if (uStat > 0.001) { // つぶは、写しの立つ所に集まる
      float col = exp(-pow(abs(q.x) / 0.27, 4.0)) * smoothstep(-0.66, -0.2, q.y) * smoothstep(0.6, 0.3, q.y);
      float s = smoothstep(1.0 - 0.36 * uStat * col * (0.55 + 0.9 * roll), 1.0, snow);
      c += mix(vec3(1.0, 0.42, 0.10), vec3(1.0, 0.93, 0.86), step(0.93, h1(cell.x * 0.53 + cell.y * 0.29 + tick * 0.07))) * s * (0.25 + 0.75 * uStat);
    }
    float m = vUv.y < uWipe ? uMode.x : uMode.y;
    if (m > 0.5) c = cover(m, texture2D(tMap, vUv));
    float ln = (vUv.y - uWipe) / uPx.y;
    c += (vec3(1.0, 0.42, 0.09) * 1.4 + 0.5) * uLine * exp(-ln * ln * 0.10) + vec3(1.0, 0.42, 0.09) * uLine * 0.5 * exp(-abs(ln) * 0.03);
    c *= uDim;
    c += (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.016;
    gl_FragColor = vec4(c, 1.0);
  }`;

// 肩：ふだんの立ち姿（idle_neutral）の動きは、左の鎖骨だけ上がったままで、左肩が右より 7〜10cm 高い（2026/12/30 nitoka「左肩変じゃない？ずっとこうだし。」）
//   鎖骨の骨を下げて、腕は、そのぶん戻して向きを変えない。値は、骨の高さを測って決めた（左右の差が 3cm くらいになるように）
const KATA = {
  idle_neutral: { Left: [0.1912, 0, -0.0182, 0.9814], Right: [-0.0464, 0, 0, 0.9989] },
  idle_breathing: { Left: [0.0849, 0, 0.0013, 0.9964], Right: [0.1156, 0, -0.0041, 0.9933] },
};
function kata(c, name) {
  for (const [side, d] of Object.entries(KATA[name] || {})) {
    const D = new THREE.Quaternion(...d), back = D.clone().invert(), k = new THREE.Quaternion();
    for (const t of c.tracks) {
      const s = t.name.endsWith(`${side}Shoulder.quaternion`), a = t.name.endsWith(`${side}Arm.quaternion`);
      if (s || a) for (let i = 0; i < t.values.length; i += 4) { k.fromArray(t.values, i); s ? k.multiply(D) : k.premultiply(back); k.toArray(t.values, i); }
    }
  }
  return c;
}
async function clip(name) {
  return (clips[name] ||= kata((await load(`${BASE}motion/${name}.glb`)).animations[0], name));
}
async function play(name, fade = 0.8) {
  const c = await clip(name);
  if (current === c) return;
  current = c;
  for (const b of bodies) start(b, c, fade);
}
function start(b, c, fade) {
    // 腰の高さだけ、体の大きさに合わせる（骨の向きは、どちらの体も同じ）
    const own = ((b.clips ||= new Map()).get(c)) || b.clips.set(c,  (() => {
      const k = c.clone();
      for (const t of k.tracks) if (t.name.endsWith(".position")) t.values = t.values.map(x => x * b.hip);
      return k;
    })()).get(c);
    const a = b.mixer.clipAction(own);
    a.reset().setEffectiveWeight(1).play();
    if (b.act && b.act !== a) b.act.crossFadeTo(a, fade, false);
    b.act = a;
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

  root = new THREE.Group();
  scene.add(root);
  add((await load(BASE + "mannequin.glb")).scene, 0, 1.72);
  if (st.who) await person(st.who);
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
  st.pts = pts;
  scene.add(pts);
  resize();
  await play(st.calm, 0);
  requestAnimationFrame(loop);
}
// 人ごと：背の高さと、部品（服・髪・顔・目・眉・まつげ）ごとの、模様と明るさの合わせ方
const EYES = { cut: 0.5, gloss: 0.9, shine: 420, tint: [1.15, 1.1, 1.06] }, BROW = { cut: 0.35, tint: [0.5, 0.4, 0.34], late: 0.5 }, LASH = { cut: 0.5, tint: [0.4, 0.35, 0.33], late: 0.5 }, SKIN = { gloss: 0.1, tint: [1.04, 1, 0.97] };
const hairOf = (t, gloss = 0.34) => ({ tint: t, cut: 0.42, gloss });
const PEOPLE = {
  ando: { tall: 1.71, suit: { tint: [1.35, 1.3, 1.28], cut: 0.3 }, hair: hairOf([0.3, 0.235, 0.2]) },
  mochizuki: { tall: 1.76, suit: {}, hair: hairOf([0.27, 0.22, 0.2], 0.3) },
  yamaguchi: { tall: 1.69, day: 1.42, suit: {}, himo: {}, hair: hairOf([0.62, 0.6, 0.58], 0.16), brow: { cut: 0.35, tint: [1.1, 1, 0.95], late: 0.5 } },
  shiori: { tall: 1.64, suit: {}, hair: hairOf([0.2, 0.17, 0.165], 0.4), bang: hairOf([0.2, 0.17, 0.165], 0.4) },
};
const models = {};
// 人の形を入れかえる（先に読んでおくだけなら fetchPerson）
const fetchPerson = who => (models[who] ||= load(`${BASE}${who}.glb?v=6`));
async function person(who) {
  st.who = who;
  if (!root) return; // まだ始まっていない。init が読む
  const g = await fetchPerson(who);
  if (st.who !== who) return;
  const old = bodies.find(b => b.me);
  if (old?.name === who) return;
  if (old) { root.remove(old.model); bodies = bodies.filter(b => b !== old); }
  PART = { eyes: EYES, brow: BROW, lash: LASH, skin: SKIN, ...PEOPLE[who] };
  const b = add(g.scene, 1, PEOPLE[who].tall);
  b.name = who;
  if (current) start(b, current, 0);
}
let PART = {};
function add(model, me, tall) {
  model.position.set(0, 0, 0);
  root.add(model);
  // 大きさは、はじめて立つときに一度だけ測る（同じ人がもう一度出るとき、動いたあとの形で測ると狂う）
  if (!model.userData.fit) {
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model, true), foot = me ? 0 : box.min.y, k = tall / (box.max.y - foot); // 人の形は、ひざ下を入れていないことがある。足もとは 0
    model.scale.multiplyScalar(k);
    model.userData.fit = -foot * k;
  }
  model.position.y = model.userData.fit;
  const b = { model, me, mixer: new THREE.AnimationMixer(model), act: null, hip: 1 };
  const plain = new THREE.ShaderMaterial({ uniforms: { ...U, uMe: { value: me } }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
  model.traverse(o => {
    if (o.isSkinnedMesh) {
      o.frustumCulled = false;
      if (me) {
        const map = (o.material.map || o.material.uniforms?.uTex.value), q = PART[o.name === "face" ? "skin" : o.name] || {};
        map.colorSpace = THREE.NoColorSpace;
        map.anisotropy = 4;
        o.material = new THREE.ShaderMaterial({
          uniforms: { ...U, uMe: { value: me }, uExp: { value: (PART[o.name === "face" ? "skin" : o.name] === SKIN && PART.day) || 1 }, uTex: { value: map }, uTint: { value: new THREE.Vector3(...(q.tint || [1, 1, 1])) }, uCut: { value: q.cut || 0 }, uGloss: { value: q.gloss || 0 }, uShine: { value: q.shine || 26 }, uLate: { value: q.late || 0 } },
          defines: { HUMAN: 1, ...(o.geometry.attributes._blink ? { FACE: 1 } : {}) },
          vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
        });
      } else o.material = plain;
    }
    if (o.isBone && /Hips$/.test(o.name) && me) b.hip = (o.userData.y ??= o.position.y) / 0.998;
    if (o.isBone && /Head$/.test(o.name)) b.head = o;
    if (o.isBone && /Neck$/.test(o.name)) b.neck = o;
    if (o.isBone && /Spine2$/.test(o.name)) b.spine = o;
  });
  bodies.push(b);
  return b;
}
function resize() {
  const w = el.clientWidth || 1, h = el.clientHeight || 1, pr = renderer.getPixelRatio();
  renderer.setSize(w, h, false);
  target.setSize(Math.round(w * pr), Math.round(h * pr));
  P.uPx.value.set(1 / w, 1 / h, 1 / pr);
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
const signal = (stat, seen) => { for (const k of ["stat", "seen"]) tw[k] = (tw[k] || 0) + 1; P.uStat.value = stat; P.uSeen.value = seen; };
const show = (ms = 2200, e) => (signal(0, 1), (P.uRise.value = 2), (U.uThin.value = 1), tween("top", v => (U.uTop.value = v), 0.3, 2.0, ms, e)); // e：動きの加速のしかた（0〜1 → 0〜1）
// 出てくる：何も映っていない → 細い光の線が集まる → 山で、体になる。ひと呼吸おいて、輪が広がり、うしろの帯がにじんでくる
//   （ノイズが走る形だった。2026/12/31 nitoka「うーん、まだ、できるよ。効果音込みで変える？オシャレな感じ。…優しい、アンニュイなオシャレな感じ？が好き。」）
//   集まる動きは、これまでと同じく加速する。音の山（koe.js の HIT）で、いちばん急に集まる
const set1 = u => v => (u.value = v);
const kill = (...k) => k.forEach(x => (tw[x] = (tw[x] || 0) + 1));
const standby = () => { top(2); signal(0, 1); kill("rise", "thin", "bloom", "ring", "band"); P.uRise.value = 0; U.uThin.value = 0.36; P.uBloom.value = 0; P.uRing.value = 9; P.uBand.value = 0; if (st.pts) st.pts.visible = false; };
const tune = (ms = 2000) => {
  P.uSolid.value = clamp01(U.uKA.value.x);
  kill("wave", "bloom");
  P.uBloom.value = 0;
  tween("wave", set1(U.uWave), 0.22, 0.22, ms * 0.3);
  tween("thin", set1(U.uThin), 0, 1, ms, x => 0.36 + 0.26 * x ** 5);
  return tween("rise", set1(P.uRise), 0, 1, ms, x => x);
};
// もう出ているとき（次の幕の言い分）：ほどけない・消えない。左右から来た光の糸が、体に吸いこまれて（gather）、届ききった瞬間に、輪が広がる（glow）
//   （前は、いったん糸にほどけて集まりなおしていた。2027/1/1 nitoka「最初左右から出るのはめっちゃいいと思う。だけど、こう言う人になってから、左右にノイズが走ったのかで、消えて、また人になるのはあってない感じがする。」「うーん、なんか、合うエフェクト入れて欲しいな」）
const gather = (ms = 2000) => (kill("bloom", "ring"), (P.uBloom.value = 0), (P.uRing.value = 9), (P.uSolid.value = clamp01(U.uKA.value.x)), tween("atsu", set1(P.uAtsu), 0, 1, ms, x => x));
const glow = (ms = 1500) => {
  kill("atsu"); P.uAtsu.value = 2;
  tween("ring", set1(P.uRing), 0, 6, ms * 2.4, x => x * (ms * 2.4) / 1000);
  return tween("bloom", set1(P.uBloom), 0, 1, ms, x => 0.6 * (1 - Math.exp(-(x * ms) / 90)) * (1 - x) ** 2.2);
};
const clear = (ms = 700, glow = 1500) => {
  kill("rise"); P.uRise.value = 2;
  if (st.pts) st.pts.visible = P.uMode.value.x === 0;
  const out = x => 1 - (1 - x) ** 3;
  tween("wave", set1(U.uWave), 0.22, 0, glow * 1.3, out);
  tween("bloom", set1(P.uBloom), 0, 1, glow, x => (1 - Math.exp(-(x * glow) / 80)) * (1 - x) ** 2.4); // 音と同じに、ふくらんでから、沈む
  tween("ring", set1(P.uRing), 0, 6, ms < 50 ? 1 : 6000, x => x);
  tween("band", set1(P.uBand), 0, bandOf(st.n || 0), ms < 50 ? 1 : 2200);
  return tween("thin", set1(U.uThin), U.uThin.value, 1, ms, x => x * x * (3 - 2 * x));
};
const top = v => { tw.top = (tw.top || 0) + 1; U.uTop.value = v; };
const hide = (ms = 2600) => (kill("rise"), (P.uRise.value = 2), tween("top", v => (U.uTop.value = v), 2.0, 0.3, ms));
const bandOf = n => 0.16 + 0.042 * n;
function res(n) {
  st.n = n;
  P.uBand.value = bandOf(n);
  setLook("A", n);
  setLook("B", n);
}
const freeze = ms => (st.frozen = performance.now() + ms);
// 割れて、描き直される
async function cut(n, big = 1) {
  setLook("A", st.n);
  P.uSeed.value = Math.random() * 90 + 1;
  freeze(620);
  P.uShear.value = 0.34 * big;
  tween("shear", v => (P.uShear.value = v), 0.34 * big, 0, 1050, t => (t < 0.38 ? t * 0.16 : ease((t - 0.38) / 0.62) * 0.94 + 0.06));
  U.uWave.value = 1;
  tween("wave", v => (U.uWave.value = v), 1, 0, 1700);
  await new Promise(k => setTimeout(k, 420));
  U.uSweep.value = 0.55;
  st.n = n;
  setLook("B", n);
  tween("band", v => (P.uBand.value = v), 1, bandOf(n), 1300);
  U.uEdge.value = 1;
  await tween("sweep", v => (U.uSweep.value = v), 0.55, 1.95, 1500);
  setLook("A", n);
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
  // 表情：かなしい・余裕
  st.sadGoal = { cry: 1, hurt: 0.45, final: 0.7, still: 0.2 }[m] || 0;
  st.slyGoal = { calm: 0.7, guard: 1 }[m] || 0;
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
// びくっとする：一瞬ノイズが走って、線が乱れる
function jolt() {
  if (P.uSeen.value > 0.99) tween("stat", v => (P.uStat.value = v), 0.7, 0, 460);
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
// ---------------- シロ・クロの表紙（2026/12/30 nitoka「だっさ笑笑　おしゃれな演出入れるところじゃないの？笑笑」） ----------------
//   poster({ lo, hi, wipe, fill, line })　pose({ x, y, z, look }, ms)　word(絵)
let word = null;
function poster(o) {
  if (o.word) { word?.dispose(); word = new THREE.CanvasTexture(o.word); word.colorSpace = THREE.NoColorSpace; word.minFilter = THREE.LinearFilter; word.generateMipmaps = false; P.tWord.value = word; }
  if (o.lo != null) P.uMode.value.x = o.lo;
  if (o.hi != null) P.uMode.value.y = o.hi;
  if (o.wipe != null) P.uWipe.value = o.wipe;
  if (o.foot) P.uFoot.value.set(...o.foot);
  if (o.fill != null) P.uFill.value = o.fill;
  if (o.line != null) P.uLine.value = o.line;
  // 昼の光は、白い表紙の前にいるところだけ
  const h = target ? target.height : 0, w = P.uWipe.value;
  U.uDay.value = P.uMode.value.x === 1 ? w * h : -1;
  if (st.pts) st.pts.visible = P.uMode.value.x === 0; // 白い紙に、光の粒は写さない
}
// 立つ場所とカメラを、なめらかに変える（ms が 0 なら、すぐ）
function pose({ x, y, z, look: l = 1.27 }, ms = 0) {
  const a = [st.vx, st.vy, st.camZGoal, st.lookYGoal], b = [x, y, z, l];
  const set = t => {
    [st.vx, st.vy, st.camZGoal, st.lookYGoal] = a.map((v, i) => lerp(v, b[i], t));
    if (renderer) place();
  };
  if (!ms) { set(1); st.camZ = z; st.lookY = l; return Promise.resolve(); }
  return tween("pose", set, 0, 1, ms);
}
// 顔だけ、こちらへ向ける（見返す stare とちがって、寄ってこない・乱れない）
const gaze = v => { st.stareGoal = v; if (v) { st.vel = 0; st.last = 0; } };
const dim = (v, ms = 500) => tween("dim", x => (P.uDim.value = x), P.uDim.value, v, ms);

const q = new THREE.Quaternion(), e = new THREE.Euler(), v3 = new THREE.Vector3(), m4 = new THREE.Matrix4(), q2 = new THREE.Quaternion();
// 顔：まばたき（ときどき2回続く）・声に合わせた口・表情
function face(now, dt) {
  if (now > (st.wink || 0) + 260) st.wink = now + (Math.random() < 0.18 ? 60 : 1700 + Math.random() * 3600);
  const w = (now - st.wink) / 260, shut = w > 0 && w < 1 ? Math.sin(Math.PI * Math.sqrt(w)) : 0;
  const mouth = clamp01((window.SLICE.voice?.() || 0) * 1.0), v = U.uFace.value, k = 1 - Math.pow(0.04, dt);
  v.x = st.slow < 1 ? 0 : shut; // 黙っているあいだは、まばたきも止まる
  v.y = lerp(v.y, mouth, 1 - Math.pow(0.0000001, dt));
  v.z = lerp(v.z, st.sadGoal || 0, k);
  v.w = lerp(v.w, st.slyGoal || 0, k);
}
let last = performance.now();
function loop(now) {
  for (const f of st.next.splice(0)) f(now); // 表紙の光の線：字や紙（CSS）と 3D を、同じコマで動かす
  if (window.SLICE.off) return requestAnimationFrame(loop); // 自動のテスト用：描かない
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  U.uTime.value += dt;
  for (const b of bodies) {
    // うつむき・見返しは、動きの上に毎回足す。前の回に足したぶんは、先に戻す（重なっていかないように）
    b.keep?.forEach(([o, k]) => o.quaternion.copy(k));
    b.model.visible = U.uWho.value.x === b.me || U.uWho.value.y === b.me;
    b.mixer.update(now < st.frozen ? 0 : dt * (st.slow ?? 1));
    b.keep ||= [b.neck, b.head, b.spine].map(o => [o, new THREE.Quaternion()]);
    b.keep.forEach(([o, k]) => k.copy(o.quaternion));
  }
  face(now, dt);
  const k = 1 - Math.pow(0.12, dt);
  st.bow = lerp(st.bow, st.bowGoal, k * 0.7);
  st.shake = lerp(st.shake, st.shakeGoal, k);
  st.stare = lerp(st.stare, st.stareGoal, 1 - Math.pow(0.01, dt));
  for (const { head, neck, spine, me } of bodies) {
    const bow = st.bow * (me ? 0.5 : 1); // 顔があるほうは、泣いている顔が見えるくらいに
    if (bow > 0.01) neck.quaternion.multiply(q.setFromEuler(e.set(bow * 0.42, 0, 0)));
    if (bow > 0.01) head.quaternion.multiply(q.setFromEuler(e.set(bow * 0.34, 0, 0)));
    spine.quaternion.multiply(q.setFromEuler(e.set(bow * 0.12 + Math.sin(now * 0.021) * Math.max(0, Math.sin(now * 0.0021)) * 0.022 * st.shake, 0, 0)));
    if (st.stare > 0.01) {
      head.updateWorldMatrix(true, false);
      head.getWorldPosition(v3);
      m4.lookAt(camera.position, v3, new THREE.Vector3(0, 1, 0));
      q2.setFromRotationMatrix(m4);
      head.parent.getWorldQuaternion(q).invert();
      head.quaternion.slerp(q.multiply(q2), st.stare);
    }
  }
  if (!st.drag) {
    st.yaw += st.vel * dt;
    st.vel *= Math.pow(0.04, dt);
    if (now - st.last > 2600) st.yaw = lerp(Math.atan2(Math.sin(st.yaw), Math.cos(st.yaw)), 0, 1 - Math.pow(0.3, dt));
  }
  root.rotation.y = st.yaw - 0.32 + Math.sin(U.uTime.value * 0.17) * 0.06;
  // 動きで横へ流れても、頭が画面の外へ出ないように、体ごと戻す
  const me = bodies.find(b => b.model.visible);
  if (me) {
    me.head.updateWorldMatrix(true, false);
    const x = me.head.getWorldPosition(v3).x - root.position.x;
    if (P.uRise.value < 1) P.uMid.value = v3.clone().setY(v3.y - 0.35).project(camera).x * 0.5 + 0.5;
    root.position.x = lerp(root.position.x, Math.max(-0.05, Math.min(0.1, x)) - x, 1 - Math.pow(0.008, dt));
  }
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

window.SLICE = { voice: null, off: false, init, person, fetchPerson, show, standby, tune, clear, gather, glow, hide, top, res, freeze, cut, mood, stare, jolt, zoom, spin, view, dim, poster, pose, gaze, frame: f => st.next.push(f), get wave() { return U.uWave.value; },
  // テスト用：いま見えている人の頭が、画面のどこにあるか（左右・上下とも、-1〜1 が画面の中）
  get head() { const m = bodies.find(b => b.model.visible); return m ? m.head.getWorldPosition(new THREE.Vector3()).project(camera).toArray().slice(0, 2).map(x => +x.toFixed(2)) : null; } };
