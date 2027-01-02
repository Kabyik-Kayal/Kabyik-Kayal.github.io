/* The fox who walks the valley with you. Its skin (blender/fox.py) is bent by the bones below and covered in some seventy
   thousand locks of fur, each combed the way it grows, and each on a spring of its own: they trail when it turns, settle
   when it stops, stream in the wind and part under your hand. Brush, ears and scarf ends hang from real chains.
   It follows you from place to place and comes in a moment after you have: at a trot, at a gallop or in leaps. There it sits
   down, watches the pointer, blinks, shakes itself, finds things to do (ACTS), and has several answers to a pat. */
import * as THREE from 'three';
import { U, material, height, footing, rng, smooth, STATIONS, NOISE_GLSL, LIGHT_GLSL, breath } from './shared.js';
import { hand } from './touch.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (k) => k * k * (3 - 2 * k);
const mix = (a, b, k) => a + (b - a) * k;

/* name: [parent, joint, the stretch of body it carries (from, to), how thick that is]. Matches blender/fox.py. */
const both = (name, parent, [x, y, z], a, b, r) => [1, -1].map((s) => [`${name}${s > 0 ? 'L' : 'R'}`, [parent && parent + (parent === 'chest' || parent === 'hips' || parent === 'head' ? '' : s > 0 ? 'L' : 'R'), [s * x, y, z], [s * a[0], a[1], a[2]], [s * b[0], b[1], b[2]], r]]);
const BRUSH = [[0.555, -0.42], [0.575, -0.55], [0.615, -0.70], [0.685, -0.85], [0.785, -1.00], [0.905, -1.13], [1.03, -1.22]];   /* height and depth of the tail's joints */
const BONES = Object.fromEntries([
  ['hips', [null, [0, 0.5, -0.26], [0, 0.51, -0.33], [0, 0.52, -0.1], 0.17]],
  ['chest', ['hips', [0, 0.5, -0.06], [0, 0.5, 0.0], [0, 0.53, 0.24], 0.17]],
  ['neck', ['chest', [0, 0.59, 0.27], [0, 0.64, 0.31], [0, 0.75, 0.38], 0.13]],
  ['head', ['neck', [0, 0.8, 0.39], [0, 0.95, 0.40], [0, 0.87, 0.74], 0.2]],
  ...both('ear', 'head', [0.145, 1.09, 0.375], [0.165, 1.17, 0.37], [0.225, 1.42, 0.34], 0.065),
  ...BRUSH.slice(0, 6).map(([y, z], i) => [`tail${i}`, [i ? `tail${i - 1}` : 'hips', [0, y, z], [0, mix(y, BRUSH[i + 1][0], 0.2), mix(z, BRUSH[i + 1][1], 0.2)], [0, mix(y, BRUSH[i + 1][0], 0.8), mix(z, BRUSH[i + 1][1], 0.8)], [0.07, 0.09, 0.11, 0.12, 0.11, 0.09][i]]]),
  ...both('arm', 'chest', [0.105, 0.45, 0.2], [0.108, 0.41, 0.19], [0.113, 0.25, 0.21], 0.08),
  ...both('wrist', 'arm', [0.113, 0.215, 0.215], [0.113, 0.19, 0.218], [0.113, 0.045, 0.28], 0.055),
  ...both('thigh', 'hips', [0.11, 0.46, -0.25], [0.12, 0.42, -0.24], [0.132, 0.30, -0.22], 0.125),
  ...both('shank', 'thigh', [0.135, 0.28, -0.235], [0.135, 0.25, -0.25], [0.135, 0.19, -0.3], 0.06),
  ...both('foot', 'shank', [0.135, 0.175, -0.305], [0.135, 0.14, -0.3], [0.135, 0.045, -0.2], 0.05),
]);
const NAMES = Object.keys(BONES), COUNT = NAMES.length;

/* the sculpted fox made younger: a short muzzle, round cheeks, broad low ears. Coat and comb go by where a point was before. */
function young(pos) {
  const out = new Float32Array(pos);
  for (let i = 0; i < pos.length; i += 3) {
    let x = pos[i], y = pos[i + 1], z = pos[i + 2];
    const s = Math.sign(x), head = Math.max(smooth(0.76, 0.84, y) * smooth(0.2, 0.3, z), smooth(0.95, 1.0, y) * smooth(0.0, 0.1, z));
    if (head > 0) {
      const ear = smooth(1.08, 1.16, y) * smooth(0.05, 0.08, Math.abs(x)), cheek = Math.exp(-((Math.abs(x) - 0.19) ** 2 + (y - 0.87) ** 2 + (z - 0.45) ** 2) / 0.018);
      if (z > 0.56) z = mix(z, 0.56 + (z - 0.56) * 0.74, head);
      x *= 1 + 0.14 * cheek * head;
      y -= 0.012 * cheek * head;
      const mid = s * (0.142 + 0.09 * (y - 1.045) / 0.41);
      x = mix(x, mid * 1.06 + (x - mid) * 1.16, ear);
      y = mix(y, 1.08 + (y - 1.08) * 0.84, smooth(1.08, 1.16, y));
    }
    out[i] = x; out[i + 1] = y; out[i + 2] = z;
  }
  return out;
}
const HEAD = 1.13;   /* and a big head on it */

/* which four bones carry each point, and how much */
async function weigh(pos) {
  const n = pos.length / 3, bone = new Uint8Array(n * 4), weight = new Float32Array(n * 4), best = new Float32Array(4), who = new Uint8Array(4);
  const lines = NAMES.map((k) => { const [, , a, b, r] = BONES[k], d = b.map((v, i) => v - a[i]); return [...a, ...d, d[0] * d[0] + d[1] * d[1] + d[2] * d[2], r * r]; });
  for (let i = 0; i < n; i++) {
    if (i % 2048 === 0) await breath();
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    best.fill(0);
    for (let j = 0; j < COUNT; j++) {
      const l = lines[j], px = x - l[0], py = y - l[1], pz = z - l[2], k = clamp((px * l[3] + py * l[4] + pz * l[5]) / l[6], 0, 1);
      const d = ((px - l[3] * k) ** 2 + (py - l[4] * k) ** 2 + (pz - l[5] * k) ** 2) / l[7], w = 1 / Math.max(0.12, d) ** 3;
      for (let q = 0; q < 4; q++) if (w > best[q]) { for (let e = 3; e > q; e--) { best[e] = best[e - 1]; who[e] = who[e - 1]; } best[q] = w; who[q] = j; break; }
    }
    const sum = best[0] + best[1] + best[2] + best[3];
    for (let q = 0; q < 4; q++) { bone[i * 4 + q] = who[q]; weight[i * 4 + q] = best[q] / sum; }
  }
  return [bone, weight];
}

