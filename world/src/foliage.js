/* Tree foliage the way anime painters build it: each mass of leaves is shaded as one soft volume with flat
   bands of colour, while hundreds of small sprays of real leaf or blossom shapes break up its edge.
   (Clump normals on leaf clusters follows trungduyng's Blender pipeline, also used by the MIT-licensed
   just-a-simple-tree; the sprays here are geometry, so edges stay clean without cut-out textures.) */
import * as THREE from 'three';
import { sight } from './sight.js';
import { small, material, rng, NOISE_GLSL, LIGHT_GLSL } from './shared.js';

export const KIND = { green: 0, gold: 1, pink: 2, pale: 3, pine: 4, forest: 5, wisteria: 6 };

/* five tones per kind: deep, shade, mid, light, sunlit tip */
const RAMPS = [
  [0x0e2b2b, 0x1c4a2f, 0x37702f, 0x6d9c36, 0xb6c95a],
  [0x4a3a20, 0x7c5a20, 0xb88a2a, 0xdfb548, 0xf7df8c],
  [0x5b2f55, 0x95506f, 0xcf7f95, 0xefb0b8, 0xfcdfdc],
  [0x6a5f8c, 0x9c90b4, 0xd5c3d0, 0xf3e6e2, 0xfffaf2],
  [0x0c2730, 0x163d3a, 0x29583d, 0x4c7a42, 0x83a050],
  [0x143635, 0x225438, 0x437837, 0x749a40, 0xa8bd5a],
  [0x43357c, 0x6654a6, 0x917acb, 0xbaa6e8, 0xe4d9fb],
].flat().map((h) => new THREE.Vector3((h >> 16) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255));

const uRamp = { value: RAMPS };

/* the five flat tones */
const RAMP_GLSL = `
uniform vec3 uRamp[35];
vec3 ramp(float kind, float t){
  int k = int(kind+.5)*5;
  vec3 c = mix(uRamp[k], uRamp[k+1], smoothstep(.20,.30,t));
  c = mix(c, uRamp[k+2], smoothstep(.39,.50,t));
  c = mix(c, uRamp[k+3], smoothstep(.60,.71,t));
  float top = (k==10 || k==15 || k==30) ? .91 : .84;   /* blossom would burn out to white */
  return mix(c, uRamp[k+4], smoothstep(top-.04,top+.07,t));
}`;

/* Near trees. Each spray turns to face the viewer and fans away from the middle of its pad, and takes one tone
   for the whole spray, so the crown reads as overlapping brush dabs rather than noise. */
const nearVertex = `
uniform float uTime; uniform vec3 uSun, uBlow; uniform sampler2D uShadow; uniform mat4 uShadowM;
in float aLeaf; in vec4 aOut; in vec4 aDir; in vec4 aInst;
out vec3 vW; out vec3 vStill; out float vTone; out float vKind; out float vBack; out float vTint;
${NOISE_GLSL}
float sunAt(vec3 w){
  vec4 p = uShadowM*vec4(w,1.); vec3 c = p.xyz/p.w;
  if(c.x<0.||c.x>1.||c.y<0.||c.y>1.||c.z>1.) return 1.;
  float s = 0.;
  for(int i=0;i<4;i++){
    vec2 o = (vec2(float(i%2), float(i/2))-.5)*.0060;
    s += smoothstep(-.0035, .0015, textureLod(uShadow, c.xy+o, 0.).r - c.z + .002);
  }
  return s/4.;
}
void main(){
  vec3 centre = (modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
  float size = length(instanceMatrix[0].xyz), seed = aInst.z;
  float gust = vn(centre.xz*.13 - uTime*vec2(.45,.2));
  vec3 still = centre;   /* light and colour belong to where it rests: taken from where the wind has it, they would flicker */
  centre += vec3(1.,0.,.45)*(gust-.36)*.22*min(1.,size*1.8) + vec3(0.,1.,0.)*sin(uTime*1.9 + centre.x*.9 + centre.z*.7)*.018*min(1.,size*1.8);
  centre.xz += uBlow.xy*uBlow.z*(.10 + .07*sin(dot(still.xz,uBlow.xy)*.9 - uTime*6.))*min(1.,size*1.8);
  vec3 cv = (viewMatrix*vec4(centre,1.)).xyz;
  vec3 od = mat3(viewMatrix)*aDir.xyz;
  float a = atan(od.y-.30, od.x+.0001) + (seed-.5)*1.1 + sin(uTime*2.3+seed*40.)*.10*(.25+gust) + sin(uTime*9.+seed*40.)*.09*uBlow.z;
  vec2 r = vec2(cos(a), sin(a));
  vec3 off = vec3(position.x*r.x - position.y*r.y, position.x*r.y + position.y*r.x, position.z)*size;
  vec3 vp = cv + off;
  vW = centre + transpose(mat3(viewMatrix))*off;
  vStill = vec3(vec2(still.x+still.z, still.y) + position.xy*size, 0.);

  vec3 N = normalize(aOut.xyz);
  float sh = sunAt(still + uSun*aDir.w);
  float t = .08 + .70*(dot(N,uSun)*.5+.5) + .20*aInst.y;
  t *= mix(.60,1.04,sh) * mix(.44,1.04,aOut.w);
  vTone = t + (seed-.5)*.13 + position.x*.14 + (aLeaf-.5)*.05;
  vec3 V = normalize(cameraPosition - still);
  vBack = pow(max(dot(-V, uSun*vec3(1.,.5,-1.)),0.),4.)*aOut.w;
  vKind = aInst.w; vTint = aInst.x;
  gl_Position = projectionMatrix*vec4(vp,1.);
  /* which spray lies over which is settled at rest too, or overlapping ones would swap places in the breeze */
  vec4 q = projectionMatrix*vec4((viewMatrix*vec4(still,1.)).xyz + vec3(0.,0.,off.z), 1.);
  gl_Position.z = q.z/q.w*gl_Position.w;
}`;

