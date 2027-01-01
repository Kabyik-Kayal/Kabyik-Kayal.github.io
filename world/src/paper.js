/* Cut-paper pictures: the scenes that stand up out of the storybook. Each is built the way a paper artist would, from
   coloured shapes laid one on another, each with its own fibre, its lit edge and the shadow it drops on the sheet below.
   Drawn once, here, at load. */
import * as THREE from 'three';
import { material, rng, pen } from './shared.js';

const TAU = Math.PI * 2, mix = (a, b, k) => a + (b - a) * k;

/* ---- outlines: lists of points, y up, in the piece's own measure ---- */
const ring = (x, y, r, ry = r, a0 = 0, a1 = TAU, n = Math.max(18, Math.round(90 * Math.sqrt(Math.max(r, ry))))) => Array.from({ length: n + (a1 - a0 < TAU - 0.01 ? 1 : 0) }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [x + Math.cos(a) * r, y + Math.sin(a) * ry]; });
const box = (x, y, w, h, r = 0.02) => [[1, -1, -Math.PI / 2], [1, 1, 0], [-1, 1, Math.PI / 2], [-1, -1, Math.PI]].flatMap(([sx, sy, a0]) => Array.from({ length: 6 }, (_, k) => { const a = a0 + (k / 5) * Math.PI / 2; return [x + sx * (w / 2 - r) + r * Math.cos(a), y + sy * (h / 2 - r) + r * Math.sin(a)]; }));
/* a soft closed curve through the points */
const soft = (pts, n = 8) => pts.flatMap((_, i) => {
  const [a, b, c, d] = [-1, 0, 1, 2].map((k) => pts[(i + k + pts.length) % pts.length]);
  return Array.from({ length: n }, (_, j) => { const u = j / n; return [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u)); });
});
/* an open curve through the points */
const curve = (pts, n = 10) => {
  const P = [pts[0], ...pts, pts[pts.length - 1]], out = [];
  for (let i = 1; i < P.length - 2; i++) for (let j = 0; j < n; j++) { const u = j / n; out.push([0, 1].map((k) => 0.5 * (2 * P[i][k] + (P[i + 1][k] - P[i - 1][k]) * u + (2 * P[i - 1][k] - 5 * P[i][k] + 4 * P[i + 1][k] - P[i + 2][k]) * u * u + (3 * P[i][k] - P[i - 1][k] - 3 * P[i + 1][k] + P[i + 2][k]) * u * u * u))); }
  return [...out, pts[pts.length - 1]];
};
/* a strip along a curve, w wide at the start and w1 at the end, with round ends */
const strip = (pts, w, w1 = w) => {
  const c = pts.length > 2 ? curve(pts) : pts, left = [], right = [];
  c.forEach((p, i) => {
    const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, h = mix(w, w1, i / (c.length - 1)) / 2;
    left.push([p[0] - (dy / l) * h, p[1] + (dx / l) * h]);
    right.unshift([p[0] + (dy / l) * h, p[1] - (dx / l) * h]);
  });
  const cap = (p, from, h) => Array.from({ length: 5 }, (_, k) => [p[0] + Math.cos(from - ((k + 1) / 6) * Math.PI) * h, p[1] + Math.sin(from - ((k + 1) / 6) * Math.PI) * h]);
  const dir = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  return [...left, ...cap(c[c.length - 1], dir(c[c.length - 2], c[c.length - 1]) + Math.PI / 2, w1 / 2), ...right, ...cap(c[0], dir(c[0], c[1]) - Math.PI / 2, w / 2)];
};
/* a bank of cloud or leaves: round heads side by side on a level foot. heads: [width, height] */
const heap = (x, y, heads) => {
  let at = x - heads.reduce((s, h) => s + h[0], 0) / 2;
  const out = [[at, y]];
  for (const [w, h] of heads) { for (let k = 1; k <= 12; k++) { const a = Math.PI * (1 - k / 12); out.push([at + w / 2 + Math.cos(a) * w * 0.56, y + 0.25 * h + Math.sin(a) * h * 0.75]); } at += w; }
  return [...out, [at, y]];
};
const cog = (x, y, r, teeth, deep = 0.2) => Array.from({ length: teeth * 8 }, (_, i) => { const k = i % 8, rr = k < 1 || k > 6 ? r * (1 - deep) : k === 1 || k === 6 ? r * (1 - deep * 0.5) : r, a = (i / (teeth * 8)) * TAU; return [x + Math.cos(a) * rr, y + Math.sin(a) * rr]; });
const star = (x, y, r, n = 5, in_ = 0.45, turn = Math.PI / 2) => Array.from({ length: n * 2 }, (_, i) => { const a = turn + (i / (n * 2)) * TAU, q = i % 2 ? r * in_ : r; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; });

let fibre = null;
function fibres() {
  if (fibre) return fibre;
  const c = document.createElement('canvas'), g = pen(c), R = rng(5);
  c.width = c.height = 256;
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = R() < 0.5 ? `rgba(255,255,255,${0.10 * R()})` : `rgba(60,30,40,${0.085 * R()})`;
    g.fillRect(R() * 256, R() * 256, 1 + R() * 2.4, 1 + R() * 1.4);
  }
  for (let i = 0; i < 150; i++) {
    g.strokeStyle = R() < 0.6 ? 'rgba(255,255,255,.13)' : 'rgba(70,40,40,.09)';
    g.lineWidth = 0.7;
    const x = R() * 256, y = R() * 256, a = R() * TAU;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7, x + Math.cos(a + 0.7) * 15, y + Math.sin(a + 0.7) * 15); g.stroke();
  }
  return (fibre = c);
}

