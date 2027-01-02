/* What is solid. Every built thing, trunk, stone and crown of leaves is laid into a grid of small boxes, so that whatever
   flies, swims or falls can ask whether a spot is free, and go round what stands in its way. */
import * as THREE from 'three';
import { height, breath } from './shared.js';

const CELL = 0.2, LOW = [-36, -0.4, -76], SIZE = [360, 78, 500];   /* x, height and z, in boxes */

export function solids() {
  const [nx, ny, nz] = SIZE, full = new Uint8Array(nx * ny * nz);
  const cell = (v, k) => Math.floor((v - LOW[k]) / CELL);
  const fill = (x, y, z, what = 1) => {
    const i = cell(x, 0), j = cell(y, 1), k = cell(z, 2);
    if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz) { const at = (k * ny + j) * nx + i; if (full[at] !== 1) full[at] = what; }
  };
  const m = new THREE.Matrix4(), one = new THREE.Matrix4();
  /* the surface of a shape, walked over in steps smaller than a box */
  function shape(mesh) {
    const g = mesh.geometry, p = g.attributes.position, index = g.index?.array, n = index ? index.length : p.count, at = new Float64Array(p.count * 3);
    for (let s = 0; s < (mesh.isInstancedMesh ? mesh.count : 1); s++) {
      m.copy(mesh.matrixWorld);
      if (mesh.isInstancedMesh) { mesh.getMatrixAt(s, one); m.multiply(one); }
      /* written out, for there are a great many: first where every corner stands, then the spots between them */
      const e = m.elements;
      for (let i = 0, k = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        at[k++] = e[0] * x + e[4] * y + e[8] * z + e[12];
        at[k++] = e[1] * x + e[5] * y + e[9] * z + e[13];
        at[k++] = e[2] * x + e[6] * y + e[10] * z + e[14];
      }
      for (let i = 0; i < n; i += 3) {
        const a = (index ? index[i] : i) * 3, b = (index ? index[i + 1] : i + 1) * 3, c = (index ? index[i + 2] : i + 2) * 3;
        const ax = at[a], ay = at[a + 1], az = at[a + 2], bx = at[b] - ax, by = at[b + 1] - ay, bz = at[b + 2] - az, cx = at[c] - ax, cy = at[c + 1] - ay, cz = at[c + 2] - az;
        const dx = bx - cx, dy = by - cy, dz = bz - cz;
        const steps = Math.ceil(Math.sqrt(Math.max(bx * bx + by * by + bz * bz, cx * cx + cy * cy + cz * cz, dx * dx + dy * dy + dz * dz)) / (CELL * 0.8));
        for (let u = 0; u <= steps; u++) for (let v = 0; v <= steps - u; v++) {
          const q = u / (steps || 1), r = v / (steps || 1);
          fill(ax + bx * q + cx * r, ay + by * q + cy * r, az + bz * q + cz * r);
        }
      }
    }
  }
  /* a heap of leaves: an egg lying down */
  function egg(x, y, z, rx, ry, rz) {
    for (let dz = -rz; dz <= rz; dz += CELL) for (let dy = -ry; dy <= ry; dy += CELL) {
      const left = 1 - (dz / rz) ** 2 - (dy / ry) ** 2;
      if (left <= 0) continue;
      const w = rx * Math.sqrt(left);
      for (let dx = -w; dx <= w; dx += CELL) fill(x + dx, y + dy, z + dz, 2);
    }
  }
  const at = (x, y, z) => {
    const i = cell(x, 0), j = cell(y, 1), k = cell(z, 2);
    return i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz ? full[(k * ny + j) * nx + i] : 0;
  };
  const AROUND = [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0], [0.7, 0, 0.7], [-0.7, 0, 0.7], [0.7, 0, -0.7], [-0.7, 0, -0.7]];
  /* is there something within r of this spot? */
  const hit = (x, y, z, r = 0) => (r ? AROUND.some(([u, v, w]) => at(x + u * r, y + v * r, z + w * r)) : at(x, y, z) > 0);
  const hard = (x, y, z) => at(x, y, z) === 1;
  /* the same, with the ground and the water counted too */
  const blocked = (x, y, z, r = 0) => y - r * 0.5 < Math.max(0, height(x, z)) || hit(x, y, z, r);
  /* everything in a group that can be seen, but for leaves, which are laid in as eggs */
  const lay = async (group, skip) => {
    const all = [];
    group.updateMatrixWorld(true);
    group.traverseVisible((o) => { if (o.isMesh && !o.geometry.attributes.aOut && !skip?.(o)) all.push(o); });
    for (const o of all) { await breath(); shape(o); }
  };
  function crowns(clumps, woods) {
    for (const c of clumps) if (c.r > 0.15) egg(c.p.x, c.p.y + c.r * 0.15, c.p.z, c.r * 1.1, c.r * 0.72, c.r * 1.1);
    for (const t of woods) if (t.z > LOW[2]) {
      if (t.pine) for (let k = 0; k < 5; k++) egg(t.x, t.y + t.s * (0.35 + k * 0.6), t.z, t.s * (0.72 - k * 0.13), t.s * 0.45, t.s * (0.72 - k * 0.13));
      else egg(t.x, t.y + t.s * 1.15, t.z, t.s * 1.1, t.s * 1.05, t.s * 1.1);
      for (let y = 0; y < t.s; y += CELL) fill(t.x, t.y + y, t.z);
    }
  }
  return { lay, crowns, shape, hit, hard, blocked, full };
}
