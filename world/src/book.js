/* The pop-up storybook on the stump: four spreads, each with a paper scene that the opening pages themselves
   unfold. The story is the page's own text, printed on leaves that bend as they turn. */
import * as THREE from 'three';
import { solid } from './props.js';
import { popups } from './paper.js';
import { rustle, voice } from './sound.js';

/* a page: its size in text pixels, and how large one of those is in the valley. longer: how much deeper on upright screens */
const SIZE = 0.86;
export const PAGE = { w: 280, h: 308, unit: (1.4 / 280) * SIZE, longer: 1.42 };
const SPREADS = 4, TILT = 0.72;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (k) => k * k * (3 - 2 * k);

/* the story, cut into pages once; index.html marks where each page ends with an empty <i class="cut"> */
let pages = null;
export function leaves() {
  if (pages) return pages;
  const card = document.querySelector('#about .card');
  const text = [...document.querySelectorAll('#about .sheet p:not(.where)')].map((p) => p.innerHTML).join(' ');
  pages = text.split(/\s*<i class="cut"><\/i>\s*/).map((html) => {
    const leaf = document.createElement('div');
    leaf.className = 'leaf';
    leaf.innerHTML = `<p>${html}</p>`;
    card.append(leaf);
    return leaf;
  });
  return pages;
}

/* one side of a leaf: from the spine outwards, as far as the bend needs to be smooth */
const W = 1.415, HALF = 0.77;
function side(back) {
  const g = new THREE.PlaneGeometry(1, 1, 30, 12), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i);
    p.setXYZ(i, (back ? 1 - u : u) * W, 0, -p.getY(i) * 2 * HALF);
  }
  return g;
}

/* how the pop-ups are glued in: their feet run back from the gutter at SPREAD from its line, and their crease keeps the
   angle whose cosine is CREASE to both feet. That is all a pop-up is: as the two pages part, it has to stand up. */
const SPREAD = 1.33, CREASE = 0.14, DEPTH = [-0.5, -0.36, -0.22];

