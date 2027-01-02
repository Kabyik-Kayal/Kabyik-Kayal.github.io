/* Shared uniforms, the shape of the land, and the painted-light shader code every surface uses. */
import * as THREE from 'three';
THREE.ColorManagement.enabled = false; // colours are authored as they appear on screen

/* a phone or a tablet (index.html): lighter shapes and files, chosen so that its screen shows no difference */
export const small = !!window.phone;

export const SUN = new THREE.Vector3(-0.58, 0.60, 0.46).normalize();
export const U = {
  uTime: { value: 0 }, uDot: { value: 1 },   /* uDot: how much larger than usual a painted dot is, where a slow card paints fewer (main.js) */
  uSun: { value: SUN },
  uShadow: { value: null }, uShadowR: { value: null },   /* the second: how near and how far the shadow picture reaches round each spot (main.js) */
  uGouache: { value: null }, uSky: { value: null }, uGround: { value: null }, uLand: { value: null }, uSkyOn: { value: 0 },   /* see gouache.js */
  uShadowM: { value: new THREE.Matrix4() },
  uBlow: { value: new THREE.Vector3(1, 0.45, 0) },   /* the wind of walking: which way it goes (x, z) and how hard (breeze.js) */
  uTouch: { value: [new THREE.Vector4(0, 0, 0, 1), new THREE.Vector4(0, 0, 0, 1)] },   /* x, z, strength, reach: the pointer, the fox */
  uRings: { value: Array.from({ length: 10 }, () => new THREE.Vector4(0, 0, -99, 0)) },   /* x, z, when, how big */
  uKoi: { value: Array.from({ length: 3 }, () => new THREE.Vector4(0, 0, 0, 0)) },   /* a fish under the surface: x, z, which way it heads, how near the top */
  uClipY: { value: -1e4 }, uLamps: { value: Array.from({ length: 10 }, () => new THREE.Vector3(0, -99, 0)) } };

/* something touched the water */
let ring = 0;
export function splash(x, z, size = 1) {
  U.uRings.value[ring++ % 10].set(x, z, U.uTime.value, size);
}

export const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}
export const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1 + 5, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3 + 9) * 0.15;

/* the stream runs along z, the bridge crosses it at z = 0. STREAM_GLSL below must match. */
export const streamX = (z) => 2.6 * Math.sin(z * 0.085) * smooth(3, 16, Math.abs(z)) + 1.2 * Math.sin(z * 0.031 + 1) * smooth(10, 40, Math.abs(z));
export const streamHalf = (z) => 4.6 + 0.7 * Math.sin(z * 0.17);
/* the pool dug into the bank under the mill wheel, in the mill's own measure: its middle, half its size, its round corners */
const POOL = { x: streamX(-17) - streamHalf(-17) - 0.5, z: -17, c: Math.cos(72 * Math.PI / 180), s: Math.sin(72 * Math.PI / 180) };
const pool = (x, z) => {
  const dx = x - POOL.x, dz = z - POOL.z, u = Math.abs(dx * POOL.c - dz * POOL.s + 2.7) - 1.15, v = Math.abs(dx * POOL.s + dz * POOL.c - 2.2) - 0.95;
  return Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0) - 0.2;
};
export const shore = (x, z) => Math.min(pool(x, z), Math.abs(x - streamX(z)) - streamHalf(z) + 0.2 * Math.sin(z * 0.9 + x * 0.3) + 0.14 * Math.sin(z * 2.1 - x * 1.3));
/* the walk runs north up the east bank, mountains ahead. STREAM_GLSL's pathDist must match. */
export const pathX = (z) => streamX(Math.min(z, 0)) + streamHalf(Math.min(z, 0)) + 5.5;
export const pathDist = (x, z) => Math.min(
  Math.abs(z - Math.sin(x * 0.22) * 1.6 * smooth(7, 14, Math.abs(x))),
  z < 3 && z > -58 ? Math.abs(x - pathX(z)) : 99);