const nearFragment = `
uniform float uClipY;
in vec3 vW; in vec3 vStill; in float vTone; in float vKind; in float vBack; in float vTint; out vec4 o;
${NOISE_GLSL}${LIGHT_GLSL}${RAMP_GLSL}
void main(){
  if(vW.y < uClipY) discard;
  /* the tip of each dab catches a little more light, and a slow wash keeps large areas from going flat */
  vec3 b = dabs(vStill.xy/3.1, 2.2);
  float t = vTone + b.x*.22;
  vec3 c = ramp(vKind, t);
  c *= vec3(1.+vTint*.07+b.y*.10, 1., 1.-vTint*.07-b.y*.10);
  c += uRamp[int(vKind+.5)*5+4]*vec3(1.,.95,.55)*vBack*.34;   /* the sun shining through */
  o = vec4(haze(c, vW), 0.);
}`;

/* distant trees: fixed geometry, no shadow lookup */
const farVertex = `
uniform float uTime;
in float aLeaf; in vec4 aOut; in vec4 aInst;
out vec3 vW; out vec2 vStill; out vec3 vN; out float vAo; out float vLeaf; out float vKind; out float vTint;
${NOISE_GLSL}
void main(){
  mat4 m = modelMatrix*instanceMatrix;
  vec4 w = m*vec4(position,1.);
  vec3 root = instanceMatrix[3].xyz; vStill = vec2(w.x+w.z*.7, w.y+w.z*.2);
  float gust = vn(root.xz*.13 - uTime*vec2(.45,.2));
  w.xyz += vec3(1.,0.,.45)*(gust-.36)*.09*max(position.y+.6,0.);
  vW = w.xyz;
  vN = normalize(mat3(instanceMatrix)*aOut.xyz);
  vAo = aOut.w; vLeaf = aLeaf; vKind = aInst.w; vTint = aInst.x;
  gl_Position = projectionMatrix*viewMatrix*w;
}`;

const farFragment = `
uniform float uClipY;
in vec3 vW; in vec2 vStill; in vec3 vN; in float vAo; in float vLeaf; in float vKind; in float vTint; out vec4 o;
${NOISE_GLSL}${LIGHT_GLSL}${RAMP_GLSL}
void main(){
  if(vW.y < uClipY) discard;
  vec3 b = dabs(vStill/7., 3.);
  float t = (.10 + .82*(dot(normalize(vN),uSun)*.5+.5)) * mix(.48,1.03,vAo) + (vLeaf-.5)*.10 + vTint*.05 + b.x*.15;
  vec3 c = ramp(vKind, t) * vec3(1.+vTint*.09, 1., 1.-vTint*.09);
  o = vec4(haze(c, vW), 0.);
}`;

function build(positions, leaf, index, extra = {}, more = []) {
  const g = new THREE.BufferGeometry();
  if (more.length) plainer(g, index, more);
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(leaf, 1));
  for (const [name, [array, size]] of Object.entries(extra)) g.setAttribute(name, new THREE.Float32BufferAttribute(array, size));
  g.setIndex(index);
  return g;
}

/* Far off, and in the water, a leaf is hardly a dot across: there each is one triangle as large as its two were, and the
   patch behind them has half the corners. These plain shapes follow the fine ones in the same list (focus chooses) */
const plainer = (g, idx, more) => { g.userData.fine = idx.length; g.userData.plain = more.length; idx.push(...more); };

/* the underpainting of a dab: one ragged patch of colour behind the strokes, so no specks of sky show between them */
function under(R, pos, leaf, idx, wide, high, t, n = small ? 12 : 26) {
  const at = pos.length / 3;
  pos.push(0, 0, -0.04); leaf.push(t);
  for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, q = (k % 2 ? 0.74 : 1.04) + R() * 0.16; pos.push(Math.cos(a) * wide * q, Math.sin(a) * high * q, -0.04); leaf.push(t); idx.push(at, at + 1 + k, at + 1 + ((k + 1) % n)); }
}

