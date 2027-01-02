/* The portfolio's words, each on the thing in the valley it belongs to: the pages of the storybook, the mill's window,
   the theatre's marquee and ticket, the posts adrift on the stream, the strips under the wind bells, the lanterns, the
   letter. All of them are painted by the scene, lit like the rest, and laid on last so they stay crisp; whatever stands
   in front of a face (a shutter, a turning page) still hides it. The page's own elements lie over them, unseen, so links,
   forms, the keyboard and screen readers work as usual. */
import * as THREE from 'three';
import { small, rng, fbm, footing, STATIONS, pen, breath, inked } from './shared.js';
import { solid, glow, blown } from './props.js';
import { leaves, PAGE } from './book.js';
import { copyOf } from './scribe.js';
import { carve } from './carve.js';
import { bells as belfry, swinging } from './hang.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { timber, face, laid, drifting, dripping, pierced, bulbs, art } from './faces.js';

/* ---- painted textures ---- */
function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(pen(c), w, h, rng(w * 7 + h));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/* sawn wood: rings bending past each other, and fine fibre along them. It is the same in every board, so it is worked out once
   (saw), as [how the rings bend, the rings, the fibre] for every dot; only the colour is each one's own */
const LONG = 640, WIDE = 168;
async function saw() {
  const wood = new Float64Array(LONG * WIDE * 3);
  for (let y = 0, i = 0; y < WIDE; y++) {
    if (y % 8 === 0) await breath();
    for (let x = 0; x < LONG; x++) {
      const warp = fbm(x * 0.006 + 3, y * 0.022);
      wood[i++] = warp; wood[i++] = Math.pow(0.5 + 0.5 * Math.sin((y * 0.11 + warp * 13) * 2.4), 5); wood[i++] = fbm(x * 0.035, y * 1.1 + 40);
    }
  }
  return wood;
}
/* edge: a routed line round the rim */
const grain = (wood, base, edge = 0, rings = 0.30) => canvas(LONG, WIDE, (g, w, h) => {
  const pic = g.createImageData(w, h), to = pic.data, rgb = [1, 3, 5].map((i) => parseInt(base.slice(i, i + 2), 16));
  for (let i = 0, n = 0; i < to.length; i += 4) {
    const warp = wood[n++], line = wood[n++], fibre = wood[n++], k = (0.84 + 0.30 * warp) * (1 - rings * line) * (0.86 + 0.28 * fibre);
    to[i] = rgb[0] * k * (1 + 0.03 * line); to[i + 1] = rgb[1] * k; to[i + 2] = rgb[2] * k; to[i + 3] = 255;
  }
  g.putImageData(pic, 0, 0);
  if (!edge) return;
  const shade = g.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, 'rgba(255,232,190,.20)'); shade.addColorStop(0.25, 'rgba(255,232,190,0)'); shade.addColorStop(0.7, 'rgba(50,16,20,0)'); shade.addColorStop(1, 'rgba(50,16,20,.28)');
  g.fillStyle = shade; g.fillRect(0, 0, w, h);
  g.lineWidth = 3.4;
  g.strokeStyle = 'rgba(255,226,178,.38)'; g.beginPath(); g.roundRect(edge, edge + 2.4, w - edge * 2, h - edge * 2, 12); g.stroke();
  g.strokeStyle = 'rgba(54,20,18,.62)'; g.beginPath(); g.roundRect(edge, edge, w - edge * 2, h - edge * 2, 12); g.stroke();
});

