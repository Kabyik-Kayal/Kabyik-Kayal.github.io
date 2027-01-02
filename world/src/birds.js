/* Birds: five kinds from a Japanese garden that hop, look about, peck and fly off when you come near, and a wedge of cranes
   high over the valley. The shapes come from blender/birds.py; each kind is painted here from where a spot lies on the
   bird at rest, so the edges of its markings stay crisp however close you are. */
import * as THREE from 'three';
import { material, rng, height, NOISE_GLSL, LIGHT_GLSL } from './shared.js';
import { hand, passes } from './touch.js';
import { chirp, flutter } from './sound.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ROBIN = 0, BLUETAIL = 1, WHITE_EYE = 2, TIT = 3, LONGTAIL = 4, CRANE = 5;

/* where they like to sit: [place, x, height, z, kind]; and, where the fox comes to sit beside them, the spot they come back to
   once it has startled them: [x, height, z] */
const PERCH = [
  ['hero', -1.2, 3.02, 1.27, TIT], ['hero', 1.5, 2.99, 1.27, ROBIN], ['hero', 3.3, 2.6, 1.27, LONGTAIL],
  ['about', 1.55, 0.02, 0.95, ROBIN], ['about', 1.95, 0.02, 0.45, TIT],
  ['projects', 0.5, 4.71, 0.0, LONGTAIL], ['projects', 0.95, 4.702, 0.0, LONGTAIL], ['projects', 1.55, 4.7, 0, BLUETAIL],
  ['games', 2.0, 0.06, 0.85, WHITE_EYE], ['games', 2.4, 0.5, 0.95, WHITE_EYE], ['games', 1.25, 0.06, 0.95, ROBIN, [1.05, 1.105, 0.55]],
  ['blogs', -0.74, 0.69, 0.2, BLUETAIL, [0.78, 0.686, 0.18]], ['blogs', 0.42, 0.33, 1.15, TIT, [0.74, 2.0, -1.2]], ['blogs', -0.3, 0.24, 1.4, LONGTAIL, [0.55, 0.345, -0.8]],
  ['skills', 2.45, 0.15, 0.35, WHITE_EYE], ['skills', 2.1, 0.14, 0.1, WHITE_EYE], ['skills', 3.55, 0.135, 0.5, TIT],
  ['contact', 2.65, 1.79, 0.15, LONGTAIL], ['contact', -1.95, 0.138, 0.5, ROBIN, [1.27, 0.125, 0.3]], ['contact', -2.75, 0.52, 0.1, BLUETAIL],
];
const FLOCK = 9, SIZE = 0.25;

/* body, and the folded and open wings with their mirror images, as one shape. aWing: 0 body, 1 open, 2 folded; the sign is the side */
export function assemble(gltf, names) {
  const pos = [], nor = [], plan = [], wing = [], idx = [];
  for (const [name, kind] of names) {
    const g = gltf.scene.getObjectByName(name).geometry;
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color;
    for (const side of kind ? [1, -1] : [1]) {
      const base = pos.length / 3;
      for (let i = 0; i < p.count; i++) {
        pos.push(p.getX(i) * side, p.getY(i), p.getZ(i));
        nor.push(n.getX(i) * side, n.getY(i), n.getZ(i));
        plan.push(c.getX(i), c.getY(i), c.getZ(i));
        wing.push(kind * side);
      }
      for (const i of g.index.array) idx.push(base + i);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('aPlan', new THREE.Float32BufferAttribute(plan, 3));
  out.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1));
  out.setIndex(idx);
  return out;
}

/* aFly: how far the wings are open, the angle of the arm, the bend at the wrist, how far the feet are drawn up
   aPose: head turn, head nod, tail, kind */
