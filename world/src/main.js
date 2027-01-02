/* Scene assembly, the walk between the page's sections, and a frame loop that leaves the graphics card mostly idle.
   ?still renders only when asked (window.show / window.look), for checking the picture without running a loop. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { U, SUN, SKY_BOX, material, cut, small, breath, typefaces, reletter } from './shared.js';
import { ground, sky, woodland } from './land.js';
import { massif, forestRidge } from './mountains.js';
import { clouds, skyName } from './clouds.js';
import { farTrees, treePictures, focus, lean } from './foliage.js';
import { sights, sight, stretch } from './sight.js';
import { props } from './props.js';
import { grass, tufts, flowers, petals } from './life.js';
import { butterflies } from './butterflies.js';
import { STOPS, homes } from './stops.js';
import { water, shown } from './water.js';
import { breeze } from './breeze.js';
import { solids } from './solids.js';
import { story } from './story.js';
import { play } from './play.js';
import { gouache, drifts, shadowReach, openSky } from './gouache.js';

const root = document.documentElement, valley = window.valley;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const MAX_PIXELS = small ? 1280 * 720 : 1924 * 1084, DETAIL = small ? 0.6 : 1;
let scale = 1;   /* lowered if this device cannot keep up */
const least = small ? 0.64 : 0.65, LAST = small ? least : 0.5;   /* with growMat as sharp as 0.8 was without it; LAST: for a card that is too slow even then */
const query = new URLSearchParams(location.search);
const still = query.has('still');

/* the sketch is put on screen before the heavy work begins (a page opened in the background is never painted, so not for ever) */
await new Promise((go) => { requestAnimationFrame(() => setTimeout(go)); setTimeout(go, 150); });

const canvas = document.getElementById('c');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, preserveDrawingBuffer: still, powerPreference: 'default' });
} catch (e) {
  window.valleyFailed();
  throw e;
}
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.info.autoReset = false;
renderer.debug.checkShaderErrors = still;   /* asking after each shader makes the page wait for it */
const gl = renderer.getContext();
/* a value told once for a whole triangle: the same in all three corners here, so the one that costs the card nothing extra is taken */
const first = gl.getExtension('WEBGL_provoking_vertex');
first?.provokingVertexWEBGL(first.FIRST_VERTEX_CONVENTION_WEBGL);
cut.ready = !!first && !!renderer.extensions.get('WEBGL_clip_cull_distance');
const CUT = 0x3000;   /* CLIP_DISTANCE0 */
/* what is built first is not what is best painted first: near things hide far ones */
const order = (m) => m.userData.order || 0;
renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || order(a.material) - order(b.material) || a.material.id - b.material.id || a.z - b.z || a.id - b.id);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(46, 1, 0.3, 1500);
camera.layers.enableAll();
camera.layers.disable(3);   /* the windows over the words are cut last */

/* layer 0 casts shadows and shows in the water, 1 is seen directly only, 2 shows in the water but casts nothing */
const add = (obj, layer, order = 0) => { obj.traverse((o) => { o.layers.set(layer); if (o.material) o.material.userData.order = order; }); scene.add(obj); return obj; };

const SHADOW = small ? 2048 : 4096;
const shadowTarget = new THREE.WebGLRenderTarget(SHADOW, SHADOW, { format: THREE.RedFormat, depthTexture: new THREE.DepthTexture(SHADOW, SHADOW) });
const mirrorTarget = new THREE.WebGLRenderTarget(4, 4);
const sceneTarget = new THREE.WebGLRenderTarget(4, 4, { samples: 4, depthTexture: new THREE.DepthTexture(4, 4) });
const mirrorM = new THREE.Matrix4(), seenM = new THREE.Matrix4(), crop = new THREE.Matrix4();
const mirrorCam = camera.clone();
mirrorCam.layers.set(0);
mirrorCam.layers.enable(2);

/* ---- finishing the picture: soft contact shade, a little glow off bright things, fine tinted lines, smooth edges ---- */
const post = new THREE.Scene();
const postCam = new THREE.Camera();
const half = (type) => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, type });
const shadeTarget = half(), shadeSoft = half(), glowA = half(), glowB = half(), inkTarget = half(), evenTarget = half();
const uRes = { value: new THREE.Vector2() }, uNear = { value: camera.near }, uFar = { value: camera.far }, uDepth = { value: sceneTarget.depthTexture }, uColor = { value: sceneTarget.texture };
const uLens = { value: new THREE.Vector2() };   /* turns a screen place and a depth into a place before the camera */
const DEPTH = `uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar; in vec2 vUv; out vec4 o;
  float Z(vec2 uv){ float d = textureLod(uDepth, uv, 0.).r; return uNear*uFar/(uFar - d*(uFar-uNear)); }`;
const pass = (fragment, uniforms) => material(`out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }`, fragment,
  { uDepth, uRes, uNear, uFar, uColor, ...uniforms }, { depthTest: false, depthWrite: false });
/* how hemmed in each spot is by what stands near it */
const shadeMat = pass(`${DEPTH} uniform vec2 uLens;
  vec3 P(vec2 uv){ float z = Z(uv); return vec3((uv*2.-1.)*uLens*z, -z); }
  void main(){
    float z = Z(vUv);
    if(z > 70.){ o = vec4(1.); return; }
    vec2 e = 2./uRes;
    vec3 p = P(vUv), r = P(vUv+vec2(e.x,0.))-p, l = p-P(vUv-vec2(e.x,0.)), u = P(vUv+vec2(0.,e.y))-p, d = p-P(vUv-vec2(0.,e.y));
    vec3 N = normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(u.z)<abs(d.z)?u:d));
    float reach = .62, wide = clamp(reach/(z*uLens.y*2.), 3./uRes.y, .14), sum = 0.;
    /* sixteen turnings in a square of four by four, which the next pass evens out exactly: no grain is left */
    ivec2 q4 = ivec2(gl_FragCoord.xy) & 3; float turn = float((q4.x*5 + q4.y*4 + (q4.y&1)*2) & 15)/16.*6.2832;
    for(int i=0;i<12;i++){
      float a = float(i)*2.39996 + turn, k = sqrt((float(i)+.5)/12.);
      vec3 v = P(vUv + vec2(cos(a)*uRes.y/uRes.x, sin(a))*k*wide) - p;
      float d2 = dot(v,v);
      sum += max(0., dot(v,N)*inversesqrt(d2+1e-4) - .12) * (1.-smoothstep(reach*.4, reach*1.5, sqrt(d2)));
    }
    o = vec4(clamp(1.-sum/12.*2.7, 0., 1.), 0., 0., 1.);
  }`, { uLens });
const softMat = pass(`${DEPTH} uniform sampler2D uFrom; uniform vec2 uStep;
  void main(){ float z = Z(vUv), s = 0., w = 0.;
    if(z > 64.){ o = vec4(1.); return; }   /* too far off for inkMat to use it */
    for(int y=-2;y<=1;y++) for(int x=-2;x<=1;x++){ vec2 q = vUv + (vec2(x,y)+.5)*uStep; float k = exp(-abs(Z(q)-z)/(z*.02+.02)*1.5) + .001; s += textureLod(uFrom,q,0.).r*k; w += k; }
    o = vec4(vec3(s/w),1.); }`, { uFrom: { value: shadeTarget.texture }, uStep: { value: new THREE.Vector2() } });
const brightMat = pass(`uniform sampler2D uColor; uniform vec2 uStep; in vec2 vUv; out vec4 o;
  void main(){ vec3 s = vec3(0.); for(int i=0;i<4;i++) s += textureLod(uColor, vUv + (vec2(i%2,i/2)*2.-1.)*uStep, 0.).rgb*.25;
    float l = max(s.r, max(s.g, s.b)); o = vec4(s*smoothstep(.76,1.02,l), 1.); }`, { uStep: { value: new THREE.Vector2() } });
