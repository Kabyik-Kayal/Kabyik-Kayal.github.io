/* What can be touched in the valley, and what answers: the storybook, the mill wheel with its pictures, the
   picture theatre, the pages adrift on the stream, the wind bells, the sky lantern. Nothing here is labelled; things invite by moving. Each is also
   a real button with a name, so a keyboard and a screen reader can do all of it. */
import * as THREE from 'three';
import { material, footing, splash, streamX, streamHalf, STATIONS } from './shared.js';
import { solid, glow, over } from './props.js';
import { makeFox, patch } from './fox.js';
import { makeBook } from './book.js';
import { art, blink } from './faces.js';
import { wild } from './wild.js';
import { feel, hand, passes } from './touch.js';
import { ring, trickle, yip, flowing } from './sound.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (k) => k * k * (3 - 2 * k);
const TAU = Math.PI * 2;

/* water falling: streaks of white and blue that run downwards, cut out rather than blended */
const falling = () => material(
  `out vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }`,
  `uniform float uTime; in vec2 vUv; out vec4 o;
   float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
   float n(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), u.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), u.x), u.y); }
   void main(){
     float x = vUv.x + (n(vec2(vUv.x*3., vUv.y*3. + uTime*2.))-.5)*.10;
     float long_ = n(vec2(x*17., vUv.y*1.3 + uTime*2.6)), fine = n(vec2(x*46., vUv.y*3.2 + uTime*5.)), lump = n(vec2(x*7., vUv.y*4. + uTime*3.4));
     float s = long_*.5 + fine*.25 + lump*.35, edge = abs(vUv.x - .5)*2. + (lump-.5)*.34;
     float a = smoothstep(1.,.70,edge)*mix(.62,.97,smoothstep(.35,.65,s))*smoothstep(0.,.06,vUv.y+(fine-.5)*.06);
     vec3 c = mix(vec3(.46,.72,.84), vec3(.86,.95,.98), smoothstep(.34,.58,s)); c = mix(c, vec3(1.), smoothstep(.58,.74,s) + smoothstep(.22,0.,vUv.y)*.6);
     o = vec4(min(c,1.), a); }`, {}, over);
const flat = (r, g, b) => material(
  `void main(){ vec4 p = vec4(position,1.);
     #ifdef USE_INSTANCING
     p = instanceMatrix*p;
     #endif
     gl_Position = projectionMatrix*viewMatrix*modelMatrix*p; }`,
  `out vec4 o; void main(){ o = vec4(${r.toFixed(3)}, ${g.toFixed(3)}, ${b.toFixed(3)}, 0.); }`);

/* a picture painted on cloth or card. belly: how far the wind fills it */
const picture = (map, belly = 0) => material(
  `uniform float uTime, uBelly; out vec2 vUv; out vec3 vN; void main(){ vUv = uv; vec3 p = position;
     float k = sin(uv.x*3.1416)*sin(uv.y*3.1416), puff = uBelly*(1. + .25*sin(uTime*1.9 + position.x));
     p.z += k*puff; vN = normalize(mat3(modelMatrix)*vec3(-cos(uv.x*3.1416)*puff*2., 0., 1.));
     gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(p,1.); }`,
  `uniform sampler2D map; uniform vec3 uSun; uniform float uLit; in vec2 vUv; in vec3 vN; out vec4 o;
   void main(){ vec3 c = texture(map, vec2(gl_FrontFacing ? vUv.x : 1.-vUv.x, vUv.y)).rgb; float l = smoothstep(-.5,.8,dot(normalize(vN), uSun));
     o = vec4(c*mix(vec3(.95,.94,.97), vec3(1.05,1.03,.98), l)*(1. + uLit*.10), 1.); }`,
  { map: { value: map }, uBelly: { value: belly }, uLit: { value: 0 } }, { side: THREE.DoubleSide });

/* the theatre's picture: a slow move across it, the warmth of its lamp, and the dark of the wings until the curtain is up */
const screen = (map) => material(
  `out vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }`,
  `uniform sampler2D map; uniform float uTime, uOpen; in vec2 vUv; out vec4 o;
   void main(){ vec2 q = vUv-.5; float z = .982 + .012*sin(uTime*.23); vec2 uv = q*z + .5 + vec2(sin(uTime*.17), cos(uTime*.21))*.003;
     vec3 c = texture(map, uv).rgb; c *= mix(.40, 1.06, uOpen)*(1. - .30*pow(length(q*vec2(1.15,1.25)), 3.)*2.2);
     c *= mix(.72, 1., smoothstep(.0,.055,.5-abs(q.x)))*mix(.66, 1., smoothstep(.0,.13,.5-q.y));
     c += vec3(1.,.93,.75)*(.035 + .012*sin(uTime*11.))*uOpen;
     o = vec4(min(c,1.), 1.); }`, { map: { value: map }, uOpen: { value: 0 } });
