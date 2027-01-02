/* Life that goes on whether or not anyone is looking: ducks with their young, carp that jump, small birds that hop about
   and fly off when you come near, a flock over the mountains, chimney smoke, pinwheels in the wind. */
import * as THREE from 'three';
import { material, rng, height, splash, streamX, streamHalf, shore, footing, STATIONS, HOUSE, fbm, breath } from './shared.js';
import { solid, puffs } from './props.js';
import { patch } from './fox.js';
import { hand, passes } from './touch.js';
import { birds } from './birds.js';
import { carp } from './fish.js';
import { quack, plop } from './sound.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (k) => k * k * (3 - 2 * k);

/* a place's own measure to the valley's */
export function inPlace(id, x, y, z) {
  const s = STATIONS.find((k) => k.id === id);
  if (!s) return new THREE.Vector3(x, y, z);
  const a = THREE.MathUtils.degToRad(s.turn);
  return new THREE.Vector3(s.x + x * Math.cos(a) + z * Math.sin(a), footing(s) + y, s.z - x * Math.sin(a) + z * Math.cos(a));
}

/* scales and down have no facets: one normal for all the corners that meet at a point */
function rounded(g) {
  if (g.userData.round) return g;
  const p = g.attributes.position, sum = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), at = (i) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 2000)).join();
  const n = g.index ? g.index.count : p.count, of = (i) => (g.index ? g.index.getX(i) : i);
  for (let i = 0; i < n; i += 3) {
    const t = [of(i), of(i + 1), of(i + 2)];
    a.fromBufferAttribute(p, t[0]); b.fromBufferAttribute(p, t[1]).sub(a); c.fromBufferAttribute(p, t[2]).sub(a); b.cross(c);
    for (const k of t) { const key = at(k), v = sum.get(key); v ? v.add(b) : sum.set(key, b.clone()); }
  }
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) a.copy(sum.get(at(i)) || a.set(0, 1, 0)).normalize().toArray(out, i * 3);
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  g.userData.round = true;
  return g;
}