/* a dab of foliage reaching toward +x, about one unit across: many small leaves, each just a pointed stroke */
function leafSpray(seed) {
  const R = rng(seed), pos = [], leaf = [], idx = [], more = [];
  under(R, pos, leaf, idx, 0.36, 0.30, -0.4);
  if (!small) under(rng(seed + 90), pos, leaf, more, 0.36, 0.30, -0.4, 14);
  for (let i = 0; i < (small ? 18 : 27); i++) {
    const f = R() * 2 - 1, out = Math.sqrt(R()), spread = f * (1.9 - out * 0.9), bx = -0.42 + Math.cos(spread) * out * 0.62, by = Math.sin(spread) * out * 0.50;
    const dir = spread * 0.75 + (R() - 0.5) * 1.1, len = (0.20 + R() * 0.12) * (small ? 1.2 : 1), wide = len * (0.20 + R() * 0.07), c = Math.cos(dir), s = Math.sin(dir), z = (0.5 - out) * 0.16 + R() * 0.03, t = R(), base = pos.length / 3;
    for (const [u, v] of [[0, 0], [0.42, 1], [1, 0], [0.5, -1]]) { pos.push(bx + c * u * len - s * v * wide, by + s * u * len + c * v * wide, z); leaf.push(t); }
    idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    if (!small) {
      for (const [u, v] of [[0.06, 1], [1.06, 0], [0.06, -1]]) { pos.push(bx + c * u * len - s * v * wide, by + s * u * len + c * v * wide, z); leaf.push(t); }
      more.push(base + 4, base + 6, base + 5);
    }
  }
  return build(pos, leaf, idx, {}, more);
}

/* a knot of five-petalled blossoms, ragged toward +x */
function blossomSpray(seed, far = false) {
  const R = rng(seed), pos = [], leaf = [], idx = [], more = [];
  if (far) {
    under(R, pos, leaf, idx, 0.31, 0.235, -0.5);
    if (!small) under(rng(seed + 90), pos, leaf, more, 0.31, 0.235, -0.5, 14);
    /* the same knot from a distance: fewer, larger blossoms, each a plain star */
    for (let i = 0; i < 9; i++) {
      const a = i * 2.39996 + R() * 0.6, r = Math.sqrt((i + 0.4) / 9), x = Math.cos(a) * r * 0.40, y = Math.sin(a) * r * 0.30, z = (0.3 - r * r * 0.3) * 0.3, size = 0.15 + R() * 0.05, spin = R() * 6.28, t = R(), base = pos.length / 3;
      for (let k = 0; k < 10; k++) { const p = spin + k * 0.62832, q = size * (k % 2 ? 0.62 : 1.06); pos.push(x + Math.cos(p) * q, y + Math.sin(p) * q * 0.85, z); leaf.push(t); }
      for (let k = 1; k < 9; k++) idx.push(base, base + k, base + k + 1);
      if (small) continue;
      for (let k = 0; k < 5; k++) { const p = spin + k * 1.25664, q = size * 0.9; pos.push(x + Math.cos(p) * q, y + Math.sin(p) * q * 0.85, z); leaf.push(t); }
      for (let k = 1; k < 4; k++) more.push(base + 10, base + 10 + k, base + 11 + k);
    }
    return build(pos, leaf, idx, {}, more);
  }
  under(R, pos, leaf, idx, 0.31, 0.235, -0.5);
  for (let i = 0; i < 15; i++) {
    const a = i * 2.39996 + R() * 0.6, r = Math.sqrt((i + 0.4) / 15);
    const x = Math.cos(a) * r * 0.40, y = Math.sin(a) * r * 0.30, z = (0.3 - r * r * 0.3) * 0.3 + (R() - 0.5) * 0.08;
    const size = 0.085 + R() * 0.055 - r * 0.02, spin = R() * 6.28, t = R(), squeeze = 0.7 + R() * 0.3;
    const push = (u, v) => { pos.push(x + u, y + v * squeeze, z); leaf.push(t); };
    const centre = pos.length / 3;
    push(0, 0);
    for (let k = 0; k < 5; k++) {
      const p = spin + (k * Math.PI * 2) / 5, base = pos.length / 3;
      push(Math.cos(p - 0.68) * size * 0.80, Math.sin(p - 0.68) * size * 0.80);
      push(Math.cos(p - 0.20) * size * 1.18, Math.sin(p - 0.20) * size * 1.18);
      push(Math.cos(p + 0.20) * size * 1.18, Math.sin(p + 0.20) * size * 1.18);
      push(Math.cos(p + 0.68) * size * 0.80, Math.sin(p + 0.68) * size * 0.80);
      idx.push(centre, base, base + 1, centre, base + 1, base + 2, centre, base + 2, base + 3);
    }
  }
  return build(pos, leaf, idx);
}

/* Far off a tree is its own picture, painted once from many sides (treePictures) and set up as a card that turns to the viewer.
   What is kept in it is not colour but how each leaf lies, so light, mist and wind treat it as they do the tree itself. It shows
   the side that faced the viewer when it took the tree's place, and keeps it, and the light on it, however the viewer moves */