/* a soft dark patch under something that moves (the sun's own shadows are only cast once) */
export function patch(r) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), material(
    `out vec2 vUv; void main(){ vUv = uv*2.-1.; gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); gl_Position.z -= .0012*gl_Position.w; }`,
    `uniform float uDark; in vec2 vUv; out vec4 o; void main(){ float d = smoothstep(1.,.1,length(vUv))*uDark; o = vec4(mix(vec3(1.), vec3(.42,.44,.62), d), 1.); }`,
    { uDark: { value: 0.85 } },
    { depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
  m.scale.setScalar(r);
  m.renderOrder = 1;
  return m;
}

/* ================= the coat ================= */

/* how the fur grows at a point of the standing fox: which way it is combed, how long, how wide a lock, how far it stands off */
const COLLAR = [0, 0.685, 0.345], ALONG = [0, 0.89, 0.45];   /* the middle of the scarf, and the way the neck runs */
function groom(x, y, z, nx, ny, nz) {
  const s = Math.sign(x) || 1, ax = Math.abs(x), nose = [x, y - 0.875, z - 0.825], far = Math.hypot(...nose);
  let dir = [0, -0.14, -1], long = mix(0.062, 0.076, smooth(0.5, 0.66, y)), lift = 0.46, wide = 0;
  /* flanks and belly sweep back and down; the haunch turns down the leg */
  const under = smooth(0.1, -0.7, ny) * smooth(0.25, 0.1, z);
  long = mix(long, 0.066, under);
  dir[1] -= 0.55 * smooth(0.06, 0.15, ax) * smooth(0.62, 0.44, y);
  /* the bib: deep, falling straight down the breast */
  const breast = smooth(0.06, 0.2, z) * smooth(0.34, 0.44, y) * smooth(0.84, 0.74, y), front = breast * smooth(-0.15, 0.45, nz);
  dir = dir.map((v, i) => mix(v, [nx * 0.3, -1, -0.1 + nz * 0.25][i], Math.max(front, breast * 0.55)));
  long = mix(long, 0.132, front);
  lift = mix(lift, 0.62, front);
  long = mix(long, 0.092, smooth(0.52, 0.62, y) * smooth(-0.05, 0.12, z) * smooth(0.3, -0.3, nz));
  /* legs: short, straight down */
  const leg = smooth(0.40, 0.28, y) * smooth(-0.44, -0.36, z);
  dir = dir.map((v, i) => mix(v, [0, -1, -0.12][i], Math.max(leg, smooth(0.5, 0.36, y) * smooth(0.05, 0.1, ax))));
  long = mix(long, mix(0.018, 0.044, smooth(0.12, 0.32, y)), leg);
  lift = mix(lift, 0.34, leg);
  if (y < 0.07) { long = 0.013; dir = [0, -0.2, 1]; }
  /* head: everything runs back from the nose, and stands out into a ruff at the cheeks */
  const head = smooth(0.27, 0.36, z) * smooth(0.74, 0.80, y);
  if (head > 0) {
    const back = nose.map((v) => v / far), cheek = smooth(0.13, 0.215, ax) * smooth(1.0, 0.9, y) * smooth(0.60, 0.46, z), throat = smooth(0.86, 0.79, y) * smooth(0.60, 0.48, z);
    const d = [back[0] + s * 0.30 * cheek, back[1] - 0.30 * cheek - 0.25 * throat, back[2] - 0.55 * cheek];
    let l = mix(0.0125, 0.056, smooth(0.06, 0.36, far));
    l = mix(l, 0.098, cheek);
    l = mix(l, 0.036, throat * (1 - cheek));
    l *= 1 - 0.5 * smooth(0.50, 0.60, z) * smooth(0.90, 0.85, y);
    l *= mix(0.55, 1, smooth(0.075, 0.13, Math.hypot(ax - 0.11, y - 0.945, z - 0.6)));   /* close round the eyes */
    dir = dir.map((v, i) => mix(v, d[i], head));
    long = mix(long, l, head);
    lift = mix(lift, mix(0.44, 0.85, cheek), head);
  }
  /* ears: short velvet behind, long pale wisps growing up from inside */
  const ear = smooth(1.09, 1.15, y) * smooth(0.06, 0.09, ax);
  if (ear > 0) {
    const inside = smooth(0.1, 0.45, nz), edge = smooth(0.2, 0.05, Math.abs(nz));
    dir = dir.map((v, i) => mix(v, [s * 0.2 - s * 0.55 * inside * (ax > 0.19 ? 1 : -0.7), 1, -0.1 + 0.3 * inside][i], ear));
    long = mix(long, mix(0.020, 0.056 * smooth(1.38, 1.14, y) + 0.010, inside) + 0.014 * edge, ear);
    lift = mix(lift, mix(0.16, 0.45, inside), ear);
  }
  /* the brush: fullest past its middle */
  const tail = smooth(-0.43, -0.52, z) * smooth(0.5, 0.53, y);
  if (tail > 0) {
    let i = 0;
    while (i < 5 && z < BRUSH[i + 1][1]) i++;
    const a = BRUSH[i], b = BRUSH[i + 1], t = [0, b[0] - a[0], b[1] - a[1]], l = Math.hypot(...t);
    dir = dir.map((v, q) => mix(v, t[q] / l, tail));
    long = mix(long, mix(0.085, 0.165, smooth(-0.5, -0.85, z)), tail);
    lift = mix(lift, mix(0.66, 0.36, smooth(-1.02, -1.18, z)), tail);
  }
  /* pressed flat under the scarf */
  const up = (y - COLLAR[1]) * ALONG[1] + (z - COLLAR[2]) * ALONG[2], r = Math.hypot(x, y - COLLAR[1] - ALONG[1] * up, z - COLLAR[2] - ALONG[2] * up);
  long *= mix(1, 0.10, smooth(0.125, 0.085, Math.abs(up)) * smooth(0.25, 0.20, r));
  wide = clamp(long * 0.125, 0.0036, 0.0125);
  return { dir, long, wide, lift };
}

/* sows n locks over the skin, closer where they are shorter */
async function locks(pos, idx, normal, n) {
  const R = rng(77), T = idx.length / 3, sums = new Float32Array(T), v = new THREE.Vector3(), N = new THREE.Vector3();
  const at = (i, out, from) => out.set(from[i * 3], from[i * 3 + 1], from[i * 3 + 2]);
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), E = new THREE.Vector3(), F = new THREE.Vector3();
  let sum = 0;
  for (let t = 0; t < T; t++) {
    if (t % 1024 === 0) await breath();
    at(idx[t * 3], A, pos); at(idx[t * 3 + 1], B, pos); at(idx[t * 3 + 2], C, pos);
    const area = E.subVectors(B, A).cross(F.subVectors(C, A)).length();
    N.copy(E).normalize();
    const g = groom((A.x + B.x + C.x) / 3, (A.y + B.y + C.y) / 3, (A.z + B.z + C.z) / 3, N.x, N.y, N.z);
    sums[t] = sum += area * clamp(0.00060 / (g.long * g.wide), 0.95, 7);
  }
  const WHISK = 12, CLAWS = 16, all = n + WHISK + CLAWS;
  const root = new Float32Array(all * 3), norm = new Float32Array(all * 3), dir = new Float32Array(all * 3), look = new Float32Array(all * 4);
  const set = (i, p, nn, d, long, wide, lift, kind) => {
    root.set([p.x, p.y, p.z], i * 3);
    norm.set([nn.x, nn.y, nn.z], i * 3);
    d.multiplyScalar(long / (d.length() || 1));
    dir.set([d.x, d.y, d.z], i * 3);
    look.set([wide, lift, i < n ? (i + 0.5) / n : 0, kind], i * 4);
  };
  for (let i = 0; i < n; i++) {
    if (i % 1024 === 0) await breath();
    const want = R() * sum;
    let lo = 0, hi = T - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (sums[mid] < want) lo = mid + 1; else hi = mid; }
    let a = R(), b = R();
    if (a + b > 1) { a = 1 - a; b = 1 - b; }
    const c = 1 - a - b, [i0, i1, i2] = [idx[lo * 3], idx[lo * 3 + 1], idx[lo * 3 + 2]];
    v.set(0, 0, 0).addScaledVector(at(i0, A, pos), a).addScaledVector(at(i1, B, pos), b).addScaledVector(at(i2, C, pos), c);
    N.set(0, 0, 0).addScaledVector(at(i0, A, normal), a).addScaledVector(at(i1, B, normal), b).addScaledVector(at(i2, C, normal), c).normalize();
    const g = groom(v.x, v.y, v.z, N.x, N.y, N.z), d = E.set(...g.dir);
    d.addScaledVector(N, -d.dot(N)).normalize();
    d.addScaledVector(F.crossVectors(N, d), (R() - 0.5) * 0.7 + 0.42 * Math.sin(v.x * 31 + v.y * 23) * Math.sin(v.z * 27 - v.y * 17 + 1));   /* no two locks lie quite alike, and they gather in loose tufts */
    const bare = v.z > 0.78 && Math.abs(v.x) < 0.04 && v.y > 0.845 ? 0.1 : 1;
    set(i, v, N, d, g.long * (0.72 + R() * 0.56) * bare, g.wide * (0.8 + R() * 0.4), g.lift * (0.6 + R() * 0.8), 0);
  }
  for (let i = 0; i < WHISK; i++) {
    const s = i % 2 ? 1 : -1, k = i >> 1, row = k % 3, col = k >> 1;
    set(n + i, v.set(s * (0.052 - row * 0.004), 0.862 - row * 0.010, 0.742 - (k % 2) * 0.022 - row * 0.008), N.set(s, 0, 0.1), E.set(s, 0.16 - col * 0.20, -0.30 - 0.14 * (k % 2)), 0.19 + R() * 0.05, 0.0021, 0.1, 1);
  }
  for (let i = 0; i < CLAWS; i++) {
    const s = i % 2 ? 1 : -1, k = (i >> 1) % 4, hind = i >= 8, tx = [-0.036, -0.013, 0.013, 0.036][k] * (hind ? 0.94 : 1);
    set(n + WHISK + i, v.set(s * (hind ? 0.135 : 0.113) + tx, 0.026, (hind ? [-0.171, -0.150, -0.150, -0.171] : [0.306, 0.329, 0.329, 0.306])[k]), N.set(0, 0.6, 0.8), E.set(tx * 2, -0.55, 1), 0.026, 0.011, 0.15, 2);
  }
  /* Those that show from furthest off come first (furMaterial thins them out with distance), so that only as many need be
     drawn as can be seen from where you are. far: how far off each still shows, for a fox of size 1. */
  const until = Float32Array.from({ length: all }, (_, i) => (look[i * 4 + 3] > 0.5 ? 1e9 : (look[i * 4] / (0.00105 * 2.1)) * (1.28 / look[i * 4 + 2]) ** (1 / 1.45)));
  await breath();
  const order = Uint32Array.from({ length: all }, (_, i) => i).sort((p, q) => until[q] - until[p] || p - q);
  const sorted = (from, size) => { const to = new Float32Array(from.length); order.forEach((i, k) => { for (let c = 0; c < size; c++) to[k * size + c] = from[i * size + c]; }); return to; };
  await breath();
  const rest = sorted(root, 3);
  await breath();
  return { root: rest, seat: young(rest), norm: sorted(norm, 3), dir: sorted(dir, 3), look: sorted(look, 4), far: sorted(until, 1), n: all };
}

const POSED = /* glsl */ `
  uniform highp sampler2D uPose; uniform vec4 uBody[12]; uniform float uSize;
  mat4 bone(int i, int when){ int y = i*2 + when; return transpose(mat4(texelFetch(uPose,ivec2(0,y),0), texelFetch(uPose,ivec2(1,y),0), texelFetch(uPose,ivec2(2,y),0), vec4(0.,0.,0.,1.))); }
  mat4 bent(vec4 b, vec4 w, int when){ return bone(int(b.x+.5),when)*w.x + bone(int(b.y+.5),when)*w.y + bone(int(b.z+.5),when)*w.z + bone(int(b.w+.5),when)*w.w; }
  /* what its own body keeps from a spot: open sky (x) and sun (y) */
  vec2 selfShade(vec3 p, vec3 n){
    float sky = 1., sun = 1.;
    for(int i=0;i<12;i++){
      vec3 d = uBody[i].xyz - p; float r = uBody[i].w, l = length(d); if(l < r*1.22) continue;
      sky *= 1. - .85*max(dot(n,d)/l,0.)*r*r/(l*l);
      float b = dot(d,uSun); if(b > 0.) sun *= smoothstep(r*.72, r*1.12, sqrt(max(l*l-b*b,0.)));
    }
    return vec2(sky, sun);
  }`;

/* the colours of its coat, by where a hair grows on the standing fox */
const COAT = /* glsl */ `
  const vec3 RUST = vec3(.89,.43,.17), FUR = vec3(.96,.55,.25), GOLD = vec3(.99,.69,.40), CREAM = vec3(1.,.965,.905), INK = vec3(.33,.205,.175);
  float seg(vec3 p, vec3 a, vec3 b){ vec3 d = b-a; return length(p - a - d*clamp(dot(p-a,d)/dot(d,d),0.,1.)); }
  vec3 coat(vec3 p, vec3 n){
    float ax = abs(p.x), rag = vn(vec2(p.x*26.+p.z*9., p.y*26.-p.z*17.))-.5, soft = vn(vec2(p.x*7.+p.z*5., p.y*9.))-.5;
    vec3 q = vec3(ax, p.y, p.z);
    vec3 c = mix(FUR, GOLD, smoothstep(.56,.36,p.y)*.8);
    c = mix(c, RUST, smoothstep(.10,.9,n.y + soft*.5)*smoothstep(.50,.62,p.y)*.75);
    if(p.z < -.42 && p.y > .5){   /* brush: dusky along the top, a clean white tip */
      c = mix(c, RUST*.80, smoothstep(.1,.9,n.y+soft)*.6);
      c = mix(c, CREAM, smoothstep(-.985,-1.03, p.z - (p.y-.80)*.22 + rag*.10));
      return c;
    }
    if(p.y > .76 && p.z > .24 || p.y > .95){
      c = mix(FUR, RUST, smoothstep(.45,1.,n.y)*.45 + smoothstep(.02,.0,ax)*.15);
      c = mix(c, GOLD, smoothstep(.10,.20,ax)*smoothstep(1.02,.93,p.y)*.6);
      /* white of the cheeks, lips and throat */
      float line = mix(.905, .868, smoothstep(.50,.66,p.z)) - .030*smoothstep(.10,.02,ax)*smoothstep(.70,.6,p.z);
      c = mix(c, CREAM, smoothstep(.012,-.012, p.y - line - rag*.022)*smoothstep(.255,.30,p.z + ax*.35));
      c = mix(c, CREAM, smoothstep(.040,.008, length((q-vec3(.072,1.030,.60))*vec3(.8,1.4,.5)) + rag*.02)*.32);   /* a pale spot over each eye */
      c = mix(c, RUST*.72, smoothstep(.020,.004, seg(q, vec3(.080,.915,.635), vec3(.058,.888,.690)))*.45);   /* a faint line from eye to lip */
      c = mix(c, vec3(1.,.56,.42), smoothstep(.060,.0, length((q-vec3(.150,.885,.575))*vec3(1.,1.25,.7)))*.45);   /* warm cheeks */
      float ear = smoothstep(1.07,1.12,p.y)*smoothstep(.05,.08,ax);
      vec3 back = mix(FUR, INK, smoothstep(1.13,1.20,p.y+rag*.04)), in_ = mix(vec3(1.,.86,.76), CREAM, smoothstep(.35,.1,abs(ax-.18)*7.));
      c = mix(c, mix(back, in_, smoothstep(.12,.38,n.z)*smoothstep(1.43,1.37,p.y)), ear);
      return c;
    }
    /* bib and belly */
    float bib = smoothstep(.02,-.02, ax - mix(.075,.125,smoothstep(.40,.72,p.y)) - rag*.05)*smoothstep(-.05,.35,n.z)*smoothstep(.02,.12,p.z);
    float belly = smoothstep(-.35,-.75,n.y+rag*.3)*smoothstep(.34,.40,p.y)*smoothstep(.22,.1,p.z);
    c = mix(c, CREAM, max(bib, belly*.9));
    /* black stockings, climbing higher up the front */
    float sock = p.z > -.05 ? .285 + .07*n.z : .205 + .07*n.z;
    return mix(c, INK, smoothstep(.030,-.030, p.y - sock - rag*.07));
  }`;