/* handmade paper: a clean sheet with a few long fibres in it. print: what is printed on it */
const washi = (w, h, top, foot, print) => canvas(w, h, (g, w, h, R) => {
  const wash = g.createLinearGradient(0, 0, 0, h);
  wash.addColorStop(0, top); wash.addColorStop(1, foot);
  g.fillStyle = wash; g.fillRect(0, 0, w, h);
  for (let i = 0, n = (w * h) / 260; i < n; i++) { g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.16)' : 'rgba(140,96,60,.055)'; g.fillRect(R() * w, R() * h, 1 + R() * 2, 1); }
  for (let i = 0, n = (w * h) / 9000; i < n; i++) {
    const x = R() * w, y = R() * h, a = R() * 6.283, l = 10 + R() * 26;
    g.strokeStyle = R() < 0.6 ? 'rgba(255,255,255,.5)' : 'rgba(168,118,70,.15)'; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l, y + Math.sin(a) * l, x + Math.cos(a + 0.5) * l * 1.9, y + Math.sin(a + 0.5) * l * 1.9); g.stroke();
  }
  print?.(g, w, h);
});
/* a printed frame: two fine lines, and a blossom in each corner where there is room */
const frame = (color, inset, wide, flower = 0) => (g, w, h) => {
  g.strokeStyle = g.fillStyle = color;
  const notch = flower * 1.5, line = (d, t) => {
    g.lineWidth = t; g.beginPath();
    const [a, b, c, e, n] = [d, d, w - d, h - d, notch];
    if (n) { g.moveTo(a + n, b); g.lineTo(c - n, b); g.moveTo(c, b + n); g.lineTo(c, e - n); g.moveTo(c - n, e); g.lineTo(a + n, e); g.moveTo(a, e - n); g.lineTo(a, b + n); } else g.roundRect(a, b, c - a, e - b, wide * 3);
    g.stroke();
  };
  line(inset, wide); line(inset + wide * 2.6, wide * 0.45);
  if (flower) for (const [x, y] of [[inset, inset], [w - inset, inset], [w - inset, h - inset], [inset, h - inset]]) {
    const cx = x + Math.sign(w / 2 - x) * flower * 0.35, cy = y + Math.sign(h / 2 - y) * flower * 0.35;
    for (let k = 0; k < 5; k++) { const t = k * 1.2566 - 1.57; g.beginPath(); g.ellipse(cx + Math.cos(t) * flower * 0.5, cy + Math.sin(t) * flower * 0.5, flower * 0.40, flower * 0.30, t, 0, 6.283); g.fill(); }
    g.save(); g.fillStyle = '#fff3d0'; g.beginPath(); g.arc(cx, cy, flower * 0.2, 0, 6.283); g.fill(); g.restore();
  }
};
/* lacquer with gold leaf, for the marquee */
const gilded = (name) => canvas(1280, 232, (g, w, h, R) => {
  const deep = g.createLinearGradient(0, 0, 0, h);
  deep.addColorStop(0, '#c93f36'); deep.addColorStop(0.45, '#a92a2c'); deep.addColorStop(1, '#801d28');
  g.fillStyle = deep; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,190,150,${0.05 * R()})`; g.fillRect(R() * w, R() * h, 30 + R() * 120, 1); }
  const gold = g.createLinearGradient(0, 0, w, h);
  ['#f9dd8c', '#d79a3c', '#fbe7a6', '#cf8f34', '#f6d47c'].forEach((c, i) => gold.addColorStop(i / 4, c));
  frame(gold, 20, 7)(g, w, h);
  g.strokeStyle = gold; g.lineWidth = 4; g.lineCap = 'round';
  for (const s of [-1, 1]) for (const v of [-1, 1]) {   /* curling clouds in the corners */
    const x = w / 2 + s * (w / 2 - 82), y = h / 2 + v * (h / 2 - 66);
    g.beginPath();
    for (let i = 0; i < 40; i++) { const a = i * 0.24, r = 24 * (1 - i / 46); g[i ? 'lineTo' : 'moveTo'](x + s * Math.cos(a) * r, y + v * Math.sin(a) * r); }
    g.stroke();
    g.beginPath(); g.moveTo(x + s * 24, y); g.quadraticCurveTo(x + s * 14, y - v * 34, x - s * 30, y - v * 26); g.stroke();
  }
  /* the name itself, cut into the lacquer and laid with gold */
  const board = document.createElement('canvas'), cut = document.createElement('canvas');
  board.width = cut.width = w; board.height = cut.height = h;
  pen(board).drawImage(g.canvas, 0, 0);
  carve(pen(cut), w, h, (q) => { q.font = '700 122px "Kaisei Decol", Georgia, serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.translate(w / 2, h / 2 + 6); q.scale(1.5, 1); q.fillText(name, 0, 0); }, { wood: board, deep: 9, leaf: [255, 214, 112] });
  g.drawImage(cut, 0, 0);
});

function lacquer(name) {
  const map = gilded(name);
  inked(() => { const anew = gilded(name); pen(map.image).drawImage(anew.image, 0, 0); map.needsUpdate = true; });
  return map;
}

/* the words of a label, on nothing, at the size they will be seen */
const INK = {
  chime: { color: '#3a2013', font: '"Zen Maru Gothic", sans-serif' },
  plate: { color: '#4a2410', font: '"Kaisei Decol", serif', cut: { skin: 'plate', floor: [0.42, 0.29, 0.20] } },
  ticket: { color: '#b83a28', font: '"Kaisei Decol", serif' },
  hung: { color: '#3a1a0e', font: '"Kaisei Decol", serif', cut: { skin: 'sign', floor: [0.38, 0.27, 0.23] } },
};
/* cut: the words are not painted on but carved into the board (skins[cut.skin]) */
function lettering(el, p, skins) {
  const { color, font, cut } = INK[p.kind], text = el.textContent.trim(), img = el.querySelector('img'), icon = img && new Image();
  const map = canvas(8, 4, () => {}), c = map.image, g = pen(c);
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  map.premultiplyAlpha = true;
  const draw = () => {
    const w = c.width, h = c.height;
    g.clearRect(0, 0, w, h);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    let px = 16 * (p.type || 1) * w / p.w, mark, gap, wide;
    for (;; px *= 0.97) {
      g.font = `700 ${px}px ${font}`;
      mark = icon?.naturalWidth ? px * 1.35 : 0; gap = mark ? px * 0.35 : 0;
      wide = g.measureText(text).width + mark + gap;
      if (wide < w * 0.89) break;
    }
    const x = (w - wide) / 2, y = h / 2 + px * 0.35;
    if (mark) {
      const k = mark / Math.max(icon.naturalWidth, icon.naturalHeight), iw = icon.naturalWidth * k, ih = icon.naturalHeight * k;
      g.drawImage(icon, x + (mark - iw) / 2, (h - ih) / 2, iw, ih);
    }
    if (cut) carve(g, w, h, (q) => { q.font = g.font; q.textBaseline = 'alphabetic'; q.fillText(text, x + mark + gap, y); }, { ...cut, wood: skins[cut.skin].image, deep: Math.max(2.5, px * 0.062) });
    else { g.fillStyle = color; g.fillText(text, x + mark + gap, y); }
    map.needsUpdate = true;
    valley.load?.(map);
  };
  if (icon) { icon.onload = () => { draw(); valley.poke?.(); }; icon.src = img.src; }
  const size = (w) => {
    w = Math.max(64, Math.min(1400, Math.round(w)));
    if (Math.abs(w - c.width) < 3) return;
    map.dispose();
    c.width = w; c.height = Math.round(w * p.h / p.w);
    draw();
  };
  const done = inked(draw), free = () => { done(); if (icon) icon.onload = null; map.dispose(); };
  return { map, size, free };
}

/* what is cut through a lantern's wall: a mark above a name, in white */
const MARKS = { LinkedIn: 'linkedin', GitHub: 'github', X: 'x', Kaggle: 'kaggle', Medium: 'medium' };
function etching(name) {
  const map = canvas(708, 512, () => {}), c = map.image, g = pen(c), w = c.width, h = c.height;
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  const mark = new Image(), draw = () => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (mark.naturalWidth) {   /* the mark's own shape, filled with white */
      const cut = document.createElement('canvas'), q = pen(cut), k = Math.min(250 / mark.naturalHeight, 250 / mark.naturalWidth);
      cut.width = Math.round(mark.naturalWidth * k); cut.height = Math.round(mark.naturalHeight * k);
      q.drawImage(mark, 0, 0, cut.width, cut.height);
      q.globalCompositeOperation = 'source-in'; q.fillStyle = '#fff'; q.fillRect(0, 0, cut.width, cut.height);
      g.drawImage(cut, (w - cut.width) / 2, 46 + (250 - cut.height) / 2);
    } else if (!MARKS[name]) {   /* no mark of its own to cut: a rising chart under a pair of initials */
      g.font = '700 170px "Kaisei Decol", Georgia, serif'; g.fillText(name.split(' ').map((s) => s[0]).join(''), w / 2, 118);
      [30, 52, 76, 104].forEach((t, i) => g.fillRect(w / 2 - 118 + i * 64, 276 - t * 0.68, 44, t * 0.68));
    }
    const long = name.length > 10, rows = long ? name.split(' ') : [name];
    let px = long ? 86 : 108;
    do g.font = `700 ${px--}px "Kaisei Decol", Georgia, serif`; while (rows.some((r) => g.measureText(r).width > 560));
    rows.forEach((r, i) => g.fillText(r, w / 2, long ? 366 + i * 80 : 408));
    map.needsUpdate = true;
  };
  draw();
  const done = inked(draw);
  map.addEventListener('dispose', done);
  if (MARKS[name]) { mark.onload = () => { draw(); window.valley.poke?.(); }; mark.src = `assets/social/${MARKS[name]}.svg`; }
  return map;
}

/* ---- shapes, all one unit across so a layout only has to scale them ---- */
const BOX = new THREE.BoxGeometry(1, 1, 1);
const PLANE = new THREE.PlaneGeometry(1, 1);
const RIPPLED = new THREE.PlaneGeometry(1, 1, 22, 28);
const CURLING = new THREE.PlaneGeometry(1, 1, 1, 220);
/* boards nailed across a frame, each sawn from another part of the trunk */
const PLANKS = mergeGeometries([0.08, 0.42, 0.2, 0.5, 0.02, 0.33].map((from, i) => {
  const g = new THREE.BoxGeometry(1, 0.982 / 6, 1).translate(0, (i - 2.5) / 6, 0), uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, from + uv.getX(k) * 0.48, 0.1 * (i % 3) + uv.getY(k) * 0.7);
  return g;
}));
const BALL = new THREE.SphereGeometry(0.5, 16, 10);
/* a card with rounded corners, r pixels at its real size; thick: a slab of it */
const cards = new Map();
function card(w, h, r, thick = false) {
  const key = [w, h, r, thick].join();
  if (!cards.has(key)) {
    const s = new THREE.Shape(), x = w / 2, y = h / 2;
    s.moveTo(r - x, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, r - y).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y).lineTo(r - x, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, r - y).quadraticCurveTo(-x, -y, r - x, -y);
    const g = thick ? new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -0.5) : new THREE.ShapeGeometry(s, 5);
    g.scale(1 / w, 1 / h, 1);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + 0.5, p.getY(i) + 0.5);
    cards.set(key, g);
  }
  return cards.get(key);
}
/* a shape made for one layout only, let go with it */
const once = (geometry) => { geometry.userData.once = true; return geometry; };
const POLE = new THREE.CylinderGeometry(0.5, 0.56, 1, 9);
/* a wall that swells a little in the middle, one unit from hook to foot */
const SHELL = new THREE.LatheGeometry(Array.from({ length: 21 }, (_, i) => { const u = i / 10 - 1; return new THREE.Vector2(0.345 - 0.055 * Math.abs(u) ** 3, -0.545 + u * 0.305); }), 56).rotateY(Math.PI);

/* ---- what goes into each place ----
   Each layout is drawn in flat pixels (y down) and scaled so its height fills the place's panel (STATIONS). */
const one = (sel, w, h, kind, type = 1) => [{ sel, x: 0, y: 0, w, h, kind, type }];
const hung = (w, h, gap) => ({
  W: 2 * w + gap, H: h,
  parts: () => [1, 2].map((n) => ({ sel: `#hero .actions a:nth-child(${n})`, x: (n - 1) * (w + gap), y: 0, w, h, kind: 'hung', swing: 0.012, type: 1.08 })),
});
const posts = () => [0, 1, 2].map((i) => ({ sel: `#blogs .posts li:nth-child(${i + 1})`, x: 0, y: 0, w: 300, h: 390, kind: 'page', shut: true, n: i }));
const friends = (at) => Array.from({ length: 6 }, (_, i) => ({ sel: `#contact .socials li:nth-child(${i + 1})`, kind: 'lantern', swing: 0.045, ...at(i) }));
const book = (h) => () => leaves().map((_, i) => ({ sel: `#about .leaf:nth-of-type(${i + 2})`, x: 0, y: 0, w: PAGE.w, h, kind: 'leaf', own: true, unit: PAGE.unit }));
/* the theatre: its sign, and for each game a name plate and a ticket, of which play.js shows one pair at a time.
   at: where its hook is, in the place's own measure, instead of a spot on the panel */