const YAWS = 24, CELL = small ? 112 : 160, looks = [], uLookA = { value: null }, uLookB = { value: null };
const cardVertex = `
uniform float uTime; uniform vec3 uShape[6];
in vec4 aAt; in vec4 aHow;
out vec3 vW; out vec2 vStill; out vec2 vUv; out vec3 vSide; out float vKind; out float vTint;
${NOISE_GLSL}
void main(){
  float row = floor(aHow.x/32.), col = aHow.x - row*32., a = aHow.y; vec3 shape = uShape[int(row+.5)];   /* half as wide, half as high, its middle */
  vec3 to = vec3(cameraPosition.x-aAt.x, 0., cameraPosition.z-aAt.z); to /= max(length(to), .01);
  vec2 q = position.xy*shape.xy*aAt.w + vec2(0., shape.z*aAt.w);
  vec3 w = aAt.xyz + vec3(to.z*q.x, q.y, -to.x*q.x);
  vStill = vec2((cos(a) - sin(a)*.7)*q.x + aAt.x + aAt.z*.7, w.y + (aAt.z - sin(a)*q.x)*.2);
  float gust = vn(aAt.xz*.13 - uTime*vec2(.45,.2)), up = mod(row,2.) > .5 ? 1.8 : .95;
  w += vec3(1.,0.,.45)*(gust-.36)*.09*max(q.y/(aAt.w*up)+.6, 0.);
  vW = w; vSide = vec3(sin(a), cos(a), 0.); vTint = aHow.z; vKind = aHow.w;
  vUv = (vec2(col,row) + position.xy*.5+.5)/vec2(${YAWS}., 6.);
  gl_Position = projectionMatrix*viewMatrix*vec4(w,1.);
  vec4 near = projectionMatrix*viewMatrix*vec4(w + to*aAt.w*.45, 1.);   /* it hides what its middle would, not what the card cuts through */
  gl_Position.z = near.z/near.w*gl_Position.w;
}`;
const cardFragment = `
uniform float uClipY; uniform sampler2D uLookA, uLookB;
in vec3 vW; in vec2 vStill; in vec2 vUv; in vec3 vSide; in float vKind; in float vTint; out vec4 o;
${NOISE_GLSL}${LIGHT_GLSL}${RAMP_GLSL}
void main(){
  vec4 A = texture(uLookA, vUv, -.6); vec3 B = texture(uLookB, vUv, -.6).rgb;
  if(vW.y < uClipY) discard;
  if(A.a < (uClipY > -1. ? .5 : .1)) discard;
  vec3 n = A.rgb/A.a*2.-1.; B /= A.a;
  vec3 N = vec3(vSide.y,0.,-vSide.x)*n.x + vec3(0.,1.,0.)*n.y + vec3(vSide.x,0.,vSide.y)*n.z;
  vec3 b = dabs(vStill/7., 3.);
  float t = (.10 + .82*(dot(normalize(N),uSun)*.5+.5)) * mix(.48,1.03,B.r*1.25) + (B.g-.5)*.10 + vTint*.05 + b.x*.15;
  vec3 c = ramp(vKind, t) * vec3(1.+vTint*.09, 1., 1.-vTint*.09);
  o = vec4(haze(c, vW), A.a);   /* how much of the dot is covered; what is kept there is none, as with all leaves */
}`;
export function treePictures(renderer) {
  /* row by row on a small sheet with soft edges, and from there to where they are kept */
  const target = new THREE.WebGLRenderTarget(YAWS * CELL, 6 * CELL, { count: 2, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const sheet = new THREE.WebGLRenderTarget(YAWS * CELL, CELL, { count: 2, samples: 4 }), scene = new THREE.Scene(), whole = new THREE.Scene(), cam = new THREE.Camera(), old = renderer.getRenderTarget(), clears = renderer.autoClear;
  const copy = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { uA: { value: sheet.textures[0] }, uB: { value: sheet.textures[1] }, uUp: { value: 0 } },
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'uniform sampler2D uA, uB; uniform int uUp; layout(location=0) out vec4 a; layout(location=1) out vec4 b; void main(){ ivec2 p = ivec2(gl_FragCoord.xy) - ivec2(0, uUp); a = texelFetch(uA, p, 0); b = texelFetch(uB, p, 0); }' }));
  copy.frustumCulled = false;
  whole.add(copy);
  for (const k of looks) {
    const g = new THREE.InstancedBufferGeometry();
    for (const name of ['position', 'aLeaf', 'aOut']) g.setAttribute(name, k.geo.attributes[name]);
    g.setIndex(k.geo.index);
    g.setDrawRange(0, k.geo.userData.fine || Infinity);
    g.instanceCount = YAWS;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { uFat: { value: k.fat }, uShape: { value: k.shape } },
      vertexShader: `uniform vec3 uFat, uShape; in float aLeaf; in vec4 aOut; out vec3 vN; out vec2 vHow;
        void main(){ float a = float(gl_InstanceID)*${(2 * Math.PI / YAWS).toFixed(6)}; vec3 to = vec3(sin(a),0.,cos(a)), r = vec3(to.z,0.,-to.x), p = position*uFat, n = normalize(aOut.xyz*uFat);
          vN = vec3(dot(n,r), n.y, dot(n,to)); vHow = vec2(aOut.w*.8, aLeaf);
          vec2 q = vec2(dot(p,r), p.y-uShape.z)/uShape.xy*.5+.5;
          gl_Position = vec4((vec2(float(gl_InstanceID), 0.) + q)/vec2(${YAWS}.,1.)*2.-1., -dot(p,to)/4., 1.); }`,
      fragmentShader: 'in vec3 vN; in vec2 vHow; layout(location=0) out vec4 a; layout(location=1) out vec4 b; void main(){ a = vec4(normalize(vN)*.5+.5, 1.); b = vec4(vHow, 0., 1.); }' }));
    m.frustumCulled = false;
    scene.clear().add(m);
    renderer.autoClear = true;
    renderer.setRenderTarget(sheet);
    renderer.render(scene, cam);
    renderer.autoClear = false;
    target.viewport.set(0, k.row * CELL, YAWS * CELL, CELL);
    copy.material.uniforms.uUp.value = k.row * CELL;
    renderer.setRenderTarget(target);
    renderer.render(whole, cam);
    m.material.dispose();
  }
  renderer.autoClear = clears;
  renderer.setRenderTarget(old);
  sheet.dispose();
  copy.material.dispose();
  [uLookA.value, uLookB.value] = target.textures;
}