const feathers = (shoulder, wrist) => material(
  `in vec3 aPlan; in float aWing; in vec4 aFly, aPose; uniform vec3 uShoulder; uniform float uWrist;
   out vec3 vN, vW, vR, vPlan; out float vSpan; flat out float vKind;
   mat2 spin(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
   void main(){
     vec3 p = position, n = normal; float k = aPose.w, side = sign(aWing); vSpan = 0.;
     vR = p; vPlan = aPlan; vKind = k;
     if(abs(aWing) > 1.5){ if(aFly.x > .5) p = vec3(0., .45, 0.); }
     else if(abs(aWing) > .5){
       float s = abs(p.x), a = aFly.y, b = a + aFly.z, inner = min(s, uWrist), outer = s - inner;
       vSpan = s/uWrist;
       vec2 arm = inner*vec2(cos(a), sin(a)) + outer*vec2(cos(b), sin(b)); float c = outer > 0. ? b : a;
       arm += p.y*vec2(-sin(c), cos(c));
       float back = p.z - outer*(.10 + .55*max(-aFly.z, 0.));
       float open = aFly.x < .5 ? 0. : aFly.x;
       p = uShoulder*vec3(side,1.,1.) + vec3(side*arm.x, arm.y, back)*open;
       n = vec3(side*(abs(n.x)*cos(c) - n.y*sin(c)), abs(n.x)*sin(c) + n.y*cos(c), n.z);
     } else if(k < 4.5) {
       int part = int(aPlan.r*10.+.5);
       if(part == 2){ p = mix(p, vec3(p.x*.8, .26 + p.y*.25, p.z*.5 - .02), aFly.w); }
       float t = smoothstep(-.22,-.36,p.z);   /* the tail wags and, on one kind, is very long */
       if(k > 3.5 && part == 7) p.z = -.30 + (p.z+.30)*1.55;
       vec2 q = spin(aPose.z*t)*(p.zy - vec2(-.24,.36)); p.zy = mix(p.zy, q + vec2(-.24,.36), step(.001,t));
       float h = smoothstep(.58,.69,p.y + p.z*.12);
       vec3 o = vec3(0.,.66,.17), d = p - o;
       mat2 yaw = spin(-aPose.x*h), nod = spin(-aPose.y*h);
       d.yz = nod*d.yz; n.yz = nod*n.yz; d.xz = yaw*d.xz; n.xz = yaw*n.xz; p = o + d;
     }
     mat4 m = modelMatrix*instanceMatrix; vec4 w = m*vec4(p,1.);
     vW = w.xyz; vN = normalize(mat3(m)*n); gl_Position = projectionMatrix*viewMatrix*w; }`,
  `in vec3 vN, vW, vR, vPlan; in float vSpan; flat in float vKind; out vec4 o;
   ${NOISE_GLSL}${LIGHT_GLSL}
   void main(){
     vec3 q = vec3(abs(vR.x), vR.yz); int part = int(vPlan.r*10.+.5), kind = int(vKind+.5);
     float ragged = (vn(q.xy*46.) + vn(q.zy*52.+7.) - 1.)*.035, away = length(vW-cameraPosition), fine = 1.-smoothstep(4.,13.,away);
     vec3 back, belly, wing, edge, tail, bill = vec3(.24,.19,.20), leg = vec3(.50,.34,.28);
     if(kind == 0){ back = vec3(.56,.40,.25); belly = vec3(.95,.93,.88); wing = vec3(.45,.31,.20); edge = vec3(.72,.52,.33); tail = vec3(.66,.36,.18); }
     else if(kind == 1){ back = vec3(.20,.42,.80); belly = vec3(.98,.96,.91); wing = vec3(.16,.27,.52); edge = vec3(.38,.60,.92); tail = vec3(.17,.40,.82); }
     else if(kind == 2){ back = vec3(.60,.72,.22); belly = vec3(.96,.94,.85); wing = vec3(.40,.50,.18); edge = vec3(.74,.82,.34); tail = vec3(.38,.47,.18); }
     else if(kind == 3){ back = vec3(.56,.64,.46); belly = vec3(.98,.96,.88); wing = vec3(.30,.37,.47); edge = vec3(.84,.89,.93); tail = vec3(.24,.29,.38); }
     else if(kind == 4){ back = vec3(.98,.97,.97); belly = vec3(1.,.99,.98); wing = vec3(.24,.19,.23); edge = vec3(.95,.88,.90); tail = vec3(.17,.14,.18); }
     else { back = belly = vec3(.99,.98,.97); wing = vec3(.98,.98,.99); edge = vec3(1.); tail = vec3(.97); bill = vec3(.66,.62,.46); leg = vec3(.22,.20,.24); }
     vec3 c;
     if(part == 0 && kind < 5){
       float under = smoothstep(-.02,.035, q.z*.60 - (q.y-.47)*.66 + ragged), head = smoothstep(.62,.66,q.y+ragged);
       if(kind == 0) belly = mix(belly, back, smoothstep(.46,.52,q.y));
       c = mix(back, belly, mix(under, smoothstep(.02,-.02,q.y-.715-(q.z-.25)*.25+ragged)*smoothstep(.06,.14,q.z), head));
       float eye = length(q - vec3(.147,.785,.342));
       if(kind == 0){ float bib = max(smoothstep(.0,.03, q.z - mix(.02,.285,smoothstep(.52,.80,q.y)) + ragged), smoothstep(.1,.5,under)*smoothstep(.74,.66,q.y))*smoothstep(.40,.47,q.y+ragged); c = mix(c, vec3(.97,.47,.15), bib); c = mix(c, vec3(.62,.64,.66), smoothstep(.0,.04,.06-abs(q.y-.40+ragged))*under*.55); }
       if(kind == 1){ c = mix(c, vec3(.97,.60,.24), under*smoothstep(.115,.16,q.x+ragged)*smoothstep(.56,.50,q.y)*smoothstep(.27,.33,q.y)); c = mix(c, vec3(1.), smoothstep(.022,.010,abs(q.y-.862-(q.z-.3)*.1))*smoothstep(.25,.30,q.z)); }
       if(kind == 2){ c = mix(c, vec3(.97,.87,.28), smoothstep(.60,.65,q.y)*(1.-smoothstep(.72,.75,q.y+ragged))*smoothstep(.15,.22,q.z)); c = mix(c, vec3(.93,.80,.70), under*smoothstep(.11,.17,q.x)*smoothstep(.55,.45,q.y)*.55); c = mix(c, vec3(1.), smoothstep(.066,.058,eye)); }
       if(kind == 3){
         float cheek = smoothstep(.0,.025, 1.-length((q-vec3(.17,.715,.22))/vec3(.14,.075,.135)) + ragged);
         c = mix(c, vec3(.11,.13,.19), smoothstep(.63,.655,q.y+ragged)); c = mix(c, vec3(1.,.99,.97), cheek);
         c = mix(c, vec3(.11,.13,.19), smoothstep(.055,.035,q.x+ragged*.6)*under*smoothstep(.34,.42,q.y)*step(q.y,.66));
         c = mix(c, vec3(.95,.93,.70), smoothstep(.05,.0,abs(q.y-.585))*(1.-under)*.8);
       }
       if(kind == 4){ c = mix(c, vec3(.19,.15,.19), (1.-under)*smoothstep(.60,.50,q.y)*smoothstep(.10,.05,q.x+ragged)); c = mix(c, vec3(.88,.67,.68), (1.-under)*smoothstep(.62,.55,q.y)*smoothstep(.07,.12,q.x+ragged)*.9); }
       /* down lies in soft strokes */
       c *= 1. + (vn(vec2(q.x*70.+q.y*24., q.z*19.-q.y*17.))-.5)*.13*fine;
     } else if(part == 0){   /* the crane: dark throat and neck, red crown */
       c = back; c = mix(c, vec3(.17,.17,.21), smoothstep(.34,.42,q.z)*smoothstep(.86,.80,q.z)*smoothstep(.085,.06,q.y)); c = mix(c, vec3(.85,.16,.13), smoothstep(.79,.82,q.z)*smoothstep(.082,.092,q.y));
     } else if(part == 1) c = bill*(1.+.5*smoothstep(.75,.77,q.y));
     else if(part == 2) c = leg;
     else if(part == 3) c = vec3(.10,.06,.08);
     else if(part == 4) c = vec3(1.25);
     else {
       float rim = smoothstep(.62,.95,vPlan.g), tip = smoothstep(.80,1.,vPlan.b), shaft = smoothstep(.16,.04,vPlan.g);
       vec3 vane = part == 5 ? mix(back, wing, .35) : part == 6 ? wing : tail;
       if(kind == 3 && part == 5) vane = mix(wing, vec3(.52,.60,.66), .6);
       if(kind == 4 && part == 5) vane = vec3(.80,.60,.62);
       if(kind == 5 && part == 6) vane = mix(vec3(.15,.15,.19), vane, smoothstep(.80,1.05,vSpan));
       c = mix(vane, edge, max(rim*.62, part == 5 ? tip*.75 : tip*.30)*(kind == 5 ? .0 : 1.));
       if((kind == 3 || kind == 4) && part == 5) c = mix(c, vec3(1.), tip*.35);   /* a pale bar across the wing */
       c *= 1. - .22*shaft*fine; c *= .84 + .22*vPlan.b;
       if(kind == 1 && part == 7) c *= 1.1;
     }
     vec3 N = normalize(vN), V = normalize(cameraPosition-vW); if(dot(N,V) < 0.) N = -N;
     float sh = kind < 5 ? shadowAt(vW + N*.05) : 1., l = smoothstep(-.22,.42, dot(N,uSun) + (vn(q.xy*21.+q.z*13.)-.5)*.12*fine)*mix(.25,1.,sh);
     float low = part == 0 ? smoothstep(.16,.50,q.y) : 1.;
     vec3 dim = c*mix(vec3(.50,.50,.68), vec3(.66,.70,.86), .5+.5*N.y)*mix(.80,1.,low) + vec3(.02,.03,.05);
     c = mix(dim, c*vec3(1.13,1.06,.95), l);
     c += vec3(1.,.90,.70)*pow(1.-max(dot(N,V),0.),3.)*.22*sh*step(float(part),.5);   /* the sun in its down */
     if(part == 3) c += vec3(.5)*pow(max(dot(reflect(-uSun,N),V),0.),30.);
     o = vec4(haze(c, vW), kind < 5 ? .75 : 0.);
   }`, { uShoulder: { value: new THREE.Vector3(...shoulder) }, uWrist: { value: wrist } }, { side: THREE.DoubleSide });