export function wild(gltf, stops, { calm, small, grid }) {
  const group = new THREE.Group(), R = rng(77), o = new THREE.Object3D(), v = new THREE.Vector3(), w = new THREE.Vector3();
  const paint = solid([1, 1, 1], { CLEAN: 1 });
  const geometry = (name) => {
    const g = gltf.scene.getObjectByName(name).geometry;
    g.setAttribute('aCol', g.attributes.color);
    return rounded(g);
  };
  const many = (geo, mat, n) => {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.frustumCulled = false;
    group.add(m);
    return m;
  };

  const flying = birds(gltf, { calm, inPlace, grid });
  group.add(flying.group);

  /* ---- ducks: each family follows its mother round a slow loop ---- */
  const families = [
    { stop: 'hero', z: 8.4, across: 0.2, rx: 2.5, rz: 2.3, young: 5, t: 1 },
    { stop: 'projects', z: -14.0, across: 1.2, rx: 1.7, rz: 2.4, young: 3, t: 4 },
    { stop: 'blogs', z: -39.4, across: -0.6, rx: 2.0, rz: 2.2, young: 4, t: 2 },
  ];
  const mothers = many(geometry('duck'), paint, families.length), young = many(geometry('duckling'), paint, families.reduce((s, f) => s + f.young, 0));
  const swim = (f, t, out) => out.set(streamX(f.z) + f.across + Math.sin(t) * f.rx + Math.sin(t * 2 + 1) * 0.3, 0, f.z + Math.cos(t) * f.rz + Math.sin(t * 3) * 0.16);
  /* their rounds lead round every stone, post and bank: each loop is pushed off whatever it touches, then drawn smooth again */
  const ROUND = 160, wet = (x, z, r) => shore(x, z) < -0.25 && ![0.05, 0.3, 0.55].some((y) => grid.hit(x, y, z, r));
  /* the pages of the blogs drift here (play.js); the ducks leave them their lane */
  const posts = STATIONS.find((k) => k.id === 'blogs'), eddies = [[-0.3, -2.45], [0.12, -4.2], [-0.35, -6.1]].map(([x, z]) => inPlace('blogs', x, 0, z));
  const lane = (x, z) => Math.abs(z - posts.z) < 5.6 && Math.abs(x - (streamX(z) + streamHalf(z) - 1.75 - 1.15 * Math.exp(-((z - posts.z) ** 2) / 2.6))) < 1.0;
  const open = (x, z, r) => wet(x, z, r) && !lane(x, z) && !(small && eddies.some((e) => Math.hypot(e.x - x, e.z - z) < 1.1));
  async function settle() {
    for (const f of families) {
      const ring = Array.from({ length: ROUND }, (_, i) => swim(f, (i / ROUND) * Math.PI * 2, new THREE.Vector3()).clone());
      for (let pass = 0; pass < 240; pass++) {
        await breath();
        let bad = 0;
        for (const p of ring) {
          if (open(p.x, p.z, 0.36)) continue;
          bad++;
          let dx = 0, dz = 0;
          for (let a = 0; a < 12; a++) for (const r of [0.3, 0.6, 1]) { const s = Math.sin(a * 0.5236), c = Math.cos(a * 0.5236); if (open(p.x + s * r, p.z + c * r, 0.2)) { dx += s / r; dz += c / r; } }
          const d = Math.hypot(dx, dz) || 1;
          p.x += (dx / d) * 0.07; p.z += (dz / d) * 0.07;
        }
        if (!bad) break;
        for (let n = 0; n < 2; n++) for (let i = 0; i < ROUND; i++) { const a = ring[(i + ROUND - 1) % ROUND], b = ring[(i + 1) % ROUND], p = ring[i]; p.x += ((a.x + b.x) / 2 - p.x) * 0.4; p.z += ((a.z + b.z) / 2 - p.z) * 0.4; }
      }
      /* even steps all the way round, and room between one duckling and the next */
      const far = [0];
      for (let i = 0; i < ROUND; i++) far.push(far[i] + ring[i].distanceTo(ring[(i + 1) % ROUND]));
      f.ring = ring.map((_, n) => {
        const d = (n / ROUND) * far[ROUND], i = Math.min(ROUND - 1, far.findIndex((v) => v > d) - 1);
        return new THREE.Vector3().lerpVectors(ring[i], ring[(i + 1) % ROUND], (d - far[i]) / (far[i + 1] - far[i]));
      });
      f.gap = (0.3 / far[ROUND]) * Math.PI * 2;
      f.pace = 15 / far[ROUND];
    }
    for (const b of flying.list) for (const at of [b, b.other]) if (at) { await breath(); flying.ways(at); }
  }
  const round = (f, t, out) => {
    if (!f.ring) return swim(f, t, out);
    const k = (((t / (Math.PI * 2)) % 1) + 1) % 1 * ROUND, i = Math.floor(k);
    return out.lerpVectors(f.ring[i], f.ring[(i + 1) % ROUND], k - i);
  };
  const afloat = (mesh, i, f, t, clock, size, dip) => {
    round(f, t, v);
    round(f, t + 0.05, w);
    o.position.set(v.x, -0.035 + Math.sin(clock * 3 + i * 1.7) * 0.012, v.z);
    o.rotation.set(dip * 1.25, Math.atan2(w.x - v.x, w.z - v.z) + Math.sin(clock * 5 + i) * 0.06, Math.sin(clock * 3.4 + i) * 0.05);
    o.scale.setScalar(size);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    ducks[i + (mesh === young ? families.length : 0)].copy(v);
  };

  /* ---- carp ---- */
  const koi = carp();
  group.add(koi.group);
  let nextLeap = 3, shownAt = 0, friend = null;
  const ducks = Array.from({ length: families.reduce((s, f) => s + f.young + 1, 0) }, () => new THREE.Vector3(0, -99, 0));
  const clearOf = (x, z) => open(x, z, 0.26) && ducks.every((d) => Math.hypot(d.x - x, d.z - z) > 0.7) && !(friend && Math.hypot(friend.x - x, friend.z - z) < 0.6);
  /* up out of open water and down into open water, or not at all */
  function leap(x, z, high = 1, loud = 0.5, side = Math.random() - 0.5) {
    /* across your view if it can, so you see the whole of it; any other way if not */
    const { eye, aim } = stops[shownAt], off = Math.sin(Math.atan2(x - eye.x, z - eye.z) - Math.atan2(aim.x - eye.x, aim.z - eye.z));   /* from the sides, in toward the middle */
    const across = Math.atan2(x - eye.x, z - eye.z) + ((Math.abs(off) > 0.12 ? off < 0 : Math.random() < 0.5) ? 1 : -1) * Math.PI / 2 + (Math.random() - 0.5) * 0.7;
    for (const far of [1.8, 1.45, 1.1]) for (let i = 0; i < 12; i++) {
      const turn = across + [0, 1, 11, 2, 10, 6, 5, 7, 4, 8, 3, 9][i] * 0.5236, sx = Math.sin(turn), sz = Math.cos(turn);
      if (![-0.5, -0.2, 0.1, 0.4, 0.7, 1, 1.3, 1.6, 1.9, 2.2].every((d) => d > far + 0.45 || clearOf(x + sx * d, z + sz * d))) continue;
      if (![0.25, 0.5, 0.75].every((k) => !grid.hit(x + sx * far * k, 0.25 + 2.4 * k * (1 - k) * high, z + sz * far * k, 0.3))) continue;   /* nor through anything hanging over the stream */
      if (koi.leaps.some((l) => !l.out && [0.3, 0.55, 0.8, 1].some((k) => [0.3, 0.55, 0.8, 1].some((q) => Math.hypot(x + sx * far * k - l.from.x - Math.sin(l.turn) * l.far * q, z + sz * far * k - l.from.z - Math.cos(l.turn) * l.far * q) < 0.45)))) continue;   /* nor through another */
      koi.jump(x, z, turn, far, high, loud, side);
      return true;
    }
    return false;
  }

  /* where you touch the water, or as near to it as there is room */
  function rise(x, z, side) {
    for (const away of [0, 0.5, 0.95]) for (let i = 0; i < (away ? 8 : 1); i++) if (leap(x + Math.cos(i * 0.785) * away, z + Math.sin(i * 0.785) * away, 1.15, 1, side)) return true;
    return false;
  }

  /* ---- smoke, round and white ---- */
  const PUFFS = 9;
  const smoke = puffs(PUFFS * 2, 0.82);
  group.add(smoke);
  const a = -0.5, cottage = new THREE.Vector3(HOUSE.x + 1.9 * Math.cos(a) - 0.6 * Math.sin(a), HOUSE.y + 6.9, HOUSE.z - 1.9 * Math.sin(a) - 0.6 * Math.cos(a));
  const house = gltf.scene.getObjectByName('cottage').geometry;
  house.computeBoundingBox();
  cottage.y = HOUSE.y + house.boundingBox.max.y - 0.1;
  const pots = [inPlace('projects', 2.25, 5.08, -0.35), cottage];

  /* ---- pinwheels on canes beside the path ---- */
  const wheels = [['about', 2.35, 1.0], ['games', -3.3, 1.45], ['skills', 4.4, 0.9], ['contact', 3.45, 1.0]].map(([id, x, z], i) => {
    const at = inPlace(id, x, 0, z), s = STATIONS.find((k) => k.id === id), pole = new THREE.Group();
    at.y = height(at.x, at.z);
    pole.position.copy(at);
    pole.rotation.y = THREE.MathUtils.degToRad(s.turn);
    const caneGeo = new THREE.CylinderGeometry(0.016, 0.02, 1.15, 6);
    caneGeo.setAttribute('aCol', new THREE.Float32BufferAttribute(new Float32Array(caneGeo.attributes.position.count * 3).map((_, k) => [0.72, 0.56, 0.34][k % 3]), 3));
    const cane = new THREE.Mesh(caneGeo, paint), sail = new THREE.Mesh(geometry('pinwheel'), paint);
    cane.position.y = 0.55;
    sail.position.set(0, 1.1, 0.05);
    pole.add(cane, sail);
    group.add(pole);
    return { sail, at, i };
  });

  const stopOf = (p) => stops[Math.round(p)].id;
  function update(progress, t, dt, fox) {
    shownAt = Math.round(progress);
    friend = fox?.at;
    const here = stopOf(progress), still = calm.matches;
    flying.update(t, dt, here, fox);

    /* ducks */
    let c = 0;
    families.forEach((f, i) => {
      const near = f.stop === here;
      round(f, f.t, v);
      if (near && !still && passes(v) < 0.55 && !(f.rush > 0.4)) {
        f.rush = 1;
        quack(3, hand.side);
      }
      f.rush = Math.max(0, (f.rush || 0) - dt * 0.55);
      f.t += still ? 0 : dt * (0.13 + f.rush * 0.55) * (f.pace || 1);
      const cycle = (t * 0.11 + i * 0.37) % 1, dip = f.rush > 0.1 || cycle > 0.16 ? 0 : Math.sin((cycle / 0.16) * Math.PI);
      afloat(mothers, i, f, f.t, t, 0.92, dip);
      for (let k = 1; k <= f.young; k++) afloat(young, c++, f, f.t - (f.gap || 0.125) * (0.5 + k + Math.sin(t * 0.8 + k) * 0.08), t + k, 0.95, 0);
      f.wake = (f.wake || 0) + dt * (1 + f.rush * 2);
      if (near && f.wake > 0.95) { f.wake = 0; splash(v.x, v.z, 0.22 + f.rush * 0.3); }
    });
    mothers.instanceMatrix.needsUpdate = young.instanceMatrix.needsUpdate = true;

    /* carp jump where you can see them, or where you touch the water */
    if (hand.pressed && hand.water && !still) { splash(hand.at.x, hand.at.z, 1.4); plop(rise(hand.at.x, hand.at.z, hand.side) ? 0.35 : 0.8, hand.side); }
    if (!still && koi.leaps.every((l) => l.out) && (t > nextLeap || nextLeap > t + 20)) {
      nextLeap = t + 4 + Math.random() * 5;
      const spots = { hero: [[0, 5.5, 1]], projects: [[-2.7, -16.6, 0.3]], blogs: [[0.6, -35.5, 0.4], [0, -42, 0.6], [2.8, -43.2, 0.4]] }[here], spot = spots && spots[Math.floor(Math.random() * spots.length)];   /* places in plain view from where you stand */
      for (let i = 0; spot && i < 6; i++) if (leap(streamX(spot[1]) + spot[0] + (Math.random() - 0.5) * 2 * spot[2], spot[1] + (Math.random() - 0.5) * 2.4 * spot[2])) break;
    }
    koi.update(t, dt);

    /* smoke drifts with the same wind as the grass */
    pots.forEach((p, s) => {
      for (let i = 0; i < PUFFS; i++) {
        const k = (t * 0.085 + i / PUFFS + s * 0.3) % 1, size = s ? 1.5 : 1;
        o.position.set(p.x + (k * k * 2.6 + Math.sin(k * 6 + i) * 0.14) * size, p.y + k * 2.5 * size, p.z + (k * k * 1.1 + Math.cos(k * 5 + i * 2) * 0.12) * size);
        o.rotation.set(i, k * 2, 0);
        o.scale.setScalar(size * (0.1 + 0.24 * k) * Math.min(1, (1 - k) * 2.6, k * 9));
        o.updateMatrix();
        smoke.setMatrixAt(s * PUFFS + i, o.matrix);
      }
    });
    smoke.instanceMatrix.needsUpdate = true;

    for (const p of wheels) {
      const gust = fbm(p.at.x * 0.13 - t * 0.45, p.at.z * 0.13 - t * 0.2), near = passes(w.copy(p.at).setY(p.at.y + 1.1)) < 0.4 ? 9 : 0;
      p.speed = (p.speed || 0) + ((0.6 + Math.max(0, gust - 0.3) * 16 + near) - (p.speed || 0)) * (1 - Math.exp(-dt * 1.5));
      if (!still) p.sail.rotation.z -= p.speed * dt;
    }
  }
  return { group, update, settle, families, round, wet, open, wheels, flying, leap, rise, koi };
}
