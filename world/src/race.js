/* The water that works the mill. It runs down the flume from its spring, leaps onto the top of the wheel, rides down in
   the buckets, and each bucket pours itself out into the pool as it tips over at the bottom. Everything is measured in
   the mill's own place: x to the right, y up, z to the front, the wheel turning about z. */
import * as THREE from 'three';
import { material, splash, NOISE_GLSL } from './shared.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ramp = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const TAU = Math.PI * 2, RAD = Math.PI / 180, G = 9.8;

/* the wheel's buckets, as blender/places.py builds them: [how far out, how far round from the floor board] */
const BUCKETS = 16, STEP = TAU / BUCKETS;
const SOLE = 1.235, ELBOW = 1.56, LIP = 1.75, LEAN = -0.13, HALF = 0.285;
const SIDES = [[SOLE, -0.37], [SOLE, -0.18], [SOLE, 0], [ELBOW, 0], [LIP, LEAN], [ELBOW, -0.37]];
/* the flume: where it leaves the hill, its bend behind the mill, its mouth */
const TURN = 10 * RAD, FAR = 35, BEND = new THREE.Vector3(-3.35, 4.1, -0.9), MOUTH = new THREE.Vector3(-2.5, 3.78, 1.45);
const SPRING = new THREE.Vector3(BEND.x - Math.sin(TURN) * FAR, BEND.y + 0.012 * FAR, BEND.z - Math.cos(TURN) * FAR);

/* the colours of white water. s: 0 deep to 1 foam */
const WHITE = `vec3 white(float s){ vec3 c = mix(vec3(.22,.50,.66), vec3(.47,.75,.86), smoothstep(.26,.46,s)); c = mix(c, vec3(.78,.92,.96), smoothstep(.46,.60,s)); return mix(c, vec3(.99), smoothstep(.62,.72,s)); }`;
/* water is cut out, not see-through: it hides what is behind it, and the ink drawn there */
const wet = { side: THREE.DoubleSide };

/* the face of the water in the flume and the buckets: streaks carried along v */
const face = (speed) => material(
  `in float aDeep; out vec2 vUv; out float vDeep; void main(){ vUv = uv; vDeep = aDeep; gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }`,
  `uniform float uTime; in vec2 vUv; in float vDeep; out vec4 o;
   ${NOISE_GLSL}${WHITE}
   void main(){
     vec2 p = vec2(vUv.x*9., vUv.y*2.2 - uTime*${speed.toFixed(2)});
     float s = vn(p)*.55 + vn(p*vec2(2.3,2.7))*.45, line = smoothstep(.10,.0,vDeep);
     vec3 c = mix(white(s*.80 + .10), vec3(.13,.45,.58), smoothstep(.02,.34,vDeep)*.75);
     c = mix(c, vec3(.96,.99,1.), line*.55);
     o = vec4(c, 0.); }`, {}, wet);

/* water in the air. Its pattern is laid out by how long it has been falling, so it draws out into threads as it gathers speed */
const fallingFrag = `uniform float uTime; in vec3 vQ; in vec2 vK; out vec4 o;
   ${NOISE_GLSL}${WHITE}
   void main(){   /* vQ: round it, seconds fallen, metres left to fall. vK: how much water, whose it is */
     float t = (vQ.y - uTime)*5.2 + vK.y*17.;
     float s = vn(vec2(vQ.x*15., t))*.45 + vn(vec2(vQ.x*34., t*2.1))*.30 + vn(vec2(vQ.x*6., t*.8 + 4.))*.35;
     float foot = smoothstep(.26,.0,vQ.z + (s-.5)*.3), thin = mix(.66, .27, smoothstep(.05,.75,vK.x)) + smoothstep(.1,.6,vQ.y)*.12 + smoothstep(.07,.0,vQ.z)*.22;
     if(s < thin) discard;
     o = vec4(white(.24 + (s-thin)*1.15 + foot*.22), 0.); }`;