const blurMat = pass(`uniform sampler2D uFrom; uniform vec2 uStep; in vec2 vUv; out vec4 o;
  void main(){ vec3 s = textureLod(uFrom, vUv, 0.).rgb*.196; 
    s += (textureLod(uFrom, vUv+uStep*1.41, 0.).rgb + textureLod(uFrom, vUv-uStep*1.41, 0.).rgb)*.297;
    s += (textureLod(uFrom, vUv+uStep*3.29, 0.).rgb + textureLod(uFrom, vUv-uStep*3.29, 0.).rgb)*.0945;
    s += (textureLod(uFrom, vUv+uStep*5.18, 0.).rgb + textureLod(uFrom, vUv-uStep*5.18, 0.).rgb)*.0104; o = vec4(s, 1.); }`, { uFrom: { value: null }, uStep: { value: new THREE.Vector2() } });
const inkMat = pass(`${DEPTH} uniform sampler2D uColor, uShade, uGlow;
  void main(){
    vec2 px = 1./uRes;
    vec4 c = textureLod(uColor, vUv, 0.);
    float s = max(.85, uRes.y/1080.);
    vec2 X = vec2(px.x*s,0.), Y = vec2(0.,px.y*s);
    float z = Z(vUv), zl = Z(vUv-X), zr = Z(vUv+X), zd = Z(vUv-Y), zu = Z(vUv+Y);
    float lap = (abs(1./zl + 1./zr - 2./z) + abs(1./zu + 1./zd - 2./z))*z;
    float ink = smoothstep(.02,.10,lap) * (1.-smoothstep(9.,30.,z));
    if(ink > 0.) ink *= max(c.a, max(max(textureLod(uColor,vUv-X,0.).a, textureLod(uColor,vUv+X,0.).a), max(textureLod(uColor,vUv-Y,0.).a, textureLod(uColor,vUv+Y,0.).a)));
    float ao = textureLod(uShade, vUv, 0.).r;
    ao = mix(1., ao, (1.-smoothstep(28.,62.,z))*mix(.34,1.,c.a));
    vec3 col = c.rgb * mix(mix(vec3(.22,.20,.27), vec3(.50,.42,.40), c.rgb), vec3(1.), ao);   /* corners sink into a deeper note of their own colour, never grey */
    vec3 line = col*col*vec3(.62,.44,.42);                     /* each line is a darker note of the colour it edges */
    col = mix(col, line, ink*.58);
    vec3 g = textureLod(uGlow, vUv, 0.).rgb;
    col += g*vec3(1.06,1.,.88)*(1.-clamp(col,0.,1.)*.72)*.42;
    col = mix(vec3(dot(col, vec3(.299,.587,.114))), col, 1.01);
    col = mix(col, col*col*(3.-2.*col), .07);                  /* a gentle curve for depth */
    o = vec4(clamp(col,0.,1.), 1.);
  }`, { uShade: { value: shadeSoft.texture }, uGlow: { value: glowA.texture } });
/* smooth what is left of the stair-steps along edges */
const lastMat = pass(`uniform sampler2D uFrom; uniform vec2 uRes; in vec2 vUv; out vec4 o;
  float L(vec3 c){ return dot(c, vec3(.299,.587,.114)); }
  void main(){
    vec2 p = 1./uRes; vec3 m = textureLod(uFrom, vUv, 0.).rgb;
    float a = L(textureLod(uFrom, vUv+vec2(-1,-1)*p, 0.).rgb), b = L(textureLod(uFrom, vUv+vec2(1,-1)*p, 0.).rgb), c = L(textureLod(uFrom, vUv+vec2(-1,1)*p, 0.).rgb), d = L(textureLod(uFrom, vUv+vec2(1,1)*p, 0.).rgb), e = L(m);
    float lo = min(e, min(min(a,b), min(c,d))), hi = max(e, max(max(a,b), max(c,d)));
    if(hi-lo < max(.04, hi*.10)){ o = vec4(m, 1.); return; }
    vec2 dir = vec2(-((a+b)-(c+d)), (a+c)-(b+d));
    dir = clamp(dir/(min(abs(dir.x),abs(dir.y)) + max((a+b+c+d)*.03, .008)), -8., 8.)*p;
    vec3 A = .5*(textureLod(uFrom, vUv-dir/6., 0.).rgb + textureLod(uFrom, vUv+dir/6., 0.).rgb);
    vec3 B = A*.5 + .25*(textureLod(uFrom, vUv-dir*.5, 0.).rgb + textureLod(uFrom, vUv+dir*.5, 0.).rgb);
    float l = L(B);
    o = vec4(l < lo || l > hi ? A : B, 1.);
  }`, { uFrom: { value: inkTarget.texture } });
/* Where fewer dots are painted than the screen has, they are drawn out along the edges they belong to, not simply blurred.
   After "Edge Adaptive Spatial Upsampling" in AMD's FidelityFX Super Resolution 1 (MIT licence) */
const growMat = pass(`uniform sampler2D uFrom; uniform vec2 uRes; in vec2 vUv; out vec4 o;
  float L(vec3 c){ return c.g + .5*(c.r + c.b); }
  void way(inout vec2 dir, inout float len, float w, float a, float b, float c, float d, float e){
    vec2 D = vec2(d-b, e-a), m = max(abs(vec2(d-c, e-c)), abs(vec2(c-b, c-a))), l = clamp(abs(D)/max(m, 1e-5), 0., 1.);
    dir += D*w; len += dot(l, l)*w; }
  vec3 sum = vec3(0.); float all = 0.;
  void add(vec2 off, vec2 dir, vec2 len, float lob, float clp, vec3 c){
    vec2 v = vec2(dot(off, dir), dot(off, vec2(-dir.y, dir.x)))*len; float d = min(dot(v,v), clp), B = .4*d - 1., A = lob*d - 1.;
    float w = (1.5625*B*B - .5625)*A*A; sum += c*w; all += w; }
  void main(){
    vec2 p = vUv*uRes - .5, f0 = floor(p); p -= f0; ivec2 i = ivec2(f0), hi = ivec2(uRes) - 1;
    #define T(x,y) texelFetch(uFrom, clamp(i + ivec2(x,y), ivec2(0), hi), 0).rgb
    vec3 b = T(0,-1), c = T(1,-1), e = T(-1,0), f = T(0,0), g = T(1,0), h = T(2,0), q = T(-1,1), j = T(0,1), k = T(1,1), l = T(2,1), n = T(0,2), m = T(1,2);
    float bL = L(b), cL = L(c), eL = L(e), fL = L(f), gL = L(g), hL = L(h), qL = L(q), jL = L(j), kL = L(k), lL = L(l), nL = L(n), mL = L(m);
    vec2 dir = vec2(0.); float len = 0.;
    way(dir, len, (1.-p.x)*(1.-p.y), bL, eL, fL, gL, jL); way(dir, len, p.x*(1.-p.y), cL, fL, gL, hL, kL);
    way(dir, len, (1.-p.x)*p.y, fL, qL, jL, kL, nL); way(dir, len, p.x*p.y, gL, jL, kL, lL, mL);
    float r = dot(dir, dir); dir = r < 3e-5 ? vec2(1., 0.) : dir*inversesqrt(r);
    len *= .5; len *= len;
    vec2 s = vec2(1. + (1./max(abs(dir.x), abs(dir.y)) - 1.)*len, 1. - .5*len); float lob = .5 - .29*len, clp = 1./lob;
    add(vec2(0,-1)-p, dir, s, lob, clp, b); add(vec2(1,-1)-p, dir, s, lob, clp, c); add(vec2(-1,1)-p, dir, s, lob, clp, q); add(vec2(0,1)-p, dir, s, lob, clp, j);
    add(-p, dir, s, lob, clp, f); add(vec2(-1,0)-p, dir, s, lob, clp, e); add(vec2(1,1)-p, dir, s, lob, clp, k); add(vec2(2,1)-p, dir, s, lob, clp, l);
    add(vec2(2,0)-p, dir, s, lob, clp, h); add(vec2(1,0)-p, dir, s, lob, clp, g); add(vec2(1,2)-p, dir, s, lob, clp, m); add(vec2(0,2)-p, dir, s, lob, clp, n);
    o = vec4(clamp(sum/all, min(min(f,g), min(j,k)), max(max(f,g), max(j,k))), 1.);
  }`, { uFrom: { value: evenTarget.texture } });
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), inkMat);
quad.frustumCulled = false;
post.add(quad);
const run = (mat, to) => { quad.material = mat; renderer.setRenderTarget(to); renderer.render(post, postCam); };
function finish() {
  const H = uRes.value, far = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  uLens.value.set(far * camera.aspect, far);
  run(shadeMat, shadeTarget);
  run(softMat, shadeSoft);
  brightMat.uniforms.uStep.value.set(1 / H.x, 1 / H.y);
  run(brightMat, glowA);
  for (let i = 0; i < 2; i++) {   /* twice round, the second wider */
    const k = (i ? 2.1 : 1) * 4;
    blurMat.uniforms.uFrom.value = glowA.texture;
    blurMat.uniforms.uStep.value.set(k / H.x, 0);
    run(blurMat, glowB);
    blurMat.uniforms.uFrom.value = glowB.texture;
    blurMat.uniforms.uStep.value.set(0, k / H.y);
    run(blurMat, glowA);
  }
  run(inkMat, inkTarget);
  run(lastMat, grown ? evenTarget : null);
  if (grown) run(growMat, null);
}

