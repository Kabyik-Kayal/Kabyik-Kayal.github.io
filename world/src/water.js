/* The stream: flowing ripples, a true mirror of the scene, a visible bed, and foam at stones and banks. */
import * as THREE from 'three';
import { material, streamX, streamHalf, NOISE_GLSL, STREAM_GLSL, LIGHT_GLSL } from './shared.js';

/* how far the sheet of water reaches to either side of the stream's middle */
const reach = (z) => streamHalf(z) + 1.4 + 1.4 * Math.exp(-(((z + 12.7) / 3) ** 2));   /* wider by the mill, for its pool */
const FROM = 40, LONG = 190;

/* The part of the reflection the water can show, or null where no water is in sight: [left, right, foot, top], each from
   -1 to 1. seen: from valley to screen; mirror: from valley to reflection; rings: the size of the largest ring on the water. */
const STEPS = 80, shore = Array.from({ length: STEPS + 1 }, (_, i) => { const z = FROM - (LONG * i) / STEPS, r = reach(z) + 0.4; return [streamX(z) - r, streamX(z) + r, z]; });
const box = [0, 0, 0, 0];
function bounds(e, a, b) {   /* of one stretch of water, cut off where it runs behind the viewer */
  box[0] = box[2] = Infinity; box[1] = box[3] = -Infinity;
  const at = [[a[0], a[2]], [a[1], a[2]], [b[1], b[2]], [b[0], b[2]]].map(([x, z]) => [e[0] * x + e[8] * z + e[12], e[1] * x + e[9] * z + e[13], e[3] * x + e[11] * z + e[15]]), near = 0.3;
  const put = (x, y, w) => { box[0] = Math.min(box[0], x / w); box[1] = Math.max(box[1], x / w); box[2] = Math.min(box[2], y / w); box[3] = Math.max(box[3], y / w); };
  for (let i = 0; i < 4; i++) {
    const p = at[i], q = at[(i + 1) % 4];
    if (p[2] > near) put(...p);
    if (p[2] > near !== q[2] > near) { const k = (near - p[2]) / (q[2] - p[2]); put(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, near); }
  }
  return box;
}
export function shown(seen, mirror, rings) {
  const out = [Infinity, -Infinity, Infinity, -Infinity], EDGE = 1.2;   /* a little past the screen: it is used for the next picture too */
  for (let i = 0; i < STEPS; i++) {
    const s = bounds(seen, shore[i], shore[i + 1]);
    if (!(s[0] < EDGE && s[1] > -EDGE && s[2] < EDGE && s[3] > -EDGE)) continue;
    const m = bounds(mirror, shore[i], shore[i + 1]);
    for (const k of [0, 2]) { out[k] = Math.min(out[k], m[k]); out[k + 1] = Math.max(out[k + 1], m[k + 1]); }
  }
  if (out[0] > out[1]) return null;
  /* as far as the steepest ripple can bend what is seen in it */
  const wide = 0.24 + 0.34 * rings, high = 0.72 + 0.9 * rings;
  return [out[0] - wide, out[1] + wide, out[2] - high, out[3] + high];
}

