/* Packs world.glb tighter after build.py has written it: Blender stores every mesh in the order it was made, which takes
   about twice the room. The numbers stay the ones Blender rounded to; only their order changes, and triangles that
   rounding had already flattened to a line, which are never drawn, are left out. Each mesh is read back and checked.
   Of triangles that lie in the same place only the last, the one that shows, is kept.
   Only what one sees through stays as it was: there the order decides which side is painted over which.
   Run: npm install --no-save draco3dgltf, then node world/blender/pack.mjs [in.glb out.glb] */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import draco3d from 'draco3dgltf';

const home = fileURLToPath(new URL('../assets/world.glb', import.meta.url)), [from = home, to = from] = process.argv.slice(2);
const reader = await draco3d.createDecoderModule(), writer = await draco3d.createEncoderModule();
const CLEAR = ['chime_glass'];
const BITS = { POSITION: 14, NORMAL: 10, COLOR: 10, TEX_COORD: 14 };   /* as in build.py */
const kind = (name) => (name.startsWith('TEXCOORD') ? 'TEX_COORD' : name.replace(/_\d$/, ''));

function unpack(data, names) {
  const decoder = new reader.Decoder(), buffer = new reader.DecoderBuffer(), mesh = new reader.Mesh();
  buffer.Init(new Int8Array(data), data.length);
  if (!decoder.DecodeBufferToMesh(buffer, mesh).ok()) throw new Error('unreadable mesh');
  const faces = mesh.num_faces(), points = mesh.num_points(), at = reader._malloc(faces * 12);
  decoder.GetTrianglesUInt32Array(mesh, faces * 12, at);
  const index = new Uint32Array(reader.HEAPU32.buffer, at, faces * 3).slice();
  reader._free(at);
  const parts = Object.entries(names).map(([name, id]) => {
    const a = decoder.GetAttributeByUniqueId(mesh, id), size = a.num_components(), bytes = points * size * 4, p = reader._malloc(bytes);
    decoder.GetAttributeDataArrayForAllPoints(mesh, a, reader.DT_FLOAT32, bytes, p);
    const values = new Float32Array(reader.HEAPF32.buffer, p, points * size).slice();
    reader._free(p);
    return { name, size, values };
  });
  for (const x of [mesh, buffer, decoder]) reader.destroy(x);
  return { faces, points, index, parts };
}

/* where two triangles lie in one and the same place only the later one is ever seen, so the earlier goes, or the new order
   might bring it out */
function bare(m) {
  const P = m.parts.find((p) => p.name === 'POSITION').values, last = new Map(), index = [];
  const spot = (f) => [0, 1, 2].map((c) => P.slice(m.index[f * 3 + c] * 3, m.index[f * 3 + c] * 3 + 3).join()).sort().join('/');
  for (let f = 0; f < m.faces; f++) last.set(spot(f), f);
  for (let f = 0; f < m.faces; f++) if (last.get(spot(f)) === f) index.push(...m.index.subarray(f * 3, f * 3 + 3));
  return { ...m, faces: index.length / 3, index: new Uint32Array(index) };
}

function pack({ faces, points, index, parts }) {
  const encoder = new writer.Encoder(), builder = new writer.MeshBuilder(), mesh = new writer.Mesh(), out = new writer.DracoInt8Array(), names = {};
  builder.AddFacesToMesh(mesh, faces, index);
  for (const { name, size, values } of parts) names[name] = builder.AddFloatAttributeToMesh(mesh, writer[kind(name)], points, size, values);
  for (const [k, bits] of Object.entries(BITS)) encoder.SetAttributeQuantization(writer[k], bits);
  encoder.SetSpeedOptions(0, 0);
  encoder.SetEncodingMethod(writer.MESH_EDGEBREAKER_ENCODING);
  const length = encoder.EncodeMeshToDracoBuffer(mesh, out), data = Buffer.alloc(length);
  if (!length) throw new Error('could not pack');
  for (let i = 0; i < length; i++) data[i] = out.GetValue(i);
  for (const x of [out, mesh, builder, encoder]) writer.destroy(x);
  return { data, names };
}

