/* Painted butterflies: six kinds, their wings drawn on a canvas at load, each with a soft flight path of its own. */
import * as THREE from 'three';
import { material, rng, height } from './shared.js';

/* wing base, wing tip, veins and rim, spots */
const KINDS = [
  ['#ff8a1f', '#ffd23f', '#2a1420', '#fff6e0'],   /* monarch orange */
  ['#1668e8', '#4fe0ff', '#10142e', '#dff8ff'],   /* morpho blue */
  ['#ffe032', '#fff59a', '#33251a', '#3f7bff'],   /* swallowtail yellow */
  ['#f0367e', '#ff9ccc', '#4a1035', '#fff0f6'],   /* rose */
  ['#7a3df0', '#d28cff', '#1d0f3c', '#ffd85a'],   /* violet emperor */
  ['#17b86a', '#c4f25a', '#0d2b26', '#fff2b0'],   /* jade */
];
const CELL = 256;

/* one right-hand wing pair per cell, body edge at the left */
function wingAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = CELL * KINDS.length;
  canvas.height = CELL;
  const g = canvas.getContext('2d');
  KINDS.forEach(([base, tip, rim, spot], k) => {
    g.save();
    g.translate(k * CELL, 0);
    const fore = new Path2D('M8 118 C 40 40 130 6 244 14 C 252 60 222 108 176 128 C 120 146 50 140 8 130 Z');
    const hind = new Path2D('M8 130 C 60 126 150 132 184 168 C 204 204 168 240 126 232 C 118 250 96 250 92 232 C 46 220 18 176 8 140 Z');
    for (const [path, cx, cy] of [[hind, 90, 180], [fore, 110, 90]]) {
      g.save();
      g.clip(path);
      const fill = g.createRadialGradient(10, 130, 12, cx, cy, 170);
      fill.addColorStop(0, rim);
      fill.addColorStop(0.2, base);
      fill.addColorStop(0.85, tip);
      g.fillStyle = fill;
      g.fillRect(0, 0, CELL, CELL);
      g.strokeStyle = rim;
      g.lineCap = 'round';
      g.lineWidth = 4;
      for (let v = 0; v < 6; v++) {
        const a = -1.05 + v * 0.42;
        g.beginPath();
        g.moveTo(10, 130);
        g.quadraticCurveTo(10 + Math.cos(a) * 90, 130 + Math.sin(a) * 90 - 10, 10 + Math.cos(a) * 260, 130 + Math.sin(a) * 250);
        g.stroke();
      }
      g.lineWidth = 30;
      g.stroke(path);
      g.restore();
      g.lineWidth = 7;
      g.strokeStyle = rim;
      g.stroke(path);
    }
    g.fillStyle = spot;
    for (const [x, y, r] of [[222, 32, 9], [214, 60, 7], [198, 86, 6], [176, 106, 5], [186, 22, 5], [168, 190, 8], [152, 214, 7], [118, 220, 6], [80, 208, 5]]) {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

/* each wing is a strip from the body (x = 0) to the tip (x = +-1); the body is a thin diamond */
function shape() {
  const pos = [], uv = [], part = [], idx = [];
  const quad = (points, uvs, p) => {
    const base = pos.length / 3;
    points.forEach((v, i) => { pos.push(...v); uv.push(...uvs[i]); part.push(p); });
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  for (const side of [1, -1]) {
    quad([[0, 0, 0.5], [side, 0, 0.5], [side, 0, -0.5], [0, 0, -0.5]], [[0, 1], [1, 1], [1, 0], [0, 0]], side);
  }
  quad([[0, 0, 0.34], [0.05, 0.02, 0], [0, 0, -0.34], [-0.05, 0.02, 0]], [[0, 0], [0, 0], [0, 0], [0, 0]], 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  g.setIndex(idx);
  return g;
}

/* homes: [x, y above ground, z, roaming radius] */
export function butterflies(all, grid) {
  /* each keeps to a piece of open air: moved aside, or given less room, until nothing stands in it */
  const S = rng(7), free = (x, y, z, r) => {
    for (let i = 0; i < 160; i++) {
      const a = i * 2.39996, u = 1 - (2 * i + 1) / 160, q = Math.sqrt(1 - u * u);
      for (const k of [1, 0.7, 0.4]) if (grid.blocked(x + Math.cos(a) * q * 1.45 * r * k, y + u * 0.42 * r * k, z + Math.sin(a) * q * 1.4 * r * k, 0.12)) return false;
    }
    return !grid.blocked(x, y, z);
  };
  const homes = all.map(([x, y, z, roam]) => {
    for (let i = 0; i < 90; i++) {
      const far = i * 0.035, r = Math.max(0.4, roam * (1 - i / 120)), px = x + (S() - 0.5) * 2 * far, pz = z + (S() - 0.5) * 2 * far, py = Math.max(0, height(px, pz)) + y + S() * far * 0.5;
      if (free(px, py, pz, r)) return [px, py, pz, r * 0.88];
    }
  }).filter(Boolean);
  const R = rng(99);
  const base = shape();
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  for (const name of ['position', 'uv', 'aPart']) geo.setAttribute(name, base.attributes[name]);
  const at = new Float32Array(homes.length * 4), par = new Float32Array(homes.length * 4);
  homes.forEach(([x, y, z, roam], i) => {
    at.set([x, y, z, roam], i * 4);
    par.set([i % KINDS.length, R() * 100, 0.17 + R() * 0.09, 0.35 + R() * 0.3], i * 4);
  });
  geo.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4));
  geo.setAttribute('aPar', new THREE.InstancedBufferAttribute(par, 4));
  geo.instanceCount = homes.length;

  const mesh = new THREE.Mesh(geo, material(
    `uniform float uTime; in vec4 aAt; in vec4 aPar; in float aPart; out vec2 vUv; out float vPart; out float vLight;
     vec3 path(float t, float k){
       return vec3(sin(t*1.00+k) + .45*sin(t*2.3+k*3.), .38*sin(t*1.7+k*2.) + .14*sin(t*4.9+k), cos(t*.83+k*1.7) + .4*cos(t*2.0+k));
     }
     void main(){
       float k = aPar.y, t = uTime*aPar.w + k;
       vec3 c = aAt.xyz + path(t, k)*aAt.w*vec3(1.,.75,1.);
       vec3 ahead = path(t+.12, k) - path(t, k);
       float head = atan(ahead.x, ahead.z);
       /* quick wing beats with short glides between them */
       float beat = smoothstep(-.4,.3, sin(uTime*1.3+k));
       float flap = mix(.45, sin(uTime*(13.+fract(k)*5.)+k)*1.05 + .25, beat);
       vec3 p = position;
       if(aPart != 0.){ float ax = abs(p.x); p = vec3(sign(p.x)*ax*cos(flap), ax*sin(flap), p.z); }
       c.y += aPar.z*.35*sin(uTime*(13.+fract(k)*5.)+k+1.6)*beat;
       p *= aPar.z;
       float pitch = .35;
       p = vec3(p.x, p.y*cos(pitch) + p.z*sin(pitch), p.z*cos(pitch) - p.y*sin(pitch));
       p.xz = mat2(cos(head), -sin(head), sin(head), cos(head))*p.xz;
       vUv = vec2((uv.x + aPar.x)/${KINDS.length}., uv.y);
       vPart = aPart;
       vLight = .92 + .14*cos(flap);
       gl_Position = projectionMatrix*viewMatrix*vec4(c+p,1.);
     }`,
    `uniform sampler2D uWing; in vec2 vUv; in float vPart; in float vLight; out vec4 o;
     void main(){
       if(vPart == 0.){ o = vec4(.16,.09,.12, 0.); return; }
       vec4 c = texture(uWing, vUv);
       if(c.a < .5) discard;
       o = vec4(c.rgb*vLight*1.06, 0.);
     }`, { uWing: { value: wingAtlas() } }, { side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  return mesh;
}