/* fur lets light in: it wraps far round the body, its edge between light and shade glows, and its shade stays warm */
const LIT = /* glsl */ `
  vec3 fleece(vec3 alb, vec3 N, vec3 w, vec3 rest, vec2 self, out float sh){
    brushAt = rest - w; brush = .14;   /* brushwork that moves with the animal */
    sh = shadowAt(w + N*.05)*mix(.30, 1., self.y);
    float lit = smoothstep(-.42,.80, dot(N,uSun))*sh, open = smoothstep(.06,.74, skyAt(w + N*.35));
    vec3 shade = alb*mix(vec3(.74,.66,.62), vec3(.90,.86,.83) + vec3(.02,.03,.05)*N.y, open) + vec3(.010,.012,.006), sun = alb*vec3(1.03,1.0,.93) + vec3(.012,.012,.006);
    vec3 c = mix(shade, sun, lit) + alb*alb*vec3(.34,.13,.03)*4.*lit*(1.-lit)*.45;
    c = mix(paint(alb, N, w, sh), c, .86);
    return c*mix(vec3(.74,.64,.60), vec3(1.), self.x);
  }`;

const skinMaterial = (uniforms) => material(`in vec3 aRest; in vec4 aBone, aWeight; out vec3 vW, vN, vRest, vRestN; out vec2 vSelf; ${POSED.replace('uniform vec4 uBody', 'uniform vec3 uSun; uniform vec4 uBody')}
  void main(){ mat4 m = bent(aBone, aWeight, 0); vec4 w = m*vec4(position,1.); vRest = aRest; vRestN = normal; vW = w.xyz; vN = normalize(mat3(m)*normal); vSelf = selfShade(vW, vN); gl_Position = projectionMatrix*viewMatrix*w; }`,
  `uniform float uClipY; in vec3 vW, vN, vRest, vRestN; in vec2 vSelf; out vec4 o; ${NOISE_GLSL}${LIGHT_GLSL}${COAT}${LIT}
  void main(){
    if(vW.y < uClipY) discard;
    vec3 N = normalize(vN), p = vRest; float ax = abs(p.x), sh;
    vec3 alb = coat(p, normalize(vRestN));
    /* lips: a fine dark seam from under the nose back along the muzzle, turning up at its corner */
    float seam = p.y - (.824 + 9.*ax*ax + .034*smoothstep(.735,.650,p.z)), fine = max(fwidth(p.y)*1.2, .0022);
    alb = mix(alb, INK, smoothstep(fine*1.9, fine*.5, abs(seam))*smoothstep(.650,.672,p.z)*smoothstep(.064,.052,ax)*mix(.85, .25, smoothstep(5.,11.,length(cameraPosition-vW))));
    alb = mix(alb, INK, smoothstep(fine*1.6, fine*.4, ax)*smoothstep(.752,.768,p.z)*step(.825,p.y)*step(p.y,.862));
    float toes = p.y < .05 ? smoothstep(.0035,.001, min(min(abs(ax-.113), abs(ax-.113-.026)), abs(ax-.113+.026)))*step(.27,p.z) : 0.;
    alb *= 1. - .5*toes;
    float earIn = smoothstep(1.12,1.18,p.y)*smoothstep(.2,.5,vRestN.z); alb = mix(alb, vec3(1.,.80,.69), earIn*.7);
    float near = 1.-smoothstep(2.,7.,length(cameraPosition-vW));
    vec3 c = fleece(alb*mix(.95, mix(.93, 1., smoothstep(.62,.74,p.z)*step(.8,p.y)), near), N, vW, p, vSelf, sh);
    o = vec4(haze(c, vW), .35);
  }`, uniforms);

/* one lock: rooted in the skin, springing up, bowed over, and pulled about at its tip */
const furMaterial = (uniforms) => material(`in vec3 aRoot, aRest, aNorm, aDir; in vec4 aLook, aBone, aWeight;
  uniform vec3 uSun, uBlow; uniform float uTime, uFloor, uDot; uniform vec4 uStroke[6]; uniform vec3 uPush[6];
  out vec3 vW, vN, vT, vS, vRest, vCol; out vec2 vSelf, vAt; out float vTone;
  ${POSED}${NOISE_GLSL}${COAT}
  void main(){
    mat4 m = bent(aBone, aWeight, 0);
    vec3 root = (m*vec4(aRoot,1.)).xyz, N = normalize(mat3(m)*aNorm), D = normalize(mat3(m)*aDir);
    float long_ = length(aDir)*uSize, wide = aLook.x*uSize, kind = aLook.w, far = distance(cameraPosition, root), v = position.y;
    /* from further off: fewer, broader locks, so none is ever finer than the picture can hold */
    float want = max(wide, far*uDot*.00105*(kind > .5 ? .9 : 2.1)), fewer = want/wide, keep = 1.28*pow(fewer, -1.45);
    float show = kind > .5 ? (kind > 1.5 ? 1. : smoothstep(8.,5.,far)) : smoothstep(keep, keep*.78, aLook.z);
    long_ *= kind > .5 ? 1. : min(1.5, sqrt(fewer));
    float soft = kind > 1.5 ? 0. : kind > .5 ? .35 : smoothstep(.010,.085,length(aDir));
    /* what pulls at it: where it was a moment ago, the wind, a hand, its own weight */
    vec3 late = (bent(aBone, aWeight, 1)*vec4(aRoot,1.)).xyz - root, F = late/max(long_,.02)*.9; F /= 1. + length(F)*.55;
    float gust = fbm(root.xz*.13 - uTime*vec2(.45,.2)), flutter = sin(uTime*5.2 + aRoot.y*13. + aRoot.z*9. + aRoot.x*6.);
    F += vec3(1.,.05,.45)*(max(gust-.30,0.)*.85 + flutter*.10*(.3+gust)) + vec3(uBlow.x,.1*flutter,uBlow.y)*uBlow.z*(.8+.35*flutter);
    F.y -= .22;
    float pressed = 0.;
    for(int i=0;i<6;i++){ vec3 q = root - uStroke[i].xyz; float k = uStroke[i].w*exp(-dot(q,q)/(.0095*uSize)); F += uPush[i]*k*1.5; pressed += abs(k); }
    F *= soft;
    float lift = aLook.y*(1. - .65*min(pressed,1.));
    vec3 T = normalize(D + N*lift), tip = normalize(T + F);
    tip = normalize(tip + N*max(0., .07 + .10*soft - dot(tip,N)));
    root -= N*.005*uSize;
    vec3 mid = root + normalize(T + N*(.20+lift*.5))*long_*.46, end = root + tip*long_; end.y = max(end.y, uFloor + .004);
    vec3 P = mix(mix(root,mid,v), mix(mid,end,v), v), G = normalize(mix(mid-root, end-mid, v) + 1e-5), V = normalize(cameraPosition-P), S = normalize(cross(G,V)+1e-5);
    float w = want*.5*(kind > .5 ? 1.-v*.85 : mix(.72,1.,smoothstep(0.,.3,v))*pow(max(1.-v,0.),.62)*1.15);
    if(show < .01) P = vec3(0.,-99.,0.); else P += S*position.x*w*show;
    vW = P; vN = N; vT = G; vS = S; vRest = aRest; vAt = vec2(position.x, v); vSelf = selfShade(P, N);
    vTone = fract(aLook.z*7919.13);
    vCol = kind > 1.5 ? vec3(.13,.10,.12) : kind > .5 ? vec3(.24,.17,.18) : coat(aRest, aNorm);
    gl_Position = projectionMatrix*viewMatrix*vec4(P,1.); }`,
  `uniform float uClipY; in vec3 vW, vN, vT, vS, vRest, vCol; in vec2 vSelf, vAt; in float vTone; out vec4 o; ${NOISE_GLSL}${LIGHT_GLSL}${LIT}
  void main(){
    if(vW.y < uClipY) discard;
    vec3 V = normalize(cameraPosition-vW), T = normalize(vT), N = normalize(normalize(vN) + vS*vAt.x*.20 + V*.10); float sh, v = vAt.y, near = 1.-smoothstep(4.,11.,length(cameraPosition-vW));
    vec3 alb = vCol*(1. + (vTone-.5)*mix(.05,.11,near));
    float pale = smoothstep(.55,.85,vCol.b); vec3 deep = mix(vec3(.84,.72,.64), vec3(.93,.90,.87), pale);
    alb *= mix(mix(vec3(.92), deep, near), vec3(1.07,1.08,1.10), smoothstep(.0,.75,v));   /* deep between the locks */
    float hair = abs(fract(vAt.x*1.5+.5)-.5)*2.; alb *= 1. - .06*near*smoothstep(.55,1.,hair)*smoothstep(.1,.4,v);
    alb = mix(alb, mix(alb, vCol, .5), 1.-near);
    vec3 c = fleece(alb*mix(1., .945, pale), N, vW, vRest, vSelf, sh); float calm_ = mix(1., .45, pale);   /* white fur keeps its strands in full sun */
    /* light runs along hair: a broad sheen across it, and a glow through the tips when the sun is behind */
    vec3 H = normalize(V+uSun); float th = dot(T,H), sheen = pow(max(1.-th*th,0.), 22.)*smoothstep(-.1,.5,dot(normalize(vN),uSun));
    c += (alb*.6+vec3(.08,.06,.04))*sheen*.28*calm_*sh*smoothstep(.15,.6,v);
    float edge = pow(1.-abs(dot(normalize(vN),V)),2.5); c += vec3(1.,.80,.52)*calm_*edge*v*(.13 + .40*max(dot(-V,uSun),0.) + .10*max(dot(normalize(vN),uSun),0.))*sh;
    o = vec4(haze(c, vW), 0.);
  }`, uniforms, { side: THREE.DoubleSide });

/* wool: rows of knitted stitches, two pale stripes near the ends */
const WOOL = `
  vec3 wool(vec2 st, vec3 w, inout vec3 N, float near){
    vec3 c = vec3(.13,.53,.50);
    float row = st.x; c = mix(c, vec3(.98,.93,.82), smoothstep(.70,.705,row)*smoothstep(.755,.75,row) + smoothstep(.80,.805,row)*smoothstep(.825,.82,row));
    vec2 q = vec2(st.y*13., st.x*58.); float u = fract(q.x)-.5, k = fract(q.y + abs(u)*1.1), loop_ = smoothstep(0.,.25,k)*smoothstep(1.,.7,k)*smoothstep(.5,.34,abs(u))*smoothstep(.0,.10,abs(u));
    return c*mix(1., .66+.44*loop_, near);
  }`;