export function makeBook(gltf, { calm }) {
  const group = new THREE.Group(), paint = solid([1.06, 1.05, 1.03], { CLEAN: 1 });
  const piece = (name) => {
    const g = gltf.scene.getObjectByName(name).geometry;
    g.setAttribute('aCol', g.attributes.color);
    return new THREE.Mesh(g, paint);
  };
  group.position.set(0.35, 0.98, 0.0);
  group.rotation.x = TILT;
  group.add(piece('book'));

  /* pages in reading order: the first and the last lie still on the covers, each pair between is the two sides of a leaf */
  const LEAVES = SPREADS - 1, front = side(false), back = side(true);
  const bend = (k) => ({ uBend: { value: new THREE.Vector4(k, k, 0, 0.002) } });
  const first = bend(Math.PI), final = bend(0), turning = Array.from({ length: LEAVES }, () => ({ ...bend(0), u: 0, from: 0, to: 0 }));
  const sides = Array.from({ length: SPREADS * 2 }, (_, n) => {
    const turned = n % 2 === 0, own = n === 0 ? first : n === SPREADS * 2 - 1 ? final : turning[(n - 1) >> 1];
    return { turned, bend: { uBend: own.uBend, uLeaf: { value: new THREE.Vector3(W, HALF, turned ? -0.0012 : 0.0012) } }, meshes: [] };
  });
  const scenes = popups(0.88);
  scenes.flat().forEach((p) => group.add(p.group));

  let words = [], at = 0, wait = 0, lifted = 0, eager = 0;
  const turn = (by) => {
    const next = clamp(at + by, 0, SPREADS - 1);
    if (next === at) { if (by > 0) { at = 0; } else return; } else at = next;
    rustle();
    voice(700 + at * 110, 900 + at * 110, 0.18, 0.03, 'sine', 0.35);
    wait = 0;
    words.slice(at * 2, at * 2 + 2).forEach((w) => (w.stale = true));   /* freshly written as they come into view */
  };

  const l = new THREE.Vector3(), r = new THREE.Vector3(), m = new THREE.Vector3(), up = new THREE.Vector3();
  /* keen: the pointer rests on the page that could be turned */
  function update(t, dt, keen) {
    const quick = calm.matches;
    wait += dt;
    eager += ((keen && at < SPREADS - 1 ? 1 : 0) - eager) * (1 - Math.exp(-dt * 6));
    /* the corner of the next page lifts now and then, as if the wind wanted to read on */
    lifted = quick || at === SPREADS - 1 ? 0 : Math.max(0, Math.sin(wait * 1.1 - 1.2)) ** 6 * 0.22 + eager * (0.42 + Math.sin(t * 2.2) * 0.04);
    turning.forEach((q, i) => {
      const want = i < at ? 1 : 0, before = turning[i - 1], after = turning[i + 1];
      /* several at once follow one another like cards */
      const free = want ? !before || before.u === 1 || before.u > q.u + 0.24 : !after || after.u === 0 || after.u < q.u - 0.24;
      q.u = quick ? want : free ? clamp(q.u + clamp(want - q.u, -dt * 0.74, dt * 0.74), 0, 1) : q.u;
      const flying = Math.sin(q.u * Math.PI);
      /* the free edge is drawn over first and the rest of the sheet follows; going back, the other way round */
      const lead = ease(clamp(q.u / 0.8, 0, 1)) * Math.PI, trail = ease(clamp((q.u - 0.2) / 0.8, 0, 1)) * Math.PI;
      q.from = trail;
      q.to = lead;
      const rest = q.u === 0 && i === at ? lifted : 0;
      q.uBend.value.set(trail, lead, rest + flying * 0.3, 0.005 + THREE.MathUtils.lerp(LEAVES - 1 - i, i, ease(q.u)) * 0.005 + flying * 0.004);
    });
    /* what lies under another page need not be drawn */
    sides.forEach((s, n) => {
      const i = (n - 1) >> 1, seen = s.turned ? (n === 0 || turning[i].u > 0) && (i + 1 >= LEAVES || turning[i + 1].u < 1) : (i < 0 || n === SPREADS * 2 - 1 || turning[i].u < 1) && (i < 1 || turning[i - 1].u > 0);
      s.meshes.forEach((k) => (k.visible = seen));
    });
    /* each scene between its two pages. A curling page bulges away from the scene it closes on, so the chord is safe */
    scenes.forEach((layers, j) => {
      const right = turning[j], left = turning[j - 1];
      const a = right ? (right.from + right.to) / 2 : 0, b = left ? left.from : Math.PI, open = b - a;
      layers.forEach((p, i) => {
        p.group.visible = open > 0.05;
        if (!p.group.visible) return;
        const { uL, uR, uC, uAt } = p.own, s = Math.sin(SPREAD), c = Math.cos(SPREAD), breath = quick ? 0 : Math.sin(t * 1.3 + i * 1.2 + j) * 0.007;
        r.set(s * Math.cos(a), s * Math.sin(a), -c);
        l.set(s * Math.cos(b), s * Math.sin(b), -c);
        m.addVectors(l, r).multiplyScalar(0.5);
        const k = (CREASE + breath) / m.lengthSq();
        up.crossVectors(r, l).normalize();
        uC.value.copy(m).multiplyScalar(k).addScaledVector(up, Math.sqrt(Math.max(0, 1 - k * k * m.lengthSq())));
        uL.value.copy(l);
        uR.value.copy(r);
        uAt.value.set(0, 0.022, DEPTH[i]);
      });
    });
  }

  /* lay the words on the leaves */
  function layout(shape, parts) {
    const long = shape === 'tall' ? PAGE.longer : 1;
    group.scale.set(SIZE, SIZE, SIZE * long);
    group.position.y = shape === 'tall' ? 1.1 : 0.98;
    words = parts.map((p) => p.words);
    parts.forEach((p, n) => {
      const s = sides[n], g = s.turned ? back : front;
      s.meshes.forEach((k) => { group.remove(k); k.material.dispose(); });
      s.meshes = [new THREE.Mesh(g, p.sheet(s.bend)), new THREE.Mesh(g, p.ink(p.words.map, s.bend))];
      s.meshes.forEach((k) => { k.frustumCulled = false; group.add(k); });
      s.meshes[1].layers.set(3);
    });
  }
  return { group, update, layout, turn, get at() { return at; }, get last() { return at === SPREADS - 1; } };
}