/* blossom is drawn petal by petal only close by, and plainly everywhere else and in the water's reflection */
export const lean = { on: false };   /* a card that cannot keep up is given the plain shapes sooner */
const woodlots = [], knots = [], heaps = [], both = [];   /* heaps: on a phone, leaves of which the water and far-off places show only some. both: leaves with a fine and a plain shape */
export function focus(camera, mirrored) {   /* no camera: everything in full, for the shadows */
  for (const k of woodlots) {
    const far = !!camera && camera.position.distanceTo(k.ball.center) - k.ball.radius > (mirrored ? 45 : 85) * (lean.on ? 0.7 : 1);
    k.cards.visible = far;
    k.mesh.visible = !far;
    if (!camera) continue;
    if (far && (mirrored ? !k.set : !k.shown)) { k.face(camera.position); k.set = true; }
    if (!mirrored) k.shown = far;
    else if (!far) k.set = false;
  }
  if (!camera) {
    sight();
    for (const { g } of both) g.setDrawRange(0, g.userData.fine);
    for (const { g } of heaps) g.setDrawRange(0, Infinity);
    return;
  }
  for (const { mesh, g, from } of both) {
    const s = mesh.boundingSphere, { fine, plain } = g.userData;
    if (mirrored || camera.position.distanceTo(s.center) - s.radius > (lean.on ? from * 0.3 : from)) g.setDrawRange(fine, plain);
    else g.setDrawRange(0, fine);
  }
  for (const { mesh, g, n, far } of heaps) {
    const s = mesh.boundingSphere, few = mirrored || !far && camera.position.distanceTo(s.center) - s.radius > 32;
    g.setDrawRange(0, few ? Math.round(n * 0.2) * 3 : Infinity);   /* in whole triangles */
  }
  for (const k of knots) {
    k.fine.visible = !mirrored && camera.position.distanceTo(k.ball.center) - k.ball.radius < (small ? 4 : 7);
    k.plain.visible = !k.fine.visible;
  }
}