/* one sheet: w by h of its own measure, standing on y = 0 about x = 0 */
function sheet(w, h, draw, px = 440) {
  const c = document.createElement('canvas'), g = pen(c);
  c.width = Math.round(w * px);
  c.height = Math.round(h * px);
  const X = (x) => (x + w / 2) * px, Y = (y) => (h - y) * px, grain = g.createPattern(fibres(), 'repeat');
  const trace = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.closePath(); };
  /* lay down one shape. fill: a colour, or [top, bottom]. lift: how far it stands off the sheet. inner: what is drawn on it */
  const cut = (pts, fill, { lift = 0.014, inner = null, light = 0.16, rim = 0.5 } = {}) => {
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    let paint = fill;
    if (Array.isArray(fill)) { paint = g.createLinearGradient(0, Y(y1), 0, Y(y0)); fill.forEach((f, i) => paint.addColorStop(i / (fill.length - 1), f)); }
    g.save();
    if (lift) { g.shadowColor = 'rgba(46,20,44,.5)'; g.shadowBlur = lift * px * 1.5; g.shadowOffsetX = lift * px * 0.45; g.shadowOffsetY = lift * px * 0.8; }
    trace(pts); g.fillStyle = paint; g.fill();
    g.restore();
    g.save();
    trace(pts); g.clip();
    const wash = g.createLinearGradient(X(x0), Y(y1), X(x1), Y(y0));
    wash.addColorStop(0, `rgba(255,250,230,${light})`);
    wash.addColorStop(0.5, 'rgba(255,255,255,0)');
    wash.addColorStop(1, `rgba(60,16,60,${light * 0.95})`);
    g.fillStyle = wash; g.fillRect(X(x0), Y(y1), (x1 - x0) * px, (y1 - y0) * px);
    if (inner) inner();
    g.fillStyle = grain; g.fillRect(X(x0), Y(y1), (x1 - x0) * px, (y1 - y0) * px);
    if (rim) {   /* the cut edge: lit above, shaded below */
      g.lineJoin = 'round';
      g.lineWidth = 0.0085 * px;
      g.translate(0.0016 * px, 0.0022 * px); trace(pts); g.strokeStyle = `rgba(255,252,238,${rim})`; g.stroke();
      g.translate(-0.0038 * px, -0.0052 * px); trace(pts); g.strokeStyle = `rgba(56,18,48,${rim * 0.42})`; g.stroke();
    }
    g.restore();
  };
  const ink = (pts, color, wide, close = false) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); if (close) g.closePath(); g.strokeStyle = color; g.lineWidth = wide * px; g.lineCap = g.lineJoin = 'round'; g.stroke(); };
  const dot = (x, y, r, color) => { g.beginPath(); g.arc(X(x), Y(y), r * px, 0, TAU); g.fillStyle = color; g.fill(); };
  const shine = (x, y, r, color) => { const b = g.createRadialGradient(X(x), Y(y), 0, X(x), Y(y), r * px); b.addColorStop(0, color); b.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = b; g.fillRect(X(x - r), Y(y + r), 2 * r * px, 2 * r * px); };
  draw({ cut, ink, dot, shine, g });
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  return { w, h, map: t };
}

/* ================= the storybook ================= */
const waves = ({ cut, ink }, y, high, color, line, phase) => {
  const top = Array.from({ length: 97 }, (_, i) => { const x = -1.2 + i * 0.025; return [x, y + Math.abs(Math.sin(x * 7.2 + phase)) * high]; });
  cut([[-1.2, 0], ...top, [1.2, 0]], color, { inner: () => { for (let k = 1; k < 4; k++) ink(top.map(([a, b]) => [a, b - k * 0.042]), line, 0.009); } });
};
const leafy = ({ cut, ink }, x, y, s, color, n = 5) => {
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (0.16 + (0.68 * i) / (n - 1)), l = s * (0.8 + 0.2 * Math.sin(i * 2.3)), c = Math.cos(a), d = Math.sin(a), at = (u, v) => [x + c * u * l - d * v * l, y + d * u * l + c * v * l];
    cut(soft([at(0, 0), at(0.35, 0.17), at(0.75, 0.14), at(1, 0), at(0.75, -0.14), at(0.35, -0.17)], 5), color[i % color.length], { lift: 0.007 });
    ink([at(0.05, 0), at(0.9, 0)], 'rgba(255,255,220,.4)', 0.006);
  }
};