/* a hose of water: round (u) and along (v) */
function hose(round, long) {
  const pos = [], idx = [];
  for (let j = 0; j <= long; j++) for (let i = 0; i <= round; i++) pos.push(i / round, j / long, 0);
  for (let j = 0; j < long; j++) for (let i = 0; i < round; i++) { const a = j * (round + 1) + i, b = a + round + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export function race({ calm }) {
  const group = new THREE.Group();
  const add = (m, order) => { m.frustumCulled = false; m.renderOrder = order; group.add(m); return m; };

  /* ---- down the flume ---- */
  {
    const pos = [], uv = [], deep = [], idx = [], path = [], long = [0];
    for (let k = 0; k <= 12; k++) path.push(SPRING.clone().lerp(BEND, k / 12));
    path.push(MOUTH.clone().lerp(BEND, 0.5), MOUTH);
    for (let k = 1; k < path.length; k++) long.push(long[k - 1] + path[k].distanceTo(path[k - 1]));
    path.forEach((p, k) => {
      const q = path[Math.min(k + 1, path.length - 1)].clone().sub(path[Math.max(k - 1, 0)]).setY(0).normalize(), depth = k === path.length - 1 ? 0.075 : 0.13;
      for (const s of [-1, 1]) { pos.push(p.x - q.z * s * 0.215, p.y + depth, p.z + q.x * s * 0.215); uv.push((s + 1) * 0.22, long[k]); deep.push(0.1); }
      if (k) idx.push(k * 2 - 2, k * 2 - 1, k * 2, k * 2 - 1, k * 2 + 1, k * 2);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aDeep', new THREE.Float32BufferAttribute(deep, 1));
    g.setIndex(idx);
    add(new THREE.Mesh(g, face(3.2)), 0);
  }

  /* ---- over its mouth and onto the wheel ---- */
  const out = MOUTH.clone().sub(BEND).setY(0).normalize(), leap = { value: 0.4 };
  const jet = add(new THREE.Mesh(hose(20, 18), material(
    `uniform vec3 uFrom, uOut; uniform float uLeap; out vec3 vQ; out vec2 vK;
     void main(){ float a = position.x*6.2832, t = position.y*uLeap, fall = 4.9*t*t;
       vec3 across = vec3(uOut.z, 0., -uOut.x), c = uFrom + uOut*(t*.62 - .05) - vec3(0., fall, 0.);
       vec3 up = normalize(vec3(0.,1.,0.)*.62 + uOut*9.8*t);   /* square to the way it flies */
       float wide = .205 - .05*smoothstep(0.,.4,t), thick = .036 + .012*sin(a*3. + t*20.);
       vec2 r = vec2(cos(a), sin(a)); r = sign(r)*pow(abs(r), vec2(.6));
       c += across*r.x*wide + up*r.y*thick;
       vQ = vec3(r.x*.2 + r.y*.03, t, uLeap*3. - t*3.); vK = vec2(1., 0.);
       gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(c,1.); }`, fallingFrag,
    { uFrom: { value: MOUTH.clone().setY(MOUTH.y + 0.062) }, uOut: { value: out }, uLeap: leap }, wet)), 0);

  /* ---- in the buckets ---- */
  const MOST = BUCKETS * 2 * 30, held = new THREE.BufferGeometry();
  const heldPos = new THREE.BufferAttribute(new Float32Array(MOST * 3), 3), heldUv = new THREE.BufferAttribute(new Float32Array(MOST * 2), 2), heldDeep = new THREE.BufferAttribute(new Float32Array(MOST), 1);
  for (const [name, a] of [['position', heldPos], ['uv', heldUv], ['aDeep', heldDeep]]) { a.setUsage(THREE.DynamicDrawUsage); held.setAttribute(name, a); }
  add(new THREE.Mesh(held, face(0.5)), 0);

  /* ---- pouring out of them ---- */
  const pours = hose(18, 14), aTop = new THREE.InstancedBufferAttribute(new Float32Array(BUCKETS * 4), 4);
  aTop.setUsage(THREE.DynamicDrawUsage);
  pours.setAttribute('aTop', aTop);   /* x, y, where it lands, how much */
  const pour = add(new THREE.InstancedMesh(pours, material(
    `in vec4 aTop; uniform float uTime, uMid; out vec3 vQ; out vec2 vK;
     void main(){ float a = position.x*6.2832, all = max(aTop.y - aTop.z, .01), fall = all*position.y*position.y, t = sqrt(fall/4.9), k = aTop.w;
       vec2 r = vec2(cos(a), sin(a)); r = sign(r)*pow(abs(r), vec2(.7));
       float id = float(gl_InstanceID), wide = .275*mix(.55,1.,smoothstep(0.,.5,k))*(1. - .16*smoothstep(0.,.5,t)), thick = (.022 + .052*k)*(1. + .25*sin(a*2. + id) + .35*smoothstep(.2,.0,all-fall));
       vec3 c = vec3(aTop.x - .16*t - .01 + r.x*thick, aTop.y - fall + .012, uMid + r.y*wide + .012*sin(uTime*3. + id*2. + t*9.));
       vQ = vec3(r.y*.25 + r.x*.05, t, all - fall); vK = vec2(k, id);
       gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(k < .01 ? vec3(0.,-99.,0.) : c, 1.); }`, fallingFrag,
    { uMid: { value: 1.5 } }, wet), BUCKETS), 0);

  /* ---- and thrown about: every drop leaves from where water strikes and flies until it meets the pool ---- */
  const MANY = 130, o = new THREE.Object3D(), fly = Array.from({ length: MANY }, () => ({ p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), r: 0, wait: Math.random() * 1.2 }));
  const drops = add(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), material(
    `out vec3 vN; void main(){ vN = mat3(modelMatrix)*normalize(position); gl_Position = projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); }`,
    `in vec3 vN; out vec4 o; void main(){ o = vec4(mix(vec3(.62,.84,.92), vec3(1.), smoothstep(-.5,.35,normalize(vN).y)), 0.); }`), MANY), 0);
  const any = (a, b) => a + Math.random() * (b - a);

  const poly = [], cut = [];
  let used = 0, ringAt = 0;
  const put = (x, y, z, u, v, deep) => { heldPos.setXYZ(used, x, y, z); heldUv.setXY(used, u, v); heldDeep.setX(used++, deep); };

  /* wheel: the thing that turns. pool: how high the water under it stands. near: whether anyone is there to see it */
  function update(t, dt, wheel, spin, pool, tall, near) {
    const { x: cx, y: cy, z: cz } = wheel.position, landings = [];
    leap.value = tall ? Math.sqrt((MOUTH.y - pool) / 4.9) : 0.385;   /* on upright screens the wheel stands in the stream, and the flume pours past it */
    used = 0;
    for (let k = 0; k < BUCKETS; k++) {
      const a = (((wheel.rotation.z + k * STEP) % TAU) + TAU) % TAU, deg = a / RAD;
      aTop.setXYZW(k, 0, 0, 0, 0);
      if (tall || deg < 84 || deg > 262) continue;
      const at = ([r, d]) => [cx + Math.cos(a + d) * r, cy + Math.sin(a + d) * r];
      poly.length = cut.length = 0;
      for (const s of SIDES) poly.push(at(s));
      const lip = poly[4], brim = Math.min(lip[1], poly[5][1] + 0.05), low = Math.min(...poly.map((p) => p[1]));
      const level = low + ramp(88, 116, deg) * 0.9 * (brim - low) + Math.sin(t * 3.1 + k * 1.7) * 0.006;
      /* what of the bucket lies under that level */
      for (let i = 0; i < poly.length; i++) {
        const p = poly[i], q = poly[(i + 1) % poly.length], inP = p[1] <= level, inQ = q[1] <= level;
        if (inP) cut.push(p);
        if (inP !== inQ) { const f = (level - p[1]) / (q[1] - p[1]); cut.push([p[0] + (q[0] - p[0]) * f, level]); }
      }
      if (cut.length > 2 && level - low > 0.012) {
        for (const side of [HALF, -HALF]) for (let i = 1; i < cut.length - 1; i++) for (const p of [cut[0], cut[i], cut[i + 1]]) put(p[0], p[1], cz + side, p[0] - cx, p[1] + k, level - p[1]);
        let x0 = 9, x1 = -99;
        for (const p of cut) if (level - p[1] < 1e-4) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); }
        if (x1 > x0) for (const [x, z] of [[x0, -1], [x0, 1], [x1, 1], [x0, -1], [x1, 1], [x1, -1]]) put(x, level, cz + z * HALF, z * 0.3, x + k, 0);
      }
      /* brimming over into the bucket below on the way down; pouring into the pool once its lip has passed the side */
      const tip = deg + LEAN / RAD, much = tip < 177 ? 0.34 * ramp(112, 128, tip) * (1 - ramp(168, 177, tip)) : ramp(178, 196, tip) * (1 - ramp(222, 243, tip));
      if (much > 0.01) {
        const under = tip < 177 ? cy + Math.sin(a + STEP) * (ELBOW - 0.06) + 0.03 : pool;
        aTop.setXYZW(k, lip[0], Math.max(lip[1], under + 0.02), under, much);
        if (tip >= 177 && much > 0.25) landings.push(lip[0] - 0.16 * Math.sqrt((lip[1] - pool) / 4.9));
      }
    }
    held.setDrawRange(0, used);
    heldPos.needsUpdate = heldUv.needsUpdate = heldDeep.needsUpdate = aTop.needsUpdate = true;

    drops.visible = near && !calm.matches;
    if (!drops.visible) return;
    const rush = clamp(Math.abs(spin), 0.16, 4);
    fly.forEach((d, i) => {
      if (d.p.y < pool) {
        d.r *= 0.5;
        if ((d.wait -= dt) < 0) {
          const s = any(-1, 1);
          if (tall) { d.p.set(cx + s * 0.3, pool + 0.02, cz + any(-0.15, 0.2)); d.v.set(s * 0.3 - spin * 0.3, any(0.5, 0.9) * (0.8 + rush * 0.25), any(-0.1, 0.4)); d.r = any(0.008, 0.018); }
          else if (i % 4 === 0) { d.p.set(MOUTH.x + 0.06 + s * 0.16, cy + 1.62, cz + any(-0.1, 0.25)); d.v.set(s * 0.55 - spin * 0.7, any(0.7, 1.4), any(-0.4, 0.3)); d.r = any(0.010, 0.022); }
          else if (landings.length) { d.p.set(landings[Math.floor(Math.random() * landings.length)] + s * 0.05, pool + 0.02, cz + any(-0.27, 0.3)); if (i % 4 === 1) { d.v.set(any(-0.75, 0.75), any(0.9, 2.1) * (0.85 + rush * 0.15), any(-0.35, 0.85)); d.r = any(0.012, 0.026); } else { d.v.set(any(-0.5, 0.5), any(0.35, 1.0), any(-0.2, 0.55)); d.r = any(0.018, 0.042); } }
          d.wait = any(0.02, 0.35);
        }
      } else { d.v.y -= G * dt; d.p.addScaledVector(d.v, dt); }
      o.position.copy(d.p);
      o.scale.setScalar(Math.max(1e-4, d.r));
      o.updateMatrix();
      drops.setMatrixAt(i, o.matrix);
    });
    drops.instanceMatrix.needsUpdate = true;
    if (landings.length && (t > ringAt || ringAt > t + 3)) {   /* slow rings going out over the pool */
      ringAt = t + 0.75;
      o.position.set(landings[0], pool, cz);
      group.localToWorld(o.position);
      splash(o.position.x, o.position.z, 0.34);
    }
  }
  return { group, update };
}