const vec = (a) => new THREE.Vector3(...a);
const stops = STOPS.map((k) => ({ ...k, eye: vec(k.eye), aim: vec(k.aim) }));
const eye = new THREE.Vector3(), via = new THREE.Vector3(), dir = new THREE.Vector3();
const turnA = new THREE.Quaternion(), turnB = new THREE.Quaternion(), facing = new THREE.Matrix4();
/* a point out behind a view, on the level */
const back = (out, s, d) => out.subVectors(s.eye, s.aim).setY(0).normalize().multiplyScalar(d).add(s.eye);
const turnTo = (q, from, to) => q.setFromRotationMatrix(facing.lookAt(from, to, camera.up));
let progress = 0, override = null, slid = { shift: 0, rise: 0 };
let air = null, pace = 0, lastDraw = null;
let arrive = 0;   /* 1 as the page opens, a few steps back from the first view; 0 once you have walked in */

function place(p) {
  const i = Math.min(stops.length - 2, Math.max(0, Math.floor(p))), f = Math.min(1, Math.max(0, p - i));
  const a = stops[i], b = stops[i + 1], portrait = camera.aspect < 0.9, e = f * f * (3 - 2 * f);
  /* step straight back out of one place, swing along the path, and come in square to the next */
  const h = (1 - e) * (1 - e) * (1 - e), i1 = 3 * e * (1 - e) * (1 - e), i2 = 3 * e * e * (1 - e), j = e * e * e;
  back(via, a, 5);
  eye.set(0, 0, 0).addScaledVector(a.eye, h).addScaledVector(via, i1);
  back(via, b, 5);
  eye.addScaledVector(via, i2).addScaledVector(b.eye, j);
  eye.y += Math.sin(Math.PI * f) * (b.lift || 0);
  if (arrive && p < 0.5) { const k = 2 * f, steps = arrive * (1 - k * k * (3 - 2 * k)); back(via, a, 6.5 * steps); eye.add(via).sub(a.eye); eye.y += 1.3 * steps; }
  turnTo(turnA, a.eye, a.aim);
  turnTo(turnB, b.eye, b.aim);
  camera.position.copy(eye);
  camera.quaternion.slerpQuaternions(turnA, turnB, e);
  if (trip) { trip.e = aloft(camera.position, camera.quaternion, trip.k); }
  if (override) { camera.position.copy(override.eye); camera.lookAt(override.aim); }
  camera.fov = override ? override.fov : (portrait ? 64 : 46);
  /* slide the picture so the subject sits beside the card, or above it on a tall screen */
  const W = sceneTarget.width, H = sceneTarget.height;
  const shift = override ? 0 : trip ? THREE.MathUtils.lerp(trip.shift, stops[trip.to].shift, trip.e) : THREE.MathUtils.lerp(a.shift, b.shift, f);
  const rise = override ? 0 : trip ? THREE.MathUtils.lerp(trip.rise, stops[trip.to].rise || 0, trip.e) : THREE.MathUtils.lerp(a.rise || 0, b.rise || 0, f);
  slid = { shift, rise };
  camera.setViewOffset(W, H, -shift * W * (root.classList.contains('plain') ? 0 : 1), rise * H, W, H);
  camera.updateMatrixWorld();
  camera.getWorldDirection(dir);
  mirrorCam.position.set(camera.position.x, -camera.position.y, camera.position.z);
  mirrorCam.lookAt(camera.position.x + dir.x, -camera.position.y - dir.y, camera.position.z + dir.z);
  mirrorCam.updateMatrixWorld();
  mirrorCam.projectionMatrix.copy(camera.projectionMatrix);
}

/* The ways between the places are of very different lengths, and some of them turn right round. So the walk is not measured in
   parts of a way but in seconds: how long each bit takes if the view turns no faster than TURN and moves no faster than MOVE.
   Whoever goes evenly by that measure is never turned or carried too fast. BEND: how hard a bend may press to the side (metres
   a second, in a second); AIR: as MOVE, for the flights, high over the ground */
const TURN = THREE.MathUtils.degToRad(46), MOVE = 9.5, BEND = 9, AIR = 21, PARTS = 120, LEAST = 0.6;   /* LEAST: what a way takes at the very least, which also eases its two ends */
let ways = [];   /* for each place the seconds from the first to it, and on to each part of the way after it; measured anew when the places are arranged anew */
function strides(from) {
  const q = new THREE.Quaternion(), e = new THREE.Vector3(), step = new THREE.Vector3(), before = new THREE.Vector3(), each = [];
  /* measured as if you stood nowhere and were going nowhere, and all put back afterwards: the window may change in the middle of a flight */
  const was = { arrive, trip, slid, at: camera.position.clone(), turn: camera.quaternion.clone() };
  arrive = 0;
  trip = null;
  for (let k = 0, i = ways.length; k <= PARTS; k++) {
    place(i + Math.min(k / PARTS, 0.999999));
    step.subVectors(camera.position, e);
    const far = step.length(), bent = k > 1 && far > 1e-4 && before.lengthSq() > 1e-8 ? Math.sqrt(far * step.angleTo(before) / BEND) : 0;
    if (k) each.push(Math.hypot(q.angleTo(camera.quaternion) / TURN, far / MOVE, bent, LEAST / PARTS));
    before.copy(step);
    q.copy(camera.quaternion);
    e.copy(camera.position);
  }
  ({ arrive, trip, slid } = was);
  camera.position.copy(was.at);
  camera.quaternion.copy(was.turn);
  return summed(each, from);
}
/* one after another added up, and evened out first, so that it slows down ahead of a bend and not in it */
function summed(each, from = 0) {
  const list = [from], n = each.length;
  for (let k = 0; k < n; k++) {
    let sum = 0, all = 0;
    for (let d = -9; d <= 9; d++) if (k + d >= 0 && k + d < n) { const w = 10 - Math.abs(d); sum += each[k + d] * w; all += w; }
    list.push(list[k] + sum / all);
  }
  return list;
}
const measure = () => { while (ways.length < stops.length - 1) ways.push(strides(ways.at(-1)?.[PARTS] ?? 0)); };
/* from a point on the walk to its seconds, and back */
function secondsTo(p) {
  measure();
  const i = Math.min(stops.length - 2, Math.max(0, Math.floor(p))), x = Math.min(PARTS, Math.max(0, (p - i) * PARTS)), k = Math.min(PARTS - 1, Math.floor(x));
  return THREE.MathUtils.lerp(ways[i][k], ways[i][k + 1], x - k);
}
function pointAt(s) {
  measure();
  let i = 0, lo = 0, hi = PARTS;
  while (i < ways.length - 1 && s > ways[i][PARTS]) i++;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (ways[i][mid] <= s) lo = mid; else hi = mid; }
  return i + Math.min(1, Math.max(0, (lo + (s - ways[i][lo]) / (ways[i][hi] - ways[i][lo])) / PARTS));
}