const paperbits = () => material(
  `flat out vec3 vC; void main(){ int k = gl_InstanceID % 5; vC = k==0 ? vec3(.89,.36,.29) : k==1 ? vec3(.97,.77,.32) : k==2 ? vec3(.38,.72,.68) : k==3 ? vec3(.97,.62,.72) : vec3(1.,.96,.86);
     vec3 n = mat3(instanceMatrix)*vec3(0.,0.,1.); vC *= .82 + .24*abs(n.y); gl_Position = projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); }`,
  `flat in vec3 vC; out vec4 o; void main(){ o = vec4(min(vC,1.), 1.); }`, {}, { side: THREE.DoubleSide });

export function play(tale, gltf, stops, { calm, still, small, grid }) {
  const root = document.documentElement, valley = window.valley;
  const toy = solid([1, 1, 1], { CLEAN: 1 }), lit = glow();
  const piece = (name, mat = toy) => {
    const g = gltf.scene.getObjectByName(name).geometry;
    g.setAttribute('aCol', g.attributes.color);
    return new THREE.Mesh(g, mat);
  };
  const index = (id) => stops.findIndex((s) => s.id === id);
  const poke = () => valley.poke?.();
  const layer = document.createElement('div');
  layer.className = 'play';
  document.body.append(layer);
  const movers = new THREE.Group();   /* everything here moves, so it is drawn and mirrored but casts no shadow */
  const stand = (id) => {
    const s = STATIONS.find((k) => k.id === id), g = new THREE.Group();
    g.position.set(s.x, footing(s), s.z);
    g.rotation.y = THREE.MathUtils.degToRad(s.turn);
    movers.add(g);
    return g;
  };
  const loading = [];
  let tall = false;

  /* ---- an unseen button over a thing in the world ---- */
  const spots = [];
  const spot = (id, home, at, reach, label, act, cls = '') => {
    const button = document.createElement('button');
    button.className = `spot ${cls}`;
    button.type = 'button';
    button.hidden = true;
    button.setAttribute('aria-label', label);
    if (act) button.addEventListener('click', (e) => { act(e); poke(); });
    layer.append(button);
    const s = { id, home, at: new THREE.Vector3(...at), reach: new THREE.Vector2(...reach), button, on: true, hot: false, warm: 0 };
    for (const [type, hot] of [['pointerenter', true], ['pointerleave', false], ['focus', true], ['blur', false]]) button.addEventListener(type, () => (s.hot = hot));
    spots.push(s);
    return s;
  };

  /* ================= the fox, and the rest of the wildlife ================= */
  const fox = makeFox(gltf.fox, { calm, small });
  movers.add(fox.group, fox.coat, fox.shade);
  const life = wild(gltf, stops, { calm, small, grid });
  movers.add(life.group);
  const pet = spot('*', fox.group, [0, 0.62, 0.1], [0.45, 0.62], 'Pat the fox', () => {
    fox.hop();
    yip();
  });

  /* ================= About: the storybook on the stump ================= */
  const nook = stand('about'), book = makeBook(gltf, { calm });
  nook.add(book.group);
  const ahead = spot('about', book.group, [0.72, 0, 0], [0.7, 0.62], 'Turn the page', () => book.turn(1), 'page');
  const behind = spot('about', book.group, [-0.72, 0, 0], [0.7, 0.62], 'Turn back a page', () => book.turn(-1), 'page');

  /* ================= Projects: the wheel carries their pictures; the window tells of the one you pick ================= */
  const mill = stand('projects'), wheel = piece('wheel', solid());
  mill.add(wheel);
  const falls = [[0.36, 0.5], [0.42, 1.9]].map(([w, h]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), falling());
    mill.add(m);
    return m;
  });
  const DROPS = 44, drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.032, 1), flat(0.94, 0.98, 1), DROPS);
  drops.frustumCulled = false;
  mill.add(drops);
  const o = new THREE.Object3D();

  const works = [...document.querySelectorAll('#projects .work')];
  const frames = works.map((work, i) => {
    const hang = new THREE.Group(), image = art(work.querySelector('img').src, 640, 400, 10, work.querySelector('h3').textContent, 104, 74);
    loading.push(image.ready);
    const mat = picture(image.map), cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.5), mat);
    cloth.position.set(0, -0.455, 0.0);
    hang.add(piece('frame'), cloth);
    mill.add(hang);
    const f = { hang, mat, i, swing: 0, v: 0 };
    f.spot = spot('projects', hang, [0, -0.455, 0], [0.5, 0.3], work.querySelector('h3').textContent, () => choose(i), 'grab');
    return f;
  });
  const shutters = [1, -1].map((s) => {
    const m = piece('shutter', solid());
    m.scale.x = s * 1.035;   /* so that they meet */
    mill.add(m);
    /* daylight must not show between the planks */
    const box = m.geometry.boundingBox || (m.geometry.computeBoundingBox(), m.geometry.boundingBox), lining = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flat(0.07, 0.17, 0.20));
    lining.material.side = THREE.DoubleSide;
    lining.scale.set(box.max.x - box.min.x - 0.02, box.max.y - box.min.y - 0.02, 1);
    lining.position.set((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, box.min.z + 0.012);
    m.add(lining);
    return m;
  });
  let chosen = 0, shown = 0, open = 0, spin = 0.16, held = null;
  valley.showProject?.(0);
  const choose = (i) => {
    if (held?.moved > 0.12) return;
    if (i === chosen && open > 0.5) return;
    chosen = i;
    trickle(0.5);
    ring(300 + i * 40, 0.1, 0.6);
  };
  /* take hold of the wheel anywhere and spin it */
  const crank = spot('projects', mill, [-2, 1.85, 1.6], [1.6, 1.6], 'Spin the wheel', () => { if (!(held?.moved > 0.12)) spin += 2.6; }, 'round');
  const angle = (e) => {
    const r = crank.button.getBoundingClientRect();
    return Math.atan2(r.top + r.height / 2 - e.clientY, e.clientX - r.left - r.width / 2);
  };
  for (const b of [crank.button, ...frames.map((f) => f.spot.button)]) {
    b.addEventListener('pointerdown', (e) => {
      held = { last: angle(e), moved: 0, when: e.timeStamp, on: true };
      b.setPointerCapture(e.pointerId);
    });
    b.addEventListener('pointermove', (e) => {
      if (!held?.on) return;
      const a = angle(e), d = Math.atan2(Math.sin(a - held.last), Math.cos(a - held.last));
      held.last = a;
      held.moved += Math.abs(d);
      wheel.rotation.z += d;
      spin = spin * 0.6 + 0.4 * clamp((d * 1000) / Math.max(8, e.timeStamp - held.when), -7, 7);
      held.when = e.timeStamp;
      poke();
    });
    const release = () => { if (held) { held.on = false; if (held.moved > 0.3) trickle(0.9, 1.2); setTimeout(() => (held = held?.on ? held : null), 0); } };
    b.addEventListener('pointerup', release);
    b.addEventListener('pointercancel', release);
  }
  document.querySelector('#projects .card').addEventListener('focusin', () => (open = Math.max(open, 0.99)));

  /* ================= Games: a picture theatre that shows whatever games the page lists ================= */
  const cart = stand('games'), reel = [...document.querySelectorAll('#games .game')];
  const curtains = ['curtain_l', 'curtain_r'].map((name, i) => {
    const c = piece(name);
    c.position.set(i ? 1.76 : -1.76, 0, 0.14);
    cart.add(c);
    return c;
  });
  const films = reel.map((game) => {
    const map = new THREE.TextureLoader().load(game.querySelector('img').src, poke);
    map.anisotropy = 8;
    map.generateMipmaps = true;
    return map;
  });
  const film = screen(films[0]);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.9 * 9 / 16), film);
  cloth.position.set(0, 1.915, -0.06);
  cart.add(cloth);
  /* bulbs along the beam, and footlights on the lip of the stage */
  const lamps = [...Array.from({ length: 19 }, (_, i) => [-1.98 + i * 0.22, 3.0, 0.545, 0.034]), ...Array.from({ length: 11 }, (_, i) => [-1.5 + i * 0.3, 1.118, 0.5, 0.042])];
  const row = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), blink(), lamps.length);
  lamps.forEach(([x, y, z, r], i) => row.setMatrixAt(i, new THREE.Matrix4().makeScale(r, r, r).setPosition(x, y, z)));
  row.frustumCulled = false;
  cart.add(row);
  let parted = 0, arrived = 0, playing = 0, shownFilm = 0, since = 0, burst = 99;
  const cue = (n) => {
    playing = (n + reel.length) % reel.length;
    since = 0;
    ring(880, 0, 0.5);
    ring(1174, 0.09, 0.4);
  };
  /* with more than one game, a small card for each hangs under the stage, left and right of the name */
  const tray = reel.length < 2 ? [] : reel.map((game, i) => {
    const per = Math.ceil(reel.length / 2), side = i < per ? -1 : 1, slots = side < 0 ? per : reel.length - per, k = side < 0 ? per - 1 - i : i - per;
    const pitch = Math.min(0.58, 1.3 / slots), hang = new THREE.Group(), mat = picture(films[i]), edge = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.68, 0.05), flat(0.89, 0.66, 0.27));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1, 9 / 16), mat);
    face.position.z = 0.03;
    hang.add(edge, face);
    hang.position.set(side * (0.62 + pitch * (k + 0.5)), 0.73, 0.64);
    const size = pitch * 0.86;
    cart.add(hang);
    return { hang, mat, size, spot: spot('games', hang, [0, 0, 0], [0.5, 0.3], game.querySelector('h3').textContent, () => cue(i)) };
  });
  const CONFETTI = 90, confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.078, 0.05), paperbits(), CONFETTI), none = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < CONFETTI; i++) confetti.setMatrixAt(i, none);
  confetti.frustumCulled = false;
  cart.add(confetti);
  spot('games', cart, [0, 2.0, 0.1], [1.55, 0.86], 'Cheer for the show', () => {
    burst = 0;
    [0, 0.07, 0.15, 0.22].forEach((d, i) => ring(1200 + i * 210, d, 0.5));
  });

  function theatre(t, dt, quick, on) {
    since += on ? dt : 0;
    if (reel.length > 1 && since > 9 && !quick) { playing = (playing + 1) % reel.length; since = 0; }
    /* the curtains part as you come up, and close for a moment when the picture changes */
    const want = (quick || (on && arrived > 0.3)) && playing === shownFilm ? 1 : 0;
    parted = quick ? want : clamp(parted + clamp(want - parted, -dt * 1.5, dt * 0.85), 0, 1);
    if (playing !== shownFilm && parted < 0.02) { shownFilm = playing; film.uniforms.map.value = films[shownFilm]; }
    const open = ease(ease(parted));
    curtains.forEach((c, i) => {
      c.scale.x = 1 - 0.81 * open;
      c.rotation.z = quick ? 0 : Math.sin(t * 1.2 + i) * 0.004;
    });
    film.uniforms.uOpen.value = open;
    for (const p of tale.place('games').parts) if (p.game !== undefined) p.hide = p.game !== shownFilm;
    tray.forEach((c, i) => {
      const lit = Math.max(c.spot.warm, i === playing ? 0.75 : 0);
      c.hang.scale.setScalar(c.size * (1 + lit * 0.1));
      c.hang.rotation.z = quick ? 0 : Math.sin(t * 1.7 + i) * 0.02;
      c.mat.uniforms.uLit.value = lit * 1.6 - 0.9 * (i === playing ? 0 : 1 - c.spot.warm);
    });
    /* paper thrown into the air flutters down */
    if (burst > 4.5) return;
    burst += dt;
    for (let i = 0; i < CONFETTI; i++) {
      const side = i % 2 ? 1 : -1, a = i * 2.39, k = burst * (0.85 + (i % 7) * 0.05), fly = 1 - Math.exp(-k * 2.6);
      o.position.set(side * (1.7 - fly * (0.25 + (i % 11) * 0.17)) + Math.sin(k * 3 + a) * 0.07, 1.3 + fly * (1.5 + (i % 5) * 0.28) - Math.max(0, k - 0.35) ** 1.25 * 0.95, 0.72 + fly * 0.3 * Math.sin(a) + 0.15);
      o.rotation.set(k * 6 + a, k * 4.3 + a * 2, k * 2);
      o.scale.setScalar(o.position.y < 0.06 || burst > 4.4 ? 0.0001 : 1);
      o.updateMatrix();
      confetti.setMatrixAt(i, o.matrix);
    }
    confetti.instanceMatrix.needsUpdate = true;
  }

  /* ================= Blogs: the posts drift by on the stream; take one up and it is the page itself, still wet ================= */
  const jetty = stand('blogs');
  const posts = [...document.querySelectorAll('#blogs .posts li')];
  let reading = -1;
  const sheets = posts.map((post, i) => {
    const b = { i, lift: 0, along: i / posts.length + 0.27, at: new THREE.Vector3(), yaw: 0, slow: 1, wake: i, wet: 1 };
    b.spot = spot('blogs', jetty, [0, 0, 0], [0.56, 0.4], post.querySelector('h3').textContent, () => read(i));
    return b;
  });
  /* water let go by the page that was taken up */
  const LETGO = 26, letgo = new THREE.InstancedMesh(new THREE.SphereGeometry(0.011, 8, 6).scale(1, 1.5, 1), flat(0.84, 0.95, 0.98), LETGO), fall = Array.from({ length: LETGO }, () => ({ y: -9, v: 0, x: 0, z: 0, floor: 0 }));
  letgo.frustumCulled = false;
  jetty.add(letgo);
  const read = (i) => {
    if (reading === i) return;
    reading = i;
    if (i >= 0) {
      trickle(0.8, 1.3, 1.2);
      ring(740);
    } else trickle(0.35, 0.8);
    poke();
  };
  posts.forEach((post) => {
    const away = document.createElement('button');
    away.type = 'button';
    away.className = 'away';
    away.setAttribute('aria-label', 'Lay it back on the water');
    away.addEventListener('click', () => read(-1));
    post.append(away);
  });
  addEventListener('keydown', (e) => e.key === 'Escape' && reading >= 0 && read(-1));
  addEventListener('click', (e) => reading >= 0 && !e.target.closest?.('[data-surface="page"], .spot') && read(-1));

  /* ================= Skills: brush a bell and it rings ================= */
  const scale = [523.25, 587.33, 659.25, 783.99, 880];
  const skills = [...document.querySelectorAll('#skills .kit li')];
  const brush = (li, loud = 1, push = 0.22, side = 1) => {
    const i = skills.indexOf(li);
    tale.nudge(li, push, side);
    ring(scale[i % 5] * (i % 2 ? 1 : 1.5), 0, loud);
  };
  skills.forEach((li) => {
    li.addEventListener('pointerenter', (e) => brush(li, 1, 0.22, e.movementX < 0 ? -1 : 1));
    li.addEventListener('click', () => brush(li, 1.2, 0.34));
  });
  let chimed = 0;

  /* ================= Contact: the letter leaves as a sky lantern ================= */
  const post = stand('contact');
  const sky = new THREE.Group();
  sky.add(piece('skylantern'), piece('skylantern_glow', lit));
  sky.visible = false;
  post.add(sky);
  /* others already on their way, far up */
  const ROVERS = 7, rovers = new THREE.InstancedMesh(piece('skylantern_glow').geometry, lit, ROVERS);
  rovers.frustumCulled = false;
  post.add(rovers);
  let flight = 99;
  document.addEventListener('valley:sent', () => {
    flight = 0;
    [0, 0.25, 0.5].forEach((d, i) => ring(scale[i * 2], d));
    fox.hop();
    poke();
  });

  /* ---- where the loose things sit on wide and upright screens ---- */
  let pins = 1.22, shape = 'wide';
  function layout(next) {
    shape = next;
    tall = shape === 'tall';
    const s = tall ? 0.56 : 1;
    wheel.position.set(...(tall ? [1.3, 0.16, 1.85] : [-2, 1.85, 1.5]));
    wheel.scale.setScalar(s);
    pins = (tall ? 1.38 : 1.22) * s;
    frames.forEach((f) => f.hang.scale.setScalar(tall ? 0.56 : 0.86));
    falls[0].position.set(-2.46, 3.58, 1.5);
    falls[1].position.set(-3.5, 0.9, 1.5);
    falls.forEach((f) => (f.visible = !tall));
    crank.at.copy(wheel.position);
    crank.reach.setScalar(1.6 * s);
    shutters[0].position.set(0.1, 2.0, 1.17);
    shutters[1].position.set(2.5, 2.0, 1.17);
    book.layout(shape, tale.place('about').parts);
    fox.layout(shape);
    movers.traverse((m) => { if (!m.layers.isEnabled(3)) m.layers.set(2); });
  }

  /* ---- every frame ---- */
  const world = new THREE.Vector3(), from = new THREE.Vector3(), gaze = new THREE.Vector3();
  const flatly = new THREE.Quaternion(), turned = new THREE.Quaternion(), tilt = new THREE.Euler();
  let last = null;
  function update(progress, t, camera, vw, vh) {
    const dt = last === null ? 0 : clamp(t - last, 0, 0.1);
    last = t;
    const quick = calm.matches;
    const toward = (rate) => (quick ? 1 : 1 - Math.exp(-dt * rate));
    const here = stops[Math.round(progress)].id;
    const settled = Math.abs(progress - Math.round(progress)) < 0.22;
    const at = (id) => here === id && settled;
    arrived = settled ? arrived + dt : 0;

    /* the nearer the water, the better you hear it */
    const ear = camera.position, right = world.setFromMatrixColumn(camera.matrixWorld, 0), off = streamX(ear.z) - ear.x, bank = Math.sign(off) * Math.max(0, Math.abs(off) - streamHalf(ear.z));
    flowing('stream', 0.04 + 0.13 / (1 + (bank * bank + ear.y * ear.y) / 30), (bank * right.x) / 9);
    from.setFromMatrixPosition(wheel.matrixWorld).sub(ear);
    flowing('mill', 0.30 * clamp(0.55 + Math.abs(spin) * 1.6, 0.5, 1.5) / (1 + (from.lengthSq() / 42) ** 1.5), from.dot(right) / Math.max(4, from.length()), clamp(0.94 + Math.abs(spin) * 0.3, 0.9, 1.3));

    /* the pointer, and who notices it */
    feel(camera, dt);
    gaze.copy(hand.on ? hand.ray.direction : world.set(0, 0, 0)).multiplyScalar(Math.max(2.5, fox.at.distanceTo(camera.position) * 0.75)).add(camera.position);
    fox.update(here, t, dt, hand.on ? gaze : null);
    life.update(progress, t, dt, fox);

    /* the book */
    if (Math.abs(progress - index('about')) < 1) book.update(t, dt, ahead.hot);
    ahead.button.setAttribute('aria-label', book.last ? 'Close the book and start again' : 'Turn the page');
    behind.on = book.at > 0;

    /* the wheel turns with the stream; the pictures hang from it like the cars of a big wheel */
    const before = wheel.rotation.z;
    if (!held?.on) {
      spin += (0.16 - spin) * (1 - Math.exp(-dt * 0.9));
      if (!quick) wheel.rotation.z += spin * dt;
    }
    const pace = dt ? clamp((wheel.rotation.z - before) / dt, -6, 6) : 0;
    frames.forEach((f, i) => {
      const a = wheel.rotation.z + (i / frames.length) * TAU, warm = f.spot.warm;
      const size = (tall ? 0.56 : 0.86) * (1 + warm * 0.12 + (i === chosen ? 0.06 : 0));
      f.hang.position.set(wheel.position.x + Math.cos(a) * pins, wheel.position.y + Math.sin(a) * pins, wheel.position.z + (0.4 + warm * 0.16) * (tall ? 0.6 : 1));
      f.hang.scale.setScalar(size);
      const pull = clamp(-(spin + pace) * 0.09, -0.5, 0.5) + (quick ? 0 : Math.sin(t * 1.7 + i) * 0.035);
      f.v += ((pull - f.swing) * 46 - f.v * 3.2) * dt;
      f.swing = quick ? 0 : clamp(f.swing + f.v * dt, -0.9, 0.9);
      f.hang.rotation.z = f.swing;
      f.mat.uniforms.uLit.value = warm + (i === chosen ? 0.6 : 0);
      f.spot.at.set(0, -0.455, 0);
    });
    /* shutters close on the old page and open on the new */
    const wantOpen = at('projects') && shown === chosen ? 1 : 0;
    if (shown !== chosen && open < 0.03) { shown = chosen; valley.showProject?.(shown); }
    open = quick ? (shown === chosen ? 1 : 0) : clamp(open + clamp(wantOpen - open, -dt * 2.4, dt * 1.5), 0, 1);
    if (!at('projects') && Math.abs(progress - index('projects')) < 1 && shown === chosen) open = Math.max(open, 0);
    const swingOut = ease(open) * 1.93 + (quick ? 0 : Math.sin(t * 1.1) * 0.02 * open);
    shutters[0].rotation.y = -swingOut;
    shutters[1].rotation.y = swingOut;
    const sheet = tale.place('projects').parts[0];
    if (sheet) { sheet.live = open > 0.7; sheet.sealed = open < 0.02; }
    const s = wheel.scale.x, wet = clamp(0.5 + Math.abs(spin) * 0.35, 0.5, 2);
    for (let i = 0; i < DROPS; i++) {
      const top = i % 3 === 0 && !tall, k = (t * 1.5 + i / DROPS * 3) % 1, a = i * 2.4, side = 0.15 + (i % 5) * 0.07;
      if (top) o.position.set(-2.4 + Math.cos(a) * side * k * 2.2, 3.42 + Math.sin(k * Math.PI) * 0.16 - k * k * 0.5, 1.5 + Math.sin(a) * side * k);
      else o.position.set(wheel.position.x + Math.cos(a) * (0.25 + side * k * 2) * s, -0.1 + Math.sin(k * Math.PI) * (0.2 + (i % 3) * 0.12) * wet, wheel.position.z + 0.2 + Math.sin(a) * side * k * 1.6);
      o.rotation.set(0, 0, 0);
      o.scale.setScalar((1 - k) * (0.6 + wet * 0.45) * (tall ? 0.8 : 1));
      o.updateMatrix();
      drops.setMatrixAt(i, o.matrix);
    }
    drops.instanceMatrix.needsUpdate = true;

    if (Math.abs(progress - index('games')) < 1) theatre(t, dt, quick, at('games'));

    /* the pages ride the current, slowing for a hand held out; the one being read has left the water */
    const shelf = tale.place('blogs');
    pet.on = reading < 0;   /* the open page lies over it */
    if (Math.abs(progress - index('blogs')) < 1) {
      jetty.updateMatrixWorld(true);
      const place = STATIONS.find((k) => k.id === 'blogs');
      sheets.forEach((b) => {
        const up = b.i === reading, warm = b.spot.warm;
        b.slow += ((up || quick ? 0 : 1 - 0.85 * warm) - b.slow) * toward(3);
        b.along = (b.along + dt * b.slow * (tall ? 0.011 : 0.0165)) % 1;
        if (tall) {   /* an upright window is narrow: each turns in an eddy of its own, one beyond another */
          const [x, z] = [[-0.3, -2.45], [0.12, -4.2], [-0.35, -6.1]][b.i % 3], a = b.along * TAU * 2 + b.i * 2;
          b.at.set(x + Math.sin(a) * 0.22, 0, z + Math.cos(a) * 0.16);
          b.yaw = Math.sin(a + b.i) * 0.24;
        } else {   /* down the near side of the stream, out round the end of the jetty and in again */
          const z = place.z + (b.along - 0.5) * 9.6, out = 1.75 + 1.15 * Math.exp(-((z - place.z) ** 2) / 2.6) + Math.sin(b.along * TAU * 2 + b.i * 2.4) * 0.16;
          jetty.worldToLocal(b.at.set(streamX(z) + streamHalf(z) - out, 0, z));
          b.yaw = Math.sin(b.along * TAU * 3 + b.i * 2.1) * 0.3;
        }
        const bob = quick ? 0 : 1;
        b.at.y = -0.146 + (Math.sin(t * 1.5 + b.i * 2) * 0.01 + warm * 0.03) * bob;
        b.spot.at.copy(b.at).y += 0.05;
        b.spot.on = reading < 0;
        b.wake += dt * b.slow;
        if (here === 'blogs' && b.lift < 0.05 && b.wake > 2.6) {
          b.wake = 0;
          jetty.localToWorld(world.set(b.at.x - 0.5, 0, b.at.z + Math.sin(t) * 0.4));
          splash(world.x, world.z, 0.22);
        }
        const page = shelf.parts[b.i];
        if (!page?.wet) return;
        page.open = quick ? (up ? 1 : 0) : clamp(page.open + dt * (up ? 0.85 : -0.95), 0, 1);
        /* it dries a little as you read, and is soaked again below */
        b.wet = page.open < 0.3 ? 1 : Math.max(0.62, b.wet - dt * 0.016);
        page.wet.uWet.value = b.wet;
        /* where it lies, in the measure of the board it is read on: flat, its head upstream of the jetty */
        flatly.setFromEuler(tilt.set(-Math.PI / 2, 0, b.yaw + (quick ? 0 : Math.sin(t * 0.9 + b.i) * 0.02)));
        jetty.getWorldQuaternion(turned).multiply(flatly);
        shelf.board.getWorldQuaternion(page.lie).invert().multiply(turned);
        page.from.copy(shelf.board.worldToLocal(jetty.localToWorld(from.copy(b.at)))).add(world.set(0, page.h / 2, 0).applyQuaternion(page.lie));
        if (up && b.lift < 0.3 && page.open > 0.3) { jetty.localToWorld(world.copy(b.at)); splash(world.x, world.z, 1); }
        b.lift = page.open;
      });
      /* drops gather along its lower edge and let go */
      const page = shelf.parts[reading];
      fall.forEach((d, i) => {
        d.v += 9.8 * dt;
        d.y -= d.v * dt;
        if (d.y < d.floor) {
          if (d.floor < 0 && d.v > 0 && d.y > -5) { jetty.localToWorld(world.set(d.x, 0, d.z)); splash(world.x, world.z, 0.12); }
          d.y = -9; d.v = 0; d.floor = -8;
          if (page?.wet && page.open > 0.25 && !quick && Math.random() < dt * (page.open < 0.97 ? 9 : 0.55)) {
            page.body.updateWorldMatrix(true, false);
            jetty.worldToLocal(page.body.localToWorld(world.set((Math.random() - 0.5) * page.w * 0.94, -page.h / 2, 0)));
            d.x = world.x; d.z = world.z; d.y = world.y;
            d.floor = Math.abs(d.x) < 0.85 && d.z > -1.2 ? 0.33 : -0.16;
          }
        }
        o.position.set(d.x, d.y, d.z);
        o.rotation.set(0, 0, 0);
        o.scale.setScalar(d.y > -5 ? 0.7 + (i % 3) * 0.3 : 0.0001);
        o.updateMatrix();
        letgo.setMatrixAt(i, o.matrix);
      });
      letgo.instanceMatrix.needsUpdate = true;
    }
    if (reading >= 0 && Math.abs(progress - index('blogs')) > 0.6) reading = -1;

    /* the wind plays a bell or two by itself */
    if (at('skills') && !quick && tale.gust(0, t) > 0.6 && t - chimed > 1.1) {
      chimed = t;
      brush(skills[Math.floor(Math.random() * skills.length)], 0.3, 0.1);
    }
    if (chimed > t) chimed = t;

    /* the sky lantern carries the letter off, then a fresh sheet appears */
    flight += dt;
    const letter = tale.place('contact').parts.find((p) => p.letter);
    if (letter) {
      const away = !quick && flight > 0.1 && flight < 8;
      letter.open += ((away ? 0 : 1) - letter.open) * toward(away ? 4 : 2.2);
      letter.from.set(letter.home.x, letter.home.y - letter.h * 0.5, 0);
    }
    sky.visible = !quick && flight > 0.5 && flight < 14;
    const rise = Math.max(0, flight - 1.2);
    sky.position.set(0.86 + Math.sin(rise * 0.9) * 0.12 - rise * 0.42, 2 + rise * rise * 0.09 + rise * 0.28, 0.95 - Math.max(0, rise - 3) * 0.5);
    sky.scale.setScalar(1.35 * ease(clamp((flight - 0.5) / 0.7, 0, 1)));
    for (let i = 0; i < ROVERS; i++) {
      const k = ((quick ? 0 : t * 0.012) + i / ROVERS) % 1;
      o.position.set(-8 + i * 2.1 + Math.sin(t * 0.3 + i) * 0.5, 2.5 + k * 13, -9 - (i % 3) * 4);
      o.rotation.set(0, t * 0.1 + i, Math.sin(t * 0.6 + i) * 0.08);
      o.scale.setScalar(0.95 * Math.min(1, k * 8, (1 - k) * 6));
      o.updateMatrix();
      rovers.setMatrixAt(i, o.matrix);
    }
    rovers.instanceMatrix.needsUpdate = true;

    /* the unseen buttons follow the things they belong to */
    const pxAt = vh / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    for (const sp of spots) {
      sp.warm += ((sp.hot && sp.on ? 1 : 0) - sp.warm) * toward(9);
      const visible = sp.on && settled && (sp.id === here || sp.id === '*') && !root.classList.contains('plain');
      if (sp.button.hidden === visible) sp.button.hidden = !visible;
      if (!visible) { sp.hot = false; continue; }
      sp.home.updateWorldMatrix(true, false);
      sp.home.localToWorld(world.copy(sp.at));
      const unit = (pxAt / world.distanceTo(camera.position)) * sp.home.scale.x;
      world.project(camera);
      const x = (world.x + 1) / 2 * vw, y = (1 - world.y) / 2 * vh;
      const w = Math.max(sp.reach.x * 2 * unit, 40), h = Math.max(sp.reach.y * 2 * unit, 36);
      sp.button.style.width = `${w.toFixed(1)}px`;
      sp.button.style.height = `${h.toFixed(1)}px`;
      sp.button.style.transform = `translate(${(x - w / 2).toFixed(1)}px, ${(y - h / 2).toFixed(1)}px)`;
    }
  }
  /* what stands or turns here is solid too: the wheel through a whole turn, the curtains, the shutters */
  function lay(solid) {
    const own = new Set([fox.group, fox.coat, fox.shade, life.group, sky]), was = wheel.rotation.z;
    const loose = (o) => { if (o.isInstancedMesh || o.isPoints) return true; for (let p = o; p; p = p.parent) if (own.has(p)) return true; return false; };
    solid.lay(movers, loose);
    for (let i = 1; i < 16; i++) { wheel.rotation.z = was + (i / 16) * TAU; solid.lay(wheel); }
    wheel.rotation.z = was;
    life.settle();
  }
  return { group: movers, lay, life, fox, layout, update, ready: Promise.all(loading) };
}
