/* Bakes the far mountains:  node blender/erode.mjs
   Crest lines are laid out by hand to compose the view, then rivers are simulated over them
   (stream-power erosion, as in Braun & Willett / Cordonnier) so the spurs and gullies branch like real ranges.
   Writes assets/range.bin.gz, and range-small.bin.gz for phones: uint16 heights (differences along each row), uint8 sun visibility, uint8 water flow. */
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const W = 761, H = 321, CELL = 2, X0 = -760, Z0 = -880, N = W * H;

/* crest lines as [x, z, height]; the last number of each entry is how far its flanks reach */
const RIDGES = [
  /* the great peak beyond the cottage, its shoulders and two spurs running toward the valley */
  [[[50, -590, 26], [112, -548, 58], [152, -522, 76], [183, -508, 112], [214, -512, 80], [262, -492, 70], [305, -468, 88], [360, -446, 52], [450, -425, 58], [560, -440, 38]], 150],
  [[[183, -508, 112], [168, -462, 66], [128, -420, 34], [96, -380, 14]], 80],
  [[[183, -508, 112], [225, -452, 58], [232, -398, 24]], 72],
  [[[305, -468, 88], [286, -408, 46], [300, -360, 18]], 78],
  /* the western massif */
  [[[-560, -430, 34], [-420, -470, 66], [-330, -490, 54], [-258, -505, 94], [-206, -534, 60], [-150, -548, 66], [-70, -600, 26]], 140],
  [[[-258, -505, 94], [-228, -444, 46], [-168, -396, 16]], 76],
  [[[-420, -470, 66], [-372, -404, 26]], 70],
  /* far blue range closing the valley */
  [[[-760, -770, 66], [-540, -795, 108], [-420, -780, 62], [-310, -790, 90], [-190, -800, 56], [-80, -806, 92], [30, -815, 50], [110, -800, 78], [250, -790, 112], [380, -800, 60], [480, -795, 90], [610, -790, 70], [760, -775, 104]], 105],
];

let seed = 7;
const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const lattice = Float32Array.from({ length: 4096 }, rand);
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const at = (a, b) => lattice[(a * 131 + b * 57) & 4095];
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
}
const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1 + 5, y * 2.1) * 0.29 + noise(x * 4.3, y * 4.3 + 9) * 0.16;

function envelope(x, z) {
  const wx = x + (fbm(x / 70, z / 70) - 0.5) * 36, wz = z + (fbm(x / 70 + 31, z / 70) - 0.5) * 36;
  let best = 0;
  for (const [line, reach] of RIDGES) {
    for (let s = 0; s < line.length - 1; s++) {
      const [ax, az, ah] = line[s], [bx, bz, bh] = line[s + 1];
      const dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((wx - ax) * dx + (wz - az) * dz) / (dx * dx + dz * dz)));
      const d = Math.hypot(wx - ax - dx * t, wz - az - dz * t) / reach;
      if (d < 1) best = Math.max(best, (ah + (bh - ah) * t) * (1 - d) ** 1.45);
    }
  }
  return best;
}

const h = new Float64Array(N), base = new Float64Array(N), talus = new Float32Array(N);
const edge = (i) => { const x = i % W, y = (i / W) | 0; return x === 0 || y === 0 || x === W - 1 || y === H - 1; };
for (let j = 0; j < H; j++) {
  for (let i = 0; i < W; i++) {
    const k = j * W + i, x = X0 + i * CELL, z = Z0 + j * CELL;
    base[k] = envelope(x, z);
    const rough = (fbm(x / 34, z / 34) - 0.5) * 16 + (fbm(x / 13 + 7, z / 13) - 0.5) * 5;
    h[k] = edge(k) ? 0 : base[k] * (1 + (fbm(x / 55 + 3, z / 55) - 0.5) * 0.35) + rough * Math.min(1, base[k] / 18) + rand() * 0.3;
    talus[k] = 0.85 + 0.95 * noise(x / 27, z / 27);
  }
}

/* priority flood from the edges: gives every cell a downhill neighbour and an order from outlets upward */
const heapK = new Float64Array(N), heapV = new Int32Array(N);
let size = 0;
function push(key, v) {
  let i = size++;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heapK[p] <= key) break;
    heapK[i] = heapK[p]; heapV[i] = heapV[p]; i = p;
  }
  heapK[i] = key; heapV[i] = v;
}
function pop() {
  const top = heapV[0], key = heapK[--size], v = heapV[size];
  let i = 0;
  for (;;) {
    let c = 2 * i + 1;
    if (c >= size) break;
    if (c + 1 < size && heapK[c + 1] < heapK[c]) c++;
    if (heapK[c] >= key) break;
    heapK[i] = heapK[c]; heapV[i] = heapV[c]; i = c;
  }
  heapK[i] = key; heapV[i] = v;
  return top;
}