/* foliage for the near trees: pads are {p, r, mass, massR, kind, lod} */
let nearMat = null;
export function clumpFoliage(clumps, seed = 0) {
  const R = rng(23 + seed * 7);
  const variants = { leaf: [1, 2, 3, 4].map((s) => ({ geo: leafSpray(s), list: [] })), blossom: [5, 6, 7, 8].map((s) => ({ geo: blossomSpray(s), far: blossomSpray(s, true), list: [] })) };
  const dir = new THREE.Vector3(), big = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), o = new THREE.Object3D();
  for (const k of clumps) {
    const blossom = k.kind === 'pink' || k.kind === 'pale' || k.kind === 'wisteria';
    const scale = k.leaf || (blossom ? 0.66 : 0.82) * Math.min(1.25, Math.max(0.7, 0.55 + k.r * 0.45)) / Math.sqrt(k.lod);
    const n = k.n || Math.round(((blossom ? 34 : 30) * k.r * k.r + 9) * k.lod), tint = R() * 2 - 1;
    for (let j = 0; j < n; j++) {
      do dir.set(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1); while (dir.lengthSq() > 1 || dir.lengthSq() < 0.05);
      dir.normalize();
      if (dir.y < -0.25 && R() < 0.7) dir.y *= -1;   /* domed above, flat below */
      const inner = j % 5 === 0, rad = k.r * (inner ? 0.30 + R() * 0.30 : 0.78 + R() * 0.26);
      const p = new THREE.Vector3(k.p.x + dir.x * rad * 1.12, k.p.y + Math.max(dir.y * rad * 0.76, -k.r * 0.34), k.p.z + dir.z * rad * 1.12);
      /* light follows the whole billow first, the pad second */
      big.set(p.x - k.mass.x, (p.y - k.mass.y) * 1.35, p.z - k.mass.z).divideScalar(k.massR);
      const out = Math.min(1, big.length());
      big.normalize().multiplyScalar(0.55).addScaledVector(dir, 0.75).normalize();
      const ao = Math.min(1, Math.max(0, (inner ? 0.15 : 0.45) + out * 0.45 + dir.y * 0.20));
      o.position.copy(p);
      o.quaternion.setFromUnitVectors(Z, dir);
      o.rotateZ(R() * 6.3);
      o.scale.setScalar(scale * (inner ? 1.2 : 0.8 + R() * 0.4));
      o.updateMatrix();
      const set = blossom ? variants.blossom : variants.leaf;
      set[Math.floor(R() * set.length)].list.push({ m: o.matrix.clone(), out: [big.x, big.y, big.z, ao], dir: [dir.x, dir.y, dir.z, k.r * 1.1], inst: [tint, dir.y, R(), KIND[k.kind]] });
    }
  }
  const mat = (nearMat ||= material(nearVertex, nearFragment, { uRamp }, { side: THREE.DoubleSide }));
  const group = new THREE.Group();
  const box = new THREE.Box3(), big1 = Math.min(1, Math.max(...clumps.map((k) => (k.leaf ? k.leaf / 0.7 : 1))));   /* the leaves of potted plants and vines are smaller: gone plain sooner */
  for (const k of clumps) box.expandByPoint(k.p);
  const ball = box.getBoundingSphere(new THREE.Sphere());
  ball.radius += 3;
  for (const v of [...variants.leaf, ...variants.blossom]) {
    if (!v.list.length) continue;
    const mesh = new THREE.InstancedMesh(v.geo, mat, v.list.length);
    const arrays = { aOut: 'out', aDir: 'dir', aInst: 'inst' };
    for (const [name, key] of Object.entries(arrays)) {
      const data = new Float32Array(v.list.length * 4);
      v.list.forEach((s, i) => data.set(s[key], i * 4));
      v.geo.setAttribute(name, new THREE.InstancedBufferAttribute(data, 4));
    }
    v.list.forEach((s, i) => mesh.setMatrixAt(i, s.m));
    mesh.boundingSphere = ball;
    group.add(mesh);
    if (small && !v.far) heaps.push({ mesh, g: v.geo, n: v.geo.index.count });
    if (v.geo.userData.plain) both.push({ mesh, g: v.geo, from: 40 * big1 });
    if (v.far) {
      for (const name of Object.keys(arrays)) v.far.setAttribute(name, v.geo.attributes[name]);
      const plain = new THREE.InstancedMesh(v.far, mat, v.list.length);
      if (small) heaps.push({ mesh: plain, g: v.far, n: v.far.index.count });
      else both.push({ mesh: plain, g: v.far, from: 32 * big1 });
      plain.instanceMatrix = mesh.instanceMatrix;
      plain.boundingSphere = ball;
      mesh.visible = false;
      group.add(plain);
      knots.push({ fine: mesh, plain, ball });
    }
  }
  return group;
}