const show = (sign, plate, play) => () => [
  { sel: '#games h2', kind: 'marquee', x: 0, y: 0, ...sign },
  ...[...document.querySelectorAll('#games .game')].flatMap((_, n) => [
    { sel: `#games .game:nth-child(${n + 1}) h3`, kind: 'plate', x: 0, y: 0, game: n, ...plate },
    { sel: `#games .game:nth-child(${n + 1}) .btn`, kind: 'ticket', x: 0, y: 0, game: n, swing: 0.05, cords: true, ...play },
  ]),
];

/* the wind bells hang at all heights. Each row has a pole of its own under the arbor's roof, one behind another, so the
   strings of the lower rows come down behind the upper bells. Where there is no room for that (chain), each bell is tied
   to the strip above it */
const RAILS = [0.24, 0, -0.2, -0.38], RAIL = { y: 4.258, r: 0.032 }, BEAM = 0.095;   /* metres, in the arbor's own measure; the second row hangs from its front beam */
const beamTop = (x) => { const a = Math.abs(x); return a < 2 ? 4.17 + 0.005 * a : 4.18 + (a - 2) * 0.0308; };
function bells({ cols, w, h, bell, W, top, row, jitter, chain, type }) {
  const R = rng(41), parts = [], count = document.querySelectorAll('#skills .kit li').length, kits = document.querySelectorAll('#skills .kit ul').length;
  const list = [];
  for (let g = 1; g <= kits; g++) for (let i = 1; i <= document.querySelectorAll(`#skills .kit ul:nth-of-type(${g}) li`).length; i++) list.push(`#skills .kit ul:nth-of-type(${g}) li:nth-child(${i})`);
  for (let i = 0, r = 0; i < count; r++) {
    const n = Math.min(count - i, r % 2 ? cols[1] : cols[0]), pitch = W / cols[0];
    for (let c = 0; c < n; c++, i++) {
      const col = c - ((chain ? cols[0] : n) - 1) / 2;   /* in a chain the last few hang under columns too */
      const x = W / 2 + col * pitch, y = top + r * row + (R() - 0.5) * jitter;
      parts.push({ sel: list[i], x: x - w / 2, y: y + bell, w, h, bell, kind: 'chime', hang: 'chime', type, rail: chain ? 0 : r % 4, chain: chain && r > 0, glass: i });
    }
  }
  return parts;
}

