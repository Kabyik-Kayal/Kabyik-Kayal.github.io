/* Lettering cut into wood with a chisel. The words give a shape; the further a spot lies inside it, the deeper it is cut,
   down to a flat floor. Then the light: walls that face the sun shine, those that turn from it are dark, and the near
   edge throws its shadow on the floor. The grain of the board runs on through the cut. */
import { pen } from './shared.js';

/* how far every spot lies from the nearest spot outside (Felzenszwalb and Huttenlocher), along one line after the other */
function spread(f, n, at, step, d, v, z) {
  let k = 0;
  v[0] = 0; z[0] = -1e20; z[1] = 1e20;
  const q = (i) => f[at + i * step];
  for (let i = 1; i < n; i++) {
    let s;
    do { const p = v[k]; s = (q(i) + i * i - q(p) - p * p) / (2 * i - 2 * p); } while (s <= z[k] && --k > -1);
    v[++k] = i; z[k] = s; z[k + 1] = 1e20;
  }
  k = 0;
  for (let i = 0; i < n; i++) { while (z[k + 1] < i) k++; d[i] = (i - v[k]) ** 2 + q(v[k]); }
  for (let i = 0; i < n; i++) f[at + i * step] = d[i];
}

/* write: draws the words, in any colour; wood: the board's own picture, stretched over the same face;
   deep: how deep the cut is, in dots; floor: what the cut wood is multiplied by; leaf: a colour laid into the cut instead (gold);
   sun: where the light comes from, [right, down] */
export function carve(g, w, h, write, { wood, deep = 6, floor = [0.50, 0.40, 0.36], leaf = null, sun = [-0.62, -0.78] }) {
  const c = document.createElement('canvas'), q = pen(c);
  c.width = w; c.height = h;
  write(q);
  const all = q.getImageData(0, 0, w, h).data;
  /* most of a board has no letters on it: only the part that has is worked on, with room round it for the far lip. Where they
     come close to its rim it is taken as a whole */
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let y = 0, i = 3; y < h; y++) for (let x = 0; x < w; x++, i += 4) if (all[i]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
  if (x1 < 0) return;
  const room = Math.ceil(deep) + 4, W = w, H = h;
  x0 -= room; x1 += room; y0 -= room; y1 += room;
  if (x0 < 0 || x1 >= w) { x0 = 0; x1 = w - 1; }
  if (y0 < 0 || y1 >= h) { y0 = 0; y1 = h - 1; }
  w = x1 - x0 + 1; h = y1 - y0 + 1;
  const mask = q.getImageData(x0, y0, w, h).data, f = new Float64Array(w * h), m = Math.max(w, h), d = new Float64Array(m), v = new Int32Array(m), z = new Float64Array(m + 1);
  for (let i = 0; i < f.length; i++) f[i] = mask[i * 4 + 3] > 127 ? 1e12 : 0;
  for (let x = 0; x < w; x++) spread(f, h, x, w, d, v, z);
  for (let y = 0; y < h; y++) spread(f, w, y * w, 1, d, v, z);
  /* soft edges keep their part of a dot; a little smoothing takes the steps out of the slopes */
  const cut = new Float32Array(w * h), tmp = new Float32Array(w * h);
  for (let i = 0; i < f.length; i++) { const a = mask[i * 4 + 3] / 255; cut[i] = f[i] > 0 ? Math.max(0, Math.sqrt(f[i]) - 0.5 + (f[i] < 2.1 ? a - 0.5 : 0)) : 0; }
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < f.length - 1; i++) tmp[i] = (cut[i - 1] + 2 * cut[i] + cut[i + 1]) / 4;
    for (let i = w; i < f.length - w; i++) cut[i] = (tmp[i - w] + 2 * tmp[i] + tmp[i + w]) / 4;
  }
  const low = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : Math.min(deep, cut[y * w + x]));
  c.getContext('2d').clearRect(0, 0, W, H);
  q.drawImage(wood, 0, 0, W, H);
  const skin = q.getImageData(x0, y0, w, h).data, pic = g.createImageData(w, h), o = pic.data, [lx, ly] = sun;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, j = i * 4, a = mask[j + 3] / 255;
    /* the far lip, worn smooth, catches a line of light */
    const nx = Math.round(x + lx * deep * 0.34), ny = Math.round(y + ly * deep * 0.34), lip = nx >= 0 && ny >= 0 && nx < w && ny < h ? (mask[(ny * w + nx) * 4 + 3] / 255) * (1 - a) : 0;
    if (a < 0.004 && lip < 0.004) continue;
    const here = low(x, y), gx = (low(x + 1, y) - low(x - 1, y)) / 2, gy = (low(x, y + 1) - low(x, y - 1)) / 2, n = Math.sqrt(gx * gx + gy * gy + 0.64);
    let shade = 0;
    for (let s = 1; s <= 4; s++) { const r = deep * 0.42 * s; shade = Math.max(shade, Math.min(1, Math.max(0, (here - low(Math.round(x + lx * r), Math.round(y + ly * r)) - r * 0.62) / (deep * 0.22)))); }
    const lit = Math.max(0, (gx * lx + gy * ly + 0.8 * 0.72) / n) * (1 - 0.85 * shade), k = (leaf ? 0.34 : 0.30) + 1.12 * lit, glint = leaf ? Math.max(0, lit - 0.78) * 2.4 : 0;
    const b = a / Math.max(1e-4, a + lip * 0.55);
    for (let e = 0; e < 3; e++) {
      const grain = skin[j + e], base = leaf ? leaf[e] * (0.90 + 0.10 * grain / 160) : grain * floor[e];
      o[j + e] = Math.min(255, (leaf ? base * Math.min(1.12, k) + [92, 34, 14][e] * Math.max(0, 1 - k) : base * k) + 255 * glint) * b + Math.min(255, grain * 1.28 + 34) * (1 - b);
    }
    o[j + 3] = 255 * Math.min(1, a + lip * 0.55);
  }
  g.putImageData(pic, x0, y0);
}
