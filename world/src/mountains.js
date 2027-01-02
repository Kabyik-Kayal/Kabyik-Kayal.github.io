/* Far country: eroded ranges baked by blender/erode.mjs and painted in flat planes, and a wooded ridge in front. */
import * as THREE from 'three';
import { material, parted, rng, smooth, small, NOISE_GLSL, LIGHT_GLSL, breath } from './shared.js';

/* gradient noise, smoother than value noise so ridges do not follow the grid */
const perm = new Uint8Array(512);
{
  const R = rng(1234), p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
}
const grad = (h, x, y) => { const a = (h / 256) * Math.PI * 2; return Math.cos(a) * x + Math.sin(a) * y; };
function perlin(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, X = i & 255, Y = j & 255;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = grad(perm[perm[X] + Y], fx, fy), b = grad(perm[perm[X + 1] + Y], fx - 1, fy);
  const c = grad(perm[perm[X] + Y + 1], fx, fy - 1), d = grad(perm[perm[X + 1] + Y + 1], fx - 1, fy - 1);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}

/* ridged multifractal: each octave only bites where the one above left a crest, which reads as erosion */
function ridged(x, y, octaves) {
  let f = 1, amp = 0.5, sum = 0, weight = 1;
  for (let o = 0; o < octaves; o++) {
    let n = 1 - Math.abs(perlin(x * f + o * 19.1, y * f + o * 7.7)) * 1.6;
    n = Math.max(0, n) ** 2;
    sum += n * amp * weight;
    weight = Math.min(1, n * 1.5);
    f *= 2.07;
    amp *= 0.55;
  }
  return sum;
}

