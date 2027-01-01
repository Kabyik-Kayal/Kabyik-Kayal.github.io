/* Writes the list of what can be seen from where (see world/src/sight.js). To be made anew whenever something in the valley
   is moved, added or changed in shape, or a place is looked at from elsewhere; until then the valley notices that the list
   does not fit and draws everything, but it cannot notice a wall that has become a window.
   Run: world/preview.cmd, open http://127.0.0.1:8767/?still&all in Chrome, and in its console
     await (await import('/world/blender/sight.js')).walk()
   It takes some minutes and saves sight.json, which goes to world/assets. For phones the same once more with the browser
   set to imitate one (the page must be opened anew as a phone), which saves sight-small.json. */
import * as THREE from 'three';
import { parts, LEG, STAND, ARRIVE, FLY, BYTES } from '../src/sight.js';

const FINE = 3;   /* looks within each stretch */
export async function walk({ shapes, rest = 25, save = true, from } = {}) {
  const small = window.phone, { renderer, sceneTarget } = window.valleyPost, gl = renderer.getContext(), scene = window.valleyScene, canvas = renderer.domElement;
  const tall = [0.38, 0.42, 0.46, 0.5, 0.56, 0.62, 0.7, 0.8, 0.895], wide = small ? [0.9, 1, 1.2, 1.34, 1.5, 1.78, 2, 2.2, 2.4, 2.7] : [0.9, 1.1, 1.25, 1.34, 1.5, 1.6, 1.78, 1.9, 2.1, 2.4, 2.75];
  shapes ||= small ? [tall, wide] : [wide];
  const seen = from || new Map(parts.map((p) => [p.key, new Uint8Array(shapes.length * 2 * BYTES)])), of = new Map(parts.map((p) => [p.o, p]));
  /* what moves, opens or is swept aside hides nothing for good */
  const fixed = new Set(parts.map((p) => { let o = p.o; while (o.parent !== scene) o = o.parent; return o; }));
  for (const o of scene.children) if (!fixed.has(o) && !o.userData.stays) Object.defineProperty(o, 'visible', { get: () => false, set() {} });

  /* each picture is drawn twice: the second time nothing is nearer than what is there already, and each thing is asked whether any of it is left */
  let asked = [];
  const render = renderer.render, one = renderer.renderBufferDirect;
  renderer.render = function (what, cam) {
    const target = renderer.getRenderTarget();
    render.call(renderer, what, cam);
    if (what !== scene || !target) return;
    const mirrored = target === sceneTarget ? 0 : 1, auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.renderBufferDirect = function (c, s, g, m, o, group) {
      const part = of.get(o);
      if (!part) return one.call(this, c, s, g, m, o, group);
      const query = gl.createQuery();
      gl.beginQuery(gl.ANY_SAMPLES_PASSED, query);
      one.call(this, c, s, g, m, o, group);
      gl.endQuery(gl.ANY_SAMPLES_PASSED);
      asked.push([part.key, mirrored, query]);
    };
    render.call(renderer, what, cam);
    renderer.renderBufferDirect = one;
    renderer.autoClear = auto;
  };
  const look = async (shape, stretches, how) => {
    await how();
    for (const [key, mirrored, query] of asked) {
      if (gl.getQueryParameter(query, gl.QUERY_RESULT)) for (const where of stretches) seen.get(key)[(shape * 2 + mirrored) * BYTES + (where >> 3)] |= 1 << (where & 7);
      gl.deleteQuery(query);
    }
    asked = [];
    await new Promise((r) => setTimeout(r, rest));
  };

  const state = (window.sightState = { done: 0, of: shapes.flat().length, seen });
  const turn = new THREE.Quaternion(), down = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
  for (const [shape, aspects] of shapes.entries()) for (const [n, aspect] of aspects.entries()) {
    const area = small ? 7e5 : 1.9e6, h = Math.round(Math.sqrt(area / aspect) / devicePixelRatio);
    canvas.style.cssText = `width:${Math.round(h * aspect)}px;height:${h}px`;
    dispatchEvent(new Event('resize'));
    await new Promise((r) => setTimeout(r, 1500));
    asked = [];
    /* the walk; every look counts for the stretches close by too */
    const steps = STAND * FINE;
    for (let i = 0; i <= steps; i++) {
      const near = new Set([-1, 0, 1].map((k) => Math.min(STAND - 1, Math.max(0, Math.floor((i + k) / FINE)))));
      await look(shape, near, () => window.show(i / (LEG * FINE), 20 + i * 0.37));
    }
    for (let stop = 0; stop < 7; stop++) for (const t of [3, 21.3, 47.9, 80.1]) await look(shape, [STAND + stop], () => window.show(stop, t));
    for (const arrive of [1, 0.85, 0.7, 0.55, 0.4, 0.25, 0.1, 0.02]) for (const p of [0, 0.1, 0.2, 0.3, 0.4, 0.5]) { window.valleyArrive(arrive); await look(shape, [ARRIVE], () => window.show(p, 9 + p)); }
    window.valleyArrive(0);
    /* and every flight */
    if (n % 3 === 1) for (let a = 0; a < 7; a++) for (let b = 0; b < 7; b++) if (Math.abs(a - b) > 1) {
      const f = window.valleyFlight(a, b), at = new THREE.Vector3();
      for (let i = 1; i < 14; i++) {
        const k = i / 14, q = 1 - k;
        at.set(0, 0, 0).addScaledVector(f.c[0], q ** 3).addScaledVector(f.c[1], 3 * q * q * k).addScaledVector(f.c[2], 3 * q * k * k).addScaledVector(f.c[3], k ** 3);
        turn.slerpQuaternions(f.turn, f.home, k).multiply(down.setFromAxisAngle(X, -f.high * Math.sin(Math.PI * k) ** 2));
        await look(shape, [FLY], () => window.look(at.toArray(), new THREE.Vector3(0, 0, -1).applyQuaternion(turn).add(at).toArray(), aspect < 0.9 ? 64 : 46, 20, k < 0.5 ? a : b));
      }
    }
    state.done++;
  }
  renderer.render = render;

  /* whatever shows on a walk may show in flight: a flight can begin anywhere */
  const list = { shapes: shapes.map((a) => [a[0], a[a.length - 1]]), parts: {} };
  for (const [key, bits] of seen) {
    for (let k = 0; k < shapes.length * 2; k++) if (bits.subarray(k * BYTES, (k + 1) * BYTES).some((v) => v)) bits[k * BYTES + (FLY >> 3)] |= 1 << (FLY & 7);
    list.parts[key] = btoa(String.fromCharCode(...bits));
  }
  state.list = JSON.stringify(list).replaceAll('","', '",\n"');
  if (save) Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([state.list])), download: `sight${small ? '-small' : ''}.json` }).click();
  return state.list.length;
}