/* one beat of a wing: spread and pushing down, then folded at the wrist and drawn up */
function beat(out, i, phase, open, big = 0.95, tuck = 1) {
  const a = Math.sin(phase), rise = Math.cos(phase);
  out[i * 4] = open;
  out[i * 4 + 1] = a * big + 0.16;
  out[i * 4 + 2] = rise > 0 ? -1.15 * rise * big : -0.28 * rise * big;
  out[i * 4 + 3] = tuck;
}

export function birds(gltf, { calm, inPlace, grid }) {
  const group = new THREE.Group(), R = rng(77), o = new THREE.Object3D();
  const many = (geo, mat, n) => {
    const fly = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), pose = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    fly.setUsage(THREE.DynamicDrawUsage); pose.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aFly', fly);
    geo.setAttribute('aPose', pose);
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.frustumCulled = false;
    group.add(m);
    return { m, fly, pose };
  };
  /* the small birds place by place, so that only those in sight are drawn. Each bird knows its flock (f) and its seat in it (i) */
  const bird = assemble(gltf, [['bird', 0], ['bird_shut', 2], ['bird_wing', 1]]), coat = feathers([0.17, 0.55, 0.07], 0.25), flocks = new Map();
  const flockOf = (id) => {
    if (!flocks.has(id)) {
      const own = new THREE.BufferGeometry();
      for (const name of Object.keys(bird.attributes)) own.setAttribute(name, bird.attributes[name]);
      own.setIndex(bird.index);
      const f = many(own, coat, PERCH.filter((p) => p[0] === id).length);
      f.taken = 0;
      f.m.frustumCulled = true;
      f.m.boundingSphere = f.m.userData.ball = new THREE.Sphere();
      flocks.set(id, f);
    }
    return flocks.get(id);
  };
  const high = many(assemble(gltf, [['crane', 0], ['crane_wing', 1]]), feathers([0.07, 0.05, 0.13], 0.70), FLOCK);
  high.pose.array.forEach((_, i, a) => { if (i % 4 === 3) a[i] = CRANE; });

  const list = PERCH.map(([id, x, y, z, kind, then], nth) => {
    const f = flockOf(id), i = f.taken++;
    const home = inPlace(id, x, y, z);
    if (y < 0.05) home.y = height(home.x, home.z);
    f.pose.array[i * 4 + 3] = kind;
    return { f, i, nth, id, kind, home, other: then && { home: inPlace(id, ...then) }, at: home.clone(), turn: R() * 6.3, want: 0, tilt: 0, hopAt: -9, next: R() * 4, away: 99, back: 6 + R() * 5,
      yaw: 0, nod: 0, lookYaw: 0, lookNod: 0, look: R() * 2, tail: 0, flick: 0, phase: R() * 6, open: 0, peck: -9, step: new THREE.Vector3(), was: home.clone() };
  });
  /* a way through the air from where it sits: which way, how it curves, how steeply it climbs. k: seconds since it left */
  const along = (b, w, k, out) => {
    const s = k * k * 1.25 + k * 1.9, a = w.turn + w.bend * k;
    return out.set(b.home.x + Math.sin(a) * s, b.home.y + w.climb * (1.5 * k + 0.55 * k * k), b.home.z + Math.cos(a) * s);
  };
  /* every way on which it meets nothing: no wall, no branch, no hill. */
  const spot = new THREE.Vector3(), FAR = 4;
  function ways(b) {
    if (b.ways) return b.ways;
    const all = [];
    for (let i = 0; i < 24; i++) for (const bend of [0, 0.35, -0.35]) for (const climb of [1, 0.6, 1.9]) {
      const w = { turn: (i / 24) * Math.PI * 2, bend, climb, free: FAR };
      for (let k = 0.04; k <= FAR; k += 0.045) {
        along(b, w, k, spot);
        const d = spot.distanceTo(b.home);
        if (d > 0.3 && grid.blocked(spot.x, spot.y, spot.z, Math.min(0.24, (d - 0.3) * 0.6))) { w.free = k; break; }
      }
      all.push(w);
    }
    b.ways = all.filter((w) => w.free === FAR);
    if (!b.ways.length) b.ways = [all.reduce((x, y) => (y.free > x.free ? y : x))];
    return b.ways;
  }
  const SHY = 1.1;   /* nearer than this the fox is too near */
  function scare(b) {
    b.away = 0;
    b.back = 6 + Math.random() * 6;
    /* of the open ways, the one that leads best away from the pointer and not into your face */
    const from = hand.ray.direction, eye = hand.ray.origin, want = Math.random() * 1.2 - 0.6, c = Math.cos(want), s = Math.sin(want);
    const x = from.x * c + from.z * s, z = from.z * c - from.x * s;
    let best = -9;
    for (const w of ways(b)) {
      const near = Math.min(...[0.4, 0.8, 1.2, 1.7].map((k) => along(b, w, k, spot).distanceTo(eye)));
      const good = Math.sin(w.turn + w.bend) * x + Math.cos(w.turn + w.bend) * z - Math.abs(w.climb - 1) * 0.3 - (near < 1.5 ? 3 : 0) + Math.random() * 0.25;
      if (good > best) { best = good; b.out = w; }
    }
    b.in = null;
    chirp(b.kind, hand.side);
    flutter([1, 1, 0.9, 0.95, 0.85][b.kind], hand.side);
  }

  /* off in short bursts of wingbeats, dropping a little between them with the wings shut, as small birds do; home by another way */
  const IN = 3.4, leaving = new THREE.Vector3();
  function route(b, k, out) {
    if (k < b.back) return along(b, b.out, k, out).setY(out.y + Math.sin(k * 7.4) * 0.09 * Math.min(1, k * 2));
    const u = Math.max(0, 1 - (k - b.back) / IN);
    return along(b, b.in, 3.4 * u * (0.55 + 0.45 * u), out).setY(out.y + Math.sin(u * 15) * 0.07 * u);
  }

  /* the room a flock takes up, those in the air with it */
  const box = new THREE.Box3();
  function room(ball, id) {
    box.makeEmpty();
    for (const b of list) if (b.id === id) box.expandByPoint(b.at);
    box.getBoundingSphere(ball).radius += 0.7;
  }

  function update(t, dt, here, fox) {
    const still = calm.matches;
    for (const b of list) {
      b.away += dt;
      const near = b.id === here, p = b.f.pose.array, j = b.i * 4;
      if (near && b.away > b.back + IN && !still && (passes(b.home) < 0.45 || (fox && fox.at.distanceTo(b.home) < SHY))) scare(b);
      if (b.away < b.back + IN) {
        /* out of sight it makes up its mind: back to where it sat, or to its other spot if it has one clear of the fox */
        if (!b.in && b.away > FAR) {
          if (b.other && !(fox && fox.at.distanceTo(b.other.home) < SHY)) [b.home, b.ways, b.other] = [b.other.home, ways(b.other), { home: b.home, ways: b.ways }];
          b.in = b.ways[Math.floor(Math.random() * b.ways.length)];
        }
        route(b, b.away, b.at);
        route(b, b.away + 0.03, leaving).sub(b.at);
        if (leaving.x || leaving.z) b.turn = Math.atan2(leaving.x, leaving.z);
        const pitch = Math.atan2(leaving.y, Math.hypot(leaving.x, leaving.z)), landing = clamp((b.away - b.back - IN + 0.5) / 0.5, 0, 1);
        const burst = (b.away % 0.85) / 0.85, flap = b.away < 0.6 || landing > 0 || burst < 0.64;
        b.phase += dt * 46;
        b.open += ((flap ? 1 : 0.3) - b.open) * (1 - Math.exp(-dt * 30));
        const level = Math.min(1, b.away * 4) * (1 - landing);   /* stretched out along its way in the air, upright again to land */
        b.tilt = (0.8 - pitch * 0.8) * level - 0.35 * Math.sin(landing * Math.PI);
        beat(b.f.fly.array, b.i, b.phase, b.open, 1.0, clamp(Math.min(b.away * 5, (1 - landing) * 3), 0, 1));
        b.yaw *= 0.8; b.nod = -0.6 * level; b.tail = -0.25 * landing * 2;
        b.look = b.next = t + 0.5;
      } else {
        b.open = 0;
        b.f.fly.array.fill(0, j, j + 4);
        b.at.copy(b.home);
        if (!still) {
          if (t > b.next || b.next > t + 9) { b.next = t + 1.2 + Math.random() * 3.6; b.hopAt = t; b.want = b.turn + (Math.random() - 0.5) * 2.4; }
          const k = clamp((t - b.hopAt) / 0.20, 0, 1);
          b.turn += (b.want - b.turn) * (1 - Math.exp(-dt * 16)) * (k < 1 ? 1 : 0);
          b.at.y += Math.sin(k * Math.PI) * 0.055;
          /* quick looks this way and that, each held for a moment */
          if (t > b.look || b.look > t + 5) {
            b.look = t + 0.25 + Math.random() * 1.5;
            b.lookYaw = (Math.random() - 0.5) * 2.1;
            b.lookNod = (Math.random() - 0.4) * 0.5;
            if (Math.random() < 0.35) b.flick = 1;
            if (Math.random() < 0.22) b.peck = t;
          }
        }
        const quick = still ? 1 : 1 - Math.exp(-dt * 24), pk = t - b.peck, peck = pk > 0 && pk < 0.9 ? Math.abs(Math.sin(pk * Math.PI * 3 / 0.9)) : 0;
        b.flick = Math.max(0, b.flick - dt * 4);
        b.yaw += ((peck ? 0 : b.lookYaw) - b.yaw) * quick;
        b.nod += ((peck ? 0.5 : b.lookNod) - b.nod) * quick;
        b.tail = Math.sin(b.flick * Math.PI * 2) * 0.35 + Math.sin(t * 2.3 + b.nth) * 0.03;
        b.tilt += (peck * 0.95 - b.tilt) * (still ? 1 : 1 - Math.exp(-dt * 26));
      }
      p[j] = b.yaw; p[j + 1] = b.nod; p[j + 2] = b.tail;
      o.position.copy(b.at);
      o.rotation.set(b.tilt, b.turn, 0, 'YXZ');
      const breath = 1 + Math.sin(t * 5 + b.nth) * 0.008;
      o.scale.set(SIZE * breath, SIZE, SIZE * breath);
      if (b.away < b.back + IN) o.scale.multiplyScalar(b.away < b.back ? clamp((FAR - b.away) * 3, 0.0001, 1) : clamp((b.away - b.back) * 2.5, 0.0001, 1));
      o.updateMatrix();
      b.f.m.setMatrixAt(b.i, o.matrix);
    }
    for (const [id, f] of flocks) room(f.m.boundingSphere, id);
    /* the cranes: a wedge, each a beat behind the one before, and now and then all of them gliding */
    const angle = ((t * 0.0095) % 1) * Math.PI * 2 - 1.2;
    for (let i = 0; i < FLOCK; i++) {
      const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1, u = angle - row * 0.052, r = 34 + side * row * 1.55 + Math.sin(t * 0.5 + i) * 0.35;
      o.position.set(2 + Math.sin(u) * r, 18.6 + Math.sin(u * 2) * 2.5 + Math.sin(t * 0.7 + i * 2) * 0.3, -38 + Math.cos(u) * r);
      o.rotation.set(0, u + Math.PI / 2, -0.14, 'YXZ');
      o.scale.setScalar(0.86);
      o.updateMatrix();
      high.m.setMatrixAt(i, o.matrix);
      const glide = clamp((Math.sin(t * 0.55 - row * 0.35) - 0.35) * 3, 0, 1);
      beat(high.fly.array, i, t * 8.2 - row * 0.9 + (i % 2) * 0.3, 1, 0.52 * (1 - glide * 0.93), 0);
    }
    for (const s of [...flocks.values(), high]) s.m.instanceMatrix.needsUpdate = s.fly.needsUpdate = s.pose.needsUpdate = true;
  }
  return { group, update, list, ways, scare, along };
}
