/* Two things worked out once, as the valley loads: the brushwork every surface is painted with, and how much open sky
   each spot of ground sees. Both are plain pictures afterwards, so they cost next to nothing to look at. */
import * as THREE from 'three';
import { focus } from './foliage.js';
import { U, material, rng, height, SKY_BOX, LAND, NOISE_GLSL, breath } from './shared.js';

/* a square of poster colour that repeats without a seam: thousands of bristled strokes, broad ones under fine ones.
   red: how light each stroke is; green: how warm; blue: the ridges the bristles left; alpha: fine dry-brush grain */
export function gouache(renderer, size = 1024) {
  const R = rng(4), list = [];
  const lay = (n, long, wide, strong) => {
    for (let i = 0; i < n; i++) {
      const x = R(), y = R(), a = (R() - 0.5) * 1.5 + (R() < 0.16 ? 1.5 : 0), l = long * (0.6 + R() * 0.8), w = wide * (0.6 + R() * 0.8), par = [R(), R(), R(), strong];
      for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) {   /* what runs off one edge comes back at the other */
        if (x + dx < -l || x + dx > 1 + l || y + dy < -l || y + dy > 1 + l) continue;
        list.push([x + dx, y + dy, a, 0, l, w, ...par]);
      }
    }
  };
  lay(420, 0.20, 0.060, 0.95);
  lay(1500, 0.105, 0.026, 0.85);
  lay(3600, 0.050, 0.0105, 0.70);
  const quad = new THREE.PlaneGeometry(2, 2), geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  const pick = (from, n) => new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((s) => s.slice(from, from + n))), n);
  geo.setAttribute('aAt', pick(0, 3));
  geo.setAttribute('aSize', pick(4, 2));
  geo.setAttribute('aPar', pick(6, 4));
  geo.instanceCount = list.length;
  const strokes = new THREE.Mesh(geo, material(
    `in vec3 aAt; in vec2 aSize; in vec4 aPar; out vec2 vP; flat out vec4 vR;
     void main(){ vP = position.xy; vR = aPar; vec2 q = position.xy*aSize; q.y += position.x*position.x*aSize.y*(aPar.z-.5)*1.6;
       float c = cos(aAt.z), s = sin(aAt.z); gl_Position = vec4((aAt.xy + vec2(q.x*c-q.y*s, q.x*s+q.y*c))*2.-1., 0., 1.); }`,
    `in vec2 vP; flat in vec4 vR; out vec4 o; ${NOISE_GLSL}
     void main(){
       float hair = vn(vec2(vP.x*2.2 + vR.x*90., vP.y*9. + vR.y*50.)), fine = vn(vec2(vP.x*3. + vR.y*70., vP.y*24. + vR.x*30.));
       /* full at the start, drying out towards its end, with a ragged edge */
       float end = 1. - smoothstep(.55, 1., vP.x + (hair-.5)*.9 + (fine-.5)*.5), start = smoothstep(-1., -.86, vP.x + (fine-.5)*.16);
       float side = 1. - smoothstep(.62, .96, abs(vP.y) + (hair-.5)*.34);
       float a = end*start*side*vR.w*(.62 + .38*smoothstep(.2,.6,hair));
       o = vec4(clamp(vR.x*.86 + .07 + (hair-.5)*.30, 0., 1.), vR.y, clamp(.5 + (hair-.5)*.8 + (fine-.5)*.5, 0., 1.), a);
     }`, {}, { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
  strokes.frustumCulled = false;
  const target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
  const scene = new THREE.Scene();
  scene.add(strokes);
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x808080, 1);
  renderer.clear();
  renderer.render(scene, new THREE.Camera());
  renderer.setRenderTarget(null);
  renderer.setClearColor(0x000000, 0);
  U.uGouache.value = target.texture;
}

/* one picture painted over its whole face by a shader */
function once(renderer, target, fragment, uniforms = {}) {
  const mat = material(`out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }`, fragment, uniforms, { depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), scene = new THREE.Scene(), old = renderer.getRenderTarget();
  quad.frustumCulled = false;
  scene.add(quad);
  renderer.setRenderTarget(target);
  renderer.render(scene, new THREE.Camera());
  renderer.setRenderTarget(old);
  mat.dispose();
  quad.geometry.dispose();
}

/* the drifts of colour in the meadow (meadow() in shared.js): three clouds of noise, which every blade of grass would else work out anew */
export function drifts(renderer) {
  const target = new THREE.WebGLRenderTarget(2048, 1792, { depthBuffer: false, type: THREE.UnsignedInt2101010RevType });
  once(renderer, target, `in vec2 vUv; out vec4 o; ${NOISE_GLSL}
    void main(){ vec2 p = vec2(${LAND.x}., ${LAND.z}.) + (vUv-.5)*vec2(${2 * LAND.w}., ${2 * LAND.h}.); o = vec4(fbm(p*.11), fbm(p*.21+7.), fbm(p*.17+20.), 1.); }`);
  U.uLand.value = target.texture;
}

/* The nearest and the furthest thing in the shadow picture round each spot, a little wider than shadowAt (shared.js) looks:
   where a spot lies clear of both, one look here stands for ten there. size: of the shadow picture */
const REACH = 1024, between = {};
export function shadowReach(renderer, depth, size) {
  const half = () => new THREE.WebGLRenderTarget(REACH, REACH, { depthBuffer: false, format: THREE.RGFormat, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  between.a ||= half(); between.b ||= half();
  const n = size / REACH;
  once(renderer, between.a, `uniform sampler2D uFrom; out vec4 o; void main(){ ivec2 p = ivec2(gl_FragCoord.xy)*${n}; vec2 r = vec2(2.,-1.);
    for(int y=0;y<${n};y++) for(int x=0;x<${n};x++){ float d = texelFetch(uFrom, p+ivec2(x,y), 0).r; r = vec2(min(r.x,d), max(r.y,d)); } o = vec4(r + vec2(-.0003,.0003), 0., 1.); }`, { uFrom: { value: depth } });
  once(renderer, between.b, `uniform sampler2D uFrom; out vec4 o; void main(){ ivec2 p = ivec2(gl_FragCoord.xy); vec2 r = vec2(2.,-1.);
    for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 d = texelFetch(uFrom, clamp(p+ivec2(x,y), ivec2(0), ivec2(${REACH - 1})), 0).rg; r = vec2(min(r.x,d.x), max(r.y,d.y)); } o = vec4(r, 0., 1.); }`, { uFrom: { value: between.a.texture } });
  U.uShadowR.value = between.b.texture;
}

/* How much sky is open above each spot, near the ground, at waist height and above head height. The valley is looked at
   from all over the sky; wherever something stands between, the spot is a little dimmer. This is what makes the soft
   dark under trees, eaves and the bridge that a single sun cannot. */
const LEVELS = [0.12, 1.1, 2.6];
let table = null, turn = 0;
async function groundTable() {
  if (table) return table;
  const N = 256, a = new Uint16Array(N * N * 2), ONE = THREE.DataUtils.toHalfFloat(1);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (i === 0) await breath();
    const x = SKY_BOX.x + ((i + 0.5) / N - 0.5) * 2 * SKY_BOX.half, z = SKY_BOX.z + ((j + 0.5) / N - 0.5) * 2 * SKY_BOX.half;
    a[(j * N + i) * 2] = THREE.DataUtils.toHalfFloat(Math.max(-0.05, height(x, z)));
    /* lamps light four metres round them; a little more, for what lies between two dots of this picture */
    if (U.uLamps.value.some((l) => Math.hypot(l.x - x, l.z - z) < 5)) a[(j * N + i) * 2 + 1] = ONE;
  }
  table = new THREE.DataTexture(a, N, N, THREE.RGFormat, THREE.HalfFloatType);
  table.minFilter = table.magFilter = THREE.LinearFilter;
  table.needsUpdate = true;
  return (U.uGround.value = table);
}

export async function openSky(renderer, scene, caster, { small, rest }) {
  const mine = ++turn, N = small ? 512 : 768, D = small ? 768 : 1280, from = small ? 14 : 26, H = SKY_BOX.half;
  await groundTable();
  const depth = new THREE.WebGLRenderTarget(D, D, { depthTexture: new THREE.DepthTexture(D, D) });
  const sum = new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, depthBuffer: false });
  const cam = new THREE.OrthographicCamera(-H * 1.02, H * 1.02, H * 1.02, -H * 1.02, 1, 190), centre = new THREE.Vector3(SKY_BOX.x, 1, SKY_BOX.z), M = { value: new THREE.Matrix4() };
  cam.layers.set(0);
  const add = new THREE.Scene(), view = new THREE.Camera();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material(`out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }`,
    `uniform sampler2D uSeen, uGround; uniform mat4 uFrom; in vec2 vUv; out vec4 o;
     float seen(vec3 w){ vec3 c = (uFrom*vec4(w,1.)).xyz; float s = 0.;
       for(int i=0;i<4;i++) s += step(c.z-.0016, textureLod(uSeen, c.xy + (vec2(float(i%2),float(i/2))-.5)*.0022, 0.).r);
       return s*.25; }
     void main(){ vec2 p = vec2(${SKY_BOX.x.toFixed(1)}, ${SKY_BOX.z.toFixed(1)}) + (vUv-.5)*${(2 * H).toFixed(1)}; float g = textureLod(uGround, vUv, 0.).r;
       o = vec4(${LEVELS.map((l) => `seen(vec3(p.x, g+${l.toFixed(2)}, p.y))`).join(', ')}, 1.)/${from.toFixed(1)}; }`,
    { uSeen: { value: depth.depthTexture }, uFrom: M }, { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor }));
  quad.frustumCulled = false;
  add.add(quad);
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  renderer.setRenderTarget(sum);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  for (let i = 0; i < from; i++) {
    /* even over the sky, and more of it from overhead, where most of the light comes from */
    const r = Math.sqrt((i + 0.5) / from) * 0.94, a = i * 2.39996, up = Math.sqrt(1 - r * r);
    cam.position.copy(centre).add(new THREE.Vector3(Math.cos(a) * r, up, Math.sin(a) * r).multiplyScalar(85));
    cam.up.set(0, 0, -1);
    cam.lookAt(centre);
    cam.updateMatrixWorld();
    const shadow = U.uShadow.value, auto = renderer.autoClear;
    scene.overrideMaterial = caster;
    U.uShadow.value = null;
    renderer.setRenderTarget(depth);
    focus(null);
    renderer.render(scene, cam);
    scene.overrideMaterial = null;
    U.uShadow.value = shadow;
    M.value.copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    renderer.autoClear = false;
    renderer.setRenderTarget(sum);
    renderer.render(add, view);
    renderer.autoClear = auto;
    renderer.setRenderTarget(null);
    await rest();
    if (mine !== turn) break;   /* the places were moved again meanwhile: a newer count is under way */
  }
  depth.dispose();
  if (mine !== turn) return sum.dispose();
  const old = U.uSky.value;
  U.uSky.value = sum.texture;
  U.uSkyOn.value = 1;
  openSky.target?.dispose();
  openSky.target = sum;
  return old;
}