/* the furthest any number has moved, by attribute, matching triangles by where they are */
function moved(a, b) {
  const place = a.parts.findIndex((p) => p.name === 'POSITION'), far = a.parts.map(() => 0);
  const box = a.parts[place].values, step = Math.max(...[0, 1, 2].map((k) => { let lo = 1e9, hi = -1e9; for (let i = k; i < box.length; i += 3) { lo = Math.min(lo, box[i]); hi = Math.max(hi, box[i]); } return hi - lo; })) / 16383;
  const low = [0, 1, 2].map((k) => { let lo = 1e9; for (let i = k; i < box.length; i += 3) lo = Math.min(lo, box[i]); return lo; });
  const corners = (m, f) => [0, 1, 2].map((c) => { const i = m.index[f * 3 + c], all = []; for (const p of m.parts) for (let k = 0; k < p.size; k++) all.push(p.values[i * p.size + k]); return all; });
  const start = a.parts.slice(0, place).reduce((n, p) => n + p.size, 0), key = (c) => c.slice(start, start + 3).map((v, k) => Math.round((v - low[k]) / step)).join();
  const turned = (cs) => { const ks = cs.map(key), first = [0, 1, 2].reduce((m, i) => (ks[i] + ks[(i + 1) % 3] < ks[m] + ks[(m + 1) % 3] ? i : m), 0); return [0, 1, 2].map((i) => cs[(first + i) % 3]); };
  const found = new Map();
  let real = 0;
  for (let f = 0; f < a.faces; f++) {
    const t = turned(corners(a, f)), ks = t.map(key), k = ks.join('/');
    if (new Set(ks).size < 3) continue;   /* flat: nothing to see */
    real++;
    (found.get(k) || found.set(k, []).get(k)).push(t.flat());
  }
  for (let f = 0; f < b.faces; f++) {
    const t = turned(corners(b, f)), flat = t.flat(), list = found.get(t.map(key).join('/'));
    if (!list?.length) throw new Error('a triangle went missing');
    let best = 0, least = Infinity;
    list.forEach((o, i) => { const d = o.reduce((s, v, k) => s + Math.abs(v - flat[k]), 0); if (d < least) { least = d; best = i; } });
    const [o] = list.splice(best, 1);
    for (let c = 0, i = 0; c < 3; c++) a.parts.forEach((p, n) => { for (let k = 0; k < p.size; k++, i++) far[n] = Math.max(far[n], Math.abs(o[i] - flat[i])); });
  }
  if (real !== b.faces) throw new Error(`${real} triangles became ${b.faces}`);
  return Object.fromEntries(a.parts.map((p, n) => [p.name, far[n]]));
}

const file = fs.readFileSync(from), cut = file.readUInt32LE(12), json = JSON.parse(file.subarray(20, 20 + cut)), body = file.subarray(28 + cut), chunks = [], worst = {};
let length = 0;
for (const mesh of json.meshes) for (const part of mesh.primitives) {
  const how = part.extensions.KHR_draco_mesh_compression, view = json.bufferViews[how.bufferView], start = view.byteOffset || 0;
  let data = body.subarray(start, start + view.byteLength);
  if (!CLEAR.includes(mesh.name)) {
    const was = bare(unpack(data, how.attributes)), packed = pack(was), now = unpack(packed.data, packed.names);
    for (const [k, v] of Object.entries(moved(was, now))) worst[k] = Math.max(worst[k] || 0, v);
    data = packed.data;
    how.attributes = packed.names;
    for (const id of Object.values(part.attributes)) json.accessors[id].count = now.points;
  }
  const pad = Buffer.alloc((4 - (data.length % 4)) % 4);
  view.byteOffset = length;
  view.byteLength = data.length;
  chunks.push(data, pad);
  length += data.length + pad.length;
}
if (chunks.length !== json.bufferViews.length * 2) throw new Error('something in the file is not a packed mesh');
json.buffers[0].byteLength = length;
let text = Buffer.from(JSON.stringify(json));
text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')]);
const head = Buffer.alloc(20), mid = Buffer.alloc(8);
[0x46546c67, 2, 28 + text.length + length, text.length, 0x4e4f534a].forEach((v, i) => head.writeUInt32LE(v, i * 4));
[length, 0x004e4942].forEach((v, i) => mid.writeUInt32LE(v, i * 4));
fs.writeFileSync(to, Buffer.concat([head, text, mid, ...chunks]));
console.log(`${file.length} -> ${fs.statSync(to).size} bytes; furthest any number moved:`, worst);