/* One place for each section after the first, taking turns between the two banks and the meadow, so each is seen on
   its own. turn: degrees the front faces from +z. panel: where the words go, [x, height of its centre, z, height];
   panelTall: the same on upright screens, where it differs.
   view: the box (centre c, width w, height h, in the place's own measure) the camera fits to the screen, for wide
   and upright screens; lift raises the camera so it looks down. */
const bank = (z, side, off) => streamX(z) + side * (streamHalf(z) + off);   /* side -1 west, +1 east */
export const STATIONS = [
  { id: 'about', model: 'guide_seat', x: bank(-6.5, 1, 1.0), z: -6.5, turn: 55, size: [2.6, 2],
    view: { wide: { c: [0.02, 1.27, 0], w: 4.1, h: 2.55 }, tall: { c: [0.35, 1.2, 0], w: 2.62, h: 4.2 }, lift: 0.3 } },
  { id: 'projects', model: 'mill', x: bank(-17, -1, 0.5), z: -17, turn: 72, y: 0.15, size: [7.4, 3.4], panel: [1.3, 2.0, 1.1, 2.5],
    view: { wide: { c: [0, 1.9, 1.1], w: 9.5, h: 4.8 }, tall: { c: [1.3, 1.7, 1.1], w: 1.62, h: 4.2 }, lift: 0.07 } },
  { id: 'games', model: 'stall', x: pathX(-28) + 3.4, z: -28, turn: -55, size: [5.8, 2.6], panel: [0, 1.72, -0.06, 2.15],
    view: { wide: { c: [0, 1.98, 0], w: 6.5, h: 4.7 }, tall: { c: [0, 2.1, 0], w: 3.5, h: 4.85 }, lift: 0.06 } },
  { id: 'blogs', model: 'jetty', x: bank(-37.5, 1, 0.1), z: -37.5, turn: 70, y: 0.18, size: [3.6, 3.6], panel: [0.7, 1.86, 1.72, 1.46], panelTall: [0, 1.62, -0.7, 1.6],
    view: { wide: { c: [0.7, 0.5, -1.0], w: 6.0, h: 3.9 }, tall: { c: [0, 0.2, -2.6], w: 2.3, h: 5.2, lift: 0.75 }, lift: 0.5 } },
  { id: 'skills', model: 'arbor', x: pathX(-47) + 4.2, z: -47, turn: -50, size: [8.4, 2.6], panel: [0, 2.15, 0.2, 3.4],
    view: { wide: { c: [0, 2.42, 0], w: 8.6, h: 5.5 }, tall: { c: [0, 2.4, 0], w: 2.17, h: 4.9 }, lift: 0.03 } },
  { id: 'contact', model: 'postdesk', x: pathX(-57) - 1.4, z: -57, turn: 12, size: [6.8, 2.6], panel: [0, 2.0, 0.1, 2.9],
    view: { wide: { c: [0.0, 1.92, 0], w: 5.5, h: 4.15 }, tall: { c: [0, 1.9, 0], w: 1.76, h: 4.15 }, lift: 0.08 } },
];

export const HOUSE = { x: 24, z: -12, y: 0.95 };

function land(x, z) {
  const d = shore(x, z);
  if (d < 0) return -0.16 - Math.min(0.8, -d * 0.4);
  let y = -0.16 + 0.62 * smooth(0, 1.5, d) + Math.max(0, d - 2) * 0.03;
  y += (fbm(x * 0.09, z * 0.09) - 0.5) * 1.9 * smooth(2.5, 9, d);
  y += smooth(15, 48, d) * 11 * fbm(x * 0.035 + 3, z * 0.035) + Math.max(0, -z - 45) * 0.035 * smooth(3, 20, d);
  const h = 1 - smooth(4.6, 8.5, Math.hypot(x - HOUSE.x, z - HOUSE.z));
  return y * (1 - h) + HOUSE.y * h;
}

