/* Koi, and how they leap. The body is drawn through a carp's own sections; every fin is a fan of rays with skin between
   them, hinged where it grows, so it can fold, spread and trail. A leap is one throw: up from below with quick beats of the
   tail, over the top arched and rolling on its side with its fins spread, and down nose first into the hole it makes. */
import * as THREE from 'three';
import { material, rng, splash, smooth, U, NOISE_GLSL, LIGHT_GLSL } from './shared.js';
import { surface, plop } from './sound.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, k) => a + (b - a) * k;
const LONG = 0.66, NOSE = 0.34;   /* metres from nose to the root of the tail; the nose points to +z */
const MANY = 3;

/* ---- the body: [along, top, belly, half width], in body lengths ---- */
const SECTIONS = [
  [0.000, 0.004, 0.014, 0.008], [0.018, 0.022, 0.030, 0.026], [0.055, 0.044, 0.048, 0.044], [0.11, 0.070, 0.066, 0.060], [0.18, 0.099, 0.084, 0.074],
  [0.27, 0.126, 0.101, 0.085], [0.37, 0.142, 0.112, 0.090], [0.47, 0.142, 0.113, 0.086], [0.57, 0.129, 0.104, 0.076], [0.67, 0.107, 0.088, 0.061],
  [0.77, 0.083, 0.068, 0.045], [0.87, 0.063, 0.052, 0.030], [0.95, 0.056, 0.047, 0.020], [1.00, 0.058, 0.049, 0.013],
];
function section(s) {
  const P = SECTIONS, n = P.length - 1;
  let i = 0;
  while (i < n - 1 && P[i + 1][0] < s) i++;
  const k = clamp((s - P[i][0]) / (P[i + 1][0] - P[i][0]), 0, 1), a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)];
  return [1, 2, 3].map((j) => {
    const w = c[0] - b[0], m0 = ((c[j] - a[j]) / (c[0] - a[0] || 1)) * w, m1 = ((d[j] - b[j]) / (d[0] - b[0] || 1)) * w, k2 = k * k, k3 = k2 * k;
    return ((2 * k3 - 3 * k2 + 1) * b[j] + (k3 - 2 * k2 + k) * m0 + (3 * k2 - 2 * k3) * c[j] + (k3 - k2) * m1) * LONG;
  });
}
const zOf = (s) => NOSE - s * LONG;