const scarfMaterial = (uniforms) => material(`in vec2 aKnit; in float aFold; out vec3 vW, vN; out vec2 vK, vSelf; out float vF; uniform vec3 uSun; ${POSED}
  void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); vK = aKnit; vF = aFold; vSelf = selfShade(vW, vN); gl_Position = projectionMatrix*viewMatrix*w; }`,
  `uniform float uClipY; in vec3 vW, vN; in vec2 vK, vSelf; in float vF; out vec4 o; ${NOISE_GLSL}${LIGHT_GLSL}${WOOL}
  void main(){
    if(vW.y < uClipY) discard;
    if(vK.x > .90 && abs(fract(vK.y*9.)-.5) > mix(.40,.24,smoothstep(.90,1.,vK.x))) discard;   /* the fringe */
    vec3 N = normalize(vN)*(gl_FrontFacing ? 1. : -1.); float near = 1.-smoothstep(.0016,.0042, max(fwidth(vK.y)*.13, length(cameraPosition-vW)*.0007));
    vec3 alb = wool(vK, vW, N, near)*mix(.62,1.05,vF);
    brushAt = vec3(vK*.6, 0.) - vW; brush = .3;
    float sh = shadowAt(vW + N*.05)*mix(.35,1.,vSelf.y); vec3 c = mix(paint(alb, N, vW, sh), alb, .22)*mix(vec3(.55,.52,.62), vec3(1.), vSelf.x);
    o = vec4(haze(c, vW), .5);
  }`, uniforms, { side: THREE.DoubleSide });

/* an eye: a clear dome, amber round a deep pupil, in an almond of dark skin; the lid closes over it */
const eyeMaterial = (uniforms) => material(`in vec2 aEye; out vec2 vE; out vec3 vW, vN; void main(){ vE = aEye; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`,
  `uniform float uClipY, uLid, uJoy, uSide; uniform vec2 uGaze; in vec2 vE; in vec3 vW, vN; out vec4 o; ${NOISE_GLSL}${LIGHT_GLSL}
  float almond(vec2 q, float big){ q.y -= .07*q.x; q /= big; float up = .88*pow(max(1.-pow(abs(q.x+.03)/.98, 2.2), 0.), .56), down = -.70*pow(max(1.-pow(abs(q.x)/.98, 2.3), 0.), .6); return min(up-q.y, q.y-down); }
  void main(){
    if(vW.y < uClipY) discard;
    vec2 q = vE; float f = max(fwidth(q.x), fwidth(q.y))*1.2, whole = almond(q, 1.);
    if(whole < 0.) discard;
    float open_ = almond(q, .90);
    vec3 N = normalize(vN); float sh = shadowAt(vW+N*.05);
    vec2 g = (q - uGaze*vec2(uSide,1.)*.16 - vec2(-.04,.0)); float r = length(g*vec2(1.,.94));
    vec3 c = mix(vec3(.80,.42,.14), vec3(.24,.10,.06), smoothstep(-.62,.50,g.y));
    c *= .96 + .05*sin(atan(g.y,g.x)*26.)*smoothstep(.44,.6,r)*(1.-smoothstep(.01,.05,f));
    c = mix(c, vec3(.16,.07,.05), smoothstep(.70,.84,r));
    c = mix(c, vec3(.045,.03,.05), smoothstep(.60+f,.60-f, length(g*vec2(1.08,.92))));
    c *= mix(.62, 1., smoothstep(.62,.18,q.y));   /* shade of the brow */
    c += vec3(.35,.20,.08)*smoothstep(.6,.2,length(g-vec2(0.,-.54)))*smoothstep(.40,.60,r);
    vec2 s = vec2(q.x*uSide, q.y);
    c = mix(c, vec3(1.), smoothstep(.235+f,.235-f, length(s-vec2(-.20,.32)))*(1.-smoothstep(.5,.9,uJoy))); c = mix(c, vec3(1.,.97,.92), .8*smoothstep(.10+f,.10-f, length(s-vec2(.22,-.26)))*(1.-uJoy));
    /* the lid comes down to meet the lower one */
    float arch = max(1.-pow(abs(q.x)/.9, 2.4), 0.), low = -.52*pow(arch, .7) + .13*q.x, lid = mix(low+.05, .66*pow(arch,.6) + .13*q.x + .05, uLid), rise = mix(-.9, .30*arch - .02 + .13*q.x, uJoy);
    c *= mix(.84,1.,sh);
    vec3 fur = vec3(.94,.525,.235)*(.95+.10*fbm(vE*vec2(11.,3.)))*mix(vec3(.90,.86,.83), vec3(1.03,1.,.93), smoothstep(-.42,.80,dot(N,uSun))*sh), dark = vec3(.16,.085,.07);
    c = mix(c, mix(dark, fur, smoothstep(.06,.12,q.y-lid)), smoothstep(-f,f,q.y-lid));
    c = mix(c, mix(dark, fur, smoothstep(.07,.14,rise-q.y)), smoothstep(-f,f,rise-q.y)*step(.01,uJoy));
    float over = smoothstep(-f,f, q.y - mix(1., rise+.10, smoothstep(.45,.95,uJoy)))*step(.01,uJoy); c = mix(c, fur, over);   /* and the upper lid closes on the smile */
    /* the rim is dark only where the eye is open */
    float seen = smoothstep(.10,.0,q.y-lid)*smoothstep(.10,.0,rise-q.y)*(1.-over);
    c = mix(mix(fur, dark, seen), c, smoothstep(-f,f,open_));
    o = vec4(haze(c, vW), .5*seen);
  }`, uniforms, { side: THREE.DoubleSide });
const noseMaterial = () => material(`out vec3 vL, vW, vN; void main(){ vL = position; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`,
  `uniform float uClipY; in vec3 vL, vW, vN; out vec4 o; ${NOISE_GLSL}${LIGHT_GLSL}
  void main(){
    if(vW.y < uClipY) discard;
    vec3 N = normalize(vN), V = normalize(cameraPosition-vW); float sh = shadowAt(vW+N*.05);
    vec3 alb = vec3(.17,.115,.135); vec2 h = vec2(abs(vL.x)-.0175, vL.y+.004);
    alb *= 1. - .75*smoothstep(.0105,.006, length(h*vec2(1.,1.35)))*step(0.,vL.z) - .5*smoothstep(.0028,.001,abs(vL.x))*step(vL.y,-.002);
    brush = .1; vec3 c = paint(alb, N, vW, sh); vec3 R = reflect(-V,N);
    c += vec3(.62,.74,.90)*smoothstep(.25,.95,R.y)*.34 + vec3(1.)*smoothstep(.5,.75,pow(max(dot(R,uSun),0.),14.))*.7*sh;
    o = vec4(haze(c, vW), .6);
  }`);

/* a line of joints that hang, swing and trail: each pulled toward where it should be, kept its own length from the last */
class Chain {
  constructor(n, pull, drag, weight) {
    Object.assign(this, { n, pull, drag, weight, p: [], was: [], want: [], long: [] });
    this.long.length = n;
    for (let i = 0; i <= n; i++) { this.p.push(new THREE.Vector3()); this.was.push(new THREE.Vector3()); this.want.push(new THREE.Vector3()); }
  }
  snap() { this.want.forEach((w, i) => { this.p[i].copy(w); this.was[i].copy(w); }); }
  step(h, wind, solid) {
    const keep = Math.exp(-this.drag * h), { p, was, want, long, n } = this;
    p[0].copy(want[0]);
    for (let i = 1; i <= n; i++) {
      const a = p[i], b = was[i], w = want[i], k = this.pull[i - 1] * h * h, x = a.x, y = a.y, z = a.z;
      a.x += (x - b.x) * keep + (w.x - x) * k + wind.x * this.weight * h * h;
      a.y += (y - b.y) * keep + (w.y - y) * k + (wind.y * this.weight - 9.8 * this.fall) * h * h;
      a.z += (z - b.z) * keep + (w.z - z) * k + wind.z * this.weight * h * h;
      b.set(x, y, z);
    }
    /* the joints settle it between them: neither too far from the next nor, in cloth, folded sharply */
    const hold = (a, b, far, stretch, firm) => {
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz) || 1;
      if (!stretch && l >= far) return;
      const m = (far / l - 1) * firm, top = a === p[0] ? 0 : 0.5;
      a.x -= dx * m * top; a.y -= dy * m * top; a.z -= dz * m * top;
      b.x += dx * m * (1 - top); b.y += dy * m * (1 - top); b.z += dz * m * (1 - top);
    };
    for (let pass = 0; pass < 4; pass++) {
      if (this.stiff) for (let i = 2; i <= n; i++) hold(p[i - 2], p[i], (long[i - 2] + long[i - 1]) * 0.9, false, 0.5);
      for (let i = 1; i <= n; i++) hold(p[i - 1], p[i], long[i - 1], true, 1);
      if (solid) for (let i = 1; i <= n; i++) solid(p[i], i, was[i]);
    }
  }
}
Chain.prototype.fall = 0;

/* Where it sits at each stop: [x, z, height above the footing (null: the ground), which way it faces (radians from the front), its size].
   In the place's own measure; the first is in the valley's. */
const SEATS = {
  hero: { wide: [-6.7, 8.1, null, 0.6], tall: [-2.38, 6.45, 0.36, 0.25, 0.8] },
  about: { wide: [-1.42, 0, 0.17, 0.35], tall: [-0.17, 1.9, null, 0.2, 0.7] },
  projects: { wide: [3.55, 1.75, 0.27, -0.5], tall: [-1.6, 2.2, null, 0.2] },
  games: { wide: [-2.4, 0.8, 0.06, 0.6], tall: [1.05, 1.55, 0.06, -0.45, 0.74] },
  blogs: { wide: [-0.27, 0.66, 0.49, 2.6], tall: [0.36, -0.7, 0.35, 3.5, 0.62] },
  skills: { wide: [-3.3, 1.0, 0.1, 0.8], tall: [0.74, 0.4, 0.1, -0.35, 0.48] },
  contact: { wide: [-1.66, 0.8, 0.1, 0.4], tall: [-0.66, 0.15, 0.1, 0.3, 0.52] },
};

/* The way in to each seat, from where nobody sees it set out, in the same measure as the seats (x, z). Where the last step is a
   long one, over water, it leaps. None: on upright screens the mill's fox would sit outside the picture. Clear of all that stands
   there, and out of sight at its beginning on any screen; to be looked at again when a place is moved. */
const WAYS = {
  hero: { wide: [[-7.6, 13.2], [-6.9, 11], [-6.75, 9.6], [-6.7, 8.8]], tall: [[-8, 7], [-6.1, 6.35], [-5.1, 5.98]] },
  about: { wide: [[-3.2, 3.2], [-2.28, 2.43], [-1.74, 1.81], [-1.3, 0.9]], tall: [[-2.3, 2.7], [-1.19, 2.05], [-0.7, 1.9]] },
  projects: { wide: [[1.6, -4], [3.2, -3], [4.1, -2.15]], tall: null },
  games: { wide: [[-4.7, 3.9], [-3.69, 2.46], [-2.9, 1.5]], tall: [[2.6, 1.95], [1.6, 1.7]] },
  blogs: { wide: [[-3.2, 3.9], [-2.06, 2.48], [-1, 1.4]], tall: [[2.7, 0.85], [1.72, 0.4], [1.27, 0.35]] },
  skills: { wide: [[-5.6, 3.9], [-4.44, 2.52], [-3.67, 1.6]], tall: [[1.6, 2.3], [1, 1]] },
  contact: { wide: [[-3, 4.3], [-2.35, 2.6], [-1.9, 1.5]], tall: [[-1.9, 2.6], [-0.99, 1.21], [-0.68, 0.6]] },
};
const LEAP = 1.3, WAIT = 0.35;   /* a last step longer than this is a leap; seconds the view must have been at rest before it comes */

/* Ways to hold itself, beside standing and sitting: height and depth of the hips, then how far each joint is bent. The paws
   come to lie on the ground by these figures, so they belong together. */