/* the ground is levelled where something is built */
const LEVEL = STATIONS.map((s) => ({ ...s, level: Math.max(0.42, land(s.x, s.z)) }));
export function height(x, z) {
  let y = land(x, z);
  if (y < 0) return y;
  for (const s of LEVEL) {
    const k = 1 - smooth(s.size[0] * 0.55, s.size[0] * 0.55 + 2.4, Math.hypot(x - s.x, z - s.z));
    y = y * (1 - k) + s.level * k;
  }
  return y;
}

/* how far inside a built place a spot is, measured square to its front: used to keep grass out of it */
export function within(x, z, margin = 0) {
  return STATIONS.some((s) => {
    const a = (s.turn * Math.PI) / 180, dx = x - s.x, dz = z - s.z;
    const u = dx * Math.cos(a) - dz * Math.sin(a), v = dx * Math.sin(a) + dz * Math.cos(a);
    return Math.abs(u) < s.size[0] / 2 + margin && Math.abs(v - 0.1) < s.size[1] / 2 + margin;
  });
}

/* the square of ground whose shadows and open sky are worked out beforehand */
export const SKY_BOX = { x: 3, z: -22, half: 47 };

export const NOISE_GLSL = /* glsl */ `
float h12(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*(3.-2.*f);
  return mix(mix(h12(i), h12(i+vec2(1,0)), u.x), mix(h12(i+vec2(0,1)), h12(i+vec2(1,1)), u.x), u.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int k=0;k<4;k++){ s += a*vn(p); p = mat2(1.6,1.2,-1.2,1.6)*p + 3.1; a *= .5; } return s/.9375; }
uniform sampler2D uGouache;
/* brushwork lying on a surface: x how light the stroke is, y how warm, z its bristle ridges; all around zero.
   k: how much the surface faces each way; X, Y: how w changes from dot to dot. They are told, not found out here: only then
   can the card really leave out the looks that are not needed (it must take every plain texture() in a branch) */
vec3 strokes(vec3 w, vec3 k, float size, vec3 X, vec3 Y){
  vec3 s = vec3(0.); w /= size; X /= size; Y /= size;
  if(k.x > .02) s += textureGrad(uGouache, w.zy + .31, X.zy, Y.zy).rgb*k.x;
  if(k.y > .02) s += textureGrad(uGouache, w.xz, X.xz, Y.xz).rgb*k.y;
  if(k.z > .02) s += textureGrad(uGouache, w.xy + .67, X.xy, Y.xy).rgb*k.z;
  return s - .5;
}
vec3 dabs(vec2 p, float lod){ return textureLod(uGouache, p, lod).rgb - .5; }
`;

export const STREAM_GLSL = /* glsl */ `
float streamX(float z){ return 2.6*sin(z*.085)*smoothstep(3.,16.,abs(z)) + 1.2*sin(z*.031+1.)*smoothstep(10.,40.,abs(z)); }
float streamHalf(float z){ return 4.6 + .7*sin(z*.17); }
float shore(vec2 p){ vec2 q = p - vec2(${POOL.x.toFixed(4)}, ${POOL.z.toFixed(1)}); q = abs(vec2(q.x*${POOL.c.toFixed(5)} - q.y*${POOL.s.toFixed(5)} + 2.7, q.x*${POOL.s.toFixed(5)} + q.y*${POOL.c.toFixed(5)} - 2.2)) - vec2(1.15,.95);
  return min(length(max(q,0.)) + min(max(q.x,q.y),0.) - .2, abs(p.x - streamX(p.y)) - streamHalf(p.y) + .2*sin(p.y*.9+p.x*.3) + .14*sin(p.y*2.1-p.x*1.3)); }
float pathDist(vec2 p){ float a = abs(p.y - sin(p.x*.22)*1.6*smoothstep(7.,14.,abs(p.x)));
  float z = min(p.y, 0.), n = abs(p.x - streamX(z) - streamHalf(z) - 5.5);
  return min(a, p.y < 3. && p.y > -58. ? n : 99.); }
`;