function shapes() {
  const body = { pos: [], root: [], fin: [], idx: [] }, fins = { pos: [], root: [], fin: [], idx: [] };
  const put = (to, p, root, fin) => { to.pos.push(...p); to.root.push(...root); to.fin.push(...fin); return to.pos.length / 3 - 1; };

  /* flesh: fin = [0, along, round from the back (0) to the belly (1), 0] */
  const RINGS = 44, ROUND = 28;
  for (let i = 0; i <= RINGS; i++) {
    const s = (i / RINGS) ** 1.25, [top, low, wide] = section(s);
    for (let j = 0; j < ROUND; j++) {
      const a = (j / ROUND) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), up = c > 0;
      /* narrow along the back, full in the cheek and belly */
      const x = Math.sign(q) * Math.abs(q) ** (up ? 1.06 : 0.86) * wide, y = Math.sign(c) * Math.abs(c) ** (up ? 0.94 : 1.0) * (up ? top : low);
      put(body, [x, y, zOf(s)], [0, 0, 0], [0, s, a < Math.PI ? a / Math.PI : 2 - a / Math.PI, 0]);
    }
  }
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < ROUND; j++) {
    const a = i * ROUND + j, b = i * ROUND + ((j + 1) % ROUND);
    body.idx.push(a, b, a + ROUND, b, b + ROUND, a + ROUND);
  }
  const tail = put(body, [0, 0, zOf(1) - 0.006], [0, 0, 0], [0, 1, 0.5, 0]), last = RINGS * ROUND;
  for (let j = 0; j < ROUND; j++) body.idx.push(last + j, last + ((j + 1) % ROUND), tail);

  /* eyes: fin = [6, how far the spot looks outward, height on the eye, 0]; and two short feelers at each corner of the mouth */
  for (const side of [1, -1]) {
    const s = 0.118, [, , wide] = section(s), at = [side * (wide * 0.90), 0.020, zOf(s)], r = 0.0165, base = body.pos.length / 3;
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 14; j++) {
      const a = (i / 10) * Math.PI, b = (j / 14) * Math.PI * 2, out = Math.cos(a), h = Math.sin(a) * Math.sin(b), f = Math.sin(a) * Math.cos(b);
      put(body, [at[0] + side * out * r * 0.62, at[1] + h * r, at[2] + f * r], [0, 0, 0], [6, out, h, f]);
    }
    for (let i = 0; i < 10; i++) for (let j = 0; j < 14; j++) { const a = base + i * 15 + j, t = side > 0 ? [a, a + 1, a + 15, a + 1, a + 16, a + 15] : [a, a + 15, a + 1, a + 1, a + 15, a + 16]; body.idx.push(...t); }
    for (const [z0, y0, long] of [[zOf(0.030), -0.006, 0.030], [zOf(0.052), -0.016, 0.044]]) {
      const from = body.pos.length / 3, x0 = section((NOSE - z0) / LONG)[2] * 0.86;
      for (let i = 0; i <= 5; i++) { const k = i / 5, r1 = 0.0038 * (1 - k * 0.75); for (let j = 0; j < 5; j++) { const b = (j / 5) * Math.PI * 2; put(body, [side * (x0 + long * 0.42 * k + Math.cos(b) * r1), y0 - long * (0.55 * k + 0.35 * k * k) + Math.sin(b) * r1, z0 - long * 0.5 * k * k], [0, 0, 0], [7, k, 0, 0]); } }
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const a = from + i * 5 + j, b = from + i * 5 + ((j + 1) % 5); body.idx.push(a, b, a + 5, b, b + 5, a + 5); }
    }
  }

  /* a fin: a fan of n rays. ray(k): where ray k (0 to 1) grows, which way, how long, and which way it bows.
     fin = [part, ray number, along the ray, side] */
  function fan(part, side, n, ray, notch = 0.05) {
    const STEPS = 9, cols = (n - 1) * 3 + 1, base = fins.pos.length / 3;
    for (let c = 0; c < cols; c++) {
      const k = c / (cols - 1), { root, dir, long, bow = [0, 0, 0] } = ray(k), l = Math.hypot(...dir), cut = c % 3 ? 1 - notch : 1;   /* the skin draws in a little between the tips */
      for (let i = 0; i <= STEPS; i++) {
        const v = (i / STEPS) * (1 - (1 - cut) * (i / STEPS) ** 3);
        put(fins, [0, 1, 2].map((j) => root[j] + ((dir[j] / l) * v + bow[j] * v * v) * long), root, [part, c / 3, v / cut, side]);
      }
    }
    for (let c = 0; c < cols - 1; c++) for (let i = 0; i < STEPS; i++) { const a = base + c * (STEPS + 1) + i, b = a + STEPS + 1; fins.idx.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  /* back: from the highest point to near the tail, tall in front and sloping away in a hollow curve */
  fan(1, 0, 17, (k) => {
    const s = mix(0.385, 0.815, k), lift = k < 0.06 ? 0.72 + k * 4.6 : 1;
    return { root: [0, section(s)[0] * 0.965, zOf(s)], dir: [0, mix(0.88, 0.50, k), -mix(0.48, 0.86, k)], long: LONG * lift * mix(0.172, 0.062, smooth(0, 0.62, k)) * (1 + 0.35 * smooth(0.8, 1, k)), bow: [0, 0.02, -0.16] };
  });
  /* tail: two rounded lobes */
  fan(2, 0, 21, (k) => {
    const a = k * 2 - 1, t = Math.abs(a), [top, low] = section(1), turn = a * 0.80;
    return { root: [0, a > 0 ? a * top * 0.92 : a * low * 0.92, zOf(1) + 0.012 - 0.016 * (1 - t)], dir: [0, Math.sin(turn), -Math.cos(turn)], long: LONG * (0.172 + 0.165 * smooth(0.05, 0.86, t) - 0.035 * smooth(0.9, 1, t)), bow: [0, -0.16 * a * t, -0.10 * t] };
  }, 0.04);
  for (const side of [1, -1]) {
    /* breast: a broad paddle low behind the gills */
    fan(3, side, 13, (k) => {
      const s = mix(0.245, 0.272, k), [, low, wide] = section(s), y = mix(-0.34, -0.70, k);
      return { root: [side * wide * Math.sqrt(1 - y * y) * 0.97, low * y, zOf(s)], dir: [side * mix(0.90, 0.30, k), mix(-0.20, -0.52, k), -mix(0.34, 0.86, k)], long: LONG * (0.118 + 0.088 * Math.sin(Math.PI * clamp(0.16 + k * 0.80, 0, 1)) ** 0.8 - 0.03 * k), bow: [0, 0.05, -0.16] };
    });
    /* belly */
    fan(4, side, 9, (k) => {
      const s = mix(0.475, 0.505, k), [, low, wide] = section(s), y = mix(-0.86, -0.95, k);
      return { root: [side * wide * Math.sqrt(1 - y * y) * 0.95, low * y * 0.98, zOf(s)], dir: [side * mix(0.62, 0.14, k), mix(-0.60, -0.42, k), -mix(0.48, 0.90, k)], long: LONG * (0.078 + 0.066 * Math.sin(Math.PI * clamp(0.2 + k * 0.72, 0, 1)) - 0.02 * k), bow: [0, 0.06, -0.14] };
    });
  }
  /* under the tail */
  fan(5, 0, 8, (k) => {
    const s = mix(0.765, 0.845, k);
    return { root: [0, -section(s)[1] * 0.965, zOf(s)], dir: [0, -mix(0.80, 0.42, k), -mix(0.58, 0.90, k)], long: LONG * mix(0.135, 0.062, k) * (k < 0.1 ? 0.8 + k * 2 : 1), bow: [0, 0.05, -0.14] };
  });

  const make = ({ pos, root, fin, idx }) => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aRoot', new THREE.Float32BufferAttribute(root, 3));
    g.setAttribute('aFin', new THREE.Float32BufferAttribute(fin, 4));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  return [make(body), make(fins)];
}

/* ---- how it moves. aMove: beat of the tail (phase, size), bend to the side, arch over the top, both per metre
   aOpen: breast fins, back fin, tail (0 folded, 1 spread), and which fish it is ---- */
const MOVE = /* glsl */ `
  in vec3 aRoot; in vec4 aFin, aMove, aOpen;
  out vec3 vN, vW, vR; out vec4 vFin; flat out float vKind;
  vec2 turn(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c*p.x + s*p.y, c*p.y - s*p.x); }
  void main(){
    vec3 p = position, n = normal, d = p - aRoot; int part = int(aFin.x+.5); float side = aFin.w, v = aFin.z;
    vR = position; vFin = aFin; vKind = aOpen.w;
    if(part > 0 && part < 6){
      float late = sin(aMove.x - 1.1 - v*2.2 + aFin.y*.22);
      if(part == 1){ float f = (1.-aOpen.y)*1.02; d.yz = turn(d.yz, f); n.yz = turn(n.yz, f); d.x += v*v*(.010 + .030*aMove.y)*late; }
      else if(part == 5){ float f = -(1.-aOpen.y)*.75; d.yz = turn(d.yz, f); n.yz = turn(n.yz, f); d.x += v*v*(.008 + .022*aMove.y)*late; }
      else if(part == 2){ d.y *= mix(.58, 1.06, aOpen.z); d.x += v*v*(.012 + .050*aMove.y)*late; }
      else {
        float open = part == 3 ? aOpen.x : aOpen.x*.8 + .1, f = (1.-open)*.98, beat = open*(.34*sin(aMove.x*.5 + side*.35) + .10);
        d.x *= side; n.x *= side;
        d.xy = turn(d.xy, -beat); n.xy = turn(n.xy, -beat);
        d.xz = turn(d.xz, f); n.xz = turn(n.xz, f); d.x = max(d.x, .006*v);
        d.y += v*v*(.014*open)*sin(aMove.x*.5 - 1.2 + aFin.y*.3);
        d.x *= side; n.x *= side;
      }
      p = aRoot + d;
    }
    /* the spine: arched in the plane of the leap, bent and waving from side to side, more and more toward the tail */
    float s = p.z - .05, ky = abs(aMove.w) < .01 ? .01 : aMove.w, kx = abs(aMove.z) < .01 ? .01 : aMove.z;
    float a = ky*s; vec3 q = vec3(p.x, -(1.-cos(a))/ky + p.y*cos(a), sin(a)/ky + p.y*sin(a));
    n.yz = vec2(n.y*cos(a) - n.z*sin(a), n.z*cos(a) + n.y*sin(a));
    float b = max(.20 - s, 0.), w = aMove.y*(.006 + .30*b*b), dw = aMove.y*.60*b, ph = aMove.x - b*6.2;
    float wave = w*sin(ph), slope = -(dw*sin(ph) - 6.2*w*cos(ph));   /* slope: along +z */
    float g = kx*s + atan(slope);
    q = vec3((1.-cos(kx*s))/kx + wave + q.x*cos(g), q.y, q.z - q.x*sin(g));
    n.xz = vec2(n.x*cos(g) + n.z*sin(g), n.z*cos(g) - n.x*sin(g));
    q.z += .05;
    mat4 m = modelMatrix*instanceMatrix; vec4 wpos = m*vec4(q,1.); vW = wpos.xyz; vN = normalize(mat3(m)*n); gl_Position = projectionMatrix*viewMatrix*wpos; }`;

/* the markings, laid over the back and running down the flanks; 0 white, 1 red, 2 ink */
const COAT = /* glsl */ `
  uniform float uClipY; in vec3 vN, vW, vR; in vec4 vFin; flat in float vKind; out vec4 o;
  ${NOISE_GLSL}${LIGHT_GLSL}
  vec3 RED = vec3(.95,.27,.09), SNOW = vec3(1.,.975,.93), INK = vec3(.13,.11,.16);
  vec2 marks(vec3 r){
    vec2 q = vec2(r.z*6.4, r.x*7.5 - r.y*2.2) + vec2(vKind*5.3 + 1.7, vKind*2.1);
    float n = vn(q)*.66 + vn(q*2.3+4.)*.26 + vn(q*6.)*.08 + clamp(r.y*1.7,-.22,.14);
    float head = smoothstep(.07,.045, length((r - vec3(0.,.05,.235))*vec3(1.1,.7,.8)));
    float red = max(smoothstep(.50,.525,n), vKind > .5 && vKind < 1.5 ? head : 0.);
    red *= smoothstep(.315,.295,r.z + abs(r.x)*.5);   /* a white nose */
    float ink = vKind > .5 && vKind < 1.5 ? smoothstep(.70,.72, vn(q*vec2(1.9,2.3)+11.) + clamp(r.y*.8,-.2,.1))*smoothstep(.17,.13,r.z) : 0.;   /* never on the head */
    return vec2(red, ink);
  }`;
const flesh = () => material(MOVE, `${COAT}
  void main(){
    if(vW.y < uClipY) discard;
    vec3 N = normalize(vN), V = normalize(cameraPosition-vW); int part = int(vFin.x+.5); float away = length(vW-cameraPosition), gloss = .55;
    vec3 alb;
    if(part == 6){   /* gold round a deep pupil */
      float out_ = vFin.y; alb = mix(vec3(.30,.20,.16), vec3(.96,.74,.30), smoothstep(.40,.56,out_)); alb = mix(alb, vec3(.07,.05,.08), smoothstep(.72,.77,out_)); gloss = 0.;
      alb = mix(alb, vec3(1.5), smoothstep(.20,.13,length(vec2(vFin.z-.30, vFin.w-.24)))*step(.3,out_));
    } else if(part == 7) alb = mix(vec3(.98,.80,.62), vec3(.90,.52,.36), vFin.y);
    else {
      float s = vFin.y, g = vFin.z; vec2 m = marks(vR);
      alb = vKind > 1.5 ? mix(vec3(1.,.80,.42), vec3(.98,.50,.12), smoothstep(.62,.18,g + .10*(vn(vR.zy*14.)-.5))) : mix(SNOW, RED*(1.+.16*(vn(vR.zx*22.)-.5)), m.x);
      alb = mix(alb, INK, m.y);
      alb = mix(alb, alb*vec3(1.02,.96,.90) + .03, smoothstep(.70,.95,g)*(1.-m.y));
      /* scales in crossing rows, each catching light on its front edge; none on the head */
      vec2 q = vec2(s*31., g*12.); float u1 = q.x*.5+q.y*.5, u2 = q.x*.5-q.y*.5, blur = max(fwidth(u1),fwidth(u2));
      float c1 = fract(u1), c2 = fract(u2), net = max(smoothstep(.20,.02,c1), smoothstep(.20,.02,c2)), shine = smoothstep(.45,.95,c1*c2);
      float scaly = smoothstep(.235,.275, s - .035*sin(g*3.14))*smoothstep(1.,.95,s)*(1.-smoothstep(.16,.42,blur))*smoothstep(1.,.78,g);
      alb *= 1. - scaly*net*mix(.15,.26,max(m.x,step(1.5,vKind))); alb += scaly*shine*.10*(1.-m.y);
      alb *= 1. - .12*scaly*smoothstep(.035,.01,abs(g-.50-.02*sin(s*9.)))*step(.5,fract(s*31.));   /* the line along the flank */
      /* cheek plate, mouth and nostril */
      float gill = s - (.208 + .038*sin(clamp(g,0.,1.)*3.14)); float face = 1.-smoothstep(.010,.03,fwidth(s)*3.);
      alb = mix(alb, alb*vec3(.66,.46,.44), smoothstep(.007,.0015,abs(gill))*smoothstep(.22,.36,g)*smoothstep(.98,.80,g)*face);
      alb *= 1. - .10*smoothstep(.0,.03,gill)*smoothstep(.05,.03,gill)*smoothstep(.2,.4,g);
      alb = mix(alb, vec3(.97,.66,.58), smoothstep(.045,.0,s)*.55);
      alb = mix(alb, vec3(.55,.26,.26), smoothstep(.0035,.001,abs(vR.y+.004+s*.10))*smoothstep(.050,.040,s)*face);
      alb = mix(alb, vec3(.45,.24,.24), smoothstep(.005,.003,length(vec2(vR.z-.302, vR.y-.021)))*face);
    }
    brush = .22; brushAt = vec3(vKind*3.);
    float sh = shadowAt(vW + N*.04); vec3 c = mix(paint(alb, N, vW, sh), alb*vec3(1.05,1.02,.97), part == 6 ? .7 : .36);
    /* wet skin: a hard glint of sun and the sky along its edge */
    c += vec3(1.,.96,.86)*smoothstep(.42,.60,pow(max(dot(reflect(-uSun,N),V),0.),22.))*gloss*sh*.75;
    c += vec3(.50,.70,.88)*pow(1.-max(dot(N,V),0.),3.)*gloss*.55;
    o = vec4(haze(c, vW), part == 0 ? smoothstep(.985,.90,vFin.y) : 1.);   /* no ink line where the body runs into the tail */
  }`);

const OVER = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
/* fins: thin skin that light comes through, on rays that branch toward the margin */
const skin = () => material(MOVE, `${COAT}
  void main(){
    if(vW.y < uClipY) discard;
    vec3 N = normalize(vN), V = normalize(cameraPosition-vW); if(dot(N,V) < 0.) N = -N;
    int part = int(vFin.x+.5); float u = vFin.y, v = vFin.z, wide = fwidth(u);
    float split = smoothstep(.34,.62,v), d = mix(abs(fract(u+.5)-.5), abs(fract(u*2.+.5)-.5)*.5, split);   /* each ray forks halfway */
    float ray = smoothstep(.15 + wide*.5, .05, d)*mix(1.,.72,v), crisp = 1.-smoothstep(.20,.60,wide); ray = mix(.38, ray, crisp);
    vec3 alb = vKind > 1.5 ? vec3(1.,.74,.34) : mix(SNOW, vec3(1.,.90,.82), .5);
    vec3 deep = vKind > 1.5 ? vec3(.94,.44,.12) : RED;
    float stain = smoothstep(.62,.05, v + (vn(vec2(u*.7+vKind*3., v*3.))-.5)*.5)*(part == 2 ? .85 : part == 1 ? .95 : vKind > .5 ? .55 : .25);
    alb = mix(alb, deep, stain);
    float flesh_ = smoothstep(.34,.02, v + (vn(vec2(u*1.3, vKind*7.))-.5)*.16)*step(1.5,float(part))*step(float(part),2.5);   /* the body runs out into the tail, with no seam */
    alb = mix(alb, vKind > 1.5 ? mix(vec3(1.,.80,.42), vec3(.98,.50,.12), .7) : mix(SNOW, RED, marks(vec3(0., vR.y, -.318)).x), flesh_);
    if(vKind > .5 && vKind < 1.5) alb = mix(alb, INK, ray*smoothstep(.72,.50,v)*(part == 3 || part == 1 ? .55 : .2));
    alb = mix(alb, alb*vec3(.80,.60,.54), ray*.42);
    float rim = smoothstep(.93,.985,v);
    alb = mix(alb, alb*vec3(.66,.50,.50), rim*.55);
    float sh = shadowAt(vW), lit = .5 + .5*abs(dot(N,uSun)), through = pow(max(dot(-V,uSun),0.),2.);
    vec3 c = alb*mix(vec3(.66,.68,.84), vec3(1.10,1.05,.96), sh*lit) + alb*alb*vec3(.40,.22,.08)*through*sh;
    c += vec3(.9,.95,1.)*pow(max(dot(reflect(-uSun,N),V),0.),18.)*.45*sh;
    float a = max(mix(mix(.90,.62,smoothstep(.0,.45,v)), .97, max(ray, rim*.8)), flesh_);
    o = vec4(haze(c, vW), a);
  }`, {}, OVER);

/* ---- water thrown about: drops, and the crown that stands up round whatever goes through the surface ---- */
const drop = () => material(
  `in float aAge; out vec3 vN, vW; out float vA; void main(){ mat4 m = modelMatrix*instanceMatrix; vec4 w = m*vec4(position,1.); vW = w.xyz; vN = normalize(mat3(m)*normal); vA = aAge; gl_Position = projectionMatrix*viewMatrix*w; }`,
  `uniform float uClipY; uniform vec3 uSun; in vec3 vN, vW; in float vA; out vec4 o; void main(){ if(vW.y < uClipY) discard; vec3 N = normalize(vN), V = normalize(cameraPosition-vW); float f = 1.-max(dot(N,V),0.);
    vec3 c = mix(vec3(.80,.94,.97), vec3(.36,.68,.80), smoothstep(.35,.95,f)*.75 + .25*smoothstep(.2,-.8,N.y)); c += vec3(1.)*smoothstep(.55,.8,pow(max(dot(reflect(-uSun,N),V),0.),12.));
    o = vec4(c, .93); }`, {}, { ...OVER, side: THREE.FrontSide });
const crown = () => material(
  `in vec4 aCrown; uniform float uTime; out vec2 vP; out float vAge, vSeed; out vec3 vW;   /* aCrown: x, z, when, how big */
   void main(){
     float age = (uTime - aCrown.z)/(.50*sqrt(max(aCrown.w,.05))); vAge = age; vP = position.xy; vSeed = aCrown.x*3.1 + aCrown.y;
     float a = position.x*6.28319, h = position.y, up = age < 0. || age > 1. ? 0. : sin(3.14159*pow(age,.62)), lobe = .62 + .20*sin(a*3.+vSeed*5.) + .14*sin(a*5.-vSeed*3.) + .12*sin(a*9.+vSeed*2.);
     float r = aCrown.w*(.075 + .26*age + h*h*(.06 + .26*age)), y = aCrown.w*.30*up*(h - .16*h*h*h*age)*lobe;
     vec4 w = vec4(aCrown.x + cos(a)*r, y - .01, aCrown.y + sin(a)*r, 1.); if(age < 0. || age > 1.) w.y = -50.; vW = w.xyz;
     gl_Position = projectionMatrix*viewMatrix*w; }`,
  `uniform float uClipY; in vec2 vP; in float vAge, vSeed; in vec3 vW; out vec4 o; ${NOISE_GLSL}
   void main(){ if(vW.y < uClipY) discard;
     float a = vP.x*6.28319, h = vP.y; vec2 q = vec2(cos(a), sin(a))*3.2 + vSeed;
     /* a sheet that opens into fingers, each ending in a round drop */
     float n = vn(q*1.5 + vec2(0., h*.9 - vAge*1.2))*.55 + vn(q*3.4 + h*1.1)*.45, finger = .5 + .5*sin(a*13. + sin(a*3.+vSeed)*2.2 + vSeed);
     float top = mix(.58, 1., finger*finger)*(1. - .30*vAge), body = smoothstep(top, top-.12, h)*smoothstep(.10 + vAge*.55, .34 + vAge*.55, n + .30*(1.-h));
     vec3 c = mix(vec3(.47,.76,.85), vec3(.95,.99,1.), smoothstep(.30,.75,n*.55 + h*.5)); c = mix(c, vec3(1.), smoothstep(top-.24, top-.06, h)*.7);
     o = vec4(c, body*(1.-smoothstep(.62,1.,vAge))*.80); }`, {}, OVER);

/* ---- the leap ---- */
const PULL = 7.4, DEEP = 0.46, WAIT = 0.42, SIZE = 1.3;   /* gravity, a shade lazy; how deep it starts; how long its shadow is seen coming */

export function carp() {
  const group = new THREE.Group(), R = rng(5), o = new THREE.Object3D(), e = new THREE.Euler(0, 0, 0, 'YXZ'), ahead = new THREE.Vector3(), p = new THREE.Vector3();
  const [body, fins] = shapes(), move = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 4), 4), open = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 4), 4);
  const meshes = [[body, flesh()], [fins, skin()]].map(([g, mat], i) => {
    for (const [name, a] of [['aMove', move], ['aOpen', open]]) { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); }
    const m = new THREE.InstancedMesh(g, mat, MANY);
    m.frustumCulled = false;
    m.renderOrder = i ? 6 : 0;
    group.add(m);
    return m;
  });
  meshes[1].instanceMatrix = meshes[0].instanceMatrix;

  const DROPS = 130, bead = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 9, 7), drop(), DROPS), beads = Array.from({ length: DROPS }, () => ({ p: new THREE.Vector3(0, -9, 0), v: new THREE.Vector3(), r: 0, t: 9 }));
  bead.geometry.setAttribute('aAge', new THREE.InstancedBufferAttribute(new Float32Array(DROPS), 1));
  bead.frustumCulled = false;
  bead.renderOrder = 7;
  let next = 0;
  const fling = (x, y, z, vx, vy, vz, r) => { const b = beads[next++ % DROPS]; b.p.set(x, y, z); b.v.set(vx, vy, vz); b.r = r; b.t = 0; };

  const CROWNS = 6, ring = new THREE.InstancedBufferGeometry(), flat = new THREE.PlaneGeometry(1, 1, 90, 8).translate(0.5, 0.5, 0), crowns = new THREE.InstancedBufferAttribute(new Float32Array(CROWNS * 4).fill(-99), 4);
  ring.setAttribute('position', flat.attributes.position);
  ring.setIndex(flat.index);
  ring.setAttribute('aCrown', crowns);
  ring.instanceCount = CROWNS;
  const walls = new THREE.Mesh(ring, crown());
  walls.frustumCulled = false;
  walls.renderOrder = 5;
  group.add(bead, walls);
  let stand = 0;
  const burst = (x, z, size) => { crowns.setXYZW(stand++ % CROWNS, x, z, U.uTime.value, size); crowns.needsUpdate = true; splash(x, z, 1.1 * size + 0.25); };

  const leaps = Array.from({ length: MANY }, (_, kind) => ({ t: 99, kind, from: new THREE.Vector3(), turn: 0, high: 1, out: true, far: 1.6, phase: 0, roll: 1, nose: -1, tail: -1 }));
  /* from: where it breaks the surface; far: how much further on it goes back in */
  function jump(x, z, turn, far, high, loud, side) {
    const l = leaps.reduce((a, b) => (a.t > b.t ? a : b));
    Object.assign(l, { t: -WAIT, turn, far, high, loud, side, out: false, roll: R() < 0.5 ? -1 : 1, nose: -1, tail: -1, phase: R() * 6, drip: 0 });
    l.from.set(x, 0, z);
    l.vy = Math.sqrt(2 * PULL * (0.80 * high + DEEP));
    l.air = (2 * l.vy) / PULL;
    const under = (l.vy - Math.sqrt(l.vy * l.vy - 2 * PULL * DEEP)) / PULL;
    l.vx = far / (l.air - 2 * under);
    l.back = l.vx * under;
  }

  function pose(l, i) {
    const t = Math.max(0, l.t), k = t / l.air, top = Math.sin(Math.PI * clamp(k, 0, 1)), vy = l.vy - PULL * t, sx = Math.sin(l.turn), sz = Math.cos(l.turn);
    const along = l.vx * t - l.back, y = l.t < 0 ? -DEEP + l.t * 1.2 : -DEEP + l.vy * t - 0.5 * PULL * t * t;
    p.set(l.from.x + sx * along, y, l.from.z + sz * along);
    const leave = smooth(0.30, 0.0, k), fall = smooth(0.62, 0.95, k), crest = smooth(0.16, 0.42, k) * (1 - smooth(0.60, 0.88, k));
    const pitch = Math.atan2(vy * 0.80, l.vx);
    /* it leaves the water straight, lies over on its side at the top, and is nearly upright again as it goes in */
    e.set(-pitch, l.turn + l.roll * 0.10 * Math.sin(k * 5), l.roll * (0.72 * crest + 0.16 * Math.sin(k * 7) * top));
    o.position.copy(p);
    o.quaternion.setFromEuler(e);
    o.scale.setScalar(l.out ? 0.0001 : SIZE);
    o.updateMatrix();
    meshes[0].setMatrixAt(i, o.matrix);
    move.setXYZW(i, l.phase, 0.22 + 0.95 * leave + 0.34 * crest - 0.10 * fall, l.roll * (1.15 * crest * Math.cos((k - 0.38) * 7) - 0.35 * fall), 0.25 + 1.25 * top * (1 - 0.35 * fall));
    open.setXYZW(i, 0.06 + 0.94 * crest, 0.12 + 0.88 * smooth(0.10, 0.36, k) * (1 - 0.8 * fall), 0.45 + 0.55 * Math.max(leave, crest), l.kind);
    ahead.set(0, 0, 1).applyQuaternion(o.quaternion);
  }

  function update(t, dt) {
    leaps.forEach((l, i) => {
      l.t += dt;
      const k = Math.max(0, l.t) / (l.air || 1);
      l.phase += dt * mix(66, 15, smooth(0.10, 0.40, k));   /* ten beats a second going up, then only trailing */
      if (l.air) pose(l, i);
      else { o.scale.setScalar(0.0001); o.updateMatrix(); meshes[0].setMatrixAt(i, o.matrix); }
      const shade = U.uKoi.value[i], sx = Math.sin(l.turn), sz = Math.cos(l.turn);
      if (!l.out) {
        const nose = p.y + ahead.y * 0.34 * SIZE, tail = p.y - ahead.y * 0.46 * SIZE, nx = p.x + ahead.x * p.y / -(ahead.y || 1), nz = p.z + ahead.z * p.y / -(ahead.y || 1);
        if (l.nose < 0 && nose > 0 && k < 0.5) {   /* out */
          l.nose = 1;
          surface(l.loud, l.side);
          burst(l.from.x, l.from.z, 0.72);
          for (let n = 0; n < 16; n++) { const a = R() * 6.3, s = 0.25 + R() * 0.6; fling(l.from.x + Math.cos(a) * 0.08, 0.01, l.from.z + Math.sin(a) * 0.08, Math.cos(a) * s + sx * 0.5, 1.1 + R() * 1.9, Math.sin(a) * s + sz * 0.5, 0.007 + R() ** 3 * 0.015); }
        } else if (l.nose > 0 && nose < 0 && k > 0.5) {   /* in */
          l.nose = -2;
          plop(l.loud, l.side);
          burst(nx, nz, 1.0);
          for (let n = 0; n < 30; n++) { const a = R() * 6.3, s = 0.45 + R() * 1.0; fling(nx + Math.cos(a) * 0.10, 0.01, nz + Math.sin(a) * 0.10, Math.cos(a) * s + sx * 0.25, 1.2 + R() * 1.9, Math.sin(a) * s + sz * 0.25, 0.007 + R() ** 3 * 0.019); }
        }
        if (tail > 0) l.tail = 1;
        else if (l.tail > 0 && k > 0.5) {   /* the tail slaps shut behind it */
          l.tail = -2;
          burst(nx, nz, 0.5);
          for (let n = 0; n < 9; n++) { const a = R() * 6.3; fling(nx, 0.01, nz, Math.cos(a) * 0.35, 1.3 + R() * 1.3, Math.sin(a) * 0.35, 0.007 + R() * 0.012); }
        }
        /* water runs off it, thrown from the beating tail first */
        l.drip += dt * (nose > 0 && k < 0.85 ? mix(75, 10, smooth(0.15, 0.6, k)) : 0);
        for (; l.drip > 1; l.drip--) { const q = mix(0.28, -0.55, R()); if (p.y + ahead.y * q > 0.03) fling(p.x + ahead.x * q + (R() - 0.5) * 0.08, p.y + ahead.y * q - 0.05, p.z + ahead.z * q + (R() - 0.5) * 0.08, sx * l.vx * 0.55 + (R() - 0.5) * 0.7, (l.vy - PULL * l.t) * 0.45, sz * l.vx * 0.55 + (R() - 0.5) * 0.7, 0.005 + R() * 0.009); }
        if (k > 1.06) { l.out = true; l.gone = 0; l.end = [p.x, p.z]; }
        /* seen through the water before and after */
        const near = l.t < 0 ? smooth(-WAIT, 0, l.t) * 0.9 : k > 0.5 ? smooth(0.1, -0.35, p.y) * 0.75 : smooth(0.05, -0.3, p.y) * 0.9;
        const lead = l.t < 0 ? l.t * 1.1 : 0;
        shade.set(p.x + sx * lead, p.z + sz * lead, l.turn, near);
      } else if (l.end) {
        l.gone += dt;
        const run = 1.1 * (1 - Math.exp(-l.gone * 1.9)), bend = l.turn + l.roll * 0.7 * smooth(0.1, 1.3, l.gone);
        shade.set(l.end[0] + Math.sin((l.turn + bend) / 2) * run, l.end[1] + Math.cos((l.turn + bend) / 2) * run, bend, 0.75 * smooth(1.4, 0.15, l.gone));
      }
    });
    meshes[0].instanceMatrix.needsUpdate = move.needsUpdate = open.needsUpdate = true;
    /* most of the time none of this is there to be seen */
    meshes[0].visible = meshes[1].visible = leaps.some((l) => !l.out && l.air);
    walls.visible = crowns.array.some((v, i) => i % 4 === 2 && Math.abs(U.uTime.value - v) < 2);
    bead.visible = beads.some((b) => b.r);
    beads.forEach((b, i) => {
      b.t += dt;
      if (b.r) {
        b.v.y -= PULL * dt;
        b.p.addScaledVector(b.v, dt);
        if (b.p.y < 0 && b.v.y < 0) { if (b.r > 0.02) splash(b.p.x, b.p.z, 0.10); b.r = 0; }
      }
      const fast = clamp(b.v.length() * 0.16, 0, 0.7);
      o.position.copy(b.p);
      o.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, ahead.copy(b.v).normalize());
      o.scale.set(b.r * (1 - fast * 0.3), b.r * (1 + fast), b.r * (1 - fast * 0.3)).multiplyScalar(b.r ? 1 : 0.0001);
      if (!b.r) o.scale.setScalar(0.0001);
      o.updateMatrix();
      bead.setMatrixAt(i, o.matrix);
    });
    bead.instanceMatrix.needsUpdate = true;
  }
  return { group, jump, update, leaps };
}