const STAGES = [
  { /* hero: two boards hung from the front of the bridge; the opening view does the framing */
    fixed: true, at: [0, 1.5],
    wide: { ...hung(160, 42, 22), tall: 0.78, centre: 0.9 },
    tall: { ...hung(140, 38, 16), tall: 0.86, centre: 0.86 },
  },
  { id: 'about', wide: { W: 1, H: 1, parts: book(PAGE.h) }, tall: { W: 1, H: 1, parts: book(PAGE.h * PAGE.longer) } },
  { id: 'projects',
    wide: { W: 454, H: 480, parts: () => one('#projects .sheet', 454, 480, 'window', 1.27) },
    tall: { W: 350, H: 590, parts: () => one('#projects .sheet', 350, 590, 'window', 1.24) },
  },
  { id: 'games',
    wide: { W: 470, H: 540, parts: show({ w: 330, h: 96, at: [0, 3.72, 0.62], type: 3.2 }, { w: 300, h: 44, at: [0, 1.10, 0.66], type: 1.7 }, { w: 210, h: 100, at: [0, 0.83, 0.78], drop: 12, type: 3.1 }) },
    tall: { W: 350, H: 540, parts: show({ w: 330, h: 96, at: [0, 3.72, 0.62], type: 3.2 }, { w: 330, h: 50, at: [0, 1.10, 0.66], type: 2.0 }, { w: 250, h: 112, at: [0, 0.83, 0.78], drop: 12, type: 3.6 }) },
  },
  { id: 'blogs', tilt: true,
    wide: { W: 300, H: 390, parts: () => [...posts(), { sel: '#blogs .btn', x: 0, y: 0, w: 140, h: 55, at: [0.38, 1.5, -1.2], drop: 34, cords: true, kind: 'ticket', swing: 0.06, type: 1.64 }] },
    tall: { W: 300, H: 390, parts: () => [...posts(), { sel: '#blogs .btn', x: 0, y: 0, w: 130, h: 50, at: [0.38, 1.5, -1.2], drop: 32, cords: true, kind: 'ticket', swing: 0.06, type: 1.5 }] },
  },
  { id: 'skills',
    wide: { W: 1090, H: 630, parts: () => bells({ cols: [7, 6], w: 145, h: 50, bell: 66, W: 1104, top: 14, row: 154, jitter: 12, type: 1.27 }) },
    tall: { W: 430, H: 712, parts: () => bells({ cols: [3, 3], w: 134, h: 40, bell: 33, W: 424, top: 40, row: 76, jitter: 0, chain: true, type: 1.06 }) },
  },
  { id: 'contact',
    wide: { W: 860, H: 610, ropes: [[-60, 383, 12, 58], [-60, 383, 250, 58]], canes: { at: [-60], long: 720 }, stile: 392,
      parts: () => [...friends((i) => { const r = Math.floor(i / 3), x = 20 + (i % 3) * 139; return { x: x - 65, y: 12 + r * 238 + sag(x, -60, 383, 58), w: 130, h: 168 }; }),
        { sel: '#contact .sheet', x: 400, y: 0, w: 460, h: 600, kind: 'paper', letter: true, type: 1.26 }] },
    tall: { W: 374, H: 682, ropes: [[-40, 414, -34, 24], [-40, 414, 78, 24]], canes: { at: [-40, 414], long: 860 },
      parts: () => [...friends((i) => { const r = Math.floor(i / 3), x = 62 + (i % 3) * 125; return { x: x - 50, y: -34 + r * 112 + sag(x, -40, 414, 24), w: 100, h: 112 }; }),
        { sel: '#contact .sheet', x: 4, y: 206, w: 366, h: 452, kind: 'paper', letter: true, type: 1.14 }] },
  },
];

/* how far a slack rope between two x hangs down at x */
const sag = (x, x0, x1, deep) => { const k = (x - x0) / (x1 - x0); return 4 * deep * k * (1 - k); };

/* the height of the bridge's lower front beam at x (arch() in blender/build.py) */
const beamAt = (x) => 0.45 + 1.55 * Math.sin(Math.PI * clamp((x + 6.2) / 12.4, 0, 1)) - 0.2;

const valley = window.valley;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (k) => k * k * (3 - 2 * k);

/* the CSS transform that carries a w by h box onto four screen points: top left, top right, bottom right, bottom left */
function onto(w, h, [p0, p1, p2, p3]) {
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den, k = (dx1 * dy3 - dx3 * dy1) / den;
  const a = p1.x - p0.x + g * p1.x, b = p3.x - p0.x + k * p3.x;
  const d = p1.y - p0.y + g * p1.y, e = p3.y - p0.y + k * p3.y;
  return `matrix3d(${a / w},${d / w},0,${g / w},${b / h},${e / h},0,${k / h},0,0,1,0,${p0.x},${p0.y},0,1)`;
}

