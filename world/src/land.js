/* The ground, the sky, and where the woods grow. */
import * as THREE from 'three';
import { small, material, parted, height, rng, fbm, noise, shore, pathDist, STATIONS, NOISE_GLSL, STREAM_GLSL, GROUND_GLSL, LIGHT_GLSL, breath } from './shared.js';
import { forestHeight } from './mountains.js';

/* how far it is to the nearest built place, written out for the ground's shader */
const places = STATIONS.map((s) => {
  const a = (s.turn * Math.PI) / 180, f = (v) => v.toFixed(3);
  return `{ vec2 q = vW.xz - vec2(${f(s.x)}, ${f(s.z)}); q = vec2(q.x*${f(Math.cos(a))} - q.y*${f(Math.sin(a))}, q.x*${f(Math.sin(a))} + q.y*${f(Math.cos(a))}) - vec2(0.,.1);
    vec2 e = abs(q) - vec2(${f(s.size[0] / 2)}, ${f(s.size[1] / 2)}); by = min(by, length(max(e,0.)) + min(max(e.x,e.y),0.)); }`;
}).join('\n');

export async function ground() {
  const N = small ? 190 : 260, g = new THREE.PlaneGeometry(2, 2, N, N);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (i % 1024 === 0) await breath();
    const u = p.getX(i), v = p.getY(i);
    const x = Math.sign(u) * Math.pow(Math.abs(u), 1.7) * 110;
    const z = v > 0 ? -Math.pow(v, 1.7) * 150 : Math.pow(-v, 1.7) * 40;
    p.setXYZ(i, x, height(x, z), z);
  }
  await breath();
  g.computeVertexNormals();
  return parted(g, material(
    `out vec3 vW; out vec3 vN; void main(){ vW = position; vN = normal; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`,
    `uniform float uClipY; in vec3 vW; in vec3 vN; out vec4 o;
    ${NOISE_GLSL}${STREAM_GLSL}${GROUND_GLSL}${LIGHT_GLSL}
    void main(){
      if(vW.y < uClipY) discard;
      float d = shore(vW.xz);
      float far = length(vW - cameraPosition), close = 1.-smoothstep(6.,20.,far);
      vec3 col = meadow(vW.xz) * .86;
      /* each ragged edge is worked out only where it can run */
      float walk = pathDist(vW.xz), soil = walk < 1.25 ? 1. - smoothstep(.5,.95, walk + (fbm(vW.xz*1.3)-.5)*.6) : 0.;
      soil *= max(smoothstep(5.6,6.2,abs(vW.x)), step(vW.z, -2.));
      float by = 99.;
      ${places}
      float shade = 1. - smoothstep(-.25,.75,by), worn = by < 1.85 ? 1. - smoothstep(.2,1.3,by + (fbm(vW.xz*1.7)-.5)*1.1) : 0.;
      soil = max(soil, worn);
      /* trodden earth, with small stones pressed into it */
      vec3 earth = col; float h = 0.;
      if(soil > .004){ earth = mix(vec3(.55,.40,.27), vec3(.76,.60,.41), smoothstep(.34,.66,fbm(vW.xz*1.9))) * (.93 + .14*vn(vW.xz*13.));
      h = fbm(vW.xz*3.)*.03;
      if(close > 0. && uClipY < -1.) for(int k=0;k<2;k++){
        float size = k==0 ? 3.1 : 7.3; vec2 q = vW.xz*size + float(k)*5.3, i = floor(q), f = fract(q)-.5-(vec2(h12(i+3.), h12(i+9.))-.5)*.55;
        float r = .10 + .20*h12(i+17.), dd = length(f*vec2(1.,.7+.5*h12(i+21.)))*(1.+.25*vn(q*3.)), on = step(.45, h12(i))*(1.-smoothstep(r-.05,r,dd));
        earth = mix(earth, mix(vec3(.47,.45,.45), vec3(.74,.69,.60), h12(i+31.)), on*.85);
        h += sqrt(max(0., 1.-dd*dd/(r*r)))*on*.16*r/size;
      }
      h *= soil*(1.-smoothstep(7.,18.,far)); }
      col = mix(col, earth, soil);
      if(d < 1.4) col = mix(col, vec3(.62,.54,.38)*(.82+.36*vn(vW.xz*7.)), 1. - smoothstep(.55,1.05, d + (fbm(vW.xz*2.2)-.5)*.7));
      col = mix(col, vec3(.33,.31,.24), 1. - smoothstep(.0,.14, vW.y));  /* wet line */
      vec3 N = bump(normalize(vN), vW, h);
      col = paint(col, N, vW, shadowAt(vW));
      col *= mix(vec3(1.), vec3(.88,.86,.92), shade);
      o = vec4(haze(col, vW), 0.);
    }`), (i) => Math.floor((i % (N + 1)) / (N / 5)) + 100 * Math.floor(Math.floor(i / (N + 1)) / (N / 5)));
}