/* the slow drifts of colour over the land, worked out once into a picture (gouache.js): x, z of its middle and half its size */
export const LAND = { x: 0, z: -55, w: 112, h: 97 };
export const GROUND_GLSL = /* glsl */ `
uniform sampler2D uLand;
vec3 meadow(vec2 p){
  /* deep summer green, sunnier on the swells, with dry and cool drifts laid in by a broad brush */
  vec3 b = dabs(p/11., 2.), s = dabs(p/3.7+.4, 2.);
  vec3 f = textureLod(uLand, (p - vec2(${LAND.x}., ${LAND.z}.))/vec2(${2 * LAND.w}., ${2 * LAND.h}.) + .5, 0.).rgb;
  vec3 g = mix(vec3(.205,.395,.165), vec3(.47,.62,.20), smoothstep(.34,.64,f.x + b.x*.46 + s.x*.24));
  g = mix(g, vec3(.60,.625,.25), smoothstep(.56,.80,f.y + b.y*.34)*.62);
  return mix(g, vec3(.135,.335,.225), smoothstep(.52,.78,f.z - b.x*.25)*.62) * (1. + b.x*.42 + s.x*.20);
}`;

export const LIGHT_GLSL = /* glsl */ `
uniform vec3 uSun;
uniform vec3 uLamps[10];
uniform sampler2D uShadow, uShadowR;
uniform mat4 uShadowM;
uniform sampler2D uSky, uGround;
uniform float uSkyOn;
/* SPARE: for a card that is too slow for all of this, without what is missed least (main.js builds both) */
#ifdef SPARE
const int LOOKS = 4;
#else
const int LOOKS = 10;
#endif
float streamX_(float z){ return 2.6*sin(z*.085)*smoothstep(3.,16.,abs(z)) + 1.2*sin(z*.031+1.)*smoothstep(10.,40.,abs(z)); }
/* how much open sky a spot sees, from 0 to 1 (gouache.js) */
float lampsBy = 1.;   /* and whether any lamp stands near enough to light it */
float skyAt(vec3 w){
  vec2 q = (w.xz - vec2(3.,-22.))/94. + .5; vec2 e = abs(q-.5);
  float edge = max(e.x,e.y); if(uSkyOn < .5) return 1.;
  if(edge > .498){ lampsBy = 0.; return 1.; }
  vec2 land = textureLod(uGround, q, 0.).rg; lampsBy = land.g;
  float up = w.y - land.r; vec3 s = textureLod(uSky, q, 0.).rgb;
  float v = up < 1.1 ? mix(s.x, s.y, clamp((up-.12)/.98,0.,1.)) : mix(s.y, s.z, clamp((up-1.1)/1.5,0.,1.));
  return mix(v, 1., max(smoothstep(.44,.498,edge), smoothstep(2.8,7.,up)));
}
/* still cloud shadows lying on the slopes, clear of the walk */
float cloudShade(vec2 p){
  float keep = smoothstep(18.,27., abs(p.x - streamX_(p.y) - 3.)) * smoothstep(7.,14., length(p - vec2(24.,-12.)));
  if(keep <= 0.) return 1.;
  float n = vn(p*.043+2.7)*.72 + vn(p*.11+9.)*.28 + dabs(p/23., 2.).x*.10;
  return 1. - smoothstep(.52,.62,n)*keep*.72;
}
float shadowAt(vec3 w){
  vec4 p = uShadowM*vec4(w,1.); vec3 c = p.xyz/p.w;
  bool off = c.x<0.||c.x>1.||c.y<0.||c.y>1.||c.z>1.;
  /* well in front of, or behind, all that lies round it: every look below would say the same */
  vec2 near = off ? vec2(2.) : textureLod(uShadowR, c.xy, 0.).rg;
  if(near.y - c.z < -.0020) return 0.;
  float cloud = w.y > 14. ? 1. : cloudShade(w.xz);
  if(near.x - c.z > -.0008) return cloud;
  float a = .6, s = 0.;   /* the same pattern every frame, so shade never crawls */
  mat2 R = mat2(cos(a), sin(a), -sin(a), cos(a));
  for(int i=0;i<LOOKS;i++){
    float r = sqrt((float(i)+.5)/float(LOOKS)), t = float(i)*2.39996;
    s += smoothstep(-.0009, .0003, textureLod(uShadow, c.xy + R*vec2(cos(t),sin(t))*r*4.6/4096., 0.).r - c.z + .0011);
  }
  return s/float(LOOKS)*cloud;
}
/* raises a pattern h (in metres) off a surface, so light catches it */
vec3 bump(vec3 N, vec3 w, float h){
  vec3 dx = dFdx(w), dy = dFdy(w), r1 = cross(dy,N), r2 = cross(N,dx);
  float det = dot(dx,r1);
  vec3 g = sign(det)*(dFdx(h)*r1 + dFdy(h)*r2);
  vec3 n = abs(det)*N - g; float l = dot(n,n);
  return l > 1e-20 ? n*inversesqrt(l) : N;
}
/* each thing has brushwork of its own: where it starts, and how strong it is. One sheet of strokes running on from
   thing to thing looks like a dirty film over the whole picture */
vec3 brushAt = vec3(0.); float brush = 1.;
vec3 paint(vec3 alb, vec3 N, vec3 w, float sh){
  vec3 k = pow(abs(N), vec3(6.)); k /= k.x+k.y+k.z;
  vec3 X = dFdx(w), Y = dFdy(w), Xb = dFdx(brushAt), Yb = dFdy(brushAt);
  float near = 1.-smoothstep(4.,22.,length(w-cameraPosition));
  vec3 b = strokes(w + brushAt, k, 2.3, X + Xb, Y + Yb)*brush, f = vec3(0.);
  #ifndef SPARE   /* the finest brushwork */
  if(near > 0.) f = strokes(w*1.13 + 4. + brushAt, k, .62, X*1.13 + Xb, Y*1.13 + Yb)*brush;
  #endif
  /* poster colour: every stroke a touch lighter or darker, warmer or cooler than the last */
  alb *= 1. + b.x*.40 + (f.x*.24 + f.z*.10)*near;
  alb *= mix(vec3(.93,1.,1.08), vec3(1.08,1.,.91), clamp(.5 + b.y*.9 + f.y*.4*near, 0., 1.));
  float d = dot(N,uSun) + b.x*.26 + f.x*.12*near;   /* so light meets shade along a brushed edge */
  float lit = smoothstep(-.02,.34, d) * sh, open = skyAt(w + N*.35);
  vec3 V = normalize(cameraPosition - w);
  /* in shade: blue from whatever sky it can see, green thrown back from sunlit grass; corners sink into deep warm colour */
  vec3 dim = alb*mix(vec3(dot(alb,vec3(.3,.6,.1))), alb, 1.35)*vec3(.52,.44,.52) + alb*(vec3(.20,.195,.25) + vec3(.20,.17,.12)*max(dot(N,V),0.));
  vec3 sky = alb*(vec3(.50,.565,.735) + vec3(.06,.11,.17)*max(N.y,0.) + vec3(.17,.19,.05)*(.5-.5*N.y) + vec3(.27,.235,.17)*max(dot(N,V),0.)) + vec3(.008,.012,.030);
  vec3 shade = mix(dim, sky, smoothstep(.06,.74,open));
  vec3 sun = alb*(vec3(1.25,1.11,.83) + vec3(.02,.06,.12)*max(N.y,0.)) * mix(.84,1.,smoothstep(.15,.8,open)) + vec3(.030,.018,0.);
  vec3 c = mix(shade, sun, lit);
  c += alb*alb*vec3(.42,.13,.02)*4.*lit*(1.-lit)*.60;   /* colour warms where light turns to shade */
  float warm = 0.;
  #ifndef SPARE
  if(lampsBy > .01) for(int i=0;i<10;i++){ vec3 L = uLamps[i] - w; float d2 = dot(L,L); if(d2 < 16.) warm += exp(-d2*.34) * clamp(dot(N, L*inversesqrt(d2+.01))*.6+.55, 0., 1.); }
  #endif
  c += (alb*vec3(1.25,.70,.27) + vec3(.05,.028,.006)) * warm * mix(.40, .20, lit);
  return c;
}
vec3 haze(vec3 c, vec3 w){
  float d = length(w - cameraPosition);
  float f = 1. - exp(-max(d-45.,0.)*.0045);
  vec3 air = vec3(.64,.78,.90);
  return mix(c, air, f*.90);
}`;

