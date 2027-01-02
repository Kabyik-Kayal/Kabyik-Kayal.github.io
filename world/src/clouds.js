/* Cumulus painted once at load. Thousands of small spheres are stamped into a height-and-normal picture,
   which is then shaded in flat watercolour bands. Stamping costs almost nothing compared with marching a
   volume every frame, and keeps the crisp billows of a painted sky. */
import * as THREE from 'three';
import { material, rng, NOISE_GLSL, breath, inked } from './shared.js';

/* puffs in a box A wide and 1 tall: {x, y, r, z} */
function puffs(kind, A, seed) {
  const R = rng(seed), all = [];
  const main = [];
  const add = (x, y, r, z) => main.push([x, y, r, z]);
  if (kind === 'tower') {
    for (let i = 0; i < 7; i++) add(A * (0.2 + (0.6 * i) / 6), 0.25 + R() * 0.05, 0.10 + R() * 0.06, R() * 0.05);
    let x = A * (0.42 + R() * 0.16), y = 0.34, r = 0.19;
    while (r > 0.08 && y < 0.80) {
      add(x, y, r, 0.04 + R() * 0.04);
      add(x + (R() < 0.5 ? -1 : 1) * r * (0.8 + R() * 0.4), y - r * 0.3, r * 0.68, R() * 0.06);
      x += (R() - 0.5) * r * 1.1;
      y += r * 0.82;
      r *= 0.83;
    }
  } else {
    const n = kind === 'bank' ? 11 : 6;
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1), env = Math.sin(Math.PI * (0.1 + f * 0.8));
      add(A * (0.12 + 0.76 * f), 0.3 + env * 0.18 * R(), 0.08 + env * 0.17 * (0.5 + R() * 0.7), R() * 0.08);
    }
  }
  for (const [x, y, r, z] of main) {
    all.push([x, y, r, z]);
    for (let k = 0; k < 16; k++) {
      const a = -0.25 + R() * 3.65, s = r * (0.22 + R() * 0.24);
      const cx = x + Math.cos(a) * r * 0.86, cy = y + Math.sin(a) * r * 0.86, cz = z + r * (0.15 + R() * 0.6);
      all.push([cx, cy, s, cz]);
      for (let j = 0; j < 7; j++) {
        const b = a + (R() - 0.5) * 2.6;
        all.push([cx + Math.cos(b) * s * 0.9, cy + Math.sin(b) * s * 0.9, s * (0.2 + R() * 0.24), cz + s * (R() * 0.7)]);
      }
    }
  }
  /* keep everything inside the picture */
  return all.map(([x, y, r, z]) => {
    const rr = Math.min(r, 0.14 + r * 0.3);
    const rad = r > 0.2 ? rr : r;
    return [Math.min(A - rad - 0.04, Math.max(rad + 0.04, x)), Math.min(0.95 - rad, y), rad, z];
  });
}

