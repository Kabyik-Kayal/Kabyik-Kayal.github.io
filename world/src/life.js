/* Grass, reeds, wildflowers and falling petals. */
import * as THREE from 'three';
import { small, material, height, shore, rng, fbm, pathX, pathDist, within, HOUSE, STATIONS, NOISE_GLSL, STREAM_GLSL, GROUND_GLSL, LIGHT_GLSL, breath } from './shared.js';
import { onPath } from './props.js';

const WIND = `uniform float uTime, uDot;
float gustAt(vec2 p){ return fbm(p*.13 - uTime*vec2(.45,.2)); }
uniform vec4 uTouch[2]; uniform vec3 uBlow;
vec2 blown(vec2 p){ return uBlow.xy*uBlow.z*(.36 + .22*sin(dot(p,uBlow.xy)*.8 - uTime*6.5 + sin(p.x*.7)) ); }
vec2 parted(vec2 p){   /* leaning away from the pointer and the fox */
  vec2 push = blown(p);
  for(int i=0;i<2;i++){ vec2 d = p - uTouch[i].xy; float r = length(d)+.001; push += d/r*uTouch[i].z*exp(-r*r/(uTouch[i].w*uTouch[i].w)); }
  return push; }`;

function instanced(base, attrs, count) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  g.setAttribute('position', base.attributes.position);
  for (const [name, array, size] of attrs) g.setAttribute(name, new THREE.InstancedBufferAttribute(array, size));
  g.instanceCount = count;
  return g;
}