/* In the water's reflection all that lies under the surface is left out. Where the card can cut that away by itself the
   shaders need not ask for every dot, and in the picture itself it can then pass over what is hidden before painting it. */
export const cut = { ready: false };   /* main.js looks whether it can */
const ASKS = 'if(vW.y < uClipY) discard;';
export function material(vertexShader, fragmentShader, uniforms = {}, extra = {}) {
  if (cut.ready) {   /* every shader has to answer, also those of things that are never under water */
    const asks = fragmentShader.includes(ASKS);
    fragmentShader = fragmentShader.replace(ASKS, '');
    vertexShader = `${asks ? 'uniform float uClipY;\n' : ''}${vertexShader.replace(/\}\s*$/, ` gl_ClipDistance[0] = ${asks ? 'vW.y - uClipY' : '1.'}; }`)}`;
    extra = { ...extra, extensions: { clipCullDistance: true } };
  }
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, ...uniforms }, vertexShader, fragmentShader, ...extra });
}

/* Much has to be worked out before the valley can open. Whoever has long work to do stops here now and then: once the page
   has been kept waiting for some milliseconds it is let go for a moment, so that the opening page goes on moving and answers */
const bell = new MessageChannel(), asleep = [];
let woke = 0;
bell.port1.onmessage = () => { woke = performance.now(); asleep.shift()(); };
export const breath = () => (performance.now() - woke < 24 ? undefined : new Promise((r) => { asleep.push(r); bell.port2.postMessage(0); }));

