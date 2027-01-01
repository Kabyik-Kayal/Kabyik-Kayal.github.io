/* The wind that carries you from one place to the next: petals and leaves swept along with you, and the long curling
   strokes painters use to draw a gust. Nothing of it is left once you have arrived. */
import * as THREE from 'three';
import { U, material, rng } from './shared.js';
import { over } from './props.js';
import { wind } from './sound.js';

const N = 240, STROKES = 18;
export function breeze() {
  const group = new THREE.Group(), R = rng(31), uAlong = { value: new THREE.Vector3() }, uView = { value: new THREE.Vector3() };
  /* both are scattered through a box of air that goes with you; whatever leaves it on one side comes in at the other */
  const AIR = `uniform float uTime; uniform vec3 uBlow, uAlong, uView;
    const vec3 BOX = vec3(20., 7., 20.);
    vec3 drift(vec3 seed){ vec3 p = seed*BOX + uAlong; return mod(p - uView + BOX*.5, BOX) - BOX*.5 + uView; }`;
  const quad = new THREE.PlaneGeometry(1, 0.62, 2, 1), bits = new THREE.InstancedBufferGeometry();
  bits.index = quad.index;
  bits.setAttribute('position', quad.attributes.position);
  bits.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(N * 4).map(() => R()), 4));
  bits.instanceCount = N;
  const petals = new THREE.Mesh(bits, material(
    `in vec4 aSeed; out vec3 vC; out vec2 vP; ${AIR}
     void main(){
       vec3 c = drift(aSeed.xyz); float t = uTime*(2.4+aSeed.w*2.) + aSeed.x*40.;
       c += vec3(sin(t*.7), sin(t*.9+2.)*.7, cos(t*.6))*.28;
       float near = distance(c, uView), size = (.075 + .055*aSeed.w)*smoothstep(1.8,3.4,near)*smoothstep(10.,7.5,near)*smoothstep(aSeed.y*.55, aSeed.y*.55+.25, uBlow.z);
       vec3 q = vec3(position.xy*size, position.x*position.x*size*.9); vP = position.xy*vec2(2.,3.2);
       float a = t*1.3, b = t*.9+aSeed.z*6.;
       q.yz = mat2(cos(a),sin(a),-sin(a),cos(a))*q.yz; q.xz = mat2(cos(b),sin(b),-sin(b),cos(b))*q.xz;
       vC = aSeed.w > .72 ? vec3(.56,.72,.28) : mix(vec3(1.,.74,.80), vec3(1.,.90,.92), aSeed.z); vC *= .86 + .18*abs(cos(a));
       gl_Position = projectionMatrix*viewMatrix*vec4(c+q,1.); }`,
    `in vec3 vC; in vec2 vP; out vec4 o; void main(){ if(vP.y*vP.y > (1.-vP.x)*(vP.x+1.)*(1.1-.35*vP.x)) discard; o = vec4(vC, 0.); }`, { uAlong, uView }, { side: THREE.DoubleSide }));
  const SEG = 64, pos = [], idx = [];
  for (let i = 0; i <= SEG; i++) { pos.push(i / SEG, -1, 0, i / SEG, 1, 0); if (i < SEG) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  const lines = new THREE.InstancedBufferGeometry();
  lines.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  lines.setIndex(idx);
  lines.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(STROKES * 4).map(() => R()), 4));
  lines.instanceCount = STROKES;
  const strokes = new THREE.Mesh(lines, material(
    `in vec4 aSeed; out float vU, vV, vA; ${AIR}
     /* a stroke: a long lazy wave, and on some a curl at the end */
     vec3 path(float u, vec3 f, vec3 up, float s){ float x = u*6.5, c = smoothstep(.62,.95,u)*step(.45,s), a = c*6.0;
       return f*(x - c*1.0 + sin(a)*.34*c) + up*(sin(u*5.+s*9.)*.28 + (1.-cos(a))*.34*c); }
     void main(){
       vec3 f = normalize(vec3(uBlow.x,.0001,uBlow.y)), up = vec3(0.,1.,0.), c = drift(aSeed.xyz*vec3(1.,.8,1.)) - f*3.2;
       float u = position.x; vec3 p = c + path(u,f,up,aSeed.w), q = c + path(u+.01,f,up,aSeed.w);
       vec3 side = normalize(cross(q-p, uView-p));
       float cycle = fract(uTime*(.55+.3*aSeed.w) + aSeed.x*7.), head = cycle*1.5;
       vU = (head - u)/.5; vV = position.y; float near = distance(c + f*3.2, uView);
       vA = smoothstep(.15,.6,uBlow.z)*smoothstep(2.4,4.,near)*smoothstep(10.,8.,near);
       p += side*position.y*(.014+.009*aSeed.z)*near*.35*sin(clamp(vU,0.,1.)*3.1416);
       gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }`,
    `in float vU, vV, vA; out vec4 o; void main(){ if(vU < 0. || vU > 1.) discard; o = vec4(1.,1.,.98, vA*.80*sin(vU*3.1416)*(1.-vV*vV*.7)); }`, { uAlong, uView }, { ...over }));
  strokes.renderOrder = 8;
  for (const m of [petals, strokes]) { m.frustumCulled = false; group.add(m); }

  let force = 0, was = null;
  const step = new THREE.Vector3();
  return {
    group,
    get force() { return force; },
    /* pace: how fast you are walking, 0 to 1 and above */
    update(dt, pace, camera) {
      uView.value.copy(camera.position);
      if (was && dt > 0) {
        step.copy(camera.position).sub(was).setY(0);
        const d = step.length(), b = U.uBlow.value;
        if (d > 1e-4 && d < 4) { step.divideScalar(d); const k = 1 - Math.exp(-dt * (force < 0.05 ? 60 : 3)); b.x += (step.x - b.x) * k; b.y += (step.z - b.y) * k; }
      }
      was = (was || new THREE.Vector3()).copy(camera.position);
      const want = Math.min(1, pace);
      force += (want - force) * (1 - Math.exp(-dt * (want > force ? 4.5 : 1.9)));
      if (force < 0.004 && want === 0) force = 0;
      U.uBlow.value.z = force;
      uAlong.value.x += U.uBlow.value.x * force * dt * 7.5;
      uAlong.value.z += U.uBlow.value.y * force * dt * 7.5;
      uAlong.value.y += Math.sin(U.uTime.value * 0.9) * force * dt * 0.5;
      group.visible = force > 0.02;
      wind(force, step.x * 0.4);
    },
  };
}