/* distant broadleaf: a heap of lobes, each thick with small pointed leaves, one unit in radius. leaf: how long each is */
function farCrown(seed, n, leafSize) {
  const R = rng(seed), pos = [], leaf = [], idx = [], out = [], more = [];
  const lobes = [[0, 0.1, 0, 0.72], [0.66, -0.2, 0.15, 0.46], [-0.62, -0.12, -0.2, 0.5], [0.1, 0.66, 0.05, 0.5], [-0.12, -0.18, 0.64, 0.46], [0.2, -0.2, -0.64, 0.45], [-0.42, 0.42, 0.34, 0.4], [0.46, 0.36, -0.3, 0.4], [0.42, 0.22, 0.5, 0.36], [-0.3, 0.3, -0.52, 0.38]];
  const d = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), big = new THREE.Vector3();
  const share = lobes.map((l) => l[3] ** 2), all = share.reduce((x, y) => x + y, 0);
  for (let i = 0; i < n; i++) {
    let pick = R() * all, j = 0;
    while ((pick -= share[j]) > 0 && j < lobes.length - 1) j++;
    const L = lobes[j];
    do d.set(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1); while (d.lengthSq() > 1 || d.lengthSq() < 0.05);
    d.normalize();
    const rad = L[3] * (0.80 + R() * 0.28);
    const x = L[0] + d.x * rad, y = L[1] + d.y * rad * 0.85, z = L[2] + d.z * rad;
    /* they hang outward and a little down */
    a.set(R() - 0.5, R() - 0.5, R() - 0.5).addScaledVector(d, 0.35).setY(a.y - 0.25).cross(d).cross(d).normalize().multiplyScalar(leafSize * (0.8 + R() * 0.5));
    b.crossVectors(d, a).multiplyScalar(0.42);
    const base = pos.length / 3, t = R();
    big.set(x, y * 1.2, z).normalize().multiplyScalar(0.8).add(d).normalize();
    const ao = Math.min(1, Math.max(0, 0.42 + d.y * 0.34 + Math.hypot(x, y, z) * 0.3 + y * 0.12));
    const k = d.clone().multiplyScalar(leafSize * 0.35);
    for (const v of [[x - a.x, y - a.y, z - a.z], [x + b.x + k.x, y + b.y + k.y, z + b.z + k.z], [x + a.x, y + a.y, z + a.z], [x - b.x + k.x, y - b.y + k.y, z - b.z + k.z]]) {
      pos.push(...v);
      leaf.push(t);
      out.push(big.x, big.y, big.z, ao);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    if (small) continue;
    for (const [u, w] of [[-0.88, 1], [1.12, 0], [-0.88, -1]]) { pos.push(x + a.x * u + b.x * w, y + a.y * u + b.y * w, z + a.z * u + b.z * w); leaf.push(t); out.push(big.x, big.y, big.z, ao); }
    more.push(base + 4, base + 5, base + 6);
  }
  return build(pos, leaf, idx, { aOut: [out, 4] }, more);
}

/* distant fir: skirts of drooping needles, each with a ragged hem, one above the other; two units tall */
function fir(seed, tiers, teeth) {
  const R = rng(seed), pos = [], leaf = [], idx = [], odd = [], out = [];
  for (let k = 0; k < tiers; k++) {
    const f = k / (tiers - 1), top = -0.52 + f * 1.44, reach = 0.72 * (1 - f) ** 0.9 + 0.07, drop = 0.46 * (1 - f * 0.45), n = Math.max(7, Math.round(teeth * (1 - f * 0.55))), spin = R() * 6.28;
    const put = (a, r, y, up, ao, t) => { const c = Math.cos(a), s = Math.sin(a); pos.push(c * r, y, s * r); leaf.push(t); out.push(c * 0.8, up, s * 0.8, ao); return pos.length / 3 - 1; };
    for (let i = 0; i < n; i++) {   /* every tooth is one bough: narrow at the trunk, wide at its middle, pointed at its tip */
      const a = spin + ((i + (R() - 0.5) * 0.35) / n) * Math.PI * 2, half = (Math.PI / n) * 1.28, len = reach * (0.82 + R() * 0.34), t = R(), sag = drop * (0.85 + R() * 0.3);
      const root = put(a, reach * 0.06, top + 0.05, 0.9, 0.05, t), l = put(a - half, len * 0.60, top - sag * 0.52, 0.5, 0.42, t), m = put(a, len * 0.58, top - sag * 0.34, 0.75, 0.62, t), r = put(a + half, len * 0.60, top - sag * 0.52, 0.5, 0.42, t);
      const l2 = put(a - half * 0.62, len * 0.84, top - sag * 0.92, 0.45, 0.85, t), r2 = put(a + half * 0.62, len * 0.84, top - sag * 0.92, 0.45, 0.85, t), tip = put(a, len, top - sag, 0.6, 1.05, t);
      (small && i % 2 ? odd : idx).push(root, m, l, root, r, m, l, m, l2, m, r, r2, l2, m, tip, m, r2, tip);
    }
  }
  idx.push(...odd);   /* every other bough last, so that they can be left out (focus) */
  return build(pos, leaf, idx, { aOut: [out, 4] });
}

