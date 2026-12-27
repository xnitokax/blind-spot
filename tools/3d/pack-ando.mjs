// 安藤の人の形（ando.py が書き出した GLB）に、模様をつけて軽くする → docs/3d/ando.glb
//   使い方：tools/3d で node pack-ando.mjs <ando.py の書き出し.glb> <ara3d-data の assets/textures>
//   模様も MakeHuman の CC0。くつ・ひざ下は入れていない
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { quantize } from "@gltf-transform/functions";
import sharp from "sharp";
const [src, T] = process.argv.slice(2);
const TEX = {
  skin: ["skin_young_asian_female.jpg", 1536, 80], face: "skin",
  suit: ["outfit_toigo_female_suit.png", 1024, 78], hair: ["hair_toigo_curled_under_bob_dye.png", 768, 78],
  eyes: ["eyes_darkbrown.png", 256, 85], brow: ["eyebrows_eyebrow003.png", 256, 85], lash: ["eyelashes_eyelashes01.png", 256, 85],
};
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), doc = await io.read(src), made = {};
for (const mesh of doc.getRoot().listMeshes()) {
  const n = mesh.getName(), k = typeof TEX[n] === "string" ? TEX[n] : n;
  made[k] ||= await (async () => {
    const [f, size, q] = TEX[k], img = await sharp(`${T}/${f}`).resize(size, size, { fit: "fill" }).webp({ quality: q, alphaQuality: 90 }).toBuffer();
    console.log(k, Math.round(img.length / 1024) + "KB");
    return doc.createMaterial(k).setBaseColorTexture(doc.createTexture(k).setImage(img).setMimeType("image/webp"));
  })();
  for (const p of mesh.listPrimitives()) p.setMaterial(made[k]);
}
const { EXTTextureWebP } = await import("@gltf-transform/extensions");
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
await io.write("../../docs/3d/ando.glb", doc);