/* a wide stretch of land as many small ones (across by along, counted in the grid it was made of), so that only what is in
   sight has to be drawn. cell(i): which stretch a triangle belongs to, from its first corner */
export async function parted(geometry, mat, cell) {
  const idx = geometry.index.array, p = geometry.attributes.position, lists = new Map(), group = new THREE.Group(), v = new THREE.Vector3();
  for (let i = 0; i < idx.length; i += 3) {
    if (i % 12288 === 0) await breath();
    const k = cell(Math.min(idx[i], idx[i + 1], idx[i + 2]));
    let list = lists.get(k);
    if (!list) lists.set(k, (list = []));
    list.push(idx[i], idx[i + 1], idx[i + 2]);
  }
  for (const list of lists.values()) {
    await breath();
    const g = new THREE.BufferGeometry(), box = new THREE.Box3();
    for (const name of Object.keys(geometry.attributes)) g.setAttribute(name, geometry.attributes[name]);
    g.setIndex(list);
    for (const i of list) box.expandByPoint(v.fromBufferAttribute(p, i));
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    group.add(new THREE.Mesh(g, mat));
  }
  return group;
}

/* where a place stands: its own height if it has one (the mill and jetty stand in the water), else the ground's */
export const footing = (s) => s.y ?? height(s.x, s.z);

/* The boards are painted with the page's own lettering. On a slow line that can come after they are painted: whatever was
   lettered without it is listed here, and lettered again once it is there */
const FACES = ['Kaisei Decol', 'Zen Maru Gothic'].map((f) => `700 40px "${f}"`), hasty = new Set();
export const typefaces = () => Promise.all(FACES.map((f) => document.fonts.load(f)));
export function inked(draw) {
  if (!FACES.every((f) => document.fonts.check(f))) hasty.add(draw);
  return () => hasty.delete(draw);   /* for a board that is taken down before */
}
export async function reletter() {
  for (const draw of hasty) { hasty.delete(draw); await breath(); await draw(); }
}

/* a 2D canvas kept in ordinary memory. One kept on the graphics card can come back with letters missing, or empty, in some
   browsers, above all when it is handed over to the scene long after it was painted */
export const pen = (c) => c.getContext('2d', { willReadFrequently: true });