/* where on the walk a stop of the page is: as far along the seconds of its way as the page is scrolled along its piece, with a
   soft beginning and end. So the same turn of the wheel carries you equally far everywhere, as it feels. CLOSE: who stops this
   near to a place stands in it */
const CLOSE = 0.06;
function walked(stop) {
  const i = Math.min(stops.length - 2, Math.floor(stop)), t = (stop - i - CLOSE) / (1 - 2 * CLOSE);
  if (t <= 0 || t >= 1) return Math.round(stop);
  const soften = (k) => { const u = Math.min(1, k / 0.16); return (0.16 * (u * u * u - u * u * u * u / 2) + Math.max(0, k - 0.16)) / 0.84; };
  measure();
  return pointAt(THREE.MathUtils.lerp(ways[i][0], ways[i][PARTS], t < 0.5 ? soften(t) : 1 - soften(1 - t)));
}
/* and the page gets as long between two places as the way there takes: VIEWS screens for every second */
const VIEWS = 0.74;
function spread() {
  if (still || calm.matches || root.classList.contains('plain')) return;   /* read as a page it has its own length, and must not move under the reader */
  measure();
  const all = document.querySelectorAll('main > section'), at = valley.stop;
  ways.forEach((way, i) => all[i].style.setProperty('--way', `${Math.round(Math.max(0.6, (way[PARTS] - way[0]) * VIEWS - 1) * 100)}vh`));
  valley.keep(at);
}

/* The walk itself. Someone goes ahead and you follow on a soft line, so that no start, stop or change of mind is felt as a jolt.
   FOLLOW: they keep close to where the page is scrolled to, which takes out no more than the jerks of the wheel; only a wild
   fling is held back. LEAD: to a place picked from the menu they go at an easy pace. In small even steps, so that it is the
   same walk at any number of pictures a second */
const FOLLOW = { keen: 13, soft: 0.1, top: 1.9 }, LEAD = { keen: 4.2, soft: 0.36, top: 1 };
const walk = { ahead: 0, speed: 0, at: 0, pace: 0, point: null, ways };
function stroll(goal, dt, { keen: KEEN, soft: SOFT, top }) {
  if (walk.point !== progress) { walk.ahead = walk.at = secondsTo(progress); walk.speed = walk.pace = 0; }   /* you have come here in some other way */
  else if (walk.ways !== ways) { const on = walk.ahead - walk.at; walk.at = secondsTo(progress); walk.ahead = walk.at + on; }   /* measured anew on the way */
  walk.ways = ways;
  const to = secondsTo(goal), n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n, most = (2 * top) / KEEN, was = walk.at;
  for (let i = 0; i < n; i++) {
    walk.speed += (KEEN * KEEN * Math.min(most, Math.max(-most, to - walk.ahead)) - 2 * KEEN * walk.speed) * h;
    walk.ahead += walk.speed * h;
    walk.at += (walk.ahead - walk.at) * (1 - Math.exp(-h / SOFT));
  }
  if (dt) walk.pace = (walk.at - was) / dt;
  const there = Math.abs(to - walk.at) < 4e-4 && Math.abs(walk.speed) < 2e-3;
  if (there) { walk.at = walk.ahead = to; walk.speed = walk.pace = 0; }
  return (walk.point = there ? goal : pointAt(walk.at));
}

/* Going to a place further off: one flight from where you are to where you are going, over the valley, not by way of the
   places between. Of many curves, the shortest on which the camera meets nothing */
let trip = null, grid = null;
const bend = (out, c, k) => { const q = 1 - k; return out.set(0, 0, 0).addScaledVector(c[0], q * q * q).addScaledVector(c[1], 3 * q * q * k).addScaledVector(c[2], 3 * q * k * k).addScaledVector(c[3], k * k * k); };
function flight(from, turn, to, going = null, moving = false) {
  const s = stops[to], A = from.clone(), D = s.eye.clone(), way = D.clone().sub(A).setY(0), side = new THREE.Vector3(-way.z, 0, way.x).normalize();
  const behindA = going ? going.clone().normalize() : new THREE.Vector3(0, 0, 1).applyQuaternion(turn).setY(0).normalize(),   /* already in the air: on the way it was going */
     behindD = back(new THREE.Vector3(), s, 1).sub(D);
  const p = new THREE.Vector3(), q = new THREE.Vector3(), N = 90;
  let best = null;
  for (const up of [1.5, 3.5, 6, 9, 13, 18]) for (const off of [3, 6]) for (const l of [0, -5, 5, -11, 11]) for (const r of [0, -5, 5, -11, 11]) {
    const c = [A, A.clone().addScaledVector(behindA, off).addScaledVector(side, l), D.clone().addScaledVector(behindD, off).addScaledVector(side, r), D];
    c[1].addScaledVector(way, 0.14).y += up;
    c[2].addScaledVector(way, -0.14).y += up;
    let long = 0, met = 0;
    const extra = up * 0.5 + (Math.abs(l) + Math.abs(r)) * 0.2, most = best ? best.cost - extra : 1e9;
    q.copy(A);
    for (let i = 1; i <= N && long + met * 60 < most; i++) { bend(p, c, i / N); long += p.distanceTo(q); q.copy(p); if (grid.blocked(p.x, p.y, p.z, 0.6)) met++; }
    const cost = long + extra + met * 60;
    if (!best || cost < best.cost) best = { c, long, met, cost };
  }
  /* even steps along the curve */
  let steps = [0];
  q.copy(A);
  for (let i = 1; i <= 200; i++) { bend(p, best.c, i / 200); steps.push(steps[i - 1] + p.distanceTo(q)); q.copy(p); }
  if (moving) {   /* whoever changes their mind may have to turn sharply: slower there. (The flights from place to place have no such bends, and what is seen from them was noted down at even steps: sight.js) */
    const a = new THREE.Vector3(), b = new THREE.Vector3(), each = [];
    for (let i = 1; i <= 200; i++) {
      bend(b, best.c, i / 200).sub(bend(q, best.c, (i - 1) / 200));
      const far = b.length();
      each.push(Math.hypot(far, i > 1 && far > 1e-5 && a.lengthSq() > 1e-10 ? AIR * Math.sqrt(far * b.angleTo(a) / (2 * BEND)) : 0));
      a.copy(b);
    }
    steps = summed(each);
  }
  const home = turnTo(new THREE.Quaternion(), s.eye, s.aim), time = Math.min(6.5, Math.max(3.1, Math.hypot(turn.angleTo(home) / TURN, steps[200] / AIR) / (1 - RAMP)) * (moving ? 1.15 : 1));   /* turning fast is what makes one dizzy */
  return { ...best, steps, to, k: 0, roll: going ? Math.min(2.2, going.length() * time / steps[200]) : 0, turn: turn.clone(), home, time, high: Math.min(0.2, Math.max(0, best.c[1].y - A.y) * 0.016) };
}
/* gathers way softly, goes evenly, and comes softly to rest. RAMP: the part of the time each of the two takes */
const RAMP = 0.38, ramp = (k) => { const u = Math.min(1, k / RAMP); return (RAMP * (u * u * u - u * u * u * u / 2) + Math.max(0, k - RAMP)) / (1 - RAMP); };
const fading = (k) => k * (1 - k) ** 3 * (1 + 3 * k);   /* what is left of a movement that dies away: begins at full speed, ends at rest where it began */
const soft = (k) => (k < 0.5 ? ramp(k) : 1 - ramp(1 - k));
/* how far on it is, 0 to 1, and the camera there */
function aloft(out, turn, k) {
  const calmly = soft(k), e = calmly + trip.roll * fading(k), goal = e * trip.steps[200];   /* roll: the speed it has already; it turns no faster for that */
  let i = 1;
  while (i < 200 && trip.steps[i] < goal) i++;
  bend(out, trip.c, (i - 1 + (goal - trip.steps[i - 1]) / Math.max(1e-6, trip.steps[i] - trip.steps[i - 1])) / 200);
  turn.slerpQuaternions(trip.turn, trip.home, calmly).multiply(turnA.setFromAxisAngle(camera.up.set(1, 0, 0), -trip.high * Math.sin(Math.PI * e) ** 2));   /* looking down a little on the way over */
  camera.up.set(0, 1, 0);
  if (trip.carry && k < trip.carry.until) {   /* and the way you were turning and going goes on for a moment */
    const { move, turn: spin, until } = trip.carry, f = fading(k / until) * until * trip.time, angle = spin.length();
    out.addScaledVector(move, f);
    if (angle > 1e-4) turn.premultiply(turnA.setFromAxisAngle(via.copy(spin).divideScalar(angle), angle * f));
  }
  return e;
}