const BOOK = [
  [   /* building machines that think */
    (k) => {
      const { cut, ink, dot, shine } = k;
      const fan = (r) => Array.from({ length: 145 }, (_, i) => { const a = (i / 144) * Math.PI, q = r + Math.abs(Math.sin(a * 9)) * 0.045; return [Math.cos(a) * q * 1.06, Math.sin(a) * q]; });
      cut(fan(1.07), '#f6e7c6');
      cut(fan(1.005), '#d9774f');
      cut(ring(0, 0, 1.0, 0.965, 0, Math.PI), ['#1f3f6b', '#2f7892', '#8fd0c4'], { lift: 0.02, inner: () => { for (let i = 0; i < 70; i++) dot(Math.sin(i * 12.9) * 0.95, 0.3 + 0.62 * Math.abs(Math.sin(i * 7.7)), 0.003 + 0.004 * Math.abs(Math.sin(i * 3.1)), 'rgba(255,248,215,.75)'); } });
      cut(heap(-0.62, 0.0, [[0.2, 0.2], [0.26, 0.34], [0.24, 0.26], [0.16, 0.15]]), '#a9dccd');
      cut(heap(0.66, 0.0, [[0.16, 0.16], [0.26, 0.3], [0.22, 0.36], [0.16, 0.2]]), '#a9dccd');
      const N = [[-0.74, 0.36], [-0.66, 0.62], [-0.34, 0.47], [-0.36, 0.8], [0.02, 0.88], [0.36, 0.76], [0.38, 0.5], [0.7, 0.58], [0.76, 0.34]];
      for (const [i, j] of [[0, 1], [0, 2], [1, 2], [1, 3], [2, 3], [3, 4], [2, 4], [4, 5], [4, 6], [5, 6], [5, 7], [6, 7], [6, 8], [7, 8]]) { ink([N[i], N[j]], 'rgba(255,224,150,.28)', 0.035); ink([N[i], N[j]], '#ffe9b4', 0.0115); }
      N.forEach(([x, y], i) => { shine(x, y, 0.15, 'rgba(255,226,140,.75)'); cut(ring(x, y, 0.056), ['#ffd25c', '#ef6f53', '#fff3d6'][i % 3], { lift: 0.012 }); cut(ring(x, y, 0.026), '#fffbea', { lift: 0, rim: 0.3 }); });
    },
    (k) => {
      const { cut, ink, dot } = k;
      /* books and a cap */
      [['#3b5c94', 0.58, 0.11, -0.73], ['#d8573f', 0.5, 0.1, -0.7], ['#eab64a', 0.54, 0.1, -0.75], ['#4f9a86', 0.44, 0.085, -0.71]].reduce((y, [c, w, h, x]) => {
        cut(box(x, y + h / 2, w, h, 0.022), c, { inner: () => { ink([[x - w * 0.36, y], [x - w * 0.36, y + h]], 'rgba(255,240,200,.8)', 0.014); ink([[x + w * 0.34, y], [x + w * 0.34, y + h]], 'rgba(255,240,200,.8)', 0.014); } });
        cut([[x + w / 2 - 0.045, y + 0.016], [x + w / 2 + 0.006, y + 0.016], [x + w / 2 + 0.006, y + h - 0.016], [x + w / 2 - 0.045, y + h - 0.016]], '#fff6e2', { lift: 0, rim: 0.2 });
        return y + h;
      }, 0);
      cut(soft([[-0.87, 0.46], [-0.71, 0.40], [-0.55, 0.46], [-0.56, 0.54], [-0.71, 0.58], [-0.86, 0.54]]), '#2a2940');
      cut([[-1.06, 0.56], [-0.71, 0.70], [-0.36, 0.56], [-0.71, 0.43]], ['#4a4a72', '#2c2a46'], { lift: 0.022 });
      ink(curve([[-0.71, 0.565], [-0.5, 0.55], [-0.43, 0.5], [-0.42, 0.4]]), '#f2bd4b', 0.014);
      cut([[-0.45, 0.4], [-0.39, 0.4], [-0.375, 0.27], [-0.465, 0.27]], '#f2bd4b', { lift: 0.006 });
      dot(-0.71, 0.567, 0.018, '#f2bd4b');
      /* a desk screen with its curve climbing */
      cut([[0.60, 0], [1.02, 0], [0.98, 0.05], [0.64, 0.05]], '#8a6348');
      cut([[0.77, 0.04], [0.85, 0.04], [0.84, 0.16], [0.78, 0.16]], '#a67a58');
      cut(box(0.81, 0.40, 0.68, 0.52, 0.05), ['#fbf0d8', '#e3c9a0'], { lift: 0.02 });
      cut(box(0.81, 0.405, 0.58, 0.41, 0.03), ['#1e3557', '#2d5f7c'], { lift: 0.006, inner: () => { for (let i = 0; i < 6; i++) ink([[0.52, 0.24 + i * 0.066], [1.10, 0.24 + i * 0.066]], 'rgba(255,255,255,.10)', 0.005); } });
      [0.08, 0.14, 0.12, 0.2, 0.27].forEach((h, i) => cut(box(0.59 + i * 0.108, 0.225 + h / 2, 0.066, h, 0.014), ['#59c3a6', '#f2bd4b', '#f0879b', '#7cc4ea', '#ffe0a0'][i], { lift: 0.006 }));
      ink(curve([[0.57, 0.36], [0.68, 0.42], [0.79, 0.41], [0.9, 0.49], [1.04, 0.565]]), '#fff6d8', 0.013);
      [[0.57, 0.36], [0.68, 0.42], [0.79, 0.41], [0.9, 0.49], [1.04, 0.565]].forEach(([x, y]) => dot(x, y, 0.015, '#ff8a66'));
      cut([[0.30, 0], [0.47, 0], [0.5, 0.16], [0.27, 0.16]], ['#e88a60', '#c8603e']);
      cut(box(0.385, 0.165, 0.26, 0.05, 0.012), '#f2a077', { lift: 0.008 });
      leafy(k, 0.385, 0.18, 0.3, ['#4f9a5c', '#7cbf6a', '#3d8055']);
    },
    (k) => {
      const { cut, ink, dot, shine } = k;
      cut(cog(-0.56, 0.17, 0.17, 10), '#eab64a'); cut(ring(-0.56, 0.17, 0.085), '#c98b34', { lift: 0.006 }); cut(ring(-0.56, 0.17, 0.045), '#fbeac4', { lift: 0 });
      cut(cog(-0.35, 0.085, 0.085, 8, 0.24), '#8fb7bd'); cut(ring(-0.35, 0.085, 0.034), '#f6e7c6', { lift: 0 });
      cut(cog(0.56, 0.12, 0.12, 9, 0.22), '#e0694c'); cut(ring(0.56, 0.12, 0.05), '#f6e7c6', { lift: 0.004 });
      cut(cog(0.37, 0.075, 0.075, 8, 0.24), '#eab64a'); cut(ring(0.37, 0.075, 0.03), '#fbeac4', { lift: 0 });
      /* a tree that thinks: rooted among wheels, its fruit small lamps all joined to one another */
      cut(soft([[-0.3, 0], [-0.17, 0.05], [0, 0.07], [0.17, 0.05], [0.3, 0]]), ['#8fc47a', '#5c9c62'], { lift: 0.008 });
      const bough = (pts, w, w1) => cut(strip(pts, w, w1), ['#a8714e', '#7c4c3c'], { lift: 0.01, rim: 0.35 });
      bough([[-0.13, 0.015], [-0.05, 0.07], [-0.02, 0.18]], 0.05, 0.07); bough([[0.14, 0.015], [0.05, 0.07], [0.02, 0.18]], 0.05, 0.07);
      bough([[0, 0.03], [0.012, 0.25], [-0.008, 0.46], [0, 0.66]], 0.13, 0.06);
      bough([[0, 0.34], [-0.13, 0.46], [-0.27, 0.53]], 0.06, 0.03); bough([[0, 0.38], [0.14, 0.48], [0.28, 0.52]], 0.06, 0.03);
      const crown = (x, y, s, c) => cut(soft(Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * TAU, r = s * (i % 2 ? 1.06 : 0.93); return [x + Math.cos(a) * r * 1.12, y + Math.sin(a) * r]; }), 5), c, { lift: 0.018 });
      crown(-0.25, 0.63, 0.165, ['#5fae74', '#357a5e']); crown(0.26, 0.62, 0.165, ['#5fae74', '#357a5e']);
      crown(-0.1, 0.84, 0.19, ['#86c97c', '#4b9a68']); crown(0.14, 0.85, 0.175, ['#7cc278', '#449262']);
      crown(0.01, 0.66, 0.2, ['#a5d883', '#63ad6b']);
      for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.055 * Math.sqrt(i), x = Math.cos(a) * r * 1.28, y = 0.73 + Math.sin(a) * r; cut(soft([[x - 0.03, y], [x, y + 0.016], [x + 0.03, y + 0.004], [x, y - 0.014]], 4), ['#c5e89a', '#8fd08a', '#5aa86e'][i % 3], { lift: 0.004, rim: 0.3 }); }
      const F = [[-0.31, 0.6], [-0.2, 0.76], [-0.1, 0.93], [0.03, 0.76], [-0.06, 0.57], [0.15, 0.93], [0.26, 0.77], [0.33, 0.6], [0.14, 0.6]];
      for (const [i, j] of [[0, 1], [1, 2], [1, 3], [2, 3], [0, 4], [3, 4], [2, 5], [3, 5], [5, 6], [3, 6], [6, 7], [3, 8], [4, 8], [7, 8], [6, 8]]) { ink([F[i], F[j]], 'rgba(255,240,180,.35)', 0.026); ink([F[i], F[j]], '#fff3c4', 0.0085); }
      F.forEach(([x, y], i) => { shine(x, y, 0.12, 'rgba(255,232,150,.85)'); cut(ring(x, y, i === 3 ? 0.052 : 0.04), ['#ffc64f', '#f0785a', '#fff0cc'][i % 3], { lift: 0.01 }); cut(ring(x, y, i === 3 ? 0.026 : 0.019), '#fffdf0', { lift: 0, rim: 0.2 }); });
    },
  ],
  [   /* games, anime, myths */
    (k) => {
      const { cut, ink, shine } = k;
      cut(ring(0.1, 0.62, 0.545), '#f8dfa9'); cut(ring(0.1, 0.62, 0.5), ['#ffb066', '#ffe39a'], { lift: 0.008 }); shine(0.1, 0.62, 0.5, 'rgba(255,248,214,.55)');
      const swirl = (x, y, s, f) => ink(Array.from({ length: 34 }, (_, i) => { const a = i * 0.28, r = s * (1 - i / 37); return [x + f * Math.cos(a) * r, y + Math.sin(a) * r]; }), 'rgba(214,120,130,.75)', 0.011);
      cut(heap(-0.72, 0.52, [[0.16, 0.13], [0.24, 0.26], [0.2, 0.19], [0.14, 0.1]]), ['#fffaf0', '#f8cfcc']); swirl(-0.73, 0.62, 0.066, 1);
      cut(heap(0.74, 0.74, [[0.13, 0.1], [0.2, 0.2], [0.18, 0.14]]), ['#fffaf0', '#f8cfcc']); swirl(0.73, 0.815, 0.05, -1);
      const hill = (pts, c, snow) => { cut(pts, c, { lift: 0.018 }); if (snow) cut(snow, '#fffaf0', { lift: 0.006 }); };
      hill([[-1.15, 0], [-0.94, 0.24], [-0.72, 0.5], [-0.62, 0.45], [-0.3, 0.14], [-0.2, 0]], ['#8d8fca', '#5f6fae'], [[-0.84, 0.36], [-0.72, 0.5], [-0.62, 0.45], [-0.55, 0.38], [-0.63, 0.39], [-0.69, 0.33], [-0.75, 0.39]]);
      hill([[0.2, 0], [0.44, 0.26], [0.72, 0.6], [0.84, 0.5], [1.05, 0.2], [1.16, 0]], ['#9a93cd', '#6573b2'], [[0.58, 0.43], [0.72, 0.6], [0.84, 0.5], [0.9, 0.41], [0.8, 0.44], [0.74, 0.37], [0.67, 0.45]]);
      hill([[-0.6, 0], [-0.3, 0.17], [0.0, 0.22], [0.4, 0.14], [0.7, 0]], ['#5a78b0', '#48639c']);
      for (let i = 0; i < 9; i++) { const x = -1.08 + i * 0.27, h = 0.2 + 0.07 * Math.sin(i * 5); cut([[x - 0.07, 0], [x - 0.035, h * 0.45], [x - 0.055, h * 0.45], [x, h], [x + 0.055, h * 0.45], [x + 0.035, h * 0.45], [x + 0.07, 0]], ['#39777a', '#2c5f6b'][i % 2], { lift: 0.008 }); }
    },
    (k) => {
      const { cut, ink, shine, dot } = k;
      for (const s of [-1, 1]) {
        cut([[s * 0.5 - 0.066, 0], [s * 0.5 + 0.066, 0], [s * 0.45 + 0.054, 0.84], [s * 0.45 - 0.054, 0.84]], ['#ec6a48', '#c43e34'], { lift: 0.02 });
        cut(box(s * 0.5, 0.055, 0.19, 0.11, 0.015), '#3a2c3c');
      }
      cut(box(0, 0.665, 1.16, 0.085, 0.012), ['#ec6a48', '#cb4636'], { lift: 0.018 });
      cut(box(0, 0.755, 0.15, 0.15, 0.012), '#3a2c3c'); cut(box(0, 0.755, 0.11, 0.11, 0.008), '#f2bd4b', { lift: 0.004 }); cut(star(0, 0.752, 0.04, 5, 0.5), '#c43e34', { lift: 0 });
      cut([...curve([[-0.74, 0.93], [-0.4, 0.865], [0, 0.85], [0.4, 0.865], [0.74, 0.93]]), ...curve([[0.72, 0.84], [0.4, 0.79], [0, 0.78], [-0.4, 0.79], [-0.72, 0.84]])], ['#ec6a48', '#c43e34'], { lift: 0.018 });
      cut([...curve([[-0.84, 1.06], [-0.45, 0.965], [0, 0.95], [0.45, 0.965], [0.84, 1.06]]), ...curve([[0.77, 0.93], [0.4, 0.875], [0, 0.86], [-0.4, 0.875], [-0.77, 0.93]])], ['#57425a', '#33263a'], { lift: 0.022 });
      const rope = curve([[-0.43, 0.63], [-0.22, 0.55], [0, 0.53], [0.22, 0.55], [0.43, 0.63]]);
      cut(strip([[-0.43, 0.63], [-0.22, 0.55], [0, 0.53], [0.22, 0.55], [0.43, 0.63]], 0.05), '#ecd7a1'); rope.forEach(([x, y], i) => i % 2 && ink([[x - 0.014, y - 0.02], [x + 0.014, y + 0.02]], '#b98f50', 0.008));
      for (const x of [-0.26, 0, 0.26]) { const y = 0.53 + Math.abs(x) * 0.12; cut([[x - 0.03, y], [x + 0.03, y], [x + 0.005, y - 0.07], [x + 0.045, y - 0.07], [x + 0.01, y - 0.15], [x + 0.04, y - 0.15], [x - 0.02, y - 0.22], [x - 0.045, y - 0.15], [x - 0.015, y - 0.15], [x - 0.05, y - 0.07], [x - 0.02, y - 0.07]], '#fffdf2', { lift: 0.008 }); }
      for (const s of [-1, 1]) {
        ink([[s * 0.66, 0.84], [s * 0.66, 0.66]], '#3a2c3c', 0.008); shine(s * 0.66, 0.56, 0.2, 'rgba(255,206,110,.65)');
        cut(ring(s * 0.66, 0.56, 0.08, 0.1), ['#ffe7a8', '#ffb65c'], { lift: 0.012, inner: () => { for (let i = -3; i < 4; i++) ink(curve([[s * 0.66 - 0.085, 0.56 + i * 0.027], [s * 0.66, 0.552 + i * 0.027], [s * 0.66 + 0.085, 0.56 + i * 0.027]]), 'rgba(190,90,40,.4)', 0.006); } });
        cut(box(s * 0.66, 0.66, 0.08, 0.022, 0.006), '#3a2c3c', { lift: 0.004 }); cut(box(s * 0.66, 0.46, 0.08, 0.022, 0.006), '#3a2c3c', { lift: 0.004 });
      }
      for (const [x, y, r] of [[-0.94, 0.3, 0.05], [0.98, 0.42, 0.06], [-0.98, 0.62, 0.04]]) { for (let i = 0; i < 5; i++) { const a = i * 1.2566; cut(ring(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.5), '#ffb7c8', { lift: 0.005 }); } dot(x, y, r * 0.24, '#e0694c'); }
    },
    (k) => {
      const { cut, ink, dot } = k;
      waves(k, 0.10, 0.075, ['#4f95b8', '#3b6fa0'], 'rgba(255,250,230,.5)', 0);
      /* the rabbit from the moon */
      cut(ring(-0.93, 0.2, 0.066), '#ffe7ea');
      cut(soft([[-0.94, 0.06], [-0.96, 0.22], [-0.84, 0.36], [-0.66, 0.34], [-0.55, 0.2], [-0.56, 0.06]]), ['#fffdf8', '#eadfe6'], { lift: 0.02 });
      for (const [x, a] of [[-0.64, 0.42], [-0.55, 0.12]]) { const at = (u, v) => [x - Math.sin(a) * u - Math.cos(a) * v, 0.55 + Math.cos(a) * u - Math.sin(a) * v]; cut(soft([at(0, 0.035), at(0.16, 0.055), at(0.31, 0.03), at(0.34, 0), at(0.31, -0.03), at(0.16, -0.055), at(0, -0.035)]), '#fffdf8'); cut(soft([at(0.05, 0.014), at(0.16, 0.026), at(0.27, 0), at(0.16, -0.026), at(0.05, -0.014)]), '#f7a8b8', { lift: 0 }); }
      cut(soft([[-0.73, 0.42], [-0.7, 0.55], [-0.57, 0.6], [-0.44, 0.52], [-0.42, 0.41], [-0.52, 0.33], [-0.66, 0.33]]), ['#fffdf8', '#efe4ea'], { lift: 0.014 });
      dot(-0.54, 0.47, 0.022, '#3a2332'); dot(-0.547, 0.479, 0.008, '#fff'); dot(-0.47, 0.42, 0.024, 'rgba(250,140,150,.55)'); ink(curve([[-0.445, 0.445], [-0.43, 0.425], [-0.45, 0.415]]), '#d2607a', 0.01);
      cut(ring(-0.59, 0.12, 0.05, 0.034), '#fffdf8', { lift: 0.008 }); cut(ring(-0.82, 0.09, 0.09, 0.055), '#fffdf8', { lift: 0.008 });
      /* a gamepad */
      cut(soft([[0.36, 0.08], [0.40, 0.33], [0.52, 0.42], [0.74, 0.40], [0.96, 0.42], [1.08, 0.33], [1.12, 0.08], [1.04, 0.03], [0.93, 0.16], [0.74, 0.19], [0.55, 0.16], [0.44, 0.03]]), ['#50669f', '#2f406f'], { lift: 0.022 });
      cut(box(0.55, 0.295, 0.135, 0.045, 0.012), '#fff6e2', { lift: 0.006 }); cut(box(0.55, 0.295, 0.045, 0.135, 0.012), '#fff6e2', { lift: 0.006 });
      [[0, 0.055, '#f2bd4b'], [0.055, 0, '#ec6a48'], [-0.055, 0, '#59c3a6'], [0, -0.055, '#f59ab0']].forEach(([x, y, c]) => cut(ring(0.93 + x, 0.295 + y, 0.028), c, { lift: 0.006 }));
      for (const x of [0.655, 0.825]) { cut(ring(x, 0.225, 0.05), '#26335a', { lift: 0.006 }); cut(ring(x, 0.235, 0.034), '#7f92c4', { lift: 0.006 }); }
      cut(box(0.74, 0.325, 0.08, 0.026, 0.01), '#8fe3d0', { lift: 0 });
      waves(k, 0.02, 0.06, ['#7cc0d2', '#5aa0c0'], 'rgba(255,255,255,.6)', 0.9);
    },
  ],
  [   /* but why does it work that way? */
    (k) => {
      const { cut, ink, dot } = k;
      cut([[-1.12, 0], [-1.06, 1.0], [1.0, 1.08], [1.12, 0]], '#f5e4c0', { lift: 0.02 });
      cut([[-1.06, 0], [-1.0, 0.95], [0.95, 1.03], [1.06, 0]], ['#41769c', '#2c5480'], { lift: 0.008, inner: () => {
        for (let i = 0; i < 24; i++) { ink([[-1.1 + i * 0.1, 0], [-1.1 + i * 0.1, 1.1]], 'rgba(255,255,255,.10)', 0.004); ink([[-1.1, i * 0.1], [1.1, i * 0.1]], 'rgba(255,255,255,.10)', 0.004); }
        for (const r of [0.2, 0.3, 0.41]) ink(ring(0, 0.56, r), 'rgba(235,248,255,.5)', 0.006, true);
        ink([[-0.5, 0.56], [0.5, 0.56]], 'rgba(235,248,255,.4)', 0.005); ink([[0, 0.08], [0, 1.0]], 'rgba(235,248,255,.4)', 0.005);
      } });
      const gear = (x, y, r, n, c, d) => { cut(cog(x, y, r, n, 0.17), c, { lift: 0.018 }); cut(ring(x, y, r * 0.62), d, { lift: 0.006 }); for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.3; cut(ring(x + Math.cos(a) * r * 0.36, y + Math.sin(a) * r * 0.36, r * 0.13), 'rgba(44,60,92,.9)', { lift: 0, rim: 0.25 }); } cut(ring(x, y, r * 0.15), '#fff6e2', { lift: 0.006 }); dot(x, y, r * 0.05, '#7a4a34'); };
      gear(-0.66, 0.5, 0.33, 14, '#efb54a', '#d9923a'); gear(0.68, 0.56, 0.28, 12, '#e77f63', '#c95d4a'); gear(0.38, 0.9, 0.15, 9, '#93c9bd', '#6ba99f'); gear(-0.3, 0.88, 0.13, 8, '#f6dca0', '#dcb46c');
    },
    (k) => {
      const { cut, ink, shine } = k;
      const Q = [[-0.25, 0.74], [-0.22, 0.93], [0.0, 1.04], [0.23, 0.93], [0.235, 0.72], [0.09, 0.57], [0.01, 0.46], [0.0, 0.33]];
      shine(0, 0.62, 0.55, 'rgba(255,236,180,.5)');
      cut(strip(Q, 0.25, 0.22), '#fff3d4', { lift: 0.024 }); cut(strip(Q, 0.185, 0.155), ['#f0704c', '#c93f3b'], { lift: 0.01, inner: () => ink(curve(Q).map(([x, y]) => [x - 0.022, y + 0.026]), 'rgba(255,220,180,.5)', 0.022) });
      cut(ring(0, 0.125, 0.125), '#fff3d4', { lift: 0.024 }); cut(ring(0, 0.125, 0.092), ['#f0704c', '#c93f3b'], { lift: 0.008 });
      [[-0.46, 0.94, 0.05], [0.47, 0.42, 0.06], [-0.4, 0.3, 0.045], [0.42, 1.06, 0.035]].forEach(([x, y, r]) => cut(star(x, y, r, 4, 0.34), '#ffe08a', { lift: 0.007 }));
    },
    (k) => {
      const { cut, ink, dot, shine } = k;
      shine(-0.74, 0.46, 0.44, 'rgba(255,226,120,.75)');
      for (let i = 0; i < 7; i++) { const a = Math.PI * (-0.06 + i * 0.187); cut(strip([[-0.74 + Math.cos(a) * 0.31, 0.47 + Math.sin(a) * 0.31], [-0.74 + Math.cos(a) * 0.4, 0.47 + Math.sin(a) * 0.4]], 0.032, 0.02), '#ffcf57', { lift: 0.006 }); }
      cut(soft([[-0.82, 0.2], [-0.84, 0.29], [-0.965, 0.42], [-0.95, 0.6], [-0.74, 0.715], [-0.53, 0.6], [-0.515, 0.42], [-0.64, 0.29], [-0.66, 0.2]]), ['#fffbe0', '#ffd56a'], { lift: 0.02 });
      ink(curve([[-0.79, 0.26], [-0.82, 0.46], [-0.77, 0.4], [-0.74, 0.48], [-0.71, 0.4], [-0.66, 0.46], [-0.69, 0.26]]), '#e88938', 0.013);
      cut(box(-0.74, 0.165, 0.2, 0.05, 0.016), '#9fb0c6', { lift: 0.008 }); cut(box(-0.74, 0.115, 0.18, 0.045, 0.016), '#8294ae', { lift: 0.006 }); cut(box(-0.74, 0.066, 0.13, 0.05, 0.02), '#55647e', { lift: 0.006 });
      /* an inkwell, a quill, and what it has written */
      cut([[0.06, 0], [0.56, 0], [0.5, 0.3], [0.10, 0.34]], '#fff8e6', { lift: 0.016, inner: () => { for (let i = 0; i < 5; i++) ink(curve([[0.15, 0.27 - i * 0.05], [0.24, 0.28 - i * 0.05], [0.33, 0.262 - i * 0.05], [0.44 - (i % 3) * 0.05, 0.268 - i * 0.05]]), 'rgba(50,70,120,.7)', 0.009); } });
      cut(soft([[0.60, 0.0], [0.58, 0.12], [0.66, 0.22], [0.84, 0.22], [0.92, 0.12], [0.90, 0.0]]), ['#4a5f9c', '#2c3a68'], { lift: 0.02, inner: () => ink(curve([[0.64, 0.05], [0.63, 0.12], [0.68, 0.18]]), 'rgba(255,255,255,.55)', 0.018) });
      cut(box(0.75, 0.245, 0.15, 0.06, 0.014), '#f2bd4b', { lift: 0.008 });
      const quill = [[0.76, 0.27], [0.84, 0.46], [0.95, 0.66], [1.1, 0.86]];
      cut(soft([[0.81, 0.38], [0.79, 0.52], [0.9, 0.72], [1.13, 0.94], [1.14, 0.78], [1.04, 0.58], [0.93, 0.43]]), ['#fffdf4', '#f3c9b4'], { lift: 0.018, inner: () => { for (let i = 0; i < 12; i++) { const u = i / 12; ink([[0.83 + u * 0.27, 0.43 + u * 0.44], [0.78 + u * 0.28, 0.5 + u * 0.46]], 'rgba(190,110,100,.35)', 0.005); ink([[0.83 + u * 0.27, 0.43 + u * 0.44], [0.92 + u * 0.25, 0.43 + u * 0.42]], 'rgba(190,110,100,.35)', 0.005); } } });
      ink(curve(quill), '#a8654a', 0.011); dot(0.1, 0.02, 0.004, '#fff');
    },
  ],
  [   /* Kolkata */
    (k) => {
      const { cut, ink, shine } = k;
      const sky = Array.from({ length: 60 }, (_, i) => { const a = (i / 59) * Math.PI; return [Math.cos(a) * 1.15, Math.sin(a) ** 0.7 * 1.06]; });
      cut(sky, '#f6e4c2', { lift: 0.02 });
      cut(sky.map(([x, y]) => [x * 0.955, y * 0.955]), ['#e5719a', '#ffa46a', '#ffdf98'], { lift: 0.006 });
      shine(0.02, 0.6, 0.5, 'rgba(255,246,200,.8)'); cut(ring(0.02, 0.6, 0.2), ['#fff3b8', '#ffc45e'], { lift: 0.01 });
      cut(heap(-0.64, 0.74, [[0.16, 0.08], [0.22, 0.13], [0.16, 0.07]]), '#ffd9c0', { lift: 0.008 }); cut(heap(0.66, 0.68, [[0.14, 0.07], [0.2, 0.12], [0.14, 0.06]]), '#ffd9c0', { lift: 0.008 });
      const town = [0.2, 0.28, 0.17, 0.33, 0.24, 0.2, 0.3, 0.22, 0.34, 0.19, 0.27, 0.23];
      town.forEach((h, i) => { const x = -1.0 + i * 0.182; cut(i % 4 === 3 ? [[x - 0.07, 0.1], [x + 0.07, 0.1], [x + 0.07, h], ...ring(x, h, 0.07, 0.08, 0, Math.PI, 12), [x - 0.07, h]] : box(x, h / 2 + 0.05, 0.16, h, 0.006), i % 2 ? '#c8658a' : '#b65580', { lift: 0.008, inner: () => { for (let a = 0; a < 2; a++) for (let b = 0; b < 3; b++) ink([[x - 0.035 + a * 0.06, 0.14 + b * 0.06], [x - 0.035 + a * 0.06, 0.165 + b * 0.06]], 'rgba(255,226,140,.85)', 0.02); } }); });
      /* the great steel bridge */
      const steel = ['#6e7fa8', '#4c5c86'], beam = (a, b, w = 0.03) => cut(strip([a, b], w), steel, { lift: 0.007, rim: 0.35 });
      const top = (x) => { const a = Math.abs(x); return a < 0.52 ? 0.5 + 0.38 * (a / 0.52) ** 1.5 : 0.88 - (a - 0.52) * 0.78; };
      for (let i = 0; i < 17; i++) { const x = -1.08 + i * 0.135, n = x + 0.135; ink([[x, 0.3], [x, Math.max(0.34, top(x))]], '#55658f', 0.016); if (i < 16) ink([[x, x < 0 ? Math.max(0.34, top(x)) : 0.3], [n, x < 0 ? 0.3 : Math.max(0.34, top(n))]], '#55658f', 0.011); }
      const chord = Array.from({ length: 45 }, (_, i) => { const x = -1.1 + i * 0.05; return [x, Math.max(0.34, top(x))]; });
      for (let i = 0; i < 44; i++) ink([chord[i], chord[i + 1]], '#4c5c86', 0.034);
      for (let i = 0; i < 44; i++) ink([[chord[i][0], chord[i][1] + 0.008], [chord[i + 1][0], chord[i + 1][1] + 0.008]], 'rgba(200,214,245,.55)', 0.007);
      for (const s of [-1, 1]) { beam([s * 0.57, 0.02], [s * 0.53, 0.88], 0.042); beam([s * 0.47, 0.02], [s * 0.51, 0.88], 0.042); for (const y of [0.14, 0.44, 0.62]) beam([s * 0.56, y], [s * 0.48, y], 0.022); }
      cut(box(0, 0.3, 2.24, 0.06, 0.01), ['#5d6d98', '#3e4c74'], { lift: 0.014 }); ink([[-1.1, 0.345], [1.1, 0.345]], '#ffe9a8', 0.008);
    },
    (k) => {
      const { cut, ink, dot, shine } = k;
      /* palms */
      for (const [x, h, lean, s] of [[0.86, 0.74, 0.08, 1], [1.02, 0.5, 0.05, 0.75], [-1.04, 0.6, -0.05, 0.8]]) {
        const t = [x + lean, h]; cut(strip([[x, 0], [x + lean * 0.3, h * 0.5], t], 0.062 * s, 0.036 * s), ['#a8734e', '#7c5040'], { inner: () => { for (let i = 0; i < 12; i++) ink([[x - 0.04, i * 0.06], [x + 0.12, i * 0.06 + 0.012]], 'rgba(70,36,30,.35)', 0.007); } });
        [-0.35, 0.1, 0.55, 1.1, 1.75, 2.4, 2.95, 3.4].forEach((a, i) => { const L = 0.34 * s, e = [t[0] + Math.cos(a) * L, t[1] + Math.sin(a) * L * 0.62 - 0.07 * s], m = [t[0] + Math.cos(a) * L * 0.55, t[1] + Math.sin(a) * L * 0.72 + 0.03 * s]; const c = curve([t, m, e], 8), under = [...c].reverse().map(([u, v], j) => [u, v - (j % 2 ? 0.018 : 0.062) * s * Math.sin((1 - j / c.length) * 3.1)]); cut([...c, ...under], ['#4d9a5a', '#3c8053', '#74b765'][i % 3], { lift: 0.008 }); });
        for (const d of [-0.03, 0.03, 0]) dot(t[0] + d * s, t[1] - 0.03 * s, 0.024 * s, '#8a5436');
      }
      /* the yellow taxi */
      const y = 0.02; shine(-0.14, 0.2, 0.2, 'rgba(255,244,190,.7)');
      cut(soft([[-1.0, 0.13 + y], [-0.995, 0.27 + y], [-0.88, 0.31 + y], [-0.78, 0.48 + y], [-0.64, 0.515 + y], [-0.47, 0.5 + y], [-0.36, 0.33 + y], [-0.2, 0.29 + y], [-0.165, 0.2 + y], [-0.18, 0.115 + y], [-0.58, 0.1 + y]], 9), ['#ffd94a', '#f0a92c'], { lift: 0.022 });
      cut([[-0.83, 0.315 + y], [-0.755, 0.45 + y], [-0.635, 0.47 + y], [-0.635, 0.315 + y]], ['#bfe6ee', '#5f93ac'], { lift: 0 }); cut([[-0.6, 0.315 + y], [-0.6, 0.47 + y], [-0.49, 0.455 + y], [-0.405, 0.315 + y]], ['#bfe6ee', '#5f93ac'], { lift: 0 });
      ink([[-0.985, 0.235 + y], [-0.19, 0.235 + y]], '#3566ad', 0.032); ink([[-0.618, 0.12 + y], [-0.618, 0.48 + y]], 'rgba(150,84,20,.5)', 0.006); ink([[-0.56, 0.275 + y], [-0.51, 0.275 + y]], '#8a5a20', 0.01);
      cut(box(-0.62, 0.545 + y, 0.13, 0.05, 0.014), '#fff6dc', { lift: 0.006 }); dot(-0.195, 0.27 + y, 0.026, '#fff7cf'); cut(box(-0.58, 0.112 + y, 0.86, 0.036, 0.016), '#d9dfe6', { lift: 0.006 });
      for (const x of [-0.82, -0.36]) { cut(ring(x, 0.098, 0.096), '#33283a', { lift: 0.012 }); cut(ring(x, 0.098, 0.05), '#e6eaf0', { lift: 0 }); cut(ring(x, 0.098, 0.02), '#8a93a6', { lift: 0 }); }
    },
    (k) => {
      const { cut, ink } = k;
      waves(k, 0.10, 0.05, ['#57a5bb', '#3d7fa2'], 'rgba(255,240,200,.5)', 0.4);
      /* a country boat under sail */
      ink([[0.42, 0.12], [0.42, 0.72]], '#6b4334', 0.024);
      cut([...curve([[0.44, 0.7], [0.62, 0.5], [0.72, 0.25]]), ...curve([[0.72, 0.25], [0.58, 0.215], [0.44, 0.2]])], ['#fff8e4', '#f2cf9a'], { lift: 0.016, inner: () => { for (const u of [0.3, 0.42, 0.55]) ink(curve([[0.43, u], [0.55, u + 0.01], [0.74, u - 0.02]]), 'rgba(190,120,80,.45)', 0.007); } });
      cut([...curve([[0.40, 0.66], [0.26, 0.46], [0.18, 0.24]]), [0.40, 0.2]], ['#ec6a48', '#c43e34'], { lift: 0.014 });
      cut([[0.42, 0.72], [0.54, 0.755], [0.42, 0.79]], '#f2bd4b', { lift: 0.006 });
      cut([...curve([[0.02, 0.235], [0.2, 0.15], [0.46, 0.125], [0.7, 0.15], [0.9, 0.26]]), ...curve([[0.82, 0.12], [0.62, 0.035], [0.3, 0.03], [0.1, 0.11]])], ['#a06a48', '#6b4334'], { lift: 0.018, inner: () => { ink(curve([[0.06, 0.18], [0.24, 0.1], [0.46, 0.082], [0.68, 0.1], [0.86, 0.19]]), 'rgba(255,220,160,.55)', 0.009); ink(curve([[0.1, 0.14], [0.28, 0.065], [0.46, 0.05], [0.66, 0.065], [0.82, 0.14]]), 'rgba(50,20,20,.35)', 0.007); } });
      cut(ring(0.18, 0.165, 0.1, 0.085, 0, Math.PI), '#d9a865', { lift: 0.008 });
      waves(k, 0.015, 0.055, ['#8fd0d4', '#64aec4'], 'rgba(255,255,255,.65)', 1.3);
    },
  ],
];