/* split a long list of plants into patches of ground, so only the patches in view are drawn */
async function patches(base, attrs, count, where, mat, cell = 13, reach = 1.2) {
  const cells = new Map(), group = new THREE.Group();
  for (let i = 0; i < count; i++) {
    if (i % 2048 === 0) await breath();
    const [x, , z] = where(i), key = `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(i);
  }
  const R = rng(8);
  for (const list of cells.values()) {
    await breath();
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }   /* any part of a patch is an even thinning of it */
    const box = new THREE.Box3(), v = new THREE.Vector3();
    const part = attrs.map(([name, array, size]) => {
      const a = new Float32Array(list.length * size);
      list.forEach((from, to) => { for (let k = 0; k < size; k++) a[to * size + k] = array[from * size + k]; });
      return [name, a, size];
    });
    list.forEach((i) => box.expandByPoint(v.set(...where(i))));
    const geo = instanced(base, part, list.length);
    geo.userData = base.userData;
    for (const name of Object.keys(base.attributes)) if (!geo.attributes[name]) geo.setAttribute(name, base.attributes[name]);
    geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    geo.boundingSphere.radius += reach;
    const mesh = new THREE.Mesh(geo, mat), all = list.length, ball = geo.boundingSphere;
    mesh.onBeforeRender = (_, __, camera) => {
      const d = camera.position.distanceTo(ball.center) - ball.radius;
      geo.instanceCount = Math.ceil(all * Math.min(1, Math.max(0.3, 1.35 - d / 32)));
      const { fine, plain, from } = geo.userData;   /* beyond from, a shape with fewer corners, not half a dot off the other */
      if (plain) { if (d > from) geo.setDrawRange(fine, plain); else geo.setDrawRange(0, fine); }
    };
    group.add(mesh);
  }
  return group;
}

const clear = (x, z) => !onPath(x, z) && pathDist(x, z) > 0.7 && !within(x, z, 0.15) && Math.hypot(x - HOUSE.x, z - HOUSE.z) > 4.3 && !(Math.abs(x) < 6.8 && Math.abs(z) < 1.6);
/* short turf beside the path and round what is built, so nothing hides a lettered board */
const trim = (x, z) => (within(x, z, 2.6) ? 0.42 : pathDist(x, z) < 2.2 ? 0.6 : 1);

export async function grass(density = 1) {
  const pos = [], idx = [];
  const SEG = 4;
  for (let i = 0; i < SEG; i++) { const t = i / SEG, w = 1 - t * 0.8; pos.push(-w, t, 0, w, t, 0); }
  pos.push(0, 1, 0);
  for (let i = 0; i < SEG - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  idx.push((SEG - 1) * 2, (SEG - 1) * 2 + 1, SEG * 2);
  const base = new THREE.BufferGeometry();
  base.userData = { fine: idx.length, plain: 9, from: 14 };
  idx.push(0, 1, 4, 1, 5, 4, 4, 5, 8);
  base.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  base.setIndex(idx);

  const R = rng(5), root = [], par = [];
  const tuft = (cx, cz, n, spread, h, w, kind) => {
    for (let k = 0; k < n; k++) {
      const x = cx + (R() - 0.5) * spread, z = cz + (R() - 0.5) * spread;
      if (kind === 0 && shore(x, z) < 0.55) continue;
      root.push(x, height(x, z) - 0.03, z);
      par.push(h * (0.65 + R() * 0.7), w * (0.7 + R() * 0.6), R(), kind);
    }
  };
  const field = async (tries, x0, x1, z0, z1, n, spread, h, w) => {
    for (let i = 0; i < tries * density; i++) {
      if (i % 128 === 0) await breath();
      const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0);
      if (shore(x, z) < 0.65 || !clear(x, z)) continue;
      tuft(x, z, n, spread, h * (0.55 + 1.1 * fbm(x * 0.22, z * 0.22)) * trim(x, z), w, 0);
    }
  };
  await field(9000, -19, 19, -16, 20, 9, 0.55, 0.36, 0.021);
  await field(6800, -34, 34, -44, -12, 9, 0.8, 0.42, 0.027);
  for (let i = 0; i < 3200 * density; i++) {   /* the verges of the walk, as it runs on north */
    if (i % 128 === 0) await breath();
    const z = -14 - R() * 50, x = pathX(z) - 6 + R() * 14;
    if (shore(x, z) >= 0.65 && clear(x, z)) tuft(x, z, 8, 0.6, 0.38 * (0.6 + fbm(x * 0.22, z * 0.22)) * trim(x, z), 0.026, 0);
  }
  for (let z = 19; z > -34; z -= 0.34) {
    for (const side of [-1, 1]) {
      if (R() < 0.45 || Math.abs(z) < 2.4) continue;
      if (within(side * 3.5 + side * 1.2, z, 0.6)) continue;
      let x = side * 3.5;
      for (let s = 0; s < 60 && (shore(x, z) < 0.42); s++) x += side * 0.12;
      tuft(x + side * R() * 0.25, z, 6 + Math.floor(R() * 8), 0.3, fbm(z * 0.4, side) > 0.52 ? 1.0 : 0.42, 0.028, 1);
    }
  }
  const mat = material(
    `in vec3 aRoot; in vec4 aPar; out vec3 vW; out vec3 vStill; out vec3 vC; out float vT;
     ${NOISE_GLSL}${GROUND_GLSL}${WIND}
     void main(){
       float t = position.y, a = aPar.z*6.283;
       float gust = gustAt(aRoot.xz);
       float bend = (gust-.34)*1.15 + .05*sin(uTime*2.4 + a*3. + aRoot.x)*(.4+gust);
       vec3 side = vec3(cos(a), 0., sin(a));
       vec3 face = normalize(cameraPosition - aRoot); side = normalize(mix(side, cross(vec3(0.,1.,0.), face), .65));
       vec2 lean = vec2(cos(a*3.), sin(a*3.))*.32 + vec2(1.,.45)*bend + parted(aRoot.xz)*1.5;
       float away = distance(cameraPosition, aRoot), calm = smoothstep(7.,30.,away);
       /* never thinner than a dot of the screen, or far blades break up into specks */
       vec3 p = aRoot + side*sign(position.x)*max(abs(position.x)*aPar.y, step(.001,abs(position.x))*away*.00062*uDot) + vec3(0.,t*aPar.x,0.);
       vStill = p;
       p.xz += lean*t*t*aPar.x;
       p.y -= dot(lean,lean)*t*t*aPar.x*.22;
       vec3 g = aPar.w > .5 ? mix(vec3(.19,.36,.19), vec3(.45,.53,.23), h12(aRoot.xz*5.)) : meadow(aRoot.xz);
       vC = mix(g*mix(vec3(.42,.52,.58), vec3(.70,.76,.80), calm), g*mix(1.22,1.10,calm) + vec3(.055,.050,.0)*(1.-.6*calm), t);   /* dark and cool down among the roots */
       vC *= 1. + (.20*h12(aRoot.xz*31.)-.10)*(1.-.75*calm) + .5*dabs(aRoot.xz/1.9, 1.).x + .20*smoothstep(.46,.66,gust)*t;   /* the crest of each gust catches the sun */
       vW = p; vT = t;
       gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
     }`,
    `in vec3 vW; in vec3 vStill; in vec3 vC; in float vT; out vec4 o;
     ${NOISE_GLSL}${LIGHT_GLSL}
     void main(){
       float sh = shadowAt(vStill);
       float open = smoothstep(.10,.86,skyAt(vStill));
       vec3 c = vC * mix(mix(vec3(.26,.31,.38), vec3(.50,.64,.74), open), vec3(1.17,1.10,.88)*mix(.85,1.,open), sh);
       c += vec3(.17,.15,.02)*pow(vT,3.)*sh*(1.-.7*smoothstep(7.,30.,length(vW-cameraPosition)));
       o = vec4(haze(c, vW), 0.);
     }`, {}, { side: THREE.DoubleSide });
  return patches(base, [['aRoot', root, 3], ['aPar', par, 4]], root.length / 3, (i) => root.slice(i * 3, i * 3 + 3), mat);
}

/* the slopes beyond the near grass: tufts set close, each a few strokes of the brush */
export async function tufts(density = 1) {
  const pos = [], idx = [], B = rng(3);
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.34, lean = x * 0.5 + (B() - 0.5) * 0.3, tall = 0.62 + B() * 0.38, k = pos.length / 3;
    pos.push(x - 0.15, 0, 0, x + 0.15, 0, 0, x + lean * 0.45 - 0.10, tall * 0.58, 0, x + lean * 0.45 + 0.10, tall * 0.58, 0, x + lean, tall, 0);
    idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4);
  }
  const base = new THREE.BufferGeometry();
  base.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  base.setIndex(idx);
  const R = rng(12), root = [], par = [];
  for (let i = 0; i < 52000 * density; i++) {
    if (i % 512 === 0) await breath();
    const x = (R() - 0.5) * 170, z = 18 - R() * 138;
    if (shore(x, z) < 1.2 || !clear(x, z)) continue;
    const near = Math.max(0, 1 - Math.min(Math.abs(x) / 30, 1)) , s = 0.34 + R() * 0.3 - near * 0.14;
    root.push(x, height(x, z) - 0.03, z);
    par.push(s * (0.7 + 0.7 * fbm(x * 0.2, z * 0.2)) * trim(x, z), s * 0.9, R(), fbm(x * 0.07 + 3, z * 0.07));
  }
  const mat = material(
    `in vec3 aRoot; in vec4 aPar; out vec3 vW; out vec3 vStill; out vec3 vC; out float vT;
     ${NOISE_GLSL}${GROUND_GLSL}${WIND}
     void main(){
       float t = position.y, gust = gustAt(aRoot.xz);
       vec3 face = normalize(cameraPosition - aRoot), side = normalize(cross(vec3(0.,1.,0.), face));
       vec3 p = aRoot + side*position.x*aPar.y*(aPar.z > .5 ? 1. : -1.) + vec3(0., t*aPar.x, 0.);
       vStill = p;
       p.xz += vec2(1.,.45)*((gust-.34)*.8 + .03*sin(uTime*2.2 + aPar.z*20.))*t*t*aPar.x + blown(aRoot.xz)*t*t*aPar.x;
       vec3 g = meadow(aRoot.xz);
       vC = mix(g*.80, g*1.16 + vec3(.045,.04,.0), t) * (.88 + .24*aPar.z) * (.95 + .1*aPar.w);
       vC *= 1. + .14*smoothstep(.46,.66,gust)*t;
       vW = p; vT = t;
       gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
     }`,
    `in vec3 vW; in vec3 vStill; in vec3 vC; in float vT; out vec4 o;
     ${NOISE_GLSL}${LIGHT_GLSL}
     void main(){
       float sh = shadowAt(vStill);
       float open = smoothstep(.10,.86,skyAt(vStill));
       vec3 c = vC * mix(mix(vec3(.28,.33,.40), vec3(.48,.62,.72), open), vec3(1.17,1.10,.88)*mix(.85,1.,open), sh);
       c += vec3(.12,.11,.02)*pow(vT,3.)*sh;
       o = vec4(haze(c, vW), 0.);
     }`, {}, { side: THREE.DoubleSide });
  return patches(base, [['aRoot', root, 3], ['aPar', par, 4]], root.length / 3, (i) => root.slice(i * 3, i * 3 + 3), mat, 24);
}

/* one flower: a stem with leaves, and a head of shaped petals. Across, everything is in head radii; up the stem,
   y runs 0 to 1 and is stretched to the plant's height. aPart: 0 stem and leaf, 1 petal, 2 heart. aHead: 1 above the stem. */
function bloom(kind) {
  const pos = [], part = [], head = [], shade = [], idx = [], more = [];
  const put = (x, y, z, k, h, t) => { pos.push(x, y, z); part.push(k); head.push(h); shade.push(t); return pos.length / 3 - 1; };
  /* a pointed blade: base, two creased rings, tip */
  const blade = (a, from, to, wide, y0, y1, cup, k, h) => {
    const c = Math.cos(a), d = Math.sin(a), len = to - from;
    const at = (u, across, dip) => {
      const r = from + len * u;
      return put(c * r - d * across, y0 + (y1 - y0) * u + cup * u * u - dip, d * r + c * across, k, h, u);
    };
    const drop = h ? 0.07 : 0.004;
    const root = at(0, 0, 0), shape = h ? small ? [[0.42, 0.78], [0.84, 0.90]] : [[0.34, 0.66], [0.66, 1], [0.91, 0.72]] : [[0.42, 0.78], [0.76, 1]], ring = shape.map(([u, w]) => [at(u, -wide * w, 0), at(u, 0, drop), at(u, wide * w, 0)]), end = at(h ? 0.985 : 1, 0, 0);
    const m = ring[0], n = ring[ring.length - 1];
    if (h) for (const r of ring) { part[r[0]] -= 0.4; part[r[2]] += 0.4; }   /* how far across the petal, for its veins */
    idx.push(root, m[0], m[1], root, m[1], m[2]);
    for (let i = 0; i < ring.length - 1; i++) for (let e = 0; e < 2; e++) idx.push(ring[i][e], ring[i + 1][e], ring[i + 1][e + 1], ring[i][e], ring[i + 1][e + 1], ring[i][e + 1]);
    idx.push(n[0], end, n[1], n[1], end, n[2]);
    /* the same outline without its crease */
    const w = h ? ring.slice(-2) : ring;
    more.push(root, w[0][0], w[0][2], w[0][0], w[1][0], w[1][2], w[0][0], w[1][2], w[0][2], w[1][0], end, w[1][2]);
  };
  const heart = (r, y, lift) => {
    const top = put(0, y + lift, 0, 2, 1, 1), rim = [];
    for (let i = 0; i < 7; i++) rim.push(put(Math.cos(i * 0.898) * r, y, Math.sin(i * 0.898) * r, 2, 1, 0.3));
    for (let i = 0; i < 7; i++) { idx.push(top, rim[(i + 1) % 7], rim[i]); more.push(top, rim[(i + 1) % 7], rim[i]); }
  };
  for (let i = 0; i < 3; i++) {   /* the stem, three thin sides */
    const a = i * 2.094, b = a + 2.094, w = 0.09;
    const v = [[a, 0], [b, 0], [b, 1], [a, 1]].map(([g, y]) => put(Math.cos(g) * w, y, Math.sin(g) * w, 0, 0, y));
    idx.push(v[0], v[1], v[2], v[0], v[2], v[3]);
    more.push(v[0], v[1], v[2], v[0], v[2], v[3]);
  }
  for (let i = 0; i < 3; i++) blade(i * 2.3 + kind, 0.05, kind === 4 ? 1.5 : 1.25, 0.2, 0.05 + i * 0.14, 0.3 + i * 0.15, -0.05, 0, 0);
  const ring = (n, from, to, wide, y0, y1, cup, turn = 0) => { for (let i = 0; i < n; i++) blade((i / n) * Math.PI * 2 + turn, from, to, wide, y0, y1, cup, 1, 1); };
  if (kind === 0) { ring(13, 0.22, 1.05, 0.15, 0.02, 0.1, 0.04); heart(0.34, 0.06, 0.2); }                                   /* daisy */
  if (kind === 1) { ring(8, 0.12, 1.08, 0.38, 0.0, 0.1, 0.16); heart(0.2, 0.06, 0.14); }                                     /* cosmos */
  if (kind === 2) { ring(5, 0.06, 0.86, 0.5, 0.0, 0.34, 0.3); ring(5, 0.04, 0.6, 0.34, 0.04, 0.42, 0.28, 0.63); heart(0.16, 0.18, 0.18); }   /* poppy */
  if (kind === 3) { ring(5, 0.1, 0.82, 0.4, 0.0, 0.16, 0.18); heart(0.22, 0.08, 0.14); }                                     /* buttercup */
  if (kind === 4) {   /* lupine: a spire of little florets */
    for (let i = 0; i < 26; i++) {
      const u = i / 25, a = i * 2.4, reach = 0.75 * (1 - u * 0.8);
      blade(a, 0.08, 0.08 + reach, 0.24 * (1 - u * 0.55), -1.5 + u * 2.7, -1.35 + u * 2.7, 0.12, 1, 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.userData = { fine: idx.length, plain: more.length, from: 10 };
  g.setIndex([...idx, ...more]);
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  g.setAttribute('aHead', new THREE.Float32BufferAttribute(head, 1));
  g.setAttribute('aShade', new THREE.Float32BufferAttribute(shade, 1));
  return g;
}

/* daisy, cosmos, poppy, buttercup, lupine: petal colours, heart colour, head radius, stem height */
const FLORA = [
  { petals: [[1, 0.98, 0.93], [1, 0.93, 0.95]], heart: [1, 0.74, 0.12], size: 0.085, tall: 0.3 },
  { petals: [[0.98, 0.52, 0.70], [0.90, 0.34, 0.60], [1, 0.82, 0.86]], heart: [1, 0.78, 0.18], size: 0.105, tall: 0.44 },
  { petals: [[0.97, 0.33, 0.20], [1, 0.52, 0.18]], heart: [0.24, 0.12, 0.18], size: 0.095, tall: 0.36 },
  { petals: [[1, 0.84, 0.16], [1, 0.92, 0.38]], heart: [0.93, 0.56, 0.08], size: 0.07, tall: 0.24 },
  { petals: [[0.58, 0.46, 0.92], [0.42, 0.56, 0.96], [0.84, 0.54, 0.90]], heart: [1, 1, 1], size: 0.1, tall: 0.6 },
];

/* the ground between each place and where you stand to read it: a bloom there would be as big as your head */
const underfoot = (x, z) => STATIONS.some((s) => {
  const a = (s.turn * Math.PI) / 180, dx = x - s.x, dz = z - s.z, u = dx * Math.cos(a) - dz * Math.sin(a), v = dx * Math.sin(a) + dz * Math.cos(a);
  return v > s.size[1] / 2 + 0.9 && v < 11 && Math.abs(u) < (s.id === 'about' ? 1.4 : 3.6);
});

export async function flowers(density = 1, potted = []) {
  const R = rng(61), beds = FLORA.map(() => []);
  /* a drift of one kind, thick at the middle */
  const patch = (cx, cz, kind, n, spread, low = 1) => {
    const f = FLORA[kind], c = f.petals[Math.floor(R() * f.petals.length)];
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, r = R() ** 0.8 * spread, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (shore(x, z) < 0.75 || !clear(x, z) || underfoot(x, z)) continue;
      beds[kind].push([x, height(x, z) - 0.02, z, f.size * (0.75 + R() * 0.5), f.tall * (0.7 + R() * 0.6) * low, R() * 6.283, ...c]);
    }
  };
  const any = () => { const v = R(); return v < 0.3 ? 0 : v < 0.52 ? 1 : v < 0.68 ? 2 : v < 0.86 ? 3 : 4; };
  /* the meadow in front of the bridge */
  for (let i = 0; i < 190 * density; i++) patch((R() - 0.5) * 34, -10 + R() * 28, any(), 7 + Math.floor(R() * 12), 0.85);
  /* both verges of the walk */
  for (let i = 0; i < 330 * density; i++) {
    const z = 2 - R() * 62, side = R() < 0.5 ? -1 : 1;
    patch(pathX(z) + side * (1.1 + R() * R() * 6), z, any(), 6 + Math.floor(R() * 10), 0.7);
  }
  /* planted beds either side of every place, spires at the back */
  for (const s of STATIONS) {
    const a = (s.turn * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
    for (const side of [-1, 1]) {
      const bed = (across, out, kind, n, low) => {
        const lx = side * (s.size[0] / 2 + across);
        patch(s.x + cos * lx + sin * out, s.z - sin * lx + cos * out, kind, Math.ceil(n * density), 0.55, low);
      };
      bed(0.5, -0.4, 4, 16, 1.15);
      bed(0.45, 0.7, 1, 16, 0.85);
      bed(0.15, 1.6, side < 0 ? 0 : 2, 18, 0.75);
      bed(-0.5, 2.1, 3, 14, 0.7);
    }
  }
  for (const { p, tall, kind, spin } of potted) {
    const f = FLORA[kind], c = f.petals[Math.floor(R() * f.petals.length)];
    beds[kind].push([p.x, p.y, p.z, f.size * (0.62 + R() * 0.3), tall, spin * 6.283, ...c]);
  }
  const group = new THREE.Group();
  const mat = material(
    `in vec4 aAt; in vec2 aGrow; in vec3 aCol; in vec3 aEye; in float aPart, aHead, aShade;
     out vec3 vW; out vec3 vStill; out vec3 vN; out vec3 vC; out float vPart, vShade;
     ${NOISE_GLSL}${WIND}
     void main(){
       float size = aAt.w, tall = aGrow.x, yaw = aGrow.y;
       mat2 turn = mat2(cos(yaw), sin(yaw), -sin(yaw), cos(yaw));
       vec3 p = position*size, n = normal;
       p.xz = turn*p.xz; n.xz = turn*n.xz;
       if(aHead > .5){
         /* the head is tipped towards whoever comes up the path */
         const float c = .88, s = .475;
         p.yz = vec2(p.y*c - p.z*s, p.y*s + p.z*c);
         n.yz = vec2(n.y*c - n.z*s, n.y*s + n.z*c);
         p.y += tall;
       } else p.y = position.y*tall;
       float up = clamp(p.y/tall, 0., 1.);
       vec2 sway = vec2(1.,.45)*((gustAt(aAt.xz)-.34)*.34 + .018*sin(uTime*2.6 + yaw*5.))*up*up + parted(aAt.xz)*.3*up*up;
       vStill = aAt.xyz + p; vW = vStill + vec3(sway.x, 0., sway.y);
       vN = n; vPart = aPart; vShade = aShade;
       vC = aPart < .5 ? vec3(.24,.42,.17) : aPart < 1.5 ? aCol : aEye;
       gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.);
     }`,
    `in vec3 vW; in vec3 vStill; in vec3 vN; in vec3 vC; in float vPart, vShade; out vec4 o;
     ${NOISE_GLSL}${LIGHT_GLSL}
     void main(){
       vec3 N = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
       float sh = shadowAt(vStill + vec3(0.,.05,0.));
       float lit = smoothstep(-.35,.65, dot(N,uSun)) * mix(.12,1.,sh);
       /* petals deepen towards the heart and pale at the tips */
       vec3 c = vC;
       if(vPart > .5 && vPart < 1.5) c = mix(vC*vC*.9 + .05, mix(vC, vec3(1.), .16), smoothstep(.0,.85,vShade));
       if(vPart > .5 && vPart < 1.5){ float side = (vPart-1.)*2.5; c *= 1. - .13*smoothstep(.25,.95,abs(sin(side*7.)))*smoothstep(1.,.35,vShade) - .10*smoothstep(.55,1.,abs(side)); }
       else if(vPart < .5) c *= .75 + .5*vShade;
       c *= mix(mix(vec3(.46,.45,.58), vec3(.66,.68,.88), smoothstep(.1,.86,skyAt(vStill))), vec3(1.10,1.04,.90), lit);
       o = vec4(haze(c, vW), 0.);
     }`, {}, { side: THREE.DoubleSide });
  for (const [kind, list] of beds.entries()) {
    const n = list.length, at = new Float32Array(n * 4), grow = new Float32Array(n * 2), col = new Float32Array(n * 3), eye = new Float32Array(n * 3);
    list.forEach((v, i) => {
      at.set(v.slice(0, 4), i * 4);
      grow.set(v.slice(4, 6), i * 2);
      col.set(v.slice(6, 9), i * 3);
      eye.set(FLORA[kind].heart, i * 3);
    });
    const base = bloom(kind);
    group.add(await patches(base, [['aAt', at, 4], ['aGrow', grow, 2], ['aCol', col, 3], ['aEye', eye, 3]], n, (i) => list[i], mat, 24));
  }
  return group;
}

export async function petals(clumps, grid) {
  const base = new THREE.PlaneGeometry(1, 0.72);
  const R = rng(77), from = [], par = [], land = [];
  const pink = clumps.filter((c) => c.kind !== 'green' && c.kind !== 'gold' && c.lod > 0.5);
  for (let i = 0, tries = 0; i < 130; i++) {
    await breath();
    const c = pink[Math.floor(R() * pink.length)];
    from.push(c.p.x + (R() - 0.5) * c.r * 2, c.p.y - R() * c.r * 0.5, c.p.z + (R() - 0.5) * c.r * 2);
    par.push(R(), 0.28 + R() * 0.3, 0.05 + R() * 0.035, R() * 6.28);
    /* follow it down once: how long it falls, where it comes to lie, and how far the stream can take it from there */
    const [x, y, z] = from.slice(-3), [, sink, , w] = par.slice(-4), at = (t) => [x + t * 0.34 + Math.sin(t * 1.3 + w) * 0.35, y - t * sink, z + t * 0.16 + Math.cos(t * 1.1 + w) * 0.3];
    let t = 0, p = at(0), on = 0;   /* on: 0 something in the way, 1 ground, 2 water */
    for (; t < 60; t += 0.05) {
      p = at(t);
      const g = height(p[0], p[2]);
      if (p[1] < Math.max(0, g) + 0.02) { on = g > 0 ? 1 : 2; break; }
      if (t > 0.6 && grid.hard(...p)) break;
    }
    if (!on && tries++ < 1500) { from.length -= 3; par.length -= 4; i--; continue; }   /* let another one fall instead */
    let run = 0;
    if (on === 2) while (run < 9 && height(p[0], p[2] + run + 0.15) < -0.04 && !grid.hard(p[0], 0.05, p[2] + run + 0.15)) run += 0.1;
    land.push(t, on ? Math.max(0.025, height(p[0], p[2]) + 0.02) : p[1], on ? 16 : 0.25, run);
  }
  const geo = instanced(base, [['aFrom', new Float32Array(from), 3], ['aPar', new Float32Array(par), 4], ['aLand', new Float32Array(land), 4]], 130);
  const mesh = new THREE.Mesh(geo, material(
    `uniform float uTime; in vec3 aFrom; in vec4 aPar, aLand; out float vShade;
     void main(){
       float fall = aLand.x, life = fall + aLand.z;
       float t = mod(uTime + aPar.x*life, life);
       float air = min(t, fall);
       vec3 c = aFrom + vec3(air*.34 + sin(t*1.3+aPar.w)*.35, -air*aPar.y, air*.16 + cos(t*1.1+aPar.w)*.3);
       float rest = max(t - fall, 0.);
       c.y = max(c.y, aLand.y);
       c.z += min(rest*.55, aLand.w);
       float spin = aPar.w + air*2.6 + min(rest*.55, aLand.w)*.36, gone = smoothstep(life, life-.25, t), tip = (t < fall) ? sin(t*3.+aPar.w)*1.3 : 1.5708;
       vec3 p = vec3(position.xy*aPar.z*gone*smoothstep(6.,9.,distance(c, cameraPosition)), 0.);   /* none blow across the words you are reading */
       p = vec3(p.x, p.y*cos(tip), p.y*sin(tip));
       p.xz = mat2(cos(spin), sin(spin), -sin(spin), cos(spin))*p.xz;
       vShade = .85 + .15*cos(tip+spin);
       gl_Position = projectionMatrix*viewMatrix*vec4(c+p,1.);
     }`,
    `in float vShade; out vec4 o; void main(){ o = vec4(vec3(1.,.79,.83)*vShade*1.04, 0.); }`, {}, { side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  return mesh;
}
