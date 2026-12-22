// 素材の人形（FBX → GLB にしたもの）を、ゲームで読む軽い形にする
//   使い方：tools/3d で
//     node_modules/fbx2gltf/bin/Linux/FBX2glTF -b -i ../../素材/3D/人形/<名前>.fbx -o <作業場所>/<短い名前>
//     node figures.mjs <作業場所>
//   marker（目じるしの人）：体と帽子だけ。模様（目じるしの点）は 512 に縮めて残す
//   人の人形を足すときは、下の run を一行ふやす（模様の色だけ残す。最後に色がにじむところで使う）
//   （スーツの人 Ch45 は、覆面と血の模様だったので使わない。2026/12/22）
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { prune, dedup, quantize, textureCompress, weld } from "@gltf-transform/functions";
import sharp from "sharp";
const dir = process.argv[2];
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
async function run(name, keepMeshes, size, dropSlots) {
  const doc = await io.read(`${dir}/${name}.glb`);
  const root = doc.getRoot();
  for (const node of root.listNodes()) {
    const m = node.getMesh();
    if (m && keepMeshes && !keepMeshes.some(k => m.getName().includes(k))) { node.setMesh(null); node.setSkin(null); }
  }
  // 骨の名前を白い人形とそろえる（スーツの人は mixamorig1: になっている）。動きを共有するため
  for (const node of root.listNodes()) node.setName(node.getName().replace(/^mixamorig\d+:/, "mixamorig:"));
  // 人形についてきた動き（FBX の取り込み）は使わない
  for (const a of root.listAnimations()) a.dispose();
  for (const mat of root.listMaterials()) {
    for (const s of dropSlots) mat[`set${s}`](null);
    mat.setAlphaMode("OPAQUE");
  }
  await doc.transform(
    prune(),
    dedup(),
    textureCompress({ encoder: sharp, targetFormat: "jpeg", resize: [size, size], quality: 82 }),
    quantize(),
  );
  await io.write(`../../docs/3d/${name}.glb`, doc);
}
await run("marker", ["Body", "Hat"], 512, ["NormalTexture", "EmissiveTexture", "MetallicRoughnessTexture", "OcclusionTexture"]);
console.log("ok");
