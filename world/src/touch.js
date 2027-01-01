/* The visitor's hand in the valley: where the pointer meets the ground or the water. Grass leans away from it,
   the stream ripples under it, and the creatures notice. */
import * as THREE from 'three';
import { U, height, splash } from './shared.js';

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), last = new THREE.Vector3();
export const hand = { at: new THREE.Vector3(0, -99, 0), ray: ray.ray, water: false, on: false, stir: 0, pressed: 0, far: 99, side: 0 };
let moved = false, pressed = false;

const aim = (e) => {
  ndc.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
  hand.side = ndc.x * 0.6;   /* where a sound you cause comes from */
  moved = hand.on = true;
};
addEventListener('pointermove', aim, { passive: true });
addEventListener('pointerdown', (e) => {
  aim(e);
  /* a press on the open valley, not on something with a use of its own */
  if (!e.target.closest?.('a, button, input, textarea, label, [data-surface]')) pressed = true;
}, { passive: true });
document.documentElement.addEventListener('pointerleave', () => (hand.on = false));

/* each frame; returns where a press fell, if there was one */
export function feel(camera, dt) {
  hand.pressed = false;
  hand.stir *= Math.exp(-dt * 2.5);
  if (hand.on) {
    camera.updateMatrixWorld();
    ray.setFromCamera(ndc, camera);
    const { origin, direction } = ray.ray;
    let y = 0, hit = false;
    for (let i = 0; i < 5 && direction.y < -0.01; i++) {
      hand.at.copy(direction).multiplyScalar((y - origin.y) / direction.y).add(origin);
      y = Math.max(0, height(hand.at.x, hand.at.z));
      hit = true;
    }
    hand.far = hit ? hand.at.distanceTo(origin) : 99;
    hand.water = hit && hand.far < 60 && height(hand.at.x, hand.at.z) < 0;
    const step = hit ? Math.hypot(hand.at.x - last.x, hand.at.z - last.z) : 0;
    if (moved && hit) {
      hand.stir = Math.min(1, hand.stir + step * 0.8);
      if (step > 0.38) {
        if (hand.water && step < 4) splash(hand.at.x, hand.at.z, 0.45);
        last.copy(hand.at);
      }
    }
    if (pressed && hit) hand.pressed = true;
  }
  moved = pressed = false;
  U.uTouch.value[0].set(hand.at.x, hand.at.z, hand.on && hand.far < 40 ? 0.1 + hand.stir * 0.42 : 0, 0.8);
  return hand;
}

/* how close the pointer passes to a point, in metres */
export const passes = (p) => (hand.on ? ray.ray.distanceToPoint(p) : 99);