/* ---- a cut picture folded down its middle and glued into the gutter of the book, one foot on each page. The pages do
   the rest: uL and uR point along its feet, uC up its crease (see book.js), so it can never pass through a page ---- */
const VERT = `uniform vec3 uL, uR, uC, uAt; uniform float uBack; out vec2 vUv; out vec3 vN;
  void main(){ vUv = uv; bool left = normal.x < 0.; vec3 l = left ? uL : uR;
    vec3 n = normalize(left ? cross(uC,uL) : cross(uR,uC)); vN = normalize(mat3(modelMatrix)*n);
    gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(uAt + abs(position.x)*l + position.y*uC - n*uBack, 1.); }`;
const card = (map, own, back) => {
  const m = material(VERT, `uniform sampler2D map; uniform vec3 uSun; uniform float uBack; in vec2 vUv; in vec3 vN; out vec4 o;
  void main(){
    vec4 t = texture(map, vUv);
    float a = clamp((t.a-.72)/max(fwidth(t.a),.001)+.5, 0., 1.);
    if(a < .04) discard;
    float l = .5+.5*dot(normalize(vN), uSun);
    vec3 c = uBack > 0. ? vec3(.965,.90,.79) : t.rgb/max(t.a,.5);
    o = vec4(c*mix(vec3(.90,.89,.96), vec3(1.13,1.10,1.02), l), a); }`, { map: { value: map }, ...own, uBack: { value: back } }, { side: THREE.DoubleSide });
  m.alphaToCoverage = true;
  return m;
};
/* the sheet as two halves, so that the crease stays sharp: which half a corner belongs to is kept in its normal */
const halves = (w, h) => {
  const g = new THREE.BufferGeometry(), x = w / 2;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-x, 0, 0, 0, 0, 0, 0, h, 0, -x, h, 0, 0, 0, 0, x, 0, 0, x, h, 0, 0, h, 0], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0.5, 0, 0.5, 1, 0, 1, 0.5, 0, 1, 0, 1, 1, 0.5, 1], 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([-1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  return g;
};
const stood = (art, size) => {
  const own = { uL: { value: new THREE.Vector3(-1, 0, 0) }, uR: { value: new THREE.Vector3(1, 0, 0) }, uC: { value: new THREE.Vector3(0, 1, 0) }, uAt: { value: new THREE.Vector3() } };
  const g = halves(art.w * size, art.h * size), group = new THREE.Group();
  group.add(new THREE.Mesh(g, card(art.map, own, 0)), new THREE.Mesh(g, card(art.map, own, 0.013)));
  group.children.forEach((m) => (m.frustumCulled = false));
  return { group, own };
};

export const popups = (size) => BOOK.map((layers) => layers.map((draw) => stood(sheet(2.44, 1.2, draw), size)));
