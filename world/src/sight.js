/* What can be seen from where. Much of what lies before the camera does not show, because a hill, a wood or a roof stands
   in front of it, and the card would work it all out for nothing. The ways through the valley are always the same, so
   world/blender/sight.js has walked and flown them all and written down (assets/sight.json) which parts show on which
   stretch, in the picture and in the water. Parts that are not in the list, and all else, are drawn as ever. */
import * as THREE from 'three';

export const LEG = 12, STAND = 6 * LEG, ARRIVE = STAND + 7, FLY = ARRIVE + 1, BYTES = Math.ceil((FLY + 1) / 8);   /* stretches: twelve between one place and the next, then the seven places, walking in, and flying */
export const parts = [];
let shapes = null;

/* groups: all that stands still */
export function sights(groups, list) {
  const at = new THREE.Vector3(), known = new Map();
  groups.forEach((group, kind) => group.traverse((o) => {
    if (!o.isMesh) return;
    const ball = o.boundingSphere || o.geometry.boundingSphere || (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere);
    const key = `${kind}:${at.copy(ball.center).applyMatrix4(o.matrixWorld).toArray().map((v) => Math.round(v * 10)).join()}`;   /* two forms of one thing have one key */
    const part = { o, key, layers: o.layers.mask, seen: null };
    parts.push(part);
    (known.get(key) || known.set(key, []).get(key)).push(part);
  }));
  /* a list made for another valley is no use: what has been moved may hide something else now */
  if (!list || Object.keys(list.parts).some((key) => !known.has(key))) return !list;
  for (const [key, bits] of Object.entries(list.parts)) { const seen = Uint8Array.from(atob(bits), (c) => c.charCodeAt(0)); for (const p of known.get(key)) p.seen = seen; }
  shapes = list.shapes;
  return true;
}

/* where the camera is, as a stretch; -1: somewhere the list knows nothing of */
export function stretch(progress, arrive, flying) {
  if (flying) return FLY;
  if (arrive > 0) return progress <= 0.5 ? ARRIVE : -1;
  const stop = Math.round(progress);
  return Math.abs(progress - stop) < 1e-3 ? STAND + stop : Math.min(STAND - 1, Math.max(0, Math.floor(progress * LEG)));
}

/* only what shows from there is drawn next. Nothing given: everything again */
export function sight(where = -1, aspect = 0, mirrored = false) {
  const shape = shapes && where >= 0 ? shapes.findIndex(([from, to]) => aspect >= from && aspect <= to) : -1, byte = (shape * 2 + (mirrored ? 1 : 0)) * BYTES + (where >> 3), bit = 1 << (where & 7);
  for (const p of parts) p.o.layers.mask = shape < 0 || !p.seen || p.seen[byte] & bit ? p.layers : 0;
}