/* how the camera has moved from one picture to the next: metres, and turns about an axis, in a second */
const felt = { from: new THREE.Vector3(), turn: new THREE.Quaternion(), move: new THREE.Vector3(), spin: new THREE.Vector3() };
const turning = (out, a, b, dt) => { const q = a.clone().invert().premultiply(b), s = Math.sign(q.w) || 1, l = Math.hypot(q.x, q.y, q.z); return out.set(q.x, q.y, q.z).multiplyScalar(l > 1e-9 ? (s * 2 * Math.atan2(l, Math.abs(q.w))) / l / dt : 0); };
function feelMove(dt) {
  if (dt > 0) { felt.move.subVectors(camera.position, felt.from).divideScalar(dt); turning(felt.spin, felt.turn, camera.quaternion, dt); }
  felt.from.copy(camera.position);
  felt.turn.copy(camera.quaternion);
}
/* off to another place from wherever you are, with the speed you have */
function setOff(to) {
  const { shift, rise } = slid, from = trip ? THREE.MathUtils.lerp(trip.from, trip.to, trip.e) : progress, going = felt.move.length() > 1 && via.subVectors(stops[to].eye, camera.position).angleTo(felt.move) < 1 ? felt.move.clone() : null;   /* not where it would have to turn sharply */
  trip = Object.assign(flight(camera.position, camera.quaternion, to, going, felt.move.length() > 1), { shift, rise, from, e: 0 });
  /* what the flight does not take up of it by itself dies away */
  const p = new THREE.Vector3(), a = new THREE.Quaternion(), b = new THREE.Quaternion(), K = 1e-3, move = new THREE.Vector3(), spin = new THREE.Vector3();
  aloft(move, a, 0);
  aloft(p, b, K);
  move.subVectors(p, move).divideScalar(-K * trip.time).add(felt.move);
  turning(spin, a, b, K * trip.time).negate().add(felt.spin);
  for (const long of [3, 2.2, 1.5, 1]) {   /* the longer the softer, where there is room for it */
    trip.carry = { move, turn: spin, until: Math.min(1, long / trip.time) };
    let met = false;
    for (let k = 0.03; k < trip.carry.until && !met; k += 0.03) { aloft(p, b, k); met = grid.blocked(p.x, p.y, p.z, 0.6); }
    if (!met) break;
  }
}

let grown = false;   /* the canvas has more dots than are painted */
let title = null, tale = null, things = null;   /* the portfolio's words in the valley, and what can be touched there */
const measured = () => {
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  return [w, h, Math.min(devicePixelRatio || 1, Math.sqrt(MAX_PIXELS / (w * h))), scale];
};
let size = [];
function resize() {
  const was = size, [w, h, full] = (size = measured()), ratio = full * scale;
  /* a large screen gets a canvas as fine as it is, up to this; only the painting stays within MAX_PIXELS */
  const fine = small ? ratio : Math.max(full, lean.on ? 0 : Math.min(devicePixelRatio || 1, Math.sqrt(3.7e6 / (w * h))));
  grown = fine > ratio * 1.001;
  renderer.setPixelRatio(fine);
  renderer.setSize(w, h, false);
  const W = Math.floor(w * ratio), H = Math.floor(h * ratio);
  sceneTarget.setSize(W, H);
  mirrorTarget.setSize(Math.ceil(W * 0.45), Math.ceil(H * 0.45));
  uRes.value.set(W, H);
  U.uDot.value = small ? 1 : 1 / scale;
  inkTarget.setSize(W, H);
  evenTarget.setSize(grown ? W : 4, grown ? H : 4);
  for (const t of [shadeTarget, shadeSoft]) t.setSize(W >> 1, H >> 1);
  for (const t of [glowA, glowB]) t.setSize(W >> 2, H >> 2);
  softMat.uniforms.uStep.value.set(2 / W, 2 / H);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  /* a new arrangement of the places needs the loose things moved and the shadows cast again */
  title?.place(...(w / h < 0.9 ? [9.8, 24, 28] : [9.8, 16.6, 36]));
  const shape = tale?.layout(w, h);
  if (w !== was[0] || h !== was[1]) ways = [];   /* only fewer dots: the walk goes on as it was */
  if (shape) {
    things.layout(shape);
    if (spared.ready) { spared.ready = null; if (spared.on) spare(true); }   /* the boards are new ones */
    if (U.uShadow.value) { castShadows(); openSky(renderer, scene, caster, { small, rest: () => rest(40) }); }
  }
}

/* built things and near trees, with the room each takes up: those far off are too small in the water to be worth drawing twice */
let mirrored = [], turns = 0, missed = false;

/* the stream as it lies in the reflection just set up, drawn no wider than it can be seen; false where there is none in sight */
function reflect() {
  let rings = 0;
  for (const r of U.uRings.value) if (U.uTime.value - r.z < 3.3) rings = Math.max(rings, r.w);
  const part = shown(seenM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements, mirrorM.multiplyMatrices(mirrorCam.projectionMatrix, mirrorCam.matrixWorldInverse).elements, rings);
  mirrorM.premultiply(HALF);
  if (!part) return false;
  const W = mirrorTarget.width, H = mirrorTarget.height, clamp = (v, hi) => Math.min(hi, Math.max(0, v));
  const x0 = clamp(Math.floor((part[0] / 2 + 0.5) * W) - 2, W - 4), x1 = clamp(Math.ceil((part[1] / 2 + 0.5) * W) + 2, W), y0 = clamp(Math.floor((part[2] / 2 + 0.5) * H) - 2, H - 4), y1 = clamp(Math.ceil((part[3] / 2 + 0.5) * H) + 2, H);
  const w = Math.max(4, x1 - x0), h = Math.max(4, y1 - y0);
  mirrorTarget.viewport.set(x0, y0, w, h);
  mirrorTarget.scissor.set(x0, y0, w, h);
  mirrorTarget.scissorTest = true;
  mirrorCam.projectionMatrix.premultiply(crop.set(W / w, 0, 0, (W - 2 * x0) / w - 1, 0, H / h, 0, (H - 2 * y0) / h - 1, 0, 0, 1, 0, 0, 0, 0, 1));
  return true;
}

function draw(t) {
  renderer.info.reset();
  U.uTime.value = t;
  place(progress);
  air?.update(lastDraw === null ? 0 : Math.min(0.1, Math.max(0, t - lastDraw)), pace, camera);
  lastDraw = t;
  title?.update(trip ? THREE.MathUtils.lerp(trip.from, trip.to, trip.e) : progress, arrive);
  things?.update(progress, t, camera, canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight);
  tale?.update(progress, t, camera, calm.matches);
  scene.updateMatrixWorld();   /* once for all that is drawn now */
  scene.matrixWorldAutoUpdate = false;
  const where = override ? -1 : stretch(progress, arrive, trip);
  /* the reflection is taken every other time (every third on a slow card); the water knows where it was taken from, so it still lies in place */
  if ((still || missed || turns++ % (lean.on ? 3 : 2) === 0) && !(missed = !reflect())) {
    U.uClipY.value = -0.03;
    if (cut.ready) gl.enable(CUT);
    renderer.setRenderTarget(mirrorTarget);
    focus(mirrorCam, true);
    sight(where, camera.aspect, true);
    const away = mirrored.filter((m) => m.thing.visible && camera.position.distanceTo(m.ball.center) - m.ball.radius > 24);
    for (const m of away) m.thing.visible = false;
    renderer.render(scene, mirrorCam);
    for (const m of away) m.thing.visible = true;
    if (cut.ready) gl.disable(CUT);
  }
  focus(camera, false);
  sight(where, camera.aspect, false);
  U.uClipY.value = -1e4;
  renderer.setRenderTarget(sceneTarget);
  renderer.render(scene, camera);
  finish();
  camera.layers.set(3);
  renderer.autoClear = false;
  renderer.getDrawingBufferSize(uRes.value);
  renderer.render(scene, camera);
  uRes.value.set(sceneTarget.width, sceneTarget.height);
  renderer.autoClear = true;
  camera.layers.enableAll();
  camera.layers.disable(3);
  scene.matrixWorldAutoUpdate = true;
}