function heightfield(x0, x1, z0, z1, nx, nz, fn) {
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3), heights = new Float32Array((nx + 1) * (nz + 1)), idx = [];
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = x0 + ((x1 - x0) * i) / nx, z = z0 + ((z1 - z0) * j) / nz, k = j * (nx + 1) + i;
      heights[k] = fn(x, z);
      pos.set([x, heights[k], z], k * 3);
    }
  }
  /* hollowness: how far a point sits below its surroundings, where snow collects and shade pools */
  const hollow = new Float32Array(heights.length);
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const at = (a, b) => heights[Math.min(nz, Math.max(0, b)) * (nx + 1) + Math.min(nx, Math.max(0, a))];
      hollow[j * (nx + 1) + i] = (at(i - 3, j) + at(i + 3, j) + at(i, j - 3) + at(i, j + 3)) / 4 - at(i, j);
    }
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, e = c + 1;
      idx.push(a, c, b, b, c, e); /* z grows toward the camera */
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aHollow', new THREE.BufferAttribute(hollow, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const VERT = `in float aHollow; out vec3 vW; out vec3 vN; out float vH;
void main(){ vW = position; vN = normal; vH = aHollow; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`;

const W = 761, H = 321, CELL = 2, X0 = -760, Z0 = -880;

export async function massif() {
  const res = await fetch(new URL(`../assets/range${small ? '-small' : ''}.bin.gz`, import.meta.url));
  if (!res.ok) throw new Error('range ' + res.status);
  let bytes = await res.arrayBuffer();   /* not blob(): Chrome loses that one when the file was sent for early and is still coming */
  const magic = new Uint8Array(bytes, 0, 2);
  /* some servers undo the gzip themselves */
  if (magic[0] === 0x1f && magic[1] === 0x8b) bytes = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const N = W * H, raw = new Uint16Array(bytes, 0, N), sun = new Uint8Array(bytes, N * 2, N), flow = new Uint8Array(bytes, N * 3, N);
  for (let j = 0; j < H; j++) for (let i = 1; i < W; i++) raw[j * W + i] += raw[j * W + i - 1];
  const h = (i, j) => raw[Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))] / 400 - 8;

  /* normals, sun and water at full resolution, so the painted planes stay crisp whatever the mesh does */
  const data = new Uint8Array(N * 4);
  for (let j = 0; j < H; j++) {
    if (j % 16 === 0) await breath();
    for (let i = 0; i < W; i++) {
      const k = j * W + i, dx = (h(i + 1, j) - h(i - 1, j)) / (2 * CELL), dz = (h(i, j + 1) - h(i, j - 1)) / (2 * CELL), len = Math.hypot(dx, 1, dz);
      data.set([128 - (dx / len) * 127, 128 - (dz / len) * 127, sun[k], flow[k]], k * 4);
    }
  }
  const tex = new THREE.DataTexture(data, W, H);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;

  const wide = small ? 2 : 1, cols = (W - 1) / wide, rows = (H - 1) / 2;
  const pos = new Float32Array((cols + 1) * (rows + 1) * 3), idx = [];
  for (let j = 0; j <= rows; j++) {
    if (j % 16 === 0) await breath();
    for (let i = 0; i <= cols; i++) pos.set([X0 + i * wide * CELL, h(i * wide, j * 2), Z0 + j * 2 * CELL], (j * (cols + 1) + i) * 3);
  }
  for (let j = 0; j < rows; j++) {
    if (j % 16 === 0) await breath();
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, e = c + 1;
      if (Math.max(pos[a * 3 + 1], pos[b * 3 + 1], pos[c * 3 + 1], pos[e * 3 + 1]) < -1.5) continue;
      idx.push(a, c, b, b, c, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);

  return parted(geo, material(
    `out vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`,
    `uniform sampler2D uData; in vec3 vW; out vec4 o;
    ${NOISE_GLSL}
    void main(){
      vec2 uv = ((vW.xz - vec2(${X0}., ${Z0}.))/${CELL}. + .5)/vec2(${W}., ${H}.);
      vec2 wob = (vec2(fbm(vW.xz*.11), fbm(vW.xz*.11+7.))-.5)*.0026;   /* brushed, not ruled, edges */
      vec4 t = texture(uData, uv + wob);
      vec2 nxz = t.rg*2. - 1.;
      vec3 N = vec3(nxz.x, sqrt(max(1.-dot(nxz,nxz), .02)), nxz.y);
      vec3 L = normalize(vec3(-.76,.46,.46));
      float h = vW.y, flow = t.a, steep = 1. - N.y;
      float brush = fbm(vec2(vW.x*.09 + vW.z*.03, h*.05)), grain = fbm(vW.xz*.22 + h*.07);
      float face = dot(N, L) + (grain-.5)*.16;
      float lit = smoothstep(.16,.24, face) * smoothstep(.35,.65, t.b);
      float high = smoothstep(.46,.56, face) * lit;

      vec3 rock = mix(vec3(.23,.35,.52), vec3(.56,.58,.58), lit);
      rock = mix(rock, vec3(.78,.74,.65), high*.7);
      /* knife strokes running down each face, the way it slopes */
      float down = h*1.1 + vW.x*(N.x > 0. ? -.55 : .55), over = vW.x*.8 + vW.z*.45 + h*(N.x > 0. ? .35 : -.35);
      vec3 b = dabs(vec2(down/210., over/120.), 2.5), b2 = dabs(vec2(down/96., over/52.) + .3, 2.5);
      rock *= (.93 + .14*smoothstep(.42,.58, brush))*(1. + b.x*.46 + b2.x*.30); rock *= mix(vec3(.95,1.,1.05), vec3(1.05,1.,.94), .5+b.y);

      /* snow lies on the gentler high ground and runs down the gullies in tongues */
      float s = (h - 56. + (brush-.5)*34.)/15. + (flow-.22)*2.6 - (steep-.34)*4.2 + (grain-.5)*1.1;
      float snow = smoothstep(.40,.50, s) * smoothstep(34.,44., h + (grain-.5)*14.);
      vec3 white = mix(vec3(.50,.66,.86), vec3(.96,.95,.91), lit);
      white = mix(white, vec3(1.,.985,.94), high);
      white = mix(white, vec3(.66,.79,.92), smoothstep(.34,.46,flow)*.6 + smoothstep(.52,.62,brush)*.35);   /* blue creases and wind drifts */
      white *= .965*(1. + b.x*.12 + b2.x*.08);
      vec3 col = mix(rock, white, snow);

      /* high pasture, then fir woods on the lower slopes */
      float turf = (1. - smoothstep(34.,54., h + (brush-.5)*30.)) * (1. - smoothstep(.34,.52, steep));
      col = mix(col, mix(vec3(.19,.37,.41), vec3(.50,.62,.34), lit)*(1. + b.x*.3), turf*(1.-snow));
      if(h < 56.){   /* higher up none can stand */
        float line = h + (fbm(vW.xz*.05)-.5)*26. + (vn(vW.xz*.38)-.5)*8. - flow*9.;
        float wood = (1. - smoothstep(25.,29., line)) * (1. - smoothstep(.46,.62, steep));
        vec3 firs = mix(vec3(.11,.27,.34), vec3(.27,.46,.32), lit)*(1. + b2.x*.35) * (.90 + .20*step(.52, vn(vec2(vW.x*.62, h*.9 + vW.z*.3))));
        col = mix(col, firs, wood);
      }
      col *= 1. - smoothstep(.55,.95, flow) * .12;

      /* air: bluer and paler with distance, a pale bank of haze in the valley bottoms */
      float d = length(vW - cameraPosition);
      float far = smoothstep(420.,860., d);
      col = mix(col, vec3(.46,.67,.86), .10 + .46*far);
      col = mix(col, mix(vec3(.70,.84,.93), vec3(.88,.92,.90), 1.-far), .80*exp(-max(h-2.,0.)/15.));
      o = vec4(col, 0.);
    }`, { uData: { value: tex } }, { side: THREE.DoubleSide }), (i) => Math.floor((i % (cols + 1)) / (cols / 10)) + 100 * Math.floor(Math.floor(i / (cols + 1)) / (rows / 2)));
}

export function forestHeight(x, z) {
  const across = Math.sin(Math.PI * Math.min(1, Math.max(0, (-z - 118) / 112)));
  const gap = 0.16 + 0.84 * smooth(10, 110, Math.abs(x - 8));
  return -2 + across * gap * (9 + 17 * Math.abs(perlin(x / 90 + 2, z / 90)) + 7 * ridged(x / 60, z / 60, 3));
}

export function forestRidge() {
  return new THREE.Mesh(heightfield(-430, 430, -232, -116, 260, 50, forestHeight), material(VERT,
    `uniform float uClipY; in vec3 vW; in vec3 vN; out vec4 o;
    ${NOISE_GLSL}${LIGHT_GLSL}
    void main(){
      if(vW.y < uClipY) discard;
      vec3 col = mix(vec3(.17,.34,.19), vec3(.34,.50,.20), smoothstep(.40,.62, fbm(vW.xz*.045)));
      col = paint(col, normalize(vN), vW, 1.);
      o = vec4(haze(col, vW), 0.);
    }`, {}, { side: THREE.DoubleSide }));
}