function stamp(renderer, list, A, W, H) {
  const target = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
  const quad = new THREE.PlaneGeometry(2, 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  geo.setAttribute('aPuff', new THREE.InstancedBufferAttribute(new Float32Array(list.flat()), 4));
  geo.instanceCount = list.length;
  const mesh = new THREE.Mesh(geo, material(
    `uniform float uA; in vec4 aPuff; out vec2 vD; flat out vec2 vP;
     void main(){ vD = position.xy; vP = aPuff.zw; vec2 p = aPuff.xy + position.xy*aPuff.z; gl_Position = vec4(p.x/uA*2.-1., p.y*2.-1., 0., 1.); }`,
    `in vec2 vD; flat in vec2 vP; out vec4 o;
     void main(){
       float d2 = dot(vD,vD); if(d2 > 1.) discard;
       float h = sqrt(1.-d2), top = vP.y + h*vP.x;
       gl_FragDepth = clamp(.9 - top*.8, 0., 1.);
       o = vec4(vD, h, 1.);
     }`, { uA: { value: A } }));
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  renderer.setClearColor(0x000000, 0);
  renderer.setRenderTarget(target);
  renderer.clear();
  renderer.render(scene, new THREE.Camera());
  return target;
}

function shade(renderer, source, A, W, H, seed) {
  const target = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false });
  const mat = material(
    `out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }`,
    `uniform sampler2D uG; uniform float uA, uSeed; in vec2 vUv; out vec4 o;
    ${NOISE_GLSL}
    void main(){
      vec2 p = vUv*vec2(uA,1.);
      vec2 warp = (vec2(fbm(p*7.+uSeed), fbm(p*7.+uSeed+9.))-.5)*.050 + (vec2(fbm(p*26.+uSeed), fbm(p*26.+4.))-.5)*.016;
      vec2 uv = vUv + warp/vec2(uA,1.);
      vec4 c = texture(uG, uv);
      vec3 soft = vec3(0.); float cover = 0., near = 0.;
      for(int i=0;i<16;i++){
        float a = float(i)*2.39996, r = sqrt((float(i)+.5)/16.);
        vec4 s = texture(uG, uv + vec2(cos(a),sin(a))*r*.045/vec2(uA,1.));
        soft += s.xyz*s.a; cover += s.a;
        near += texture(uG, uv + vec2(cos(a),sin(a))*r*.006/vec2(uA,1.)).a;
      }
      soft = cover > 0. ? soft/cover : vec3(0.,0.,1.);
      near /= 16.;
      vec3 sharp = c.a > 0. ? c.xyz/c.a : soft;
      vec3 n = normalize(mix(sharp, soft, .70) + vec3(0.,0.,.001));
      vec3 L = normalize(vec3(-.62,.66,.42));
      float brush = fbm(vec2(p.x*9.+p.y*4., p.y*17.)) - .5;
      float t = dot(n,L)*.54 + (p.y-.22)*.82 + .16 + brush*.16;
      t += dabs(p*.55 + uSeed, 1.).x*.16;
      vec3 col = mix(vec3(.50,.64,.82), vec3(.64,.76,.89), smoothstep(.16,.32,t));
      col = mix(col, vec3(.80,.86,.92), smoothstep(.38,.54,t));
      col = mix(col, vec3(.95,.945,.92), smoothstep(.56,.70,t));
      col = mix(col, vec3(1.,.985,.94), smoothstep(.76,.90,t));
      col = mix(col, vec3(1.,1.,.98), smoothstep(1.,1.12,t));
      float rim = smoothstep(.25,.65,near)*(1.-smoothstep(.65,.98,cover/16.));
      col = mix(col, vec3(1.,.98,.94), rim*smoothstep(-.1,.5,dot(n.xy,L.xy))*.8);
      /* flat, hazy base */
      float base = p.y + (fbm(p*vec2(3.5,16.)+uSeed)-.5)*.11;
      col = mix(vec3(.66,.80,.91), col, smoothstep(.15,.40,base));
      float alpha = smoothstep(.12,.70,near) * smoothstep(.13,.25,base);
      o = vec4(col, alpha);
    }`, { uG: { value: source }, uA: { value: A }, uSeed: { value: seed % 89 } });
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  renderer.setRenderTarget(target);
  renderer.render(scene, new THREE.Camera());
  return target.texture;
}

/* azimuth (degrees, right of straight ahead), elevation of the base, width, height, kind, seed */
const SKY = [
  [-31, 6, 34, 21, 'tower', 11], [41, 10, 30, 18, 'tower', 62], [-3, 7, 30, 9, 'bank', 7],
  [58, 7, 38, 12, 'bank', 23], [-70, 9, 40, 14, 'bank', 41], [95, 8, 40, 16, 'tower', 5],
  [-105, 8, 40, 16, 'tower', 9], [45, 23, 15, 5, 'small', 29],
  [-52, 24, 16, 6, 'small', 33], [140, 12, 50, 18, 'bank', 71], [-150, 14, 44, 16, 'bank', 73],
];