export async function story(stops, post, gltf) {
  const root = document.documentElement;
  const sawn = await saw(), [wood, dark, red, rope, edge] = ['#b98152', '#8f5c3e', '#c04a34', '#dcbf8c', '#d9c096'].map((c) => grain(sawn, c));
  const skins = {}, looks = {
    paper: () => washi(900, 1200, '#fffaec', '#f8ebd0', frame('rgba(178,120,72,.55)', 26, 2.4, 20)),
    warm: () => washi(900, 950, '#fff8e2', '#fbe6b8', frame('rgba(196,128,58,.5)', 22, 2.4, 16)),
    strip: () => washi(768, 240, '#fffcf1', '#fbefd6', frame('rgba(200,74,52,.72)', 13, 3.4)),
    ticket: () => washi(720, 372, '#fffcf1', '#fbecd0', frame('rgba(200,74,52,.8)', 18, 4, 17)),
    leaf: () => washi(900, 990, '#fffaee', '#faefd8', frame('rgba(190,134,80,.42)', 30, 2.2, 18)),
    plate: () => canvas(900, 150, (g, w, h, R) => {   /* rubbed brass */
      const brass = g.createLinearGradient(0, 0, w, h);
      ['#f3cf7c', '#dca648', '#fbe3a0', '#d79c40', '#f0c870'].forEach((c, i) => brass.addColorStop(i / 4, c));
      g.fillStyle = brass; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '255,244,206' : '120,66,20'},${0.09 * R()})`; g.fillRect(R() * w, R() * h, 20 + R() * 130, 1); }
      g.strokeStyle = 'rgba(96,48,16,.6)'; g.lineWidth = 3; g.beginPath(); g.roundRect(13, 13, w - 26, h - 26, 16); g.stroke();
      for (const x of [34, w - 34]) { g.fillStyle = '#8a5422'; g.beginPath(); g.arc(x, h / 2, 9, 0, 7); g.fill(); g.fillStyle = '#ffeab4'; g.beginPath(); g.arc(x - 2, h / 2 - 3, 4, 0, 7); g.fill(); }
    }),
    sign: () => grain(sawn, '#cf965d', 9, 0.13),
    marquee: () => lacquer(document.querySelector('#games h2').textContent),
  };
  for (const [name, paint] of Object.entries(looks)) { await breath(); skins[name] = paint(); }
  const mats = { wood: timber(wood), dark: timber(dark), red: timber(red), rope: timber(rope), edge: timber(edge), paint: solid(), glow: glow() };
  const glass = [[[0.72, 0.90, 1.0], [0.96, 0.42, 0.52]], [[1.0, 0.80, 0.86], [0.90, 0.28, 0.34]], [[1.0, 0.93, 0.70], [0.95, 0.55, 0.16]], [[0.76, 0.96, 0.84], [0.98, 0.72, 0.20]], [[0.86, 0.80, 1.0], [0.40, 0.40, 0.86]]].map(([a, b]) => blown(a, b));
  mats.bulb = bulbs();
  for (const [name, map] of Object.entries(skins)) {
    mats[name] = face(map);
  }
  const SKIN = { window: 'warm', stage: 'warm', paper: 'paper', page: 'leaf', chime: 'strip', plate: 'plate', ticket: 'ticket', hung: 'sign', marquee: 'marquee', leaf: 'leaf' };
  const add = (to, geometry, mat) => {
    const m = new THREE.Mesh(geometry, mat);
    to.add(m);
    return m;
  };
  /* a loose piece from the Blender file */
  const piece = (name) => {
    const g = gltf.scene.getObjectByName(name).geometry;
    g.setAttribute('aCol', g.attributes.color);
    return g;
  };

  await breath();
  const posters = [...document.querySelectorAll('#blogs .posts li')].map((post) => art(post.querySelector('img').src, 780, 1014, 34, post.querySelector('h3').textContent, 400, 104));
  const group = new THREE.Group();
  const live = STAGES.map((stage, index) => {
    const base = new THREE.Group();
    group.add(base);
    const place = STATIONS.find((k) => k.id === stage.id);
    if (place) {
      base.position.set(place.x, footing(place), place.z);
      base.rotation.y = THREE.MathUtils.degToRad(place.turn);
    }
    return { stage, index, base, place, parts: [] };
  });

  /* ---- poles under the arbor's roof, and a string from one of them to each bell ---- */
  function arbor(s) {
    const [, py, pz] = s.panel, k = s.unit, pole = (r) => (r === 1 ? null : RAIL);
    const ties = [];
    for (const p of s.parts) {
      const rail = pole(p.rail), x = p.home.x * k, y = rail ? rail.y : beamTop(x), r = rail ? rail.r : BEAM;
      p.home.z = p.holder.position.z = (RAILS[p.rail] - pz) / k;
      if (p.chain) p.under = s.parts.filter((q) => Math.abs(q.home.x - p.home.x) < 2 && q.home.y > p.home.y + 2).at(-1);
      else {
        p.tie = [p.home.x, (y - r - 0.012 - py) / k];
        /* tied on: two turns of the string round the pole, and the knot */
        for (const d of [-0.011, 0.011]) ties.push(new THREE.TorusGeometry(r + 0.005, 0.0075, 5, 14).rotateY(Math.PI / 2).translate(x + d, y - py, RAILS[p.rail] - pz));
        ties.push(new THREE.SphereGeometry(0.019, 8, 6).translate(x, y - r - 0.012 - py, RAILS[p.rail] - pz));
      }
      p.thread = add(s.board, BOX, mats.rope);
    }
    add(s.board, once(mergeGeometries(ties)), mats.rope).scale.setScalar(1 / k);
    for (const r of new Set(s.parts.map((p) => p.rail))) if (pole(r)) {
      const bar = add(s.board, POLE, mats.dark);
      bar.rotation.z = Math.PI / 2;
      bar.scale.set((RAIL.r * 2) / k, 7.5 / k, (RAIL.r * 2) / k);
      bar.position.set(0, (RAIL.y - py) / k, (RAILS[r] - pz) / k);
    }
    s.belfry = belfry(s.parts, k, 3.3 / k);
  }

  /* ---- build the meshes for one layout of one stop ---- */
  function build(s, shape) {
    const L = s.stage[shape];
    if (s.board) {   /* the card gives up what only the old layout used; shapes and boards are shared and stay */
      s.base.remove(s.board);
      s.board.traverse((m) => m.geometry?.userData.once && m.geometry.dispose());
      for (const p of s.parts) { p.words?.free(); p.etched?.dispose(); }
    }
    const board = new THREE.Group();
    s.base.add(board);
    s.board = board;
    s.L = L;
    const list = L.parts();
    s.panel = (shape === 'tall' && s.place?.panelTall) || s.place?.panel;
    s.unit = s.place ? (s.panel?.[3] ?? 1) / L.H : L.tall / L.H;
    const px = (x, y) => [x - L.W / 2, L.H / 2 - y];   /* layout pixels, y down, to board units, y up */

    s.parts = list.map((p, n) => {
      const el = document.querySelector(p.sel);
      el.dataset.surface = p.kind;
      if (p.own) return { ...p, el, words: copyOf(el, p), sheet: (bend) => face(skins.leaf, undefined, bend), ink: (map, bend) => laid(post, map, bend) };   /* book.js turns these */
      const holder = new THREE.Group();   /* swings about its top edge, or the hook it hangs from */
      const bell = p.bell || 0, lit = { value: 0 }, fine = [];   /* small things nobody could see from far off */
      const [cx, top] = px(p.x + p.w / 2, p.y - bell);
      holder.position.set(cx, top, p.depth || 0);
      board.add(holder);
      const body = new THREE.Group();
      body.position.y = -bell - p.h / 2 - (p.drop || 0);
      holder.add(body);
      const front = (geometry, mat, w, h, depth, z = 0) => {
        const m = add(body, geometry, mat);
        m.scale.set(w, h, depth);
        m.position.z = z;
        return m;
      };
      if (p.hang) {
        const broad = p.hang === 'chime' ? 1.5 : 1;
        const cap = add(holder, piece(p.hang), mats.paint);
        cap.scale.set(bell * broad, bell, bell * broad);
        if (small) fine.push(cap);
        if (p.hang === 'chime') { const globe = add(holder, piece('chime_glass'), glass[(p.glass * 3) % 5]); globe.scale.set(bell * broad, bell, bell * broad); globe.renderOrder = 3; fine.push(globe); }
      }
      for (const side of p.cords ? [-0.38, 0.38] : []) {
        const cord = add(holder, BOX, mats.rope), x = side * p.w;
        cord.scale.set(2, Math.hypot(x, p.drop), 2);
        cord.position.set(x / 2, -p.drop / 2, 0);
        cord.rotation.z = Math.atan2(x, p.drop);
      }
      let z = 8, shapeOf = PLANE;
      if (p.kind === 'window') {
        front(PLANE, mats.warm, p.w, p.h, 1, 1);
        for (const x of [-1, 1]) front(BOX, mats.wood, 9, p.h, 8, 2).position.x = x * (p.w / 2 + 3);
        for (const y of [-1, 1]) front(BOX, mats.wood, p.w + 14, 9, 8, 2).position.y = y * (p.h / 2 + 3);
        z = 2;
      } else if (p.kind === 'paper') {
        front(BOX, mats.dark, p.w + 30, p.h + 30, 12, -10);
        front(PLANKS, mats.dark, p.w + 8, p.h, 2, -3);
        p.curl = { uCurl: { value: new THREE.Vector3(0, 1, p.h) } };   /* the sheet rolls up when it is sent (owl.js); the frame stays */
        shapeOf = CURLING;
        p.sheet = front(CURLING, face(skins.paper, undefined, p.curl), p.w, p.h, 1, 1);
        for (const y of [1, -1]) front(BOX, mats.wood, p.w + 46, 18, 22, -2).position.y = y * (p.h / 2 + 11);
        z = 2;
      } else if (p.kind === 'page') {
        shapeOf = RIPPLED;
        p.wet = { uAfloat: { value: 1 }, uPhase: { value: p.n * 3.7 }, uWarm: lit, uWet: { value: 1 }, uSize: { value: new THREE.Vector2(p.w, p.h) } };
        front(RIPPLED, drifting(skins.leaf, posters[p.n].map, p.wet), p.w, p.h, 1);
        z = 0.6;
      } else if (p.kind === 'lantern') {
        p.etched = etching(el.textContent.trim());
        add(body, SHELL, pierced(p.etched, lit, n * 1.9)).scale.setScalar(p.h);
        const tin = piece('tinlantern');
        tin.computeBoundingBox();
        add(body, tin, mats.paint).scale.setScalar(p.h);
        const { min, max } = tin.boundingBox;   /* all of it can be pressed: it hangs below its hook, and comes towards you */
        p.reach = { x: max.x * p.h * 1.06, top: (max.y + 0.01) * p.h, foot: (min.y - 0.01) * p.h, z: max.z * p.h * 0.5 };
        body.position.y = 0;
        p.round = true;
      } else if (p.kind === 'chime' || p.kind === 'plate' || p.kind === 'ticket') {
        const r = p.kind === 'ticket' ? 7 : 5;
        shapeOf = card(p.w, p.h, r);
        front(shapeOf, face(skins[SKIN[p.kind]], lit), p.w, p.h, 1);
        const rim = front(card(p.w, p.h, r, true), mats.edge, p.w + 1.6, p.h + 1.6, 2, -1.4);
        if (p.hang) fine.push(rim);
        z = 1;
      } else if (p.kind === 'marquee') {
        front(BOX, mats.marquee, p.w, p.h, 10);
        front(card(p.w + 26, p.h + 26, 12, true), mats.wood, p.w + 26, p.h + 26, 9, -4);
        for (let i = 0; i < 9; i++) for (const y of [-1, 1]) {   /* a row of bulbs above and below */
          const bulb = front(BALL, mats.bulb, 8, 8, 8, 3);
          bulb.position.set((i / 8 - 0.5) * (p.w + 10), y * (p.h / 2 + 6.5), 3);
          bulb.onBeforeRender = () => (mats.bulb.uniforms.uOn.value = (i + (y > 0 ? 0 : 1)) % 2);
        }
        z = 6;
      } else if (p.kind === 'hung') {
        shapeOf = card(p.w, p.h, 6);
        front(shapeOf, face(skins.sign, lit), p.w, p.h, 1, 3.5);
        front(card(p.w, p.h, 6, true), mats.wood, p.w + 2, p.h + 2, 7, -0.4);
        /* a cord from each end up to the beam: both stay tied there while the board sways below */
        p.lines = [-0.38, 0.38].map((side) => {
          const x = (cx + side * p.w) * s.unit, up = (beamAt(x) - L.centre) / s.unit - top;
          return up > 0 && { cord: add(holder, BOX, mats.rope), x: side * p.w, up };
        }).filter(Boolean);
        z = 4;
      }
      const words = p.kind in INK ? lettering(el, p, skins) : ['window', 'paper', 'page'].includes(p.kind) ? copyOf(el, p) : null;
      const gap = words && front(shapeOf, p.kind === 'page' ? dripping(post, skins.leaf, words.map, p.wet) : laid(post, words.map, p.curl), p.w, p.h, 1, z);
      if (p.shut) body.traverse((m) => m.layers.set(2));   /* it moves, so it casts no fixed shadow */
      gap?.layers.set(3);
      /* open: how far a page has been taken up; from, lie: where and how it lies on the water until then, in board units */
      return { ...p, el, holder, body, z, gap, home: holder.position.clone(), from: new THREE.Vector3(), lie: new THREE.Quaternion(), open: p.shut ? 0 : 1, live: true, fine, words, lit, hot: false, phase: n * 1.7, was: {},
        sway: p.swing ? swinging(Math.max(0.12, (p.lines?.length ? p.lines[0].up : p.h * 0.6 + (p.drop || 0)) * s.unit)) : null };
    });
    s.belfry = null;
    if (s.stage.id === 'skills') arbor(s);

    /* the slack ropes the lanterns hang from, wound twice round a cane at each end, or round the stile of the letter's frame */
    const turns = [], wound = (x, y, r, z) => { for (const d of [-2.2, 2.2]) turns.push(new THREE.TorusGeometry(r, 2, 6, 18).rotateX(Math.PI / 2).translate(...px(x, y + d), z)); };
    for (const [x0, x1, y, deep] of L.ropes || []) {
      const points = Array.from({ length: 13 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / 12; return new THREE.Vector3(...px(x, y + sag(x, x0, x1, deep)), 0); });
      add(board, once(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 30, 2, 6)), mats.dark);
      for (const x of L.canes.at) wound(x, y, 7.4, 0);
      if (L.stile) wound(L.stile, y, 10.6, -9);
    }
    if (L.ropes) {
      for (const at of L.canes.at) {
        const cane = add(board, POLE, mats.dark), [x, y] = px(at, L.ropes[0][2] - 20);
        cane.scale.set(13, L.canes.long, 13);   /* long enough to stand in the ground */
        cane.position.set(x, y - L.canes.long / 2, 0);
      }
      add(board, once(mergeGeometries(turns)), mats.dark);
    }
  }

  /* ---- set each into its place, then work out where the camera must stand to read it ---- */
  let shape = '', vw = 1, vh = 1;

  function stand(s, shape) {
    const { stage, L, place } = s;
    if (stage.fixed) {
      s.base.position.set(stage.at[0], 0, stage.at[1]);
      s.board.position.set(0, L.centre, 0);
    } else {
      const [x, y, z] = s.panel || [0, 1, 0];
      s.board.position.set(x, y, z);
      if (stage.tilt) s.board.rotation.x = -Math.atan(place.view[shape].lift ?? place.view.lift);
    }
    s.board.scale.setScalar(s.unit);
    s.base.updateMatrixWorld(true);
    s.centre = s.board.getWorldPosition(new THREE.Vector3());
    /* things hung on the place itself rather than on its panel */
    s.parts.filter((p) => p.at).forEach((p) => {
      s.board.worldToLocal(s.base.localToWorld(p.home.set(...p.at)));
      p.holder.position.copy(p.home);
      p.holder.rotation.x = -s.board.rotation.x;
    });
  }

  function raise(s, shape) {
    if (s.shape !== shape) build(s, shape);
    s.shape = shape;
    stand(s, shape);
  }
  /* the same as layout, but at leisure: done once before the valley opens, it leaves layout little to do */
  async function prepare(w, h) {
    for (const s of live) { await breath(); raise(s, w / h < 0.9 ? 'tall' : 'wide'); }
    for (const s of live) { await breath(); fit(s, w, h, s.shape); }
  }

  function fit(s, w, h, shape) {
    const half = Math.tan(THREE.MathUtils.degToRad((shape === 'tall' ? 64 : 46) / 2));
    const { place } = s, stop = stops[s.index];
    if (place) {
      const v = place.view[shape], turn = s.base.rotation.y;
      const d = Math.max(v.h / (2 * half), v.w / (2 * half * (w / h)));
      stop.aim.set(...v.c);
      s.base.localToWorld(stop.aim);
      stop.eye.set(stop.aim.x + Math.sin(turn) * d, stop.aim.y + d * (v.lift ?? place.view.lift), stop.aim.z + Math.cos(turn) * d);
      stop.shift = stop.rise = 0;
    }
    /* a round thing turns its mark to where you stand */
    for (const p of s.parts) if (p.round) { const at = s.board.localToWorld(p.home.clone()); p.body.rotation.y = Math.atan2(stop.eye.x - at.x, stop.eye.z - at.z) - s.base.rotation.y; }
    /* the words are set at the size they will be seen, so they stay sharp */
    for (const p of s.parts) {
      const zoom = (p.unit || s.unit) * h / (2 * half * stop.eye.distanceTo(s.centre));
      p.cssW = p.w * zoom;
      p.cssH = p.h * zoom;
      p.words?.size(p.cssW * post.uRes.value.x / w * 1.5);
      Object.assign(p.el.style, { width: `${p.cssW}px`, height: `${p.cssH}px` });
      p.el.style.setProperty('--type', `${16 * zoom * (p.type || 1)}px`);   /* only for the valley: the page has sizes of its own */
    }
  }

  function layout(w, h) {
    vw = w;
    vh = h;
    const tall = w / h < 0.9, next = tall ? 'tall' : 'wide', rebuilt = next !== shape;
    if (rebuilt) {
      shape = next;
      live.forEach((s) => raise(s, shape));
    }
    for (const s of live) fit(s, w, h, shape);
    return rebuilt && shape;
  }

  /* ---- every frame: lay the page's own elements over the faces that show their words, nearest on top ---- */
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const view = new THREE.Vector3(), middle = new THREE.Vector3(), square = new THREE.Quaternion();
  const put = (p, key, value) => { if (p.was[key] !== value) p.el.style[key] = p.was[key] = value; };

  /* gusts cross each place from its left, so bells and lanterns stir one after another */
  const gust = (x, t) => Math.pow(Math.max(0, Math.sin(t * 0.55 - x)), 4);

  /* things that hang side by side push each other aside instead of swinging through */
  function knock(s) {
    if (s.rowsOf !== s.parts) {
      s.rowsOf = s.parts;
      s.pairs = [];
      const hung = s.parts.filter((p) => p.sway && p.reach), half = (p) => p.reach.x;
      for (const a of hung) {
        const b = hung.filter((q) => q.home.x > a.home.x && Math.abs(q.home.y - a.home.y) < a.h * 0.6).sort((p, q) => p.home.x - q.home.x)[0];
        if (b) s.pairs.push({ a: a.sway, b: b.sway, free: Math.max(0, b.home.x - a.home.x - half(a) - half(b) - 1.5) / Math.max(1, a.h / 2 - a.body.position.y) });
      }
    }
    for (let pass = 0; pass < 4; pass++) for (const { a, b, free } of pass % 2 ? s.pairs.toReversed() : s.pairs) {
      const over = a.a - b.a - free;
      if (over > 0) { a.a -= over / 2; b.a += over / 2; if (a.v > b.v) [a.v, b.v] = [a.v * 0.2 + b.v * 0.8, b.v * 0.2 + a.v * 0.8]; }   /* the blow passes from one to the other */
    }
  }

  let before = 0;
  function update(progress, t, camera, quiet, all) {
    /* copies of the page are drawn afresh when it has changed: where you stand at once, elsewhere one at a time */
    const now = performance.now(), dt = clamp(t - before, 0, 0.07);
    before = t;
    let spare = all ? 99 : 1;
    for (const s of live) for (const p of s.parts) {
      p.words?.tick?.(now);
      if (p.words?.stale && !p.hide && !p.held && (Math.abs(progress - s.index) < 0.6 || spare-- > 0)) p.words.draw();
    }
    for (const s of live) {
      const near = Math.abs(progress - s.index) < 0.3;
      for (const p of s.parts) {
        if (p.own) continue;
        p.lit.value += ((p.hot ? 1 : 0) - p.lit.value) * 0.2;
        if (!p.sway) continue;
        if (quiet) p.sway.a = p.sway.v = 0;
        else p.sway.run(t, dt, p.swing * (0.8 * gust(p.home.x * s.unit * 0.5, t) + 0.4 * Math.sin(t * 1.9 + p.phase)));
      }
      knock(s);
      for (const p of s.parts) {
        if (p.own) continue;
        const open = ease(p.open);
        if (s.belfry) continue;
        p.holder.position.lerpVectors(p.from, p.home, open);
        if (p.lines?.length) {   /* on two cords it stays level as it sways */
          const long = p.lines[0].up, dx = Math.sin(p.sway.a) * long, dy = (1 - Math.cos(p.sway.a)) * long;
          p.holder.position.x += dx;
          p.holder.position.y += dy;
          for (const { cord, x, up } of p.lines) {
            cord.position.set(x - dx / 2, (up - dy) / 2, 0);
            cord.rotation.z = Math.atan2(dx, up - dy);
            cord.scale.set(2.5, Math.hypot(dx, up - dy), 2.5);
          }
        } else if (p.sway) p.holder.rotation.z = p.sway.a;
        if (p.wet) {   /* it rises flat, then turns to face you */
          p.holder.position.y += Math.sin(open * Math.PI) * 60;
          p.holder.quaternion.slerpQuaternions(p.lie, square, ease(clamp(p.open * 1.25 - 0.2, 0, 1)));
          p.wet.uAfloat.value = 1 - ease(clamp(p.open * 1.3 - 0.1, 0, 1));
        } else p.holder.scale.setScalar(0.1 + 0.9 * open);
        p.holder.visible = !p.hide && (p.open > 0.01 || !!p.wet);
      }
      const away = camera.position.distanceTo(s.centre) / stops[s.index].eye.distanceTo(s.centre);   /* 1: as near as it is meant to be read */
      if (s.belfry) {
        s.belfry.run(t, away < 7 ? dt : 0, gust, quiet);
        for (const k of s.belfry.all) {
          const [x0, y0, x1, y1] = s.belfry.ends(k), thread = k.p.thread;
          if (small) thread.visible = away < 8;
          thread.position.set((x0 + x1) / 2, (y0 + y1) / 2, k.p.home.z);
          thread.rotation.z = Math.atan2(x1 - x0, y0 - y1);
          thread.scale.set(1.5 * clamp(away, 1, 6), Math.hypot(x1 - x0, y1 - y0), 1.5);   /* from far off still as wide as a brush line */
        }
      }
      s.base.updateMatrixWorld(true);
      for (const p of s.parts) {
        if (p.own) continue;
        let behind = false;
        [[-1, 1], [1, 1], [1, -1], [-1, -1]].forEach(([x, y], i) => {
          if (p.reach) corners[i].set(x * p.reach.x, y > 0 ? p.reach.top : p.reach.foot, p.reach.z);
          else corners[i].set(x * p.w / 2, y * p.h / 2, p.z);
          p.body.localToWorld(corners[i]);
          view.copy(corners[i]).applyMatrix4(camera.matrixWorldInverse);
          if (view.z > -0.5) behind = true;
          corners[i].project(camera);
          corners[i].set((corners[i].x + 1) / 2 * vw, (1 - corners[i].y) / 2 * vh, 0);
        });
        const xs = corners.map((c) => c.x), ys = corners.map((c) => c.y);
        /* turned away, or edge on */
        const facing = (corners[1].x - corners[0].x) * (corners[3].y - corners[0].y) - (corners[1].y - corners[0].y) * (corners[3].x - corners[0].x);
        const off = !p.holder.visible || behind || facing < 60 || Math.max(...xs) < 0 || Math.min(...xs) > vw || Math.max(...ys) < 0 || Math.min(...ys) > vh;
        const shut = p.away || (p.wet && p.open < 0.3);
        for (const m of p.fine) m.visible = away < 8;
        if (p.gap) p.gap.visible = !off && !p.sealed && !shut && away < 8;
        put(p, 'visibility', p.holder.visible && !shut ? 'visible' : 'hidden');
        put(p, 'pointerEvents', near && !off && p.live && p.open > 0.98 ? 'auto' : 'none');
        if (off) continue;
        put(p, 'zIndex', String(900 - Math.min(899, Math.round(p.body.getWorldPosition(middle).distanceTo(camera.position) * 10)) + (p.reach ? 50 : 0)));
        put(p, 'transform', onto(p.cssW, p.cssH, corners));
      }
    }
  }

  /* the parts of one stop, and a nudge to the one holding an element */
  const place = (id) => live.find((s) => s.stage.id === id);
  const nudge = (el, push, side = 1) => {
    for (const s of live) for (const p of s.parts) if (p.el === el) {
      if (s.belfry) s.belfry.push(p, push * side * (p.under ? 0.8 : 1.9));
      else p.sway?.push(push * side);
    }
  };
  const touch = (on) => (e) => {
    const el = e.target.closest?.('[data-surface="hung"], [data-surface="lantern"], [data-surface="ticket"], [data-surface="chime"]');
    if (!el) return;
    for (const s of live) for (const p of s.parts) if (p.el === el) p.hot = on;
    if (on && el.dataset.surface !== 'chime') nudge(el, el.dataset.surface === 'hung' ? 0.05 : 0.09);
  };
  for (const name of ['pointerover', 'focusin']) document.addEventListener(name, touch(true));
  for (const name of ['pointerout', 'focusout']) document.addEventListener(name, touch(false));

  /* the sections change height now; stay with the one being looked at */
  const at = Math.round(valley.stop || 0);
  root.classList.add('world');
  if (at && !root.classList.contains('plain')) scrollTo({ top: document.querySelectorAll('main > section')[at].offsetTop, behavior: 'instant' });
  return { group, prepare, layout, update, place, nudge, gust, ready: Promise.all(posters.map((k) => k.ready)) };
}