/* how long the card really works on a frame, by its own clock where the browser lets us read it */
function gpuClock() {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), waiting = [];
  const c = {
    /* standing and walking are timed apart: a card that is mostly resting runs at a lower speed and seems slower than it is */
    cost: 9, stride: 9, walking: false, reads: !!ext,
    begin() { if (ext && waiting.length < 4) { c.open = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, c.open); } },
    end() { if (c.open) { gl.endQuery(ext.TIME_ELAPSED_EXT); waiting.push(c.open); c.open = null; } },
    read() {
      while (waiting.length && gl.getQueryParameter(waiting[0], gl.QUERY_RESULT_AVAILABLE)) {
        const q = waiting.shift();
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT) && window.drawn > 40) {   /* the first frames build the shaders and say nothing */
          const kind = c.walking ? 'stride' : 'cost';
          c[kind] += (Math.min(40, gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6) - c[kind]) * 0.08;
        }
        gl.deleteQuery(q);
      }
      window.frameCost = c.cost;
      window.strideCost = c.stride;
    },
  };
  return c;
}

/* One step easier for a card that cannot keep up, what nobody sees first: plain shapes for small leaves sooner, then fewer
   dots, drawn out along the edges again (growMat), then simpler light and shade (spare), and at last fewer dots still.
   false: there is no easier step */
let enough = false;   /* fewer dots were found to be no help */
function lighter() {
  if (!small && !lean.on) { lean.on = true; return true; }
  if (enough || spared.busy) return false;
  if (scale <= least && !spared.on) { spare(true); return true; }
  if (scale <= (spared.on ? LAST : least)) return false;
  scale = Math.max(spared.on ? LAST : least, scale * 0.9);
  if (scale < 0.75) edges(2);
  resize();
  return true;
}

/* and a step back up, in the opposite order */
function fuller() {
  if (spared.on && scale >= least) { spare(false); return; }
  scale = spared.on ? Math.min(least, scale / 0.9) : scale > 0.89 ? 1 : scale / 0.9;
  if (scale > 0.75) edges(4);
  resize();
}

/* The simpler light and shade. All that is lit by LIGHT_GLSL has its shaders built a second time with SPARE, off to the side
   and only for a card that needs them, and wears those from then on. Told by a value instead, they would be slower for everyone */
const spared = { on: false, twin: new WeakMap(), ready: null, busy: 0 };   /* twin: to each of the two the other; busy: asked for, but not worn yet */
async function spare(on) {
  spared.on = on;
  spared.busy++;
  await (spared.ready ||= (async () => {
    const worn = new Set();
    scene.traverse(({ material: m }) => { if (m?.fragmentShader?.includes('SPARE') && !spared.twin.has(m)) worn.add(m); });
    for (const full of [...worn].sort((a, b) => a.id - b.id)) {   /* in the same order, which is also that of painting */
      const { uniforms, userData } = full;
      full.uniforms = full.userData = {};   /* shared, not copied */
      const plain = full.clone();
      Object.assign(full, { uniforms, userData });
      Object.assign(plain, { uniforms, userData });
      plain.defines.SPARE = '';
      spared.twin.set(full, plain).set(plain, full);
    }
    wear(true);
    compile();
    wear(false);
    for (const begun = performance.now(); renderer.info.programs.some((p) => !p.isReady()) && performance.now() - begun < 20000;) await new Promise((r) => setTimeout(r, 30));
  })());
  wear(spared.on);
  spared.busy--;
}
function wear(plain) {
  scene.traverse((o) => { const twin = o.material && spared.twin.get(o.material); if (twin && 'SPARE' in twin.defines === plain) o.material = twin; });
}

/* how finely the edges of things are painted; phones do it at little cost */
function edges(n) {
  if (small || sceneTarget.samples === n) return;
  sceneTarget.samples = n;
  sceneTarget.dispose();
}

/* What a slow computer was found to need is kept for a week, for a window of this size: the next visit begins with it.
   Phones are slow for a while when they are hot or nearly empty, so nothing is kept of them */
const kept = {
  since: 0,
  window: () => [Math.round(innerWidth / 50), Math.round(innerHeight / 50), devicePixelRatio].join(),
  write(even) {
    if (small || still || !lean.on) return;
    try { localStorage.setItem('fit', JSON.stringify({ window: kept.window(), since: kept.since ||= Date.now(), scale, spare: spared.on, enough, even })); } catch { /* private browsing */ }
  },
  forget() { kept.since = 0; try { localStorage.removeItem('fit'); } catch { /* private browsing */ } },
  /* sets this visit up like the last one; null: there was none, or it needed nothing */
  take() {
    if (small || still) return null;
    try {
      const k = JSON.parse(localStorage.getItem('fit'));
      if (!k || k.window !== kept.window() || !(Date.now() - k.since < 6e8) || !(k.scale >= (k.spare ? LAST : least) && k.scale <= 1)) return null;
      lean.on = true;
      scale = k.scale;
      spared.on = !!k.spare;   /* built once all stands (start) */
      enough = !!k.enough;
      kept.since = k.since;
      if (scale < 0.75) edges(2);
      return { even: !!k.even };
    } catch { return null; }
  },
};

/* How easy it must be made for this card is found out before the valley opens, not while you walk in */
async function fit(known) {
  const look = async () => {   /* the best of a few pictures: a card that rested is slow at first */
    let best = 1e9;
    for (let i = 0; i < 3 && best > 20; i++) {   /* a few at a time: only one of them takes the reflection */
      const t0 = performance.now(), t = calm.matches ? 6 : t0 / 1000, n = lean.on ? 3 : 2;
      for (let k = 0; k < n; k++) draw(t);
      await finished();
      best = Math.min(best, (performance.now() - t0) / n);
    }
    return best;
  };
  let took = await look();
  if (known && took < (spared.on ? 15 : 20) * scale * scale) {   /* quick enough for the whole picture: something else may have kept it busy last time */
    lean.on = enough = false;
    if (spared.on) await spare(false);
    scale = 1;
    edges(4);
    kept.forget();
    resize();   /* not timed again: the first pictures of another size are slow on any card */
  }
  while (took > 29) {
    const was = scale;
    if (!lighter()) break;
    await spared.ready;
    const now = await look();
    if (was !== scale && now > took * 0.96) { scale = was; enough = true; resize(); break; }   /* something else holds it up */
    took = now;
  }
  window.valleyFit = [scale, lean.on, Math.round(took), !!known, spared.on];   /* for looking into how a slow device was treated */
  return took;
}

/* resolves when the card has finished the work queued so far */
function finished() {
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  return new Promise((done) => {
    const check = () => {
      if (gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) return setTimeout(check, 2);
      gl.deleteSync(sync);
      done();
    };
    setTimeout(check, 0);
  });
}

let caster = null;
const HALF = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
function castShadows() {
  const r = SKY_BOX.half, cam = new THREE.OrthographicCamera(-r, r, r, -r, 1, 170);
  const centre = new THREE.Vector3(SKY_BOX.x, 0, SKY_BOX.z);
  cam.position.copy(centre).addScaledVector(SUN, 70);
  cam.lookAt(centre);
  cam.updateMatrixWorld();
  cam.layers.set(0);
  caster ||= material(
    `void main(){ vec4 p = vec4(position,1.);
       #ifdef USE_INSTANCING
       p = instanceMatrix*p;
       #endif
       gl_Position = projectionMatrix*viewMatrix*modelMatrix*p; }`,
    `out vec4 o; void main(){ o = vec4(1.); }`, {}, { side: THREE.DoubleSide });
  focus(null);
  scene.overrideMaterial = caster;
  U.uShadow.value = null;
  renderer.setRenderTarget(shadowTarget);
  renderer.render(scene, cam);
  renderer.setRenderTarget(null);
  scene.overrideMaterial = null;
  U.uShadowM.value.copy(HALF).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  U.uShadow.value = shadowTarget.depthTexture;
  shadowReach(renderer, shadowTarget.depthTexture, SHADOW);
}