const POSES = {
  bow: { hips: [0.5, -0.24, 0.42], chest: 0.22, arm: -1.75, wrist: 0.31, thigh: -0.42, shank: 0, foot: 0, neck: -0.75, head: -0.1 },
  lie: { hips: [0.2, -0.2, 0], chest: 0.05, arm: -1.35, wrist: 0.25, thigh: -1.46, shank: 1.5, foot: -0.86, neck: 1.02, head: -0.7 },
  crouch: { hips: [0.43, -0.26, 0.18], chest: 0.05, arm: -1.33, wrist: 0.5, thigh: -0.75, shank: 0.95, foot: -0.38, neck: -0.1, head: -0.05 },
  sniff: { hips: [0.5, -0.26, 0.12], chest: 0.2, arm: -1.07, wrist: 0.3, thigh: -0.12, shank: 0, foot: 0, neck: 1.0, head: -0.35 },
};
/* What it does of its own accord, and when it is patted. long: seconds; up: it stands for it */
const ACTS = {
  wave: { long: 2.4 }, lick: { long: 4.2 }, scratch: { long: 2.6 }, nap: { long: 15 },
  stretch: { long: 3.4, up: true }, sniff: { long: 4, up: true }, chase: { long: 2.3, up: true }, pounce: { long: 2.1, up: true },
};
const IDLE = ['stretch', 'lick', 'sniff', 'scratch', 'chase', 'wave', 'pounce', 'nap'], GAITS = ['trot', 'gallop', 'bounce'];