/* trees = {x, y, z, s, pine, kind, detail}; detail 2 stands near the walk, 1 on the slopes, 0 on the ridge */
export function farTrees(trees) {
  const R = rng(41);
  const mat = material(farVertex, farFragment, { uRamp }, { side: THREE.DoubleSide });
  const group = new THREE.Group();
  const o = new THREE.Object3D();
  const add = (geo, list, place, matl) => {
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(geo, matl, list.length);
    list.forEach((t, i) => { place(t); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); });
    mesh.computeBoundingSphere();
    mesh.boundingSphere.radius += 1;   /* and room to sway */
    if (small && geo.userData.heap) heaps.push({ mesh, g: geo, n: geo.index.count, far: true });
    if (geo.userData.plain) both.push({ mesh, g: geo, from: geo.userData.from });
    group.add(mesh);
    return mesh;
  };
  /* wood by wood, so that those out of sight cost nothing */
  const woods = (list, size) => {
    const cells = new Map();
    list.forEach((t, i) => { const key = `${Math.floor(t.x / size)},${Math.floor(t.z / size)}`; (cells.get(key) || cells.set(key, []).get(key)).push(i); });
    return [...cells.values()];
  };
  const card = new THREE.PlaneGeometry(2, 2), shapes = [], cardMat = material(cardVertex, cardFragment, { uRamp, uLookA, uLookB, uShape: { value: shapes } }, { side: THREE.DoubleSide, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor });
  for (const detail of [0, 1, 2]) {
    for (const pine of [false, true]) {
      const list = trees.filter((t) => t.pine === pine && t.detail === detail);
      const geo = pine ? fir(11 + detail, [6, 9, small ? 10 : 12][detail], [9, 15, small ? 16 : 21][detail]) : farCrown(13 + detail, (small ? [100, 560, 1300] : [130, 900, 2700])[detail], (small ? [0.19, 0.105, 0.077] : [0.17, 0.085, 0.056])[detail]);
      if (!detail && !pine) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 1.06, p.getY(i) * 1.06, p.getZ(i) * 1.06); }
      const tint = list.map(() => R() * 2 - 1), turn = list.map(() => R() * 6.3);
      const fat = pine ? new THREE.Vector3(0.9, 1.8, 0.9) : new THREE.Vector3(1, 0.95, 1), row = detail * 2 + (pine ? 1 : 0), p = geo.attributes.position;
      let wide = 0, low = 9, high = -9;
      for (let i = 0; i < p.count; i++) { wide = Math.max(wide, Math.hypot(p.getX(i), p.getZ(i)) * fat.x); low = Math.min(low, p.getY(i) * fat.y); high = Math.max(high, p.getY(i) * fat.y); }
      shapes[row] = new THREE.Vector3(wide * 1.15, (high - low) * 0.575, (high + low) / 2);   /* and a clear edge, so that no tree shows in its neighbour's picture */
      looks.push({ geo, fat, row, shape: shapes[row] });
      for (const part of woods(list, detail ? 32 : 65)) {
        const own = new THREE.BufferGeometry(), inst = new Float32Array(part.length * 4);
        for (const name of Object.keys(geo.attributes)) own.setAttribute(name, geo.attributes[name]);
        own.setIndex(geo.index);
        own.userData = { ...geo.userData, heap: pine || detail > 0, from: [9999, 50, 40][detail] };
        part.forEach((i, k) => inst.set([tint[i], 0, 0, KIND[list[i].kind]], k * 4));
        own.setAttribute('aInst', new THREE.InstancedBufferAttribute(inst, 4));
        const whole = add(own, part, (i) => {
          const t = list[i];
          o.position.set(t.x, t.y + t.s * (pine ? 1.55 : 1.15), t.z);
          o.scale.set(t.s * (pine ? 0.9 : 1), t.s * (pine ? 1.8 : 0.95), t.s * (pine ? 0.9 : 1));
          o.rotation.set(0, turn[i], 0);
        }, mat);
        const cards = new THREE.InstancedBufferGeometry(), at = new Float32Array(part.length * 4), how = new Float32Array(part.length * 4), step = (2 * Math.PI) / YAWS;
        cards.setAttribute('position', card.attributes.position);
        cards.setIndex(card.index);
        const face = (eye) => {
          part.forEach((i, k) => {
            const side = ((Math.round((Math.atan2(eye.x - list[i].x, eye.z - list[i].z) - turn[i]) / step) % YAWS) + YAWS) % YAWS;
            how[k * 4] = row * 32 + side;
            how[k * 4 + 1] = side * step + turn[i];
          });
          cards.attributes.aHow.needsUpdate = true;
        };
        part.forEach((i, k) => {
          const t = list[i];
          at.set([t.x, t.y + t.s * (pine ? 1.55 : 1.15), t.z, t.s], k * 4);
          how.set([0, 0, tint[i], KIND[t.kind]], k * 4);
        });
        cards.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4));
        cards.setAttribute('aHow', new THREE.InstancedBufferAttribute(how, 4));
        cards.instanceCount = part.length;
        cards.boundingSphere = whole.boundingSphere;
        const pictures = new THREE.Mesh(cards, cardMat);
        woodlots.push({ mesh: whole, cards: pictures, face, ball: whole.boundingSphere });
        group.add(pictures);
      }
    }
  }
  const trunk = new THREE.CylinderGeometry(0.07, 0.13, 1, 6);
  trunk.translate(0, 0.5, 0);
  add(trunk, trees.filter((t) => t.detail > 0), (t) => {
    o.position.set(t.x, t.y - 0.2, t.z);
    o.scale.set(t.s, t.s * 1.05, t.s);
    o.rotation.set(0, 0, 0);
  }, material(
    `out vec3 vW; void main(){ vec4 w = modelMatrix*instanceMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    `uniform float uClipY; in vec3 vW; out vec4 o; ${NOISE_GLSL}${LIGHT_GLSL}
     void main(){ if(vW.y < uClipY) discard; o = vec4(haze(vec3(.24,.17,.15)*(.85+.3*vn(vW.xy*9.)), vW), 0.); }`));
  return group;
}