const rest = async (ms = 8) => { await finished(); await new Promise((r) => setTimeout(r, ms)); };

/* the washes on the opening page follow what has come */
const arrived = (part) => { valley.part = part; valley.arrived?.(part); };

/* hands the card's driver the shaders of all that stands so far, to build off to the side */
function compile() {
  const hidden = [];
  scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  renderer.setRenderTarget(sceneTarget);
  renderer.compile(scene, camera);
  for (const o of hidden) o.visible = false;
  renderer.setRenderTarget(null);
}

async function start() {
  const known = kept.take();
  const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/').preload();
  const coming = Promise.all([
    new GLTFLoader().setDRACOLoader(draco).loadAsync(new URL(`../assets/world${small ? '-small' : ''}.glb`, import.meta.url).href, (e) => arrived(0.2 * Math.min(1, e.loaded / (e.total || (small ? 1.7e6 : 3.6e6))))),
    fetch(new URL('../assets/anchors.json', import.meta.url)).then((r) => r.json()),
    fetch(new URL('../assets/fox.bin', import.meta.url)).then((r) => r.arrayBuffer()),
    new GLTFLoader().setDRACOLoader(draco).loadAsync(new URL('../assets/owl.glb', import.meta.url).href).catch(() => null),   /* without it a letter is sent, and stays where it hangs */
  ]);
  const list = query.has('all') ? null : fetch(new URL(`../assets/sight${small ? '-small' : ''}.json`, import.meta.url)).then((r) => r.json()).catch(() => null);   /* without it everything is drawn */
  const firm = [], stays = (group) => { firm.push(group); return group; };
  coming.catch(() => {});   /* heard of below, where it is waited for */
  /* the land needs nothing of what is still on its way, so it is laid out meanwhile */
  for (const [mat, to] of [[shadeMat, sceneTarget], [softMat, sceneTarget], [brightMat, sceneTarget], [blurMat, sceneTarget], [inkMat, sceneTarget], [lastMat, null], ...(small ? [] : [[growMat, null]])]) { quad.material = mat; renderer.setRenderTarget(to); renderer.compile(post, postCam); }
  await breath();
  gouache(renderer);
  drifts(renderer);
  await breath();
  const woods = woodland();
  for (const part of stays(add(await ground(), 2)).children) part.renderOrder = 3;   /* after all that stands on it, so only what shows of it is painted */
  const above = add(sky(), 2);
  above.renderOrder = 5;
  above.userData.stays = true;
  await rest();
  stays(add(await massif(), 2, 2));
  await rest();
  stays(add(forestRidge(), 2, 2));
  await breath();
  stays(add(farTrees(woods), 2, 2));
  await breath();
  treePictures(renderer);
  add(await clouds(renderer, rest), 2);
  await rest();
  stays(add(await grass(DETAIL), 1, 1));
  await rest();
  stays(add(await tufts(DETAIL), 1, 1));
  await breath();
  compile();

  const [gltf, anchors, fox, owl] = await coming;
  gltf.fox = fox;
  gltf.owl = owl;
  draco.dispose();
  const built = await props(gltf, anchors, DETAIL);
  stays(add(built.group, 0));
  grid = solids();
  await grid.lay(built.group, (o) => o.userData.flat);
  await breath();
  grid.crowns(built.clumps, woods);
  arrived(0.4);
  await rest();
  add(water(built.foam, mirrorTarget.texture, mirrorM), 1).renderOrder = 4;
  stays(add(await flowers(DETAIL, built.potted), 1));
  add(await petals(built.clumps, grid), 1);
  await breath();
  add(butterflies(homes(), grid), 1);
  air = breeze();
  add(air.group, 1);
  await breath();
  compile();
  arrived(0.6);
  await rest();
  /* the boards are painted with the page's lettering, so wait for it (but not for ever) */
  const letters = typefaces();
  await Promise.race([letters.catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);
  title = await skyName(renderer, document.querySelector('#hero h1').textContent.trim(), '"Kaisei Decol", Georgia, serif');
  add(title.mesh, 1);
  valley.load = (map) => renderer.initTexture(map);
  const words = await story(stops, { uDepth, uRes, uNear, uFar }, gltf);
  things = await play(words, gltf, stops, { calm, still, small, grid });
  resize();   /* the boards must know how large they will be seen */
  await words.prepare(size[0], size[1]);
  tale = words;
  scene.add(tale.group, things.group);

  arrived(0.7);
  await rest();
  resize();
  scene.updateMatrixWorld(true);
  if (!sights(firm, await list) && still) console.warn('assets/sight.json is of another valley: make it anew (world/blender/sight.js)');
  await grid.lay(tale.group);
  await things.lay(grid);
  for (const thing of [...built.group.children, ...tale.group.children]) {
    await breath();
    const own = thing.children[0]?.boundingSphere, ball = own ? own.clone() : new THREE.Box3().setFromObject(thing).getBoundingSphere(new THREE.Sphere());   /* a tree's leaves already know theirs */
    mirrored.push({ thing, ball });
  }
  things.group.traverse((thing) => { if (thing.userData.ball) mirrored.push({ thing, ball: thing.userData.ball }); });
  /* the opening page never stops for the shaders: the last of them are waited for here */
  compile();
  const begun = performance.now();
  for (let all = 0, left = 1; left && performance.now() - begun < 20000;) {
    left = renderer.info.programs.filter((p) => !p.isReady()).length;
    all = Math.max(all, left);
    arrived(0.7 + 0.2 * (all ? 1 - left / all : 1));
    await new Promise((r) => setTimeout(r, 30));
  }
  if (spared.on) await spare(true);
  castShadows();
  let seen = 0;
  await openSky(renderer, scene, caster, { small, rest: () => { arrived(0.9 + 0.0035 * ++seen); return rest(8); } });
  if (still) await things.ready;
  await finished();

  if (still) {
    window.show = async (p = 0, t = 6) => {
      progress = p;
      const t0 = performance.now();
      draw(t);
      await finished();
      return { ms: Math.round(performance.now() - t0), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, size: [sceneTarget.width, sceneTarget.height] };
    };
    /* what a frame costs: a short burst, averaged */
    window.cost = async (p = 0, n = 8, t = 20) => {
      progress = p;
      await finished();
      const t0 = performance.now();
      for (let i = 0; i < n; i++) draw(t + i / 30);
      const cpu = performance.now() - t0;
      await finished();
      return { ms: +((performance.now() - t0) / n).toFixed(1), cpu: +(cpu / n).toFixed(1), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
    };
    /* let n moments pass, so that things are caught in the middle of what they do */
    window.run = async (p, t, seconds, step = 1 / 30) => {
      progress = p;
      things.fox.walks = true;   /* and the fox comes in as it does for a visitor */
      for (let i = 0, n = Math.round(seconds / step); i < n; i++) { place(p); U.uTime.value = t + i * step; things.update(p, t + i * step, camera, innerWidth, innerHeight); }
      const out = await window.show(p, t + seconds);
      things.fox.walks = false;
      return out;
    };
    window.valleyScale = async (v, plain = false, less = false) => { scale = v; lean.on = plain; edges(v < 0.75 ? 2 : 4); resize(); if (less || spared.on) await spare(less); };
    window.valleyPace = (v) => { pace = v; };
    window.valleyArrive = (v) => { arrive = v; };
    window.valleyScene = scene;
    window.valleyGrid = grid;
    window.valleyFlight = (a, b) => { place(a); return flight(camera.position, camera.quaternion, b); };
    window.valleyClumps = built.clumps;
    window.valleyTale = tale;
    window.valleyThings = things;
    window.valleyPlace = (p) => { place(p); return camera.position; };
    window.valleyPost = { shadeMat, softMat, inkMat, lastMat, run, sceneTarget, renderer, U, THREE };
    window.valleyCamera = camera;
    /* close look at any part of the scene: window.look([eye], [aim], fov) */
    window.look = async (from, at, fov = 46, t = 0, p = 0) => {
      override = { eye: vec(from), aim: vec(at), fov };
      const out = await window.show(p, t);
      override = null;
      return out;
    };
    addEventListener('resize', () => { resize(); window.show(progress); });
    window.ready = await window.show(+query.get('p') || 0);
    root.classList.add('ready');
    document.querySelector('.open')?.remove();
    return;
  }

  /* a phone says so each time its address bar comes or goes, though the picture keeps its size */
  const refit = () => { if (measured().some((v, i) => v !== size[i])) { resize(); spread(); } dirty = true; };
  addEventListener('resize', () => { if (!root.classList.contains('plain')) refit(); });
  valley.listeners.push(() => (dirty = true));
  valley.poke = () => (dirty = true);
  let dirty = true, last = 0, before = 0, beat = 1000 / 60, ticks = 0, slow = 0, late = false, flown = null, even = false, work = 4;   /* even: a device that cannot walk at 60 a second keeps an even 30 */
  let rested = 0, raised = 0, stood = -1e9, left = false;   /* stood: when you last came to a stand; left: for the plain page */
  const beats = [];
  spread();
  progress = walked(valley.stop);
  const clock = gpuClock();
  const loop = (now) => {
    requestAnimationFrame(loop);
    const plain = root.classList.contains('plain');
    left ||= plain;
    if (document.hidden || plain) { last = now; return; }
    if (left) { left = false; refit(); spread(); }   /* back again, and the window may be another */
    clock.read();
    /* how often this screen refreshes */
    if (now - before < 60) beats.push(now - before);
    before = now;
    if (beats.length > 40) { beat = beats.sort((a, b) => a - b)[20]; beats.length = 0; }
    /* load limit: standing still, 60 pictures a second only where they are cheap, else 30, so the card rests at least half
       the time. It may work harder for the second or two of walking, where a low pace is seen as stutter.
       Always a whole number of screen refreshes apart: an uneven pace looks like stumbling */
    if (arrive) { const k = Math.min(1, Math.max(0, (now - opened - 900) / 4200)); arrive = progress > 0.5 ? 0 : 1 - k * k * k * (k * (6 * k - 15) + 10); }   /* past the half of the way nothing is left of it, see place() */
    const goal = calm.matches ? valley.stop : walked(valley.stop);
    if (valley.leap) {
      valley.leap = false;
      const to = Math.round(valley.stop);
      if (!calm.matches && (trip ? trip.to !== to : Math.abs(to - progress) > 1.2)) { setOff(to); arrive = 0; }
    }
    /* scrolled on and on, and far behind: straight there too, once it is clear where */
    if (!trip && !calm.matches && Math.abs(goal - progress) > 1.5 && goal === Math.round(goal)) { setOff(goal); arrive = 0; }
    const walking = trip || arrive > 0 || air.force > 0.15 || Math.abs(goal - progress) > 0.003 || Math.abs(walk.pace) > 0.02;
    if (walking !== clock.walking) {
      clock.walking = walking;
      if (!walking) stood = now;
      else if (now - stood > 4000) clock.stride = Math.min(clock.stride, 11);   /* tried anew after a rest, not after every pause in the scrolling */
    }
    const gap = (walking ? clock.stride < 13 && !even : clock.cost < 5.5) ? 1000 / 60 : 1000 / 30;
    if (++ticks < Math.round(gap / beat)) return;
    if (flown && gl.clientWaitSync(flown, 0, 0) === gl.TIMEOUT_EXPIRED) { late = window.drawn > 90; return; }   /* still busy with the last one */
    const passed = Math.min(0.1, (now - last) / 1000);
    if (calm.matches) {
      /* reduced motion: hold still, and repaint only when the reader has moved */
      if (!dirty) return;
      progress = Math.round(valley.stop);
      trip = null;
    } else if (trip) {
      trip.k += passed / trip.time;
      /* to everything else you have left the one place, and then are about to reach the other */
      const near = trip.k < 0.5 ? Math.round(trip.from) : trip.to, toward = Math.sign(trip.to - trip.from) * (trip.k < 0.5 ? 0.31 : -0.31);
      progress = near + toward;
      if (trip.k >= 1) { progress = trip.to; trip = null; }
    } else {
      progress = stroll(goal, passed, valley.led ? LEAD : FOLLOW);
      if (progress === goal) valley.led = false;
    }
    pace = calm.matches ? 0 : Math.max(Math.min(1, Math.abs(walk.pace)), arrive > 0 ? Math.sin(Math.PI * arrive) * 0.55 : 0);
    if (trip) pace = Math.sin(Math.PI * trip.k) ** 0.7;
    if (pace < 0.03) pace = 0;
    dirty = false;
    ticks = 0;
    last = now;
    if (flown) gl.deleteSync(flown);
    const begun = performance.now();
    clock.begin();
    draw(calm.matches ? 6 : now / 1000);
    clock.end();
    feelMove(passed);
    work += (performance.now() - begun - work) * 0.05;
    flown = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    window.drawn = (window.drawn || 0) + 1;
    window.valleyAt = progress;
    slow = Math.max(0, slow + (late ? 1 : walking ? -0.5 : -0.05));   /* counted once a picture, so one long pause is not taken for a slow card; standing is easy and says little about walking */
    late = false;
    if (!even && gap < 20 && (slow > (small ? 12 : 20) || (work > 12 && window.drawn > 90))) { even = true; slow = 0; kept.write(even); }
    /* a softer picture only for a card that cannot keep up 30 a second, and never softer than helps; fuller again once it can */
    if (spared.busy) { slow = rested = 0; clock.cost = clock.stride = 9; }   /* judged anew once the simpler shaders are worn */
    if ((slow > 30 || clock.cost > 30 || clock.stride > 30) && lighter()) { slow = 0; clock.cost = clock.stride = 9; rested = 0; kept.write(even); }
    else if (scale < 1 && clock.reads) {
      rested = Math.max(clock.cost, clock.stride) < 13 ? rested + 1 : 0;
      if (rested > 240 && raised < 8) { raised++; rested = slow = 0; fuller(); kept.write(even); }   /* judged anew from here */
    }
  };
  /* the first pictures build the shaders, out of sight; then the painting comes alive and you walk in */
  arrive = calm.matches || valley.stop > 0.3 ? 0 : 1;
  arrived(1);
  if (!calm.matches) {   /* every place is looked at once, so that the first flight past it does not have to wait for it */
    const first = progress;
    for (let i = 0; i < stops.length; i++) { progress = i; draw(performance.now() / 1000); await finished(); flight(camera.position, camera.quaternion, (i + 3) % stops.length); }
    progress = first;
    things.fox.stay();   /* it took all that for walks of yours */
  }
  for (let i = 0; i < 2; i++) { draw(calm.matches ? 6 : performance.now() / 1000); await finished(); }
  letters.then(reletter).then(() => valley.poke?.()).catch(() => {});   /* the letters may have come since, or still be on their way */
  if (!small) {
    even = (await fit(known)) > 18 && !clock.reads || !!known?.even && lean.on;
    kept.write(even);
  }
  const opened = performance.now();
  requestAnimationFrame(loop);
  valley.opened?.();
  root.classList.add('ready');
}

const fail = (e) => { console.error(e); window.valleyFailed(); };
canvas.addEventListener('webglcontextlost', () => valley.lost());
/* plain readers do not fetch the valley until they ask for it */
if (root.classList.contains('plain')) {
  const wait = new MutationObserver(() => {
    if (root.classList.contains('plain')) return;
    wait.disconnect();
    start().catch(fail);
  });
  wait.observe(root, { attributes: true, attributeFilter: ['class'] });
} else start().catch(fail);
