// 写しの人の形（hito.py が書き出した GLB）に、模様をつけて軽くする → docs/3d/<だれ>.glb
//   使い方：tools/3d で node pack.mjs <だれ> <hito.py の書き出し.glb> <ara3d-data の assets/textures> [模様だけ書き出すフォルダ]
//   模様も MakeHuman の CC0（色は塗りかえている）。くつ・ひざ下は入れていない
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTTextureWebP } from "@gltf-transform/extensions";
import { quantize } from "@gltf-transform/functions";
import fs from "node:fs";
import sharp from "sharp";
const [who, src, T, dump] = process.argv.slice(2);
// [ファイル, 大きさ, 画質, 塗りかえ]　塗りかえ：下の色を全体に、箱（0〜1 の x0,y0,x1,y1）の中は別の色に（もとの明るさは残す）
const eyes = ["eyes_darkbrown.png", 256, 85];
const PEOPLE = {
  ando: { skin: ["skin_young_asian_female.jpg", 1536, 80], suit: ["outfit_toigo_female_suit.png", 1024, 78], hair: ["hair_toigo_curled_under_bob_dye.png", 768, 78], eyes, brow: ["eyebrows_eyebrow003.png", 256, 85], lash: ["eyelashes_eyelashes01.png", 256, 85] },
  mochizuki: {
    skin: ["skin_young_asian_male.jpg", 1536, 80], eyes, brow: ["eyebrows_eyebrow004.png", 256, 85], lash: ["eyelashes_eyelashes03.png", 256, 85], hair: ["hair_culturalibre_hair_05_dye.jpg", 768, 78],
    suit: ["outfit_male_casualsuit01_dye.jpg", 1024, 80, { all: [226, 232, 240], box: [[0.352, 0, 0.71, 1, [70, 74, 86]], [0.02, 0.06, 0.33, 0.31, [40, 38, 36]]] }],
  },
  yamaguchi: {
    skin: ["skin_old_asian_male.jpg", 1536, 80], eyes, brow: ["eyebrows_eyebrow001.png", 256, 85], lash: ["eyelashes_eyelashes03.png", 256, 85], hair: ["hair_short04_dye.png", 768, 78],
    suit: ["outfit_male_casualsuit05_solid.jpg", 1024, 80, { all: [142, 152, 146], box: [[0.575, 0, 0.695, 0.305, [236, 232, 222]], [0.835, 0.25, 0.96, 0.555, [236, 232, 222]], [0.005, 0.12, 0.16, 0.17, [236, 232, 222]], [0.005, 0.18, 0.207, 0.222, [236, 232, 222]], [0.605, 0.555, 0.805, 0.63, [236, 232, 222]], [0, 0.55, 0.6, 1, [104, 112, 112]]] }],
    himo: ["#2f6a48", "#3d7f59"], // 総務は緑
  },
  shiori: {
    skin: ["skin_young_asian_female.jpg", 1536, 80], eyes, brow: ["eyebrows_eyebrow001.png", 256, 85], lash: ["eyelashes_eyelashes01.png", 256, 85], hair: ["hair_long01_dye.png", 768, 78], bang: ["hair_toigo_blunt_bob_with_bangs_dye.png", 768, 78],
    // 本編の立ち絵（白いシャツ・細いネクタイ・黒い上着）に合わせる。襟と前の合わせ目があるので、線や石膏の段でも、服を着ているのが分かる
    suit: ["outfit_toigo_female_double-breasted_suit_dye.jpg", 1024, 80, { all: [46, 48, 57], box: [[0.43, 0.06, 0.775, 0.195, [238, 238, 240]], [0.48, 0.187, 0.555, 0.3, [30, 31, 38]], [0.81, 0.05, 0.95, 0.19, [120, 118, 112]], [0.455, 0.32, 0.555, 0.59, [70, 73, 86]]] }],
  },
};
const TEX = PEOPLE[who];
async function image([f, size, q, paint]) {
  if (Array.isArray(f)) return sharp({ create: { width: 8, height: 8, channels: 3, background: { r: f[0], g: f[1], b: f[2] } } }).webp().toBuffer();
  let img = sharp(`${T}/${f}`).resize(size, size, { fit: "fill" });
  if (paint) {
    const { data, info } = await img.removeAlpha().raw().toBuffer({ resolveWithObject: true });
    // 部品ごとの、ふつうの明るさを測って、そこが塗りたい色になるようにする
    const boxes = [[0, 0, 1, 1, paint.all], ...paint.box], at = (x, y) => { let k = 0; boxes.forEach((b, i) => { if (x >= b[0] * size && x < b[2] * size && y >= b[1] * size && y < b[3] * size) k = i; }); return k; };
    const lum = i => (data[i] + data[i + 1] + data[i + 2]) / 3, hist = boxes.map(() => []);
    for (let y = 0; y < size; y += 4) for (let x = 0; x < size; x += 4) hist[at(x, y)].push(lum((y * size + x) * info.channels));
    const mid = hist.map(h => h.sort((a, b) => a - b)[h.length >> 1] || 128);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = (y * size + x) * info.channels, k = at(x, y), v = 1 + (lum(i) / mid[k] - 1) * (paint.flat ?? 1);
      for (let c = 0; c < 3; c++) data[i + c] = Math.max(0, Math.min(255, boxes[k][4][c] * v));
    }
    img = sharp(data, { raw: info });
  }
  return img.webp({ quality: q, alphaQuality: 90 }).toBuffer();
}
// 社員証のひも：左半分がひも（色は部署ごと。帳簿と同じ）、右半分が札
const himo = ([base, line]) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="192"><rect width="256" height="192" fill="${base}"/><rect x="50" width="24" height="192" fill="${line}"/><rect x="132" width="124" height="192" rx="6" fill="#f1efe9"/><rect x="132" width="124" height="30" fill="${base}"/><rect x="146" y="46" width="44" height="56" fill="#b9b2a8"/><rect x="200" y="54" width="42" height="7" fill="#8f8a82"/><rect x="200" y="70" width="30" height="6" fill="#bcb6ac"/><rect x="146" y="122" width="96" height="14" fill="#2b2a28"/><rect x="146" y="150" width="60" height="7" fill="#aaa49b"/></svg>`)).webp({ quality: 88 }).toBuffer();
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), doc = await io.read(src), made = {};
for (const mesh of doc.getRoot().listMeshes()) {
  const n = mesh.getName(), k = n === "face" ? "skin" : n;
  made[k] ||= await (async () => {
    const img = k === "himo" ? await himo(TEX[k]) : await image(TEX[k]);
    console.log(k, Math.round(img.length / 1024) + "KB");
    if (dump) fs.writeFileSync(`${dump}/${who}_${k}.png`, await sharp(img).png().toBuffer());
    return doc.createMaterial(k).setBaseColorTexture(doc.createTexture(k).setImage(img).setMimeType("image/webp"));
  })();
  for (const p of mesh.listPrimitives()) p.setMaterial(made[k]);
}
doc.createExtension(EXTTextureWebP).setRequired(true);
// 点の場所を小さい整数にする。表情の動き（_BLINK など）も、同じ縮め方にそろえる
const prims = doc.getRoot().listMeshes().flatMap(m => m.listPrimitives()), width = a => { const x = a.getArray(); let lo = 1e9, hi = -1e9; for (let i = 1; i < x.length; i += 3) { lo = Math.min(lo, x[i]); hi = Math.max(hi, x[i]); } return (hi - lo) * (a.getNormalized() ? 1 / 32767 : 1); };
const was = prims.map(p => width(p.getAttribute("POSITION")));
await doc.transform(quantize({ quantizePosition: 14, quantizeTexcoord: 12, pattern: /^(POSITION|NORMAL|TEXCOORD_0|JOINTS_0|WEIGHTS_0)$/ }));
prims.forEach((p, i) => {
  const k = width(p.getAttribute("POSITION")) / was[i];
  for (const s of p.listSemantics().filter(s => s[0] === "_")) {
    const a = p.getAttribute(s);
    a.setArray(Int16Array.from(a.getArray(), v => Math.round(v * k * 32767))).setNormalized(true);
  }
});
await io.write(process.env.OUT || `../../docs/3d/${who}.glb`, doc);