export function sky() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(900, 64, 32), material(
    `out vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position.z = gl_Position.w*.99999; }`,
    `uniform float uTime; uniform vec3 uSun; in vec3 vD; out vec4 o;
    ${NOISE_GLSL}
    float cloudAt(vec2 q){ return fbm(q + vec2(fbm(q*2.3), fbm(q*2.3+5.))*.55); }
    void main(){
      vec3 d = normalize(vD);
      float e = max(d.y, 0.);
      vec3 col = mix(vec3(.93,.93,.86), vec3(.60,.82,.93), smoothstep(.0,.15,e));
      col = mix(col, vec3(.35,.645,.865), smoothstep(.08,.34,e)); col = mix(col, vec3(.15,.405,.705), smoothstep(.26,.72,e));
      col *= 1. + dabs(vec2(atan(d.x,-d.z)*1.1, e*1.7), 1.).x*.055;   /* a broad wash, not a ruled gradient */
      float az = atan(d.x, -d.z);
      /* high drifting cloud */
      vec2 s = d.xz/(e+.16);
      if(e > .20){ float w = cloudAt(s*.9 + vec2(uTime*.006,0.));
      col = mix(col, vec3(.97,.98,1.), smoothstep(.56,.80,w + (vn(s*vec2(9.,3.))-.5)*.10)*smoothstep(.20,.42,e)*.42); }
      col += vec3(.14,.09,.02)*pow(max(dot(d, normalize(vec3(uSun.x,.28,-.75))),0.), 12.);
            o = vec4(col, 0.);
    }`, {}, { side: THREE.BackSide, depthWrite: false }));
  m.frustumCulled = false;
  return m;
}

/* where the distant trees stand: over the near slopes and thickly along the wooded ridge */
const mill = STATIONS.find((s) => s.id === 'projects'), millTurn = (mill.turn * Math.PI) / 180;
const inFlume = (x, z) => {   /* the mill's water comes down from the hillside this way (blender/places.py) */
  const dx = x - mill.x, dz = z - mill.z, u = dx * Math.cos(millTurn) - dz * Math.sin(millTurn), v = dx * Math.sin(millTurn) + dz * Math.cos(millTurn);
  return v < 0 && v > -39 && Math.abs(u + 3.2 - v * 0.176) < 2;
};
export function woodland() {
  const R = rng(31), list = [];
  const kinds = ['forest', 'forest', 'forest', 'green', 'gold'];
  for (let tries = 0; tries < 20000 && list.length < 620; tries++) {
    const x = (R() - 0.5) * 190, z = 14 - R() * 130, d = shore(x, z);
    if (d < 9 || Math.hypot(x, z + 6) < 30 || STATIONS.some((k) => Math.hypot(x - k.x, z - k.z - 3) < 13)) continue;
    if (fbm(x * 0.055, z * 0.055) < 0.47 || (Math.abs(x) < 45 && pathDist(x, z) < 6)) continue;
    const pine = R() < 0.42, gap = Math.min(...STATIONS.map((k) => Math.hypot(x - k.x, z - k.z))), detail = gap < 34 || Math.hypot(x, z - 10) < 42 ? 2 : Math.hypot(x, z) < 80 ? 1 : 0;
    const one = { x, z, y: height(x, z), s: 0.9 + R() * 1.1, pine, detail, kind: pine ? 'pine' : R() < 0.06 ? 'pink' : kinds[Math.floor(R() * kinds.length)] };
    if (!inFlume(x, z)) list.push(one);
  }
  for (let n = 0, tries = 0; tries < 30000 && n < 2100; tries++) {
    const x = (R() - 0.5) * 520, z = -122 - R() * 95, y = forestHeight(x, z);
    if (y < 1.5 || fbm(x * 0.03, z * 0.03) < 0.40) continue;
    const pine = fbm(x * 0.02 + 9, z * 0.02) > 0.5;
    list.push({ x, z, y: y - 0.6, s: 1.5 + R() * 1.4, pine, detail: 0, kind: pine ? 'pine' : 'forest' });
    n++;
  }
  return list;
}