export async function clouds(renderer, rest) {
  const group = new THREE.Group();
  const rad = Math.PI / 180;
  for (const [az, el, wide, tall, kind, seed] of SKY) {
    const W = Math.round(wide * 20), H = Math.round(tall * 24), A = wide / tall;
    const g = stamp(renderer, puffs(kind, A, seed), A, W, H);
    const tex = shade(renderer, g.texture, A, W, H, seed);
    g.dispose();
    await rest(10);

    const centre = el + tall * 0.35;
    const dir = new THREE.Vector3(Math.sin(az * rad) * Math.cos(centre * rad), Math.sin(centre * rad), -Math.cos(az * rad) * Math.cos(centre * rad));
    const right = new THREE.Vector3(Math.cos(az * rad), 0, Math.sin(az * rad));
    const up = new THREE.Vector3().crossVectors(right, dir);
    const geo = new THREE.PlaneGeometry(2, 2);
    const p = geo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < 4; i++) {
      v.copy(dir).addScaledVector(right, p.getX(i) * Math.tan((wide * rad) / 2)).addScaledVector(up, p.getY(i) * Math.tan((tall * rad) / 2));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    const mesh = new THREE.Mesh(geo, material(
      `uniform float uTime; out vec2 vUv;
       void main(){
         vUv = uv;
         float a = uTime*.0012;
         vec3 q = vec3(position.x*cos(a) - position.z*sin(a), position.y, position.x*sin(a) + position.z*cos(a));
         gl_Position = projectionMatrix*vec4(mat3(viewMatrix)*q*500.,1.);
         gl_Position.z = gl_Position.w*.999985;
       }`,
      `uniform sampler2D uMap; in vec2 vUv; out vec4 o; void main(){ o = texture(uMap, vUv); }`,
      { uMap: { value: tex } },
      /* blend colour but leave the alpha channel alone: it carries the ink mask */
      { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    group.add(mesh);
  }
  renderer.setRenderTarget(null);
  return group;
}

/* the name, made of the same cloud: its letters are filled with puffs, big ones along the strokes and small ones billowing
   over their edges, and painted by the same light. It thins out and is gone as you walk on. */
const NAME_A = 6.4;
async function billows(text, font) {
  const H = 220, W = Math.round(H * NAME_A), c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  c.width = W; c.height = H;
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = g.lineCap = 'round';
  let px = H * 0.66;
  do { g.font = `700 ${px}px ${font}`; g.letterSpacing = `${px * 0.05}px`; } while (g.measureText(text).width > W * 0.93 && (px *= 0.98));
  g.fillText(text, W / 2, H * 0.66); g.lineWidth = px * 0.022; g.strokeText(text, W / 2, H * 0.66);
  const pic = g.getImageData(0, 0, W, H).data, far = new Float32Array(W * H);
  await breath();
  /* how deep inside a letter each spot lies */
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : far[y * W + x]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) far[y * W + x] = pic[(y * W + x) * 4 + 3] > 127 ? Math.min(at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.41, at(x + 1, y - 1) + 1.41, 99) : 0;
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) if (far[y * W + x]) far[y * W + x] = Math.min(far[y * W + x], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.41, at(x - 1, y + 1) + 1.41);
  await breath();
  const R = rng(19), list = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const d = far[y * W + x];
    if (!d) continue;
    const ridge = d >= at(x - 1, y) && d >= at(x + 1, y) && d >= at(x, y - 1) && d >= at(x, y + 1), k = R();
    if (ridge ? k < 0.5 : d > 2 && k < 0.03) list.push([x, y, d * (ridge ? 1.04 : 0.95), 0]);
    else if (d < 2.2 && k < 0.16) list.push([x, y, px * (0.008 + R() * 0.016), px * 0.02 * R()]);
  }
  return list.map(([x, y, r, z]) => [x / H, 1 - y / H, r / H, z / H]);
}