const order = new Int32Array(N), receiver = new Int32Array(N), dist = new Float32Array(N);
const done = new Uint8Array(N), queued = new Uint8Array(N), area = new Float64Array(N);
const NB = [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1], ND = [1.414, 1, 1.414, 1, 1, 1.414, 1, 1.414];

function route() {
  done.fill(0); queued.fill(0); receiver.fill(-1);
  size = 0;
  for (let k = 0; k < N; k++) if (edge(k)) { queued[k] = 1; push(h[k], k); }
  let n = 0;
  while (size) {
    const k = pop();
    order[n++] = k;
    done[k] = 1;
    const x = k % W;
    for (let d = 0; d < 8; d++) {
      const m = k + NB[d];
      if (m < 0 || m >= N || Math.abs((m % W) - x) > 1 || queued[m]) continue;
      queued[m] = 1;
      receiver[m] = k; dist[m] = ND[d];
      push(Math.max(h[m], h[k]), m);
    }
    /* steepest descent among neighbours already settled */
    if (!edge(k)) {
      let steep = 0;
      for (let d = 0; d < 8; d++) {
        const m = k + NB[d];
        if (!done[m]) continue;
        const s = (h[k] - h[m]) / ND[d];
        if (s > steep) { steep = s; receiver[k] = m; dist[k] = ND[d]; }
      }
    }
  }
  area.fill(1);
  for (let i = N - 1; i >= 0; i--) { const k = order[i], r = receiver[k]; if (r >= 0) area[r] += area[k]; }
}

const ITERATIONS = 34;
for (let it = 0; it < ITERATIONS; it++) {
  route();
  for (let i = 0; i < N; i++) {
    const k = order[i], r = receiver[k];
    if (r < 0) continue;
    const f = (0.034 * Math.sqrt(area[k])) / dist[k];
    let v = (h[k] + base[k] * 0.012 + f * h[r]) / (1 + f);
    v = Math.min(v, h[r] + talus[k] * CELL * dist[k]);
    h[k] = v;
  }
}
route();

/* put the great summit back at the height the composition asks for */
let top = 0;
for (let k = 0; k < N; k++) { const x = X0 + (k % W) * CELL, z = Z0 + ((k / W) | 0) * CELL; if (Math.hypot(x - 183, z + 508) < 45) top = Math.max(top, h[k]); }
const scale = 128 / top;
for (let k = 0; k < N; k++) h[k] *= scale;

/* sun visibility from a low side light, marched across the heightfield */
const L = [-0.76, 0.46, 0.46], flat = Math.hypot(L[0], L[2]), sx = L[0] / flat, sz = L[2] / flat, rise = L[1] / flat;
const sun = new Uint8Array(N), flow = new Uint8Array(N), out = new Uint16Array(N);
for (let j = 0; j < H; j++) {
  for (let i = 0; i < W; i++) {
    const k = j * W + i;
    let worst = 0;
    for (let s = 2; s < 130; s += 1 + s * 0.03) {
      const x = Math.round(i + sx * s), z = Math.round(j + sz * s);
      if (x < 0 || z < 0 || x >= W || z >= H) break;
      worst = Math.max(worst, (h[z * W + x] - h[k] - rise * s * CELL) / (s * CELL));
    }
    sun[k] = Math.round(255 * Math.max(0, 1 - worst * 14));
    flow[k] = Math.round(255 * Math.min(1, Math.log(area[k]) / Math.log(900)));
    out[k] = Math.round(Math.max(0, Math.min(65535, (h[k] + 8) * 400)));
  }
}
/* and the same for phones, in steps too fine for their screens to show: heights to 5 cm, water to one part in 32 */
const write = (name, high, wet) => {
  const rows = Uint16Array.from(out, (v) => Math.round(v / high) * high), streams = Uint8Array.from(flow, (v) => Math.min(255, Math.round(v / wet) * wet));
  for (let j = 0; j < H; j++) for (let i = W - 1; i > 0; i--) rows[j * W + i] -= rows[j * W + i - 1];
  writeFileSync(new URL(`../assets/${name}`, import.meta.url), gzipSync(Buffer.concat([Buffer.from(rows.buffer), Buffer.from(sun.buffer), Buffer.from(streams.buffer)]), { level: 9 }));
};
write('range.bin.gz', 1, 1);
write('range-small.bin.gz', 20, 8);
console.log('summit scale', scale.toFixed(2), 'max', Math.max(...[0, 1, 2, 3].map((q) => h.subarray((q * N) >> 2, ((q + 1) * N) >> 2).reduce((a, b) => Math.max(a, b), 0))).toFixed(1));