export async function makeFox(data, { calm, small }) {
  const group = new THREE.Group(), rig = new THREE.Group(), coat = new THREE.Group();   /* coat: what is placed bone by bone, straight in the valley */
  group.add(rig);
  /* ---- bones ---- */
  const bone = {}, unbind = [], parts = [];
  for (const name of NAMES) {
    const [parent, at] = BONES[name], b = (bone[name] = new THREE.Object3D()), from = parent ? BONES[parent][1] : [0, 0, 0];
    b.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
    b.rotation.order = 'YXZ';
    (parent ? bone[parent] : rig).add(b);
    unbind.push(new THREE.Matrix4().makeTranslation(-at[0], -at[1], -at[2]));
  }
  const sheet = new Float32Array(COUNT * 2 * 12), pose = new THREE.DataTexture(sheet, 3, COUNT * 2, THREE.RGBAFormat, THREE.FloatType);   /* for each bone: where it is, and where its fur still is */
  const uniforms = {
    uPose: { value: pose }, uSize: { value: 1 }, uFloor: { value: -99 }, uBody: { value: Array.from({ length: 12 }, () => new THREE.Vector4(0, -99, 0, 0.1)) },
    uStroke: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -99, 0, 0)) }, uPush: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) },
  };

  /* ---- skin and fur ---- */
  const [corners, sides] = new Uint32Array(data, 0, 2), pos = Float32Array.from(new Int16Array(data, 8, corners * 3), (v) => v / 20000), idx = new Uint16Array(data.slice(8 + corners * 6));
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.BufferAttribute(young(pos), 3));
  skin.setAttribute('aRest', new THREE.BufferAttribute(pos, 3));
  skin.setIndex(new THREE.BufferAttribute(idx, 1));
  skin.computeVertexNormals();
  const carry = async (g, points, Kind) => { const [b, w] = await weigh(points); g.setAttribute('aBone', new Kind(b, 4)); g.setAttribute('aWeight', new Kind(w, 4)); };
  await carry(skin, pos, THREE.BufferAttribute);
  const sown = await locks(pos, idx, skin.attributes.normal.array, small ? 24000 : 70000), lock = new THREE.InstancedBufferGeometry(), blade = [], tri = [];
  const ROWS = 5;
  for (let i = 0; i <= ROWS; i++) blade.push(-1, i / ROWS, 0, 1, i / ROWS, 0);
  for (let i = 0; i < ROWS; i++) tri.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  lock.setAttribute('position', new THREE.Float32BufferAttribute(blade, 3));
  lock.setIndex(tri);
  for (const [k, from, n] of [['aRoot', 'seat', 3], ['aRest', 'root', 3], ['aNorm', 'norm', 3], ['aDir', 'dir', 3], ['aLook', 'look', 4]]) lock.setAttribute(k, new THREE.InstancedBufferAttribute(sown[from], n));
  await carry(lock, sown.root, THREE.InstancedBufferAttribute);
  lock.instanceCount = sown.n;
  const ball = new THREE.Sphere(), pelt = new THREE.Mesh(lock, furMaterial(uniforms));   /* ball: the room it takes up, with its brush flying */
  for (const m of [new THREE.Mesh(skin, skinMaterial(uniforms)), pelt]) { m.boundingSphere = ball; coat.add(m); }
  pelt.onBeforeRender = (_, __, camera) => {
    const off = (Math.max(0, camera.position.distanceTo(ball.center) - ball.radius) / uniforms.uSize.value) * U.uDot.value * 0.999;
    let lo = 0, hi = sown.n;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (sown.far[mid] > off) lo = mid + 1; else hi = mid; }
    lock.instanceCount = camera.position.y < 0 ? lo >> 1 : lo;   /* the water shows no single hair */
  };

  /* ---- what it wears and looks with, each in the measure of the standing fox, hung on its bone ---- */
  const wear = (mesh, on) => { const j = BONES[on][1]; mesh.geometry.translate(-j[0], -j[1], -j[2]); bone[on].add(mesh); return mesh; };
  const snout = new THREE.SphereGeometry(1, 20, 14);
  for (let i = 0, p = snout.attributes.position; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i, x * 0.037 * (1 + 0.22 * y) * (1 - 0.10 * Math.max(0, z)), y * 0.027 - 0.004 * x * x, z * 0.027);
  }
  snout.computeVertexNormals();
  const nose = new THREE.Mesh(snout, noseMaterial());
  nose.position.fromArray(young([0, 0.874, 0.800])).sub(new THREE.Vector3(...BONES.head[1]));
  nose.scale.setScalar(0.86);
  nose.rotation.x = -0.12;
  bone.head.add(nose);

  const bare = new THREE.Mesh(skin, new THREE.MeshBasicMaterial()), ray = new THREE.Raycaster(), lid = { value: 1 }, joy = { value: 0 }, gaze = { value: new THREE.Vector2() };
  for (const s of [1, -1]) {
    ray.set(new THREE.Vector3(s * 0.354, 0.948, 1.1), new THREE.Vector3(s * -0.235, -0.005, -0.5).normalize());
    const hit = ray.intersectObject(bare)[0], out = hit.face.normal.clone().lerp(new THREE.Vector3(s * 0.55, 0.16, 0.85).normalize(), 0.6).normalize();
    const side = new THREE.Vector3(0, 1, 0).cross(out).normalize().multiplyScalar(s), up = out.clone().cross(side).multiplyScalar(s).normalize(), g = new THREE.BufferGeometry(), p = [], e = [], f = [];
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 24; j++) {
      const r = i / 10, a = (j / 24) * Math.PI * 2, x = Math.cos(a) * r, y = Math.sin(a) * r, h = 0.033 * Math.sqrt(Math.max(0, 1.12 - r * r)) - 0.0005;
      p.push(...hit.point.clone().addScaledVector(side, x * 0.066).addScaledVector(up, y * 0.067).addScaledVector(out, h).toArray());
      e.push(x, y);
    }
    for (let i = 0; i < 10; i++) for (let j = 0; j < 24; j++) { const a = i * 25 + j; f.push(a, a + 25, a + 1, a + 1, a + 25, a + 26); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('aEye', new THREE.Float32BufferAttribute(e, 2));
    g.setIndex(s > 0 ? f : f.map((_, i) => f[i - (i % 3) + [0, 2, 1][i % 3]]));
    g.computeVertexNormals();
    wear(new THREE.Mesh(g, eyeMaterial({ uLid: lid, uJoy: joy, uGaze: gaze, uSide: { value: s } })), 'head');
  }

  /* a knitted scarf: two soft turns and a knot */
  const wool = scarfMaterial(uniforms), axis = new THREE.Vector3(...ALONG).normalize(), ahead = new THREE.Vector3(0, -axis.z, axis.y);
  const coil = (wide, deep, tall, along, tip, seed) => {
    const A = 96, B = 22, p = [], k = [], f = [], t = [], v = new THREE.Vector3(), c = new THREE.Vector3(...COLLAR);
    for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) {
      const a = (i / A) * Math.PI * 2, b = (j / B) * Math.PI * 2, fold = Math.sin(b * 3 + Math.sin(a * 2 + seed) * 1.9) * 0.17 + Math.sin(b * 5 - Math.sin(a * 3) + seed * 2) * 0.05 + 0.05 * Math.sin(a * 5 + seed);
      const r = wide + Math.cos(b) * deep * (1 + fold) + 0.012 * Math.cos(a * 2);
      v.copy(c).addScaledVector(axis, along + Math.sin(b) * tall * (1 + fold) - tip * Math.cos(a)).addScaledVector(ahead, Math.cos(a) * r * 1.02);
      v.x += Math.sin(a) * r;
      p.push(...v.toArray());
      k.push(((i / A) * 1.9) % 0.68, (j / B) * 2.2);
      f.push(0.78 + fold * 1.7);
    }
    for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) { const a = i * (B + 1) + j; t.push(a, a + B + 1, a + 1, a + 1, a + B + 1, a + B + 2); }
    return { p, k, f, t };
  };
  const cloth = ({ p, k, f, t }) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('aKnit', new THREE.Float32BufferAttribute(k, 2));
    g.setAttribute('aFold', new THREE.Float32BufferAttribute(f, 1));
    g.setIndex(t);
    g.computeVertexNormals();
    return g;
  };
  wear(new THREE.Mesh(cloth(coil(0.150, 0.036, 0.046, -0.034, 0.024, 0.4)), wool), 'neck');
  wear(new THREE.Mesh(cloth(coil(0.143, 0.033, 0.040, 0.030, 0.010, 2.1)), wool), 'neck');
  const KNOT = [0.088, 0.618, 0.500], lump = new THREE.SphereGeometry(1, 18, 14);
  lump.setAttribute('aKnit', new THREE.Float32BufferAttribute(Array.from(lump.attributes.uv.array, (v, i) => v * (i % 2 ? 1.2 : 0.3)), 2));
  lump.setAttribute('aFold', new THREE.Float32BufferAttribute(Array.from({ length: lump.attributes.position.count }, (_, i) => 0.85 + 0.15 * Math.sin(lump.attributes.position.getX(i) * 9)), 1));
  lump.scale(0.050, 0.054, 0.040).rotateX(-0.3).translate(...KNOT);
  wear(new THREE.Mesh(lump, wool), 'neck');
  /* and its two loose ends */
  const LINKS = 9, ACROSS = 6, ends = [[0.36, 0.062, 0.9], [0.27, 0.056, -0.5]].map(([long, wide, lean]) => {
    const chain = new Chain(LINKS, Array.from({ length: LINKS }, (_, i) => 95 - 7 * i), 6, 0.5), k = [], f = [], t = [], p = new Float32Array((LINKS + 1) * (ACROSS + 1) * 3);
    chain.fall = 0.62;
    chain.stiff = true;
    for (let i = 0; i <= LINKS; i++) for (let j = 0; j <= ACROSS; j++) { k.push(0.1 + 0.9 * (i / LINKS), (j / ACROSS)); f.push(0.9 + 0.1 * Math.sin(j * 2 + i * 0.6)); }
    for (let i = 0; i < LINKS; i++) for (let j = 0; j < ACROSS; j++) { const a = i * (ACROSS + 1) + j; t.push(a, a + 1, a + ACROSS + 1, a + 1, a + ACROSS + 2, a + ACROSS + 1); }
    const g = cloth({ p, k, f, t }), m = new THREE.Mesh(g, wool);
    g.attributes.position.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    coat.add(m);
    return { chain, g, long, wide, lean };
  });
  bone.head.scale.setScalar(HEAD);
  bone.head.position.y += 0.022;
  const shade = patch(0.62);

  /* ---- what swings ---- */
  const brush = new Chain(6, [420, 300, 200, 135, 95, 70], 4.5, 0.35), lugs = ['earL', 'earR'].map((name) => Object.assign(new Chain(1, [1500], 15, 0.5), { name }));
  const LUMPS = [['head', 0, 0.94, 0.42, 0.215 * HEAD], ['head', 0, 0.86, 0.64, 0.085 * HEAD], ['neck', 0, 0.70, 0.345, 0.155], ['chest', 0, 0.50, 0.17, 0.165], ['hips', 0, 0.52, -0.10, 0.145], ['hips', 0, 0.51, -0.30, 0.155], ['thighL', 0.115, 0.40, -0.23, 0.115], ['thighR', -0.115, 0.40, -0.23, 0.115], ['tail1', 0, 0.60, -0.64, 0.14], ['tail3', 0, 0.735, -0.93, 0.18], ['tail4', 0, 0.85, -1.07, 0.16], ['chest', 0, 0.40, 0.17, 0.09]].map(([b, x, y, z, r]) => ({ i: NAMES.indexOf(b), p: new THREE.Vector3(x, y, z), r }));
  const now = NAMES.map(() => new THREE.Matrix4()), fur = new Float32Array(COUNT * 12), haste = new Float32Array(COUNT * 12), beat = NAMES.map((n) => (n.startsWith('tail') ? 10 : n.startsWith('ear') ? 20 : n === 'head' ? 13 : 14));
  const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), one = new THREE.Vector3(), wind = new THREE.Vector3(), m0 = new THREE.Matrix4();
  const stamps = Array.from({ length: 5 }, () => ({ p: new THREE.Vector3(), d: new THREE.Vector3(), t: 9 })), finger = { p: new THREE.Vector3(), d: new THREE.Vector3(), on: 0, last: new THREE.Vector3(), mark: new THREE.Vector3() };
  let fresh = true, stamp = 0, bliss = 0;

  /* a hand drawn over the fur: it lies down along the stroke, and springs back */
  function stroked(dt) {
    let near = null, best = 99;
    if (hand.on) for (const b of uniforms.uBody.value) {
      v0.set(b.x, b.y, b.z).sub(hand.ray.origin);
      const along = v0.dot(hand.ray.direction), r = b.w * 1.12, off = v0.lengthSq() - along * along;
      if (along > 0 && off < r * r && along - Math.sqrt(r * r - off) < best) { best = along - Math.sqrt(r * r - off); near = b; }
    }
    if (near) {
      v1.copy(hand.ray.direction).multiplyScalar(best).add(hand.ray.origin);
      if (finger.on < 0.02) { finger.last.copy(v1); finger.mark.copy(v1); finger.d.set(0, 0, 0); }
      v2.copy(v1).sub(finger.last);
      const went = v2.length();
      finger.d.lerp(v2.multiplyScalar(dt ? 1 / (dt * 1.1) : 0).clampLength(0, 1.5), 1 - Math.exp(-dt * 14));
      bliss = Math.min(1.3, bliss + Math.min(went, 0.06) * 2.1);
      finger.p.copy(v1);
      finger.last.copy(v1);
      if (finger.mark.distanceTo(v1) > 0.07) { const s = stamps[stamp++ % 5]; s.p.copy(finger.mark); s.d.copy(finger.d); s.t = 0; finger.mark.copy(v1); }
    }
    finger.on += ((near ? 1 : 0) - finger.on) * (1 - Math.exp(-dt * 12));
    bliss = Math.max(0, bliss - dt * 0.32);
    uniforms.uStroke.value[0].set(finger.p.x, finger.p.y, finger.p.z, finger.on);
    uniforms.uPush.value[0].copy(finger.d).addScaledVector(hand.ray.direction, 0.35);
    stamps.forEach((s, i) => { s.t += dt; uniforms.uStroke.value[i + 1].set(s.p.x, s.p.y, s.p.z, s.t > 2.4 ? 0 : Math.exp(-s.t * 2.4) * Math.cos(s.t * 8)); uniforms.uPush.value[i + 1].copy(s.d); });
  }

  /* everything that hangs or trails, a few small steps for each picture */
  function swing(dt, t, size, floor, still) {
    const steps = Math.min(9, Math.ceil(dt / 0.0112)), h = steps ? dt / steps : 0;
    const gust = still ? 0 : Math.max(0, 0.5 + 0.5 * Math.sin(t * 0.7) * Math.sin(t * 0.31 + 1) + 0.25 * Math.sin(t * 2.3));
    wind.set(1, 0.12 * Math.sin(t * 3.1), 0.45).multiplyScalar(gust * 3.2 + U.uBlow.value.z * 9);
    /* brush: from where its bones would hold it */
    for (let i = 0; i <= 6; i++) {
      if (i < 6) brush.want[i].setFromMatrixPosition(bone[`tail${i}`].matrixWorld);
      else brush.want[6].set(0, BRUSH[6][0] - BRUSH[5][0], BRUSH[6][1] - BRUSH[5][1]).applyMatrix4(bone.tail5.matrixWorld);
      if (i) brush.long[i - 1] = Math.hypot(BRUSH[i][0] - BRUSH[i - 1][0], BRUSH[i][1] - BRUSH[i - 1][1]) * size;
    }
    for (const l of lugs) {
      const s = l.name === 'earL' ? 1 : -1;
      l.want[0].setFromMatrixPosition(bone[l.name].matrixWorld);
      l.want[1].set(s * 0.085, 0.34, -0.035).applyMatrix4(bone[l.name].matrixWorld);
      l.long[0] = Math.hypot(0.085, 0.34, 0.035) * size;
    }
    const bodies = uniforms.uBody.value;
    ends.forEach((e, n) => {
      v0.set(KNOT[0] + (n ? -0.012 : 0.014), KNOT[1] - 0.030, KNOT[2] + 0.018).sub(v1.set(...BONES.neck[1]));
      e.chain.want[0].copy(v0).applyMatrix4(bone.neck.matrixWorld);
      e.chain.long.fill((e.long / LINKS) * size);
      v3.set(0, 0, 1).applyQuaternion(group.quaternion);
      for (let i = 1; i <= LINKS; i++) {   /* straight down, as far forward as the breast pushes it */
        const w = e.chain.want[i].copy(e.chain.want[0]);
        w.x += v3.z * e.lean * i * 0.007 * size;
        w.z -= v3.x * e.lean * i * 0.007 * size;
        w.y -= i * e.chain.long[0] * 0.98;
        for (const k of [3, 11, 2]) {
          const b = bodies[k], r = b.w + 0.065 * size, dx = w.x - b.x, dy = w.y - b.y, dz = w.z - b.z, along = dx * v3.x + dz * v3.z, off = r * r - (dx * dx + dy * dy + dz * dz - along * along);
          if (off > 0 && along < Math.sqrt(off)) w.addScaledVector(v3, Math.sqrt(off) - along);
        }
      }
    });
    if (fresh) { brush.snap(); lugs.forEach((l) => l.snap()); ends.forEach((e) => e.chain.snap()); }
    const ground = (p, i) => { const low = floor + (0.088 - 0.008 * i) * size; if (p.y < low) p.y = low; };
    const skinned = (p, i, was) => {
      for (const k of [2, 3, 11]) {
        const b = bodies[k], r = b.w + 0.062 * size, dx = p.x - b.x, dy = p.y - b.y, dz = p.z - b.z, l = Math.hypot(dx, dy, dz);
        if (l < r) { const s = r / (l || 1) - 1; p.set(p.x + dx * s, p.y + dy * s, p.z + dz * s); was.lerp(p, 0.1); }   /* wool drags on fur */
      }
      if (p.y < floor + 0.02) p.y = floor + 0.02;
    };
    for (let s = 0; s < (fresh ? 90 : steps); s++) {
      const g = fresh ? 0.011 : h;
      if (!fresh) { brush.step(g, wind, ground); lugs.forEach((l) => l.step(g, wind, (p) => { const far = p.distanceTo(l.want[1]), most = 0.15 * size; if (far > most) p.lerp(l.want[1], 1 - most / far); })); }
      ends.forEach((e) => e.chain.step(g, wind, skinned));
    }
    if (fresh) brush.p.forEach(ground);
  }
  /* turns a bone so that it points along its link */
  const aim = (name, from, to, a, b) => {
    const m = bone[name].matrixWorld;
    m.decompose(v0, q0, one);
    q1.setFromUnitVectors(v1.subVectors(to, from).normalize(), v2.subVectors(b, a).normalize());
    m.compose(a, q1.multiply(q0), one);
  };

  function hang(size) {
    for (let i = 0; i < 6; i++) aim(`tail${i}`, brush.want[i], brush.want[i + 1], brush.p[i], brush.p[i + 1]);
    for (const l of lugs) aim(l.name, l.want[0], l.want[1], l.p[0], l.p[1]);
    ends.forEach((e) => {
      const at = e.g.attributes.position, heart = uniforms.uBody.value[3], p = e.chain.p;
      for (let i = 0; i <= LINKS; i++) {
        v0.subVectors(p[Math.min(LINKS, i + 1)], p[Math.max(0, i - 1)]).normalize();
        v1.set(p[i].x - heart.x, (p[i].y - heart.y) * 0.3, p[i].z - heart.z).normalize();
        v2.crossVectors(v0, v1).normalize();
        v1.crossVectors(v2, v0);
        const w = e.wide * size * (0.62 + 0.38 * smooth(0, 0.35, i / LINKS));
        for (let j = 0; j <= ACROSS; j++) {
          const u = (j / ACROSS) * 2 - 1, curl = (0.010 * Math.cos(u * 4 + i * 0.5) - 0.012 * u * u) * size;
          at.setXYZ(i * (ACROSS + 1) + j, p[i].x + v2.x * u * w + v1.x * curl, p[i].y + v2.y * u * w + v1.y * curl, p[i].z + v2.z * u * w + v1.z * curl);
        }
      }
      at.needsUpdate = true;
      e.g.computeVertexNormals();
    });
  }

  /* the fur of each bone follows it on a spring */
  function trail(dt) {
    const steps = Math.min(6, Math.ceil(dt / 0.017)), h = steps ? dt / steps : 0;
    NAMES.forEach((name, i) => {
      const e = now[i].multiplyMatrices(bone[name].matrixWorld, unbind[i]).elements, k = beat[i] * beat[i], c = beat[i] * 0.52;
      for (let r = 0; r < 3; r++) for (let q = 0; q < 4; q++) {
        const o = i * 12 + r * 4 + q, to = e[q * 4 + r];
        if (fresh) { fur[o] = to; haste[o] = 0; }
        for (let s = 0; s < steps; s++) { haste[o] += ((to - fur[o]) * k - haste[o] * c) * h; fur[o] += haste[o] * h; }
        sheet[i * 24 + r * 4 + q] = to;
        sheet[i * 24 + 12 + r * 4 + q] = fur[o];
      }
    });
    pose.needsUpdate = true;
  }
  const lumps = (size) => LUMPS.forEach((l, i) => { v0.copy(l.p).applyMatrix4(m0.multiplyMatrices(bone[NAMES[l.i]].matrixWorld, unbind[l.i])); uniforms.uBody.value[i].set(v0.x, v0.y, v0.z, l.r * size); });

  /* ---- where it is going ---- */
  const at = new THREE.Vector3(), goal = new THREE.Vector3(), look = new THREE.Vector3(), local = new THREE.Vector3();
  let shape = 'wide', place = null, way = null, along = 0, away = false, gather = 0, gait = 'trot', came = 0, heading = 0, speed = 0, sit = 1, stride = 0, hop = 9, yaw = 0, pitch = 0, tilt = 0, placed = false;
  let blink = 0, nextBlink = 2, flick = 9, nextFlick = 3, flickSide = 1, muse = 0, nextMuse = 5, lastT = 0, hello = 9, shake = 9, nextShake = 9;
  let act = null, acted = 0, nextAct = 8, idled = 0, patted = 0, spins = true, again = 0;
  const point = (id, x, z) => {
    const s = STATIONS.find((k) => k.id === id);
    if (!s) return [x, z, 0];
    const a = THREE.MathUtils.degToRad(s.turn);
    return [s.x + x * Math.cos(a) + z * Math.sin(a), s.z - x * Math.sin(a) + z * Math.cos(a), a];
  };
  const seat = (id) => {
    const [x, z, up, face, size = 0.86] = SEATS[id][shape], [wx, wz, a] = point(id, x, z), s = STATIONS.find((k) => k.id === id);
    return { x: wx, z: wz, y: up === null ? Math.max(0.02, height(wx, wz)) : (s ? footing(s) : 0) + up, face: a + face, size };
  };
  const settle = (id) => {
    const s = seat(id);
    place = id;
    way = path(id);
    along = way ? way.long : 0;
    at.set(s.x, s.y, s.z);
    heading = s.face;
    speed = 0;
    sit = 1;
    away = !way && !walkless();
    act = null;
    fresh = true;
  };
  const walkless = () => calm.matches || !own.walks;   /* it is simply there */

  /* bends the bones towards one of POSES, as far as w says */
  function hold(name, w) {
    if (w <= 0) return;
    const p = POSES[name], to = (n, v) => { const r = bone[n].rotation; r.x = mix(r.x, v, w); };
    bone.hips.position.y = mix(bone.hips.position.y, p.hips[0], w);
    bone.hips.position.z = mix(bone.hips.position.z, p.hips[1], w);
    to('hips', p.hips[2]);
    for (const n of ['chest', 'neck', 'head']) to(n, p[n]);
    for (const n of ['arm', 'wrist', 'thigh', 'shank', 'foot']) for (const side of 'LR') to(n + side, p[n]);
  }
  function busy(t, doing) {
    const on = (n, x, y, z, w) => { const r = bone[n].rotation; r.x = mix(r.x, x, w); r.y = mix(r.y, y, w); r.z = mix(r.z, z, w); };
    let w;
    if (gather) { hold('crouch', smooth(0, 0.3, gather)); bone.hips.rotation.y = Math.sin(gather * 26) * 0.07; }
    if ((w = doing('stretch'))) { hold('bow', w); for (let i = 0; i < 3; i++) bone[`tail${i}`].rotation.x += 0.22 * w; bone.tail1.rotation.y += Math.sin(t * 7) * 0.2 * w; }
    if ((w = doing('nap'))) { hold('lie', w); bone.head.rotation.y = mix(bone.head.rotation.y, 0.25, w); bone.head.rotation.z = mix(bone.head.rotation.z, 0.12, w); bone.chest.rotation.x += Math.sin(t * 1.4) * 0.022 * w; }
    if ((w = doing('sniff'))) { hold('sniff', w); bone.neck.rotation.y = mix(bone.neck.rotation.y, Math.sin(acted * 1.7) * 0.55, w); bone.head.rotation.x += Math.sin(t * 13) * 0.045 * w; bone.head.rotation.y *= 1 - w; }
    if ((w = doing('pounce')) && acted < 1.15) { hold('crouch', w); bone.hips.rotation.y = Math.sin(acted * 17) * 0.10 * w * smooth(0.4, 0.8, acted); }
    if ((w = doing('chase'))) { bone.neck.rotation.y = mix(bone.neck.rotation.y, 0.75, w); bone.head.rotation.y = mix(bone.head.rotation.y, 0.6, w); bone.chest.rotation.y = 0.3 * w; for (let i = 0; i < 4; i++) bone[`tail${i}`].rotation.y = mix(bone[`tail${i}`].rotation.y, -0.35, w); }
    /* a paw in the air: to greet, or to be washed */
    if ((w = doing('wave'))) { on('armL', -1.25, 0, 0.35 + Math.sin(acted * 10) * 0.12, w); on('wristL', -0.55 + Math.sin(acted * 10) * 0.35, 0, 0, w); bone.head.rotation.z += 0.16 * w; }
    if ((w = doing('lick'))) { const lap = Math.sin(acted * 7.5); on('armL', -0.85 + lap * 0.05, 0, -0.16, w); on('wristL', 1.25, 0, 0, w); bone.neck.rotation.x += (0.28 + lap * 0.07) * w; bone.head.rotation.x += (0.30 - lap * 0.10) * w; bone.head.rotation.y = mix(bone.head.rotation.y, 0.22, w); }
    /* a hind leg comes up behind the ear, and the head leans into it */
    if ((w = doing('scratch'))) { const quick = Math.sin(acted * 34) * smooth(0.4, 0.6, acted); on('thighR', -1.6 + quick * 0.12, 0, -0.5, w); on('shankR', 0.55 + quick * 0.3, 0, 0, w); on('footR', 0.2, 0, 0, w); bone.neck.rotation.z += -0.28 * w; bone.head.rotation.z += (-0.30 + quick * 0.03) * w; bone.head.rotation.y = mix(bone.head.rotation.y, -0.25, w); bone.chest.rotation.z += 0.08 * w; }
  }

  /* the way in, as a smooth line: its points a hand apart, how long it is, and where its leap begins */
  const paths = new Map();
  function path(id) {
    const list = WAYS[id][shape], key = id + shape;
    if (!list) return null;
    if (!paths.has(key)) {
      const s = seat(id), end = [s.x, s.z], pts = list.map(([x, z]) => point(id, x, z)), last = pts[pts.length - 1], far = Math.hypot(last[0] - s.x, last[1] - s.z), leaps = far > LEAP;
      const line = new THREE.CatmullRomCurve3([...pts, ...(leaps ? [] : [end])].map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'), run = line.getLength();
      paths.set(key, { line, run, leaps, long: run + (leaps ? far : 0), from: new THREE.Vector3(last[0], 0, last[1]), to: new THREE.Vector3(s.x, 0, s.z) });
    }
    return paths.get(key);
  }
  const spot = (out, w, u) => (u > w.run && w.leaps ? out.lerpVectors(w.from, w.to, (u - w.run) / (w.long - w.run)) : w.line.getPointAt(clamp(u / w.run, 0, 1), out));

  const begin = (name) => { act = { name, ...ACTS[name] }; acted = 0; };
  const pats = ['spin', 'bounce', 'wave', 'spin', 'chase'];
  function pat() {
    if (away || hop < 0.7 || (act && act.name !== 'nap' && acted < act.long * 0.6) || !seated()) return;
    let how = pats[patted++ % pats.length];
    if (how === 'chase' && way?.leaps) how = 'wave';
    act = null;
    spins = how === 'spin';
    if (how === 'spin') hop = 0;
    else if (how === 'bounce') { hop = 0; again = 1; }
    else begin(how);
    nextAct = lastT + 7;
  }
  const seated = () => !way || along >= way.long - 0.02;

  /* rest: for how many seconds the view has been still, at a place or not far from it; off: how far it is from the nearest place (1: as far as the next) */
  function update(id, t, dt, target, rest = 9, off = 0) {
    const still = calm.matches;
    if (still) { hop = shake = 99; again = 0; act = null; }   /* time stands still for it: what it began would never end */
    if (!placed || (walkless() && (still || place !== id))) { settle(id); placed = true; }
    /* once you stand still at a new place it sets out for it; until then it goes its way from the old one */
    if (place !== id && rest > WAIT) {
      settle(id);
      if (way) {
        along = gather = sit = 0;
        away = false;
        gait = GAITS[came++ % GAITS.length];
        spot(at, way, 0);
        at.y = Math.max(0.02, height(at.x, at.z));
        spot(v0, way, 0.2).sub(at);
        heading = Math.atan2(v0.x, v0.z);
      }
    }
    const stays = walkless() || (place === id && (off < 0.1 || rest > WAIT));
    if (way && !stays && along <= 0) away = true;
    if (away && stays && way) { away = false; fresh = true; }   /* you turned back */
    coat.visible = group.visible = shade.visible = !away;
    if (away) { U.uTouch.value[1].z = 0; return; }   /* nobody sees it: nothing to work out */
    const s = seat(place);
    hello += dt;
    if (!still) stroked(dt);
    const purr = clamp((bliss - 0.25) * 1.6, 0, 1);
    const glad = still || hello > 3.2 ? 0 : Math.sin(Math.min(1, hello / 0.6) * 1.5708) * Math.min(1, (3.2 - hello) / 0.8);
    const turn = (want, rate) => {
      const gap = Math.atan2(Math.sin(want - heading), Math.cos(want - heading)), step = clamp(gap, -rate * dt, rate * dt);
      heading += step;
      return Math.abs(gap - step);
    };
    const size = s.size, goal = way ? (stays ? way.long : 0) : 0, left = way ? goal - along : 0, sign = Math.sign(left), flying = !!way?.leaps && along > way.run && along < way.long - 1e-4;
    if (Math.abs(left) > 0.02 && dt) {
      if (act) act = null;
      sit = Math.max(0, sit - dt * 3.4);
      const brink = way.leaps && !flying && (sign > 0 ? along >= way.run - 1e-4 : along >= way.long - 1e-4);   /* it gathers itself before it leaps */
      spot(v0, way, clamp(along + sign * 0.18, 0, way.long)).sub(spot(v1, way, clamp(along - sign * 0.02, 0, way.long)));
      const ahead = turn(Math.atan2(v0.x, v0.z), 7), top = { trot: 2.5, gallop: 4, bounce: 2.3 }[gait] * mix(0.6, 1, size / 0.86);
      gather = brink ? gather + dt : 0;
      if (flying) speed = mix(3.2, 4.4, size / 0.86);
      else if (brink) speed = gather > 0.5 ? 3 : 0;
      else speed += ((sit > 0.35 || ahead > 0.9 ? 0 : way.leaps && sign > 0 ? Math.min(top, 0.8 + (way.run - along) * 3) : Math.min(top, 0.5 + Math.abs(left) * 2.4)) - speed) * (1 - Math.exp(-dt * 7));
      let next = along + sign * Math.min(Math.abs(left), speed * dt);
      if (way.leaps && !flying && sign > 0 && !brink) next = Math.min(next, way.run);   /* never past the brink in one stride */
      along = Math.abs(goal - next) < 0.02 ? goal : next;
      spot(at, way, along);
      if (along === way.long) { hello = 0; speed = flying ? 0 : speed; nextShake = t + 9 + Math.random() * 12; nextAct = t + 5 + Math.random() * 3; if (came % 2) begin('wave'); }
    } else if (dt) {
      gather = 0;
      speed *= Math.exp(-dt * 10);
      if (turn(s.face, 4.5) < 0.05) sit = act?.up && acted < act.long - 0.5 ? Math.max(0, sit - dt * 2.6) : Math.min(1, sit + dt * 2.2);
    }
    const d = Math.hypot(s.x - at.x, s.z - at.z), ground = Math.max(0.02, height(at.x, at.z)), air = flying ? (along - way.run) / (way.long - way.run) : 0;
    if (flying) at.y = mix(Math.max(0.02, height(way.from.x, way.from.z)), s.y, air) + Math.sin(air * Math.PI) * (0.25 + 0.2 * (way.long - way.run));
    else if (way?.leaps) at.y = along > way.run ? s.y : ground;
    else { const near = clamp(1 - (d - 0.1) / 0.9, 0, 1); at.y = Math.max(mix(ground, s.y, ease(near)), 0.02) + Math.sin(near * Math.PI) * Math.max(0, s.y - ground) * 0.6; }

    /* ---- something to do ---- */
    if (t < lastT) nextAct = t + 3;
    if (act) {
      acted += dt;
      if (act.name === 'nap' && (purr > 0.05 || hand.stir > 0.5) && acted < act.long - 0.7) acted = act.long - 0.7;   /* it wakes */
      if (acted >= act.long) { act = null; nextAct = t + 6 + Math.random() * 7; }
    } else if (!still && own.walks && sit > 0.99 && t > nextAct && purr < 0.05 && shake > 1.1 && hop > 0.7) {
      let name = IDLE[idled++ % IDLE.length];
      if (way?.leaps && ACTS[name].up && name !== 'stretch') name = 'lick';   /* no room for it on a stone */
      begin(name);
    }
    const doing = (name) => (act?.name === name ? smooth(0, 0.45, acted) * (1 - smooth(act.long - 0.5, act.long, acted)) : 0);
    const chase = doing('chase'), moving = Math.max(flying ? 0 : clamp(speed / 2, 0, 1), chase * 0.8), run = gait === 'trot' ? 0 : moving * (1 - chase), leaps = gait === 'bounce' ? run : 0;
    stride += ((speed + chase * 1.8) * dt * Math.PI * 2) / (mix(0.95, leaps ? 1.15 : 1.5, run) * size);
    if (act?.name === 'pounce' && acted > 1.15 && acted - dt <= 1.15) { hop = 0; spins = false; }
    hop += dt;
    if (again && hop > 0.72) { again--; hop = 0; }
    const up = hop < 0.62 ? Math.sin((hop / 0.62) * Math.PI) : 0, stretchOut = Math.sin(air * Math.PI), dive = flying ? (air - 0.45) * 1.1 : act?.name === 'pounce' && hop < 0.62 ? (hop / 0.62 - 0.4) * 1.3 : 0;

    /* ---- pose: a blend of standing, trotting and sitting ---- */
    const k = ease(sit), a = 1 - k, breath = still ? 0 : Math.sin(t * 2.1), pant = moving * Math.sin(stride * 2);
    const flex = Math.sin(stride) * run * (1 - leaps);   /* at a gallop its back folds and opens */
    rig.position.y = pant * 0.022 * (1 - run) + run * (leaps ? Math.abs(Math.sin(stride * 0.5)) * 0.24 : 0.05 * (1 + Math.sin(stride + 0.6)));
    rig.rotation.x = dive * (flying ? stretchOut + 0.25 : 1);
    bone.hips.position.set(0, mix(0.5, 0.185, k), mix(-0.26, -0.15, k));
    bone.hips.rotation.set(mix(0.0, -0.84, k) + pant * 0.03, 0, Math.sin(stride) * 0.05 * moving * (1 - run));
    bone.hips.rotation.x += flex * 0.16;
    bone.chest.rotation.set(mix(-pant * 0.05, 0.1, k) + breath * 0.012 - flex * 0.26, 0, 0);
    for (const [side, off] of [['L', 0], ['R', Math.PI]]) {
      /* at a trot opposite corners move together; at a gallop both fore paws, then both hind; in leaps all four */
      const f = stride + mix(off, side === 'L' ? 0 : 0.45, run), h = stride + mix(off + Math.PI, (leaps ? 0.5 : Math.PI * 0.9) + (side === 'L' ? 0 : 0.35), run);
      const swing = Math.sin(f) * 0.6 * moving, lift = Math.max(0, -Math.cos(f)) * moving;
      bone[`arm${side}`].rotation.set(mix(swing * (1 + 0.3 * run), 0.74, k) - up * 0.7 - stretchOut * 1.0, 0, 0);
      bone[`wrist${side}`].rotation.set(lift * 0.95 * a + up * 1.0 + stretchOut * 0.35, 0, 0);
      const back = Math.sin(h) * 0.6 * moving, high = Math.max(0, -Math.cos(h)) * moving;
      bone[`thigh${side}`].rotation.set(mix(back * (1 + 0.3 * run), -0.62, k) + up * 0.3 + stretchOut * 0.95, 0, mix(0, side === 'L' ? 0.16 : -0.16, k));
      bone[`shank${side}`].rotation.set(mix(high * 0.75, 1.5, k), 0, 0);
      bone[`foot${side}`].rotation.set(mix(-high * 0.3, -0.86, k) + up * 0.5, 0, 0);
    }
    /* the brush streams behind, or curls round its feet and taps; the chain adds the rest */
    const swish = still ? 0 : Math.sin(t * 1.5) * 0.16 + Math.sin(t * 0.6) * 0.1 + Math.sin(t * 9) * 0.30 * Math.max(glad, purr * 0.5);
    for (let i = 0; i < 6; i++) {
      const wave = still ? 0 : Math.sin(t * (1.5 + moving * 7) - i * 0.7) * (0.04 + 0.05 * moving);
      bone[`tail${i}`].rotation.set(mix([0.10, -0.04, -0.06, -0.07, -0.07, -0.07][i] + pant * 0.04, [0.66, -0.06, -0.14, -0.13, -0.08, 0.04][i], k), mix(wave, [0.30, 0.50, 0.58, 0.62, 0.54, 0.42][i] + swish * (0.25 + i * 0.22), k), 0);
    }

    /* ---- it looks where you point, or at whatever it is thinking about ---- */
    group.position.copy(at);
    group.position.y += up * 0.55;
    group.rotation.y = heading + (hop < 0.62 ? ease(hop / 0.62) * Math.PI * 2 * (spins ? 1 : 0) : 0) + (act?.name === 'chase' ? ease(clamp((acted - 0.3) / 1.7, 0, 1)) * Math.PI * 4 : 0);
    group.scale.setScalar(size);
    if (t < lastT) nextBlink = nextFlick = nextMuse = nextShake = t;
    lastT = t;
    if (t > nextMuse) { nextMuse = t + 4 + Math.random() * 5; muse = (Math.random() - 0.5) * 1.3; tilt = (Math.random() - 0.5) * 0.5; }
    let wantYaw = muse * 0.5, wantPitch = -0.05;
    if (target) {
      look.copy(target).sub(group.position);
      local.copy(look).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -heading);
      wantYaw = Math.atan2(local.x, local.z);
      if (Math.abs(wantYaw) > 1.9) wantYaw = Math.sign(wantYaw) * 1.2;
      wantPitch = -Math.atan2(local.y - 0.85, Math.hypot(local.x, local.z));
    }
    const rate = 1 - Math.exp(-dt * 5), calmly = 1 - 0.85 * Math.max(purr, finger.on);
    yaw += (clamp(wantYaw, -1.25, 1.25) * (1 - moving * 0.7) * calmly - yaw) * rate;
    pitch += (clamp(wantPitch, -0.55, 0.45) * (1 - moving * 0.7) * calmly - 0.16 * purr - pitch) * rate;
    gaze.value.lerp(v0.set(clamp(wantYaw - yaw, -1, 1), clamp(pitch - wantPitch, -1, 1), 0), 1 - Math.exp(-dt * 16));
    /* now and then it shakes itself from nose to tail */
    if (!still && t > nextShake && sit > 0.98 && purr < 0.1) { nextShake = t + 16 + Math.random() * 16; shake = 0; }
    shake += dt;
    const fling = shake < 1.05 ? Math.sin((shake / 1.05) * Math.PI) ** 0.7 : 0, roll = (late) => Math.sin(shake * 40 - late) * fling;
    bone.neck.rotation.set(mix(0.0, 0.42, k) + pitch * 0.35 + 0.18 * fling, yaw * 0.4, roll(0.5) * 0.22);
    bone.head.rotation.set(mix(0.0, 0.3, k) + pitch * 0.65 - pant * 0.03, yaw * 0.6, (still ? 0 : tilt * k * (0.6 + 0.4 * Math.sin(t * 0.5)) * (1 - fling)) + roll(0) * 0.40 + 0.20 * purr * Math.sin(t * 1.3));
    bone.chest.rotation.z = roll(1.4) * 0.13;
    bone.hips.rotation.z += roll(2.4) * 0.07;
    if (act || gather) busy(t, doing);

    if (t > nextBlink) { blink = 0; nextBlink = t + 1.8 + Math.random() * 3.5; }
    blink += dt;
    const shut = blink < 0.2 ? 1 - Math.abs(blink / 0.1 - 1) : 0;
    lid.value = hop < 0.62 ? 0.1 : Math.min(1 - shut, 1 - fling, 1 - doing('nap'), 1 - 0.75 * doing('stretch'), 1 - 0.8 * doing('scratch'));
    joy.value = ease(purr);
    if (t > nextFlick) { flick = 0; nextFlick = t + 1.5 + Math.random() * 4; flickSide = Math.random() < 0.5 ? 'L' : 'R'; }
    flick += dt;
    const twitch = flick < 0.14 ? Math.sin((flick / 0.14) * Math.PI) * 0.42 : 0, lay = -moving * 0.35 - 0.45 * purr - 0.35 * doing('nap') - 0.5 * stretchOut;
    bone.earL.rotation.set(lay, flickSide === 'L' ? twitch : 0, flickSide === 'L' ? -twitch * 0.5 : 0);
    bone.earR.rotation.set(lay, flickSide === 'R' ? -twitch : 0, flickSide === 'R' ? twitch * 0.5 : 0);

    const floor = sit > 0.5 ? s.y : at.y;
    uniforms.uSize.value = size;
    ball.center.copy(group.position).y += 0.6 * size;
    ball.radius = 2 * size;
    uniforms.uFloor.value = up > 0 || flying ? -99 : floor;
    group.updateMatrixWorld(true);
    lumps(size);
    swing(dt, t, size, up > 0 || flying ? -99 : floor, still);
    hang(size);
    lumps(size);
    trail(dt);
    fresh = false;
    shade.position.set(at.x, (flying ? 0.02 : at.y) + 0.02, at.z);
    shade.scale.setScalar(0.72 * size * (1 - up * 0.3));
    U.uTouch.value[1].set(at.x, at.z, 0.12 + moving * 0.3, 0.55);
  }
  const own = {
    group, coat, shade, at, update, pat, walks: true,   /* walks: it goes from place to place; else it is simply there */
    hop: () => { if (hop > 0.7 && !away) { hop = 0; spins = true; act = null; } },
    shake: () => { shake = 0; },
    act: (name) => begin(name),
    stay: () => { placed = false; },   /* it is found sitting where you are */
    layout: (next) => { if (shape !== next) paths.clear(); shape = next; placed = false; },
    get here() { return !away && seated(); },
    get moving() { return speed > 0.5; },
    get doing() { return [place, +along.toFixed(2), gait, act?.name, +sit.toFixed(2), away]; },
  };
  return own;
}