export async function skyName(renderer, text, font) {
  const W = 1920, H = Math.round(W / NAME_A);
  const target = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
  const scene = new THREE.Scene(), shape = { value: null };
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material(
    `out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }`,
    `uniform sampler2D uG; in vec2 vUv; out vec4 o;
    ${NOISE_GLSL}
    const float A = ${NAME_A.toFixed(1)};
    void main(){
      vec2 p = vUv*vec2(A,1.);
      vec2 uv = vUv + (vec2(fbm(p*22.), fbm(p*22.+9.))-.5)*.012/vec2(A,1.);
      vec4 c = texture(uG, uv);
      vec3 soft = vec3(0.); float cover = 0., near = 0., wide = 0.;
      for(int i=0;i<24;i++){
        float a = float(i)*2.39996, r = sqrt((float(i)+.5)/24.); vec2 d = vec2(cos(a),sin(a))*r/vec2(A,1.);
        vec4 s = texture(uG, uv + d*.022); soft += s.xyz*s.a; cover += s.a;
        near += texture(uG, uv + d*.0045).a; wide += texture(uG, uv + d*.11).a;
      }
      soft = cover > 0. ? soft/cover : vec3(0.,0.,1.); near /= 24.; wide /= 24.;
      vec3 sharp = c.a > 0. ? c.xyz/c.a : soft;
      vec3 n = normalize(mix(sharp, soft, .55) + vec3(0.,0.,.001));
      float t = dot(n, normalize(vec3(-.62,.66,.42)))*.50 + (p.y-.52)*1.15 + .44 + (fbm(vec2(p.x*14.+p.y*6., p.y*30.))-.5)*.14;
      vec3 col = mix(vec3(.66,.77,.91), vec3(.80,.87,.94), smoothstep(.16,.26,t));
      col = mix(col, vec3(.93,.95,.95), smoothstep(.34,.43,t));
      col = mix(col, vec3(1.,.96,.91), smoothstep(.50,.58,t));
      col = mix(col, vec3(1.,1.,.97), smoothstep(.70,.80,t));
      col *= .97;
      float body = smoothstep(.15,.70,near);
      body *= mix(.62, 1., smoothstep(.22,.52,p.y + (fbm(p*vec2(4.,9.))-.5)*.20));   /* its foot is lost in the haze */
      /* the blue is a little deeper close round the letters, so they stand clear of it */
      float halo = smoothstep(0.,.55,wide)*.34*(1.-body);
      float al = body + halo;
      o = vec4(mix(vec3(.16,.42,.74), col, al > 0. ? body/al : 0.), al);
    }`, { uG: shape })));
  const paint = async () => {
    const puffed = await billows(text, font), g = stamp(renderer, puffed, NAME_A, W, H);
    shape.value = g.texture;
    renderer.setRenderTarget(target);
    renderer.render(scene, new THREE.Camera());
    renderer.setRenderTarget(null);
    g.dispose();
  };
  inked(paint);
  await paint();

  const show = { value: 1 }, geo = new THREE.PlaneGeometry(2, 2);
  const mesh = new THREE.Mesh(geo, material(
    `out vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*vec4(mat3(viewMatrix)*position*500.,1.); gl_Position.z = gl_Position.w*.99998; }`,
    `uniform sampler2D uMap; uniform float uTime, uShow; in vec2 vUv; out vec4 o; ${NOISE_GLSL}
    void main(){
      vec2 p = vUv*vec2(${NAME_A.toFixed(1)},1.), air = vec2(fbm(p*3.+uTime*.06), fbm(p*3.+7.-uTime*.05))-.5;
      vec4 c = texture(uMap, vUv + air*vec2(.0016,.010)*(1. + 9.*(1.-uShow)));
      float n = fbm(p*5.);
      o = vec4(c.rgb, c.a*smoothstep(n-.02, n+.30, uShow*1.32)); }`, { uMap: { value: target.texture }, uShow: show },
    { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return {
    mesh,
    /* az, el: where its middle stands in the sky; span: how much of the sky it takes, all in degrees */
    place(az, el, span) {
      const rad = Math.PI / 180, p = geo.attributes.position, k = Math.tan(span * rad / 2), v = new THREE.Vector3();
      const dir = new THREE.Vector3(Math.sin(az * rad) * Math.cos(el * rad), Math.sin(el * rad), -Math.cos(az * rad) * Math.cos(el * rad));
      const right = new THREE.Vector3(Math.cos(az * rad), 0, Math.sin(az * rad)), up = new THREE.Vector3().crossVectors(right, dir);
      [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([x, y], i) => { v.copy(dir).addScaledVector(right, x * k).addScaledVector(up, y * k / NAME_A); p.setXYZ(i, v.x, v.y, v.z); });
      p.needsUpdate = true;
    },
    update(progress, arrive = 0) {   /* it gathers as you arrive, and thins away as you walk on */
      const k = Math.min(1, Math.max(0, Math.max((progress - 0.06) / 0.34, arrive * 1.25)));
      show.value = 1 - k * k * (3 - 2 * k);
      mesh.visible = k < 1;
    },
  };
}
