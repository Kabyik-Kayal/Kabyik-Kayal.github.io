/* The places the walk pauses at, one per page section, and where the butterflies live around them.
   shift slides the subject sideways (positive: to the right, away from a card on the left). */
import * as THREE from 'three';
import { rng, height, footing, shore, HOUSE, STATIONS } from './shared.js';

export const STOPS = [
  { id: 'hero', eye: [-3.6, 4.3, 19], aim: [0.2, 4.9, -3], shift: 0 },
  /* story.js moves these to fit the screen; these figures are where the butterflies gather */
  ...STATIONS.map((s) => {
    const a = (s.turn * Math.PI) / 180, y = footing(s) + s.view.wide.c[1];
    return { id: s.id, eye: [s.x + Math.sin(a) * 6, y + 0.8, s.z + Math.cos(a) * 6], aim: [s.x, y, s.z], shift: 0, lift: 0.8 };
  }),
];

/* [x, height above ground, z, roaming radius] */
export function homes() {
  const R = rng(12), list = [];
  const dir = new THREE.Vector3(), side = new THREE.Vector3();
  for (const stop of STOPS) {
    const eye = new THREE.Vector3(...stop.eye);
    dir.set(...stop.aim).sub(eye).normalize();
    side.crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
    for (let i = 0; i < 2; i++) {
      const d = 10 + R() * 8, across = (R() - 0.5) * d * 1.1, up = (R() - 0.65) * d * 0.28;
      const x = eye.x + dir.x * d + side.x * across, z = eye.z + dir.z * d + side.z * across, y = eye.y + dir.y * d + up;
      const ground = Math.max(0, height(x, z));
      if (Math.hypot(x - HOUSE.x, z - HOUSE.z) < 4.5) continue;
      list.push([x, Math.max(0.55, y - ground), z, 0.5 + R() * 1.1]);
    }
  }
  /* and a scattering over the flowers on both banks */
  for (let i = 0, extra = 0; i < 160 && extra < 5; i++) {
    const x = (R() - 0.5) * 30, z = 16 - R() * 40;
    if (shore(x, z) < 1) continue;
    list.push([x, 0.45 + R() * 0.9, z, 0.6 + R() * 1.4]);
    extra++;
  }
  return list;
}