export function water(foam, reflection, mirrorMatrix) {
  const NX = 40, NZ = 320, pos = [], idx = [];
  for (let j = 0; j <= NZ; j++) {
    const z = FROM - (LONG * j) / NZ;
    for (let i = 0; i <= NX; i++) pos.push(streamX(z) + ((i / NX) * 2 - 1) * reach(z), 0, z);
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const a = j * (NX + 1) + i, b = a + NX + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const stones = foam.slice(0, 13);
  return new THREE.Mesh(g, material(
    `uniform mat4 uMirrorM; out vec3 vW; out vec4 vR; void main(){ vW = position; vR = uMirrorM*vec4(position,1.); gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`,
    `uniform float uTime; uniform sampler2D uMirror; uniform vec3 uStone[13]; uniform vec4 uRings[10], uKoi[3]; in vec3 vW; in vec4 vR; out vec4 o;
    ${NOISE_GLSL}${STREAM_GLSL}${LIGHT_GLSL}
    /* height of the ripples; the current runs toward +z and follows the bends */
    float ripple(vec2 p){
      vec2 q = vec2(p.x - streamX(p.y), p.y);
      float h = vn(q*vec2(.85,1.25) - vec2(0.,uTime*.75))*.55;
      h += vn(q*vec2(1.9,3.3) - vec2(uTime*.17,uTime*1.6))*.3;
      h += vn(q*vec2(4.6,7.6) - vec2(-uTime*.3,uTime*2.6))*.15;
      for(int i=0;i<13;i++){
        vec2 d = p - uStone[i].xy;
        float r = length(d*vec2(1.,d.y>0.?.45:1.)) - uStone[i].z;   /* wake drawn out downstream */
        #ifdef SPARE
        if(r > 1.5) continue;
        #endif
        h += sin(r*13. - uTime*6.)*exp(-max(r,0.)*2.6)*.16;
      }
      for(int i=0;i<10;i++){   /* rings spreading from whatever touched the water */
        float age = uTime - uRings[i].z;
        if(age < 0. || age > 3.2) continue;
        float r = length(p - uRings[i].xy) - age*1.15;
        h += sin(r*15.)*exp(-r*r*(9./(.4+age)))*exp(-age*1.25)*uRings[i].w*.75;
      }
      return h;
    }
    void main(){
      float d = shore(vW.xz);
      float far = length(vW - cameraPosition);
      float e = .06, h = ripple(vW.xz);
      vec2 slope = vec2(ripple(vW.xz+vec2(e,0.))-h, ripple(vW.xz+vec2(0.,e))-h)/e;
      slope *= .062/(1.+far*.035);
      vec3 N = normalize(vec3(-slope.x, 1., -slope.y));
      vec3 V = normalize(cameraPosition - vW);
      float depth = d < 0. ? min(.96, .16 - d*.4) : max(0., .16 - .62*smoothstep(0.,1.5,d));

      /* bed seen through the water, shifted by the ripples */
      vec2 b = vW.xz - V.xz/max(V.y,.18)*depth + slope*.7;
      vec2 cell = b*3.4, id = floor(cell);
      float near = 9., pick = 0.;
      for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
        vec2 c = id + vec2(i,j), pt = c + vec2(h12(c), h12(c+7.3));
        float r = length(cell-pt); if(r < near){ near = r; pick = h12(c+3.1); }
      }
      vec3 bed = mix(vec3(.40,.42,.28), vec3(.72,.62,.43), pick);
      bed = mix(bed, vec3(.55,.56,.55), step(.78,pick));
      bed *= 1.08 - .42*smoothstep(.35,.75,near);
      float sh = shadowAt(vW);
      float c1 = vn(b*3.1 + uTime*vec2(.5,.7)), c2 = vn(b*3.7 - uTime*vec2(.6,.3));
      bed += vec3(.55,.60,.35)*pow(1.-abs(c1-c2), 9.)*(1.-depth)*sh*.45;   /* dancing light on the bed */
      vec3 through = mix(bed*vec3(.86,1.,.96), vec3(.05,.39,.45), 1.-exp(-depth*2.4));
      through *= mix(vec3(.66,.76,.92), vec3(1.08,1.05,.96), sh);

      /* a fish close under the surface, its edges broken by the ripples */
      for(int i=0;i<3;i++) if(uKoi[i].w > .01){
        vec2 q = vW.xz - uKoi[i].xy + slope*.55; float c = cos(uKoi[i].z), s = sin(uKoi[i].z); q = vec2(q.x*c - q.y*s, q.x*s + q.y*c);
        q.x += .05*sin(q.y*6. - uTime*9.)*smoothstep(.1,-.5,q.y);
        float wide = .085*smoothstep(.42,.12,q.y)*smoothstep(-.40,.02,q.y) + .012 + .07*smoothstep(.16,.0,abs(q.y+.46)), k = smoothstep(wide+.045, wide-.03, abs(q.x))*smoothstep(.44,.36,q.y)*smoothstep(-.62,-.54,q.y)*uKoi[i].w;
        through = mix(through, mix(vec3(.93,.40,.16), vec3(.90,.84,.70), smoothstep(.45,.58,vn(q*7.+float(i)*4.)))*mix(.62,.95,sh), k*.85);
      }

      vec2 ruv = vR.xy/vR.w + slope*vec2(.22,.6);
      vec2 smear = vec2(0., .004);   /* reflections drawn down the page, as a painter would */
      vec3 refl = (texture(uMirror, ruv).rgb*2. + texture(uMirror, ruv+smear).rgb + texture(uMirror, ruv-smear).rgb)*.25;
      refl = mix(refl, vec3(.34,.68,.80)*mix(.72,1.,sh), .30);   /* a breath of sky in every reflection keeps the stream clear */
      float fres = .30 + .66*pow(1.-max(dot(N,V),0.), 2.5);
      vec3 col = mix(through, refl*vec3(.90,.95,.98), clamp(fres,0.,.86));

      /* sky streaks and sun sparkle */
      col += vec3(.20,.27,.32)*smoothstep(.006,.050,slope.y)*.50;
      float spec = pow(max(dot(reflect(-V,N), normalize(vec3(uSun.x,.5,-.7))),0.), 90.);
      col += vec3(1.,.93,.75)*smoothstep(.42,.66,spec*(.4+vn(vW.xz*14.+uTime*.8)))*sh*.9;

      /* foam */
      float brk = vn(vW.xz*vec2(5.,3.) - vec2(0.,uTime*1.4))*.65 + vn(vW.xz*13. - vec2(0.,uTime*2.))*.35;
      float f = smoothstep(.62,.80, brk + smoothstep(-.35,.45,d)*.55 - .22);
      f *= smoothstep(-.5,.1,d);
      for(int i=0;i<13;i++){
        vec2 dv = vW.xz - uStone[i].xy;
        float r = length(dv*vec2(1.,dv.y>0.?.42:1.)) - uStone[i].z*.92;
        f = max(f, smoothstep(.66,.80, brk + exp(-max(r,0.)*6.)*.52 - .10)*(1.-smoothstep(.06,.38,r)));
      }
      for(int i=0;i<10;i++){   /* white water where something went through, spreading and thinning */
        float age = uTime - uRings[i].z, big = uRings[i].w; if(age < 0. || age > 1.9 || big < .7) continue;
        float r = length(vW.xz - uRings[i].xy), out_ = big*(.16 + .42*sqrt(age));
        float lace = vn(vW.xz*9. + uRings[i].z)*.6 + vn(vW.xz*21. - uTime*.7)*.4, edge = smoothstep(out_+.12, out_-.03, r)*smoothstep(out_*min(.95,.25+age)-.22, out_, r);
        f = max(f, smoothstep(.52,.74, lace + .34*edge - .10*age)*edge*(1.-smoothstep(.35,1.7,age))*.9);
      }
      /* lace, not a slab: bubbles open in it, and its edge thins away */
      vec2 fp = vW.xz*6.5 - vec2(0.,uTime*.9) + slope*3.; vec2 fi = floor(fp); float gapd = 9.;
      for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 c = fi+vec2(i,j); gapd = min(gapd, length(fp-c-vec2(h12(c),h12(c+5.7)))); }
      f *= mix(.30, 1., smoothstep(.30,.62,gapd + clamp(f,0.,1.)*.16));
      col = mix(col, vec3(.93,.97,.98)*mix(.72,1.,sh), clamp(f,0.,1.)*.86);
      o = vec4(haze(col, vW), 0.);
    }`,
    { uMirror: { value: reflection }, uMirrorM: { value: mirrorMatrix }, uStone: { value: [...stones, ...Array(13 - stones.length).fill(new THREE.Vector3(999, 999, 0))] } }));
}
