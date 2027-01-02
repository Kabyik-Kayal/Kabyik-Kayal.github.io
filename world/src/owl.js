/* The owl that fetches the letters. A letter that is sent rolls itself up and springs off its frame; the owl, just flying by,
   takes it out of the air and carries it away over the stream. Then a fresh sheet rolls down. The shapes come from
   blender/owl.py; it is painted here from where a spot lies on it at rest, like the other birds (birds.js). */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { material, NOISE_GLSL, LIGHT_GLSL } from './shared.js';
import { assemble } from './birds.js';
import { rustle, flutter } from './sound.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k;
const ease = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };

/* when, in seconds after the letter was sent: it begins to roll, is rolled up, springs off, is caught, a fresh sheet comes, hangs, and the owl is out of sight */
const ROLL = 0.15, ROLLED = 1.25, SPRING = 1.5, CATCH = 2.35, FRESH = 6.4, HUNG = 7.5, GONE = 11.5;
const THIN = 9, THICK = 20;   /* the roll at first and at last, in the letter's own measure */
const SIZE = 0.8, LONG = 0.92, WIDE = 0.064;   /* the owl, and the roll it carries, in metres */
/* its way, in metres from the middle of the letter: [when, x, y, z]. In past the mailbox, up in front of the lanterns, over the
   topmost rope and off over the water; in an upright window straight up, for there is no room beside the letter */
const COMING = [[0.7, 6.4, 2.2, 1.9], [1.5, 3.3, 1.0, 1.75]];
const WIDE_WAY = [...COMING, [CATCH, 0.15, 0.42, 1.25], [3.05, -1.0, 0.72, 1.35], [3.7, -1.9, 1.15, 0.85], [4.25, -2.25, 1.64, -0.2], [5, -2.9, 2.1, -3.6], [6.2, -4.3, 3.5, -11], [7.8, -6.6, 6.8, -23], [9.6, -7.6, 10.5, -35], [GONE, -7, 15, -48]];
const TALL_WAY = [...COMING, [CATCH, 0.2, 0.1, 1.15], [3.05, -0.12, 0.55, 1.1], [3.8, -0.3, 1.4, 0.85], [4.45, -0.35, 2.3, -0.1], [5.2, -0.35, 2.9, -3.6], [6.3, -0.3, 4.3, -11], [7.8, 0, 6.8, -23], [9.6, 0.5, 10.5, -35], [GONE, 1.4, 15, -48]];
const HIP = [-0.19, -0.02], GRIP = [-0.405, 0.015];   /* where the legs turn, and where the roll lies between the toes: [up, forward] */

/* uFly: the angle of the arm, the bend at the wrist, how far the legs are swung back. uHead: how the head is turned on the body, for an owl keeps it level however it leans */
const plumage = () => material(
  `in vec3 aPlan; in float aWing; uniform vec3 uFly; uniform vec4 uHead;
   out vec3 vN, vW, vR, vPlan; out float vSpan;
   mat2 spin(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
   vec3 turned(vec3 v, vec4 q){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
   void main(){
     vec3 p = position, n = normal; float side = sign(aWing); vSpan = 0.; vR = p; vPlan = aPlan;
     if(abs(aWing) > .5){
       float s = abs(p.x), a = uFly.x, b = a + uFly.y, inner = min(s, .52), outer = s - inner; vSpan = s;
       vec2 arm = inner*vec2(cos(a), sin(a)) + outer*vec2(cos(b), sin(b)); float c = outer > 0. ? b : a;
       arm += p.y*vec2(-sin(c), cos(c));
       p = vec3(side*(.135 + arm.x), .10 + arm.y, .17 + p.z - outer*(.06 + .55*max(-uFly.y, 0.)));
       n = vec3(side*(abs(n.x)*cos(c) - n.y*sin(c)), abs(n.x)*sin(c) + n.y*cos(c), n.z);
     } else {
       float leg = smoothstep(-.18,-.25,p.y), head = smoothstep(.15,.27,p.z + max(p.y-.10,0.)*.5);
       mat2 back = spin(uFly.z*leg); vec2 hip = vec2(${HIP.map((v) => v.toFixed(3)).join()});
       p.yz = back*(p.yz - hip) + hip; n.yz = back*n.yz;
       vec3 neck = vec3(0.,.10,.25); vec4 h = normalize(mix(vec4(0.,0.,0.,1.), uHead, head));
       p = neck + turned(p - neck, h); n = turned(n, h);
     }
     vec4 w = modelMatrix*vec4(p,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*n); gl_Position = projectionMatrix*viewMatrix*w; }`,
  `in vec3 vN, vW, vR, vPlan; in float vSpan; out vec4 o;
   ${NOISE_GLSL}${LIGHT_GLSL}
   void main(){
     vec3 q = vec3(abs(vR.x), vR.yz); int part = int(vPlan.r*10.+.5);
     float ragged = (vn(q.xy*38.) + vn(q.zy*44.+7.) - 1.)*.03, fine = 1.-smoothstep(5.,16.,length(vW-cameraPosition));
     vec3 brown = vec3(.55,.37,.22), dark = vec3(.27,.17,.13), cream = vec3(.98,.90,.74), gold = vec3(.80,.57,.31), c;
     if(part == 0){
       /* scallops on the back, long dark streaks down a pale breast */
       float under = smoothstep(.03,-.06, q.y - q.z*.10 + ragged);
       vec2 s = vec2(q.x*13., q.z*11.); s.y += mod(floor(s.x),2.)*.5; vec2 f = fract(s)-.5;
       vec3 back = mix(mix(brown, gold, .35*vn(q.xz*9.)), dark, smoothstep(.20,.42, length(f*vec2(.9,1.)) + f.y*.25)*.55*fine);
       float streak = smoothstep(.60,.74, vn(vec2(q.x*34.+4., q.z*7. - q.y*5.)));
       c = mix(back, mix(cream, brown, streak*.75), under);
       c = mix(c, cream, smoothstep(-.17,-.23,q.y));   /* feathered legs */
       /* the face: two round discs with a dark rim, white brows between them running up into the tufts */
       float front = smoothstep(.36,.42,q.z), d = length((q.xy - vec2(.083,.105))*vec2(1.,.94)) + ragged*.35;
       c = mix(c, mix(brown, dark, .35), smoothstep(.24,.27,q.y+ragged));
       c = mix(c, dark, front*smoothstep(.178,.165,d));
       vec3 disc = mix(vec3(1.,.95,.84), gold, smoothstep(.055,.155,d)*.72); disc *= 1. - .13*fine*smoothstep(.45,.75, vn(vec2(atan(q.y-.105, q.x-.083)*9., d*14.)));
       c = mix(c, disc, front*smoothstep(.160,.148,d));
       float brow = smoothstep(.022,.008, abs(q.y - (.115 + q.x*1.05)) - .006)*smoothstep(.155,.10,q.x);
       c = mix(c, vec3(1.,.97,.90), front*max(brow, smoothstep(.034,.018,q.x + abs(q.y-.09)*.10)*smoothstep(.20,.17,q.y)));
       c = mix(c, vec3(1.,.96,.87), smoothstep(.02,.0,abs(q.y+.055+ragged)-.018)*smoothstep(.30,.36,q.z)*.85);   /* a white throat */
       c *= 1. + (vn(vec2(q.x*60.+q.y*22., q.z*17.-q.y*15.))-.5)*.14*fine;
     } else if(part == 1) c = mix(vec3(.30,.25,.24), vec3(.62,.54,.40), smoothstep(.0,.6,vPlan.b)*.6);
     else if(part == 2) c = vec3(.90,.70,.36)*(1.-.62*smoothstep(.72,.95,vPlan.b));   /* toes, and dark claws */
     else if(part == 3){ float e = vPlan.b; c = mix(vec3(.13,.07,.07), mix(vec3(.96,.52,.10), vec3(1.,.76,.22), smoothstep(.66,.50,e)), smoothstep(.49,.53,e)*smoothstep(.78,.74,e)); }
     else if(part == 4) c = vec3(1.25);
     else {
       float rim = smoothstep(.55,1.,vPlan.g), bar = smoothstep(-.15,.25, sin(vPlan.b*(part == 5 ? 9. : 21.) + vn(vSpan*vec2(7.,3.))*1.5)), shaft = smoothstep(.14,.03,vPlan.g);
       vec3 vane = part == 5 ? mix(brown, gold, .30) : mix(gold, cream, .30);
       c = mix(vane, part == 5 ? mix(brown, dark, .55) : mix(dark, brown, .55), bar*(part == 5 ? .45 : .82));
       c = mix(c, cream, max(rim*.28, smoothstep(.84,1.,vPlan.b)*(part == 5 ? .65 : .35)));
       c *= 1. - .20*shaft*fine; c *= .88 + .18*vPlan.b;
     }
     vec3 N = normalize(vN), V = normalize(cameraPosition-vW); if(dot(N,V) < 0.) N = -N;
     float sh = shadowAt(vW + N*.05), l = smoothstep(-.22,.42, dot(N,uSun) + (vn(q.xy*18.+q.z*11.)-.5)*.12*fine)*mix(.25,1.,sh);
     vec3 dim = c*mix(vec3(.50,.50,.68), vec3(.68,.71,.86), .5+.5*N.y) + vec3(.02,.03,.05);
     c = mix(dim, c*vec3(1.14,1.06,.94), l);
     c += vec3(1.,.90,.70)*pow(1.-max(dot(N,V),0.),3.)*.20*sh*step(float(part),.5);
     if(part == 3) c += vec3(.5)*pow(max(dot(reflect(-uSun,N),V),0.),40.);
     o = vec4(haze(c, vW), .75);
   }`, { uFly: { value: new THREE.Vector3(0.1, -0.1, 1.2) }, uHead: { value: new THREE.Quaternion() } }, { side: THREE.DoubleSide });

const dyed = (g, r, y, b) => { g.setAttribute('aCol', new THREE.Float32BufferAttribute(Float32Array.from({ length: g.attributes.position.count * 3 }, (_, i) => [r, y, b][i % 3]), 3)); return g; };
/* the rolled letter, one long and one thick, lying along x: its windings show at the ends */
function roll() {
  const parts = [dyed(new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).rotateZ(Math.PI / 2), 0.99, 0.94, 0.83), dyed(new THREE.BoxGeometry(1, 0.05, 0.10).translate(0, 0.60, 0.82), 0.80, 0.71, 0.58)];
  for (const s of [-1, 1]) {
    parts.push(dyed(new THREE.CircleGeometry(0.99, 28).rotateY((s * Math.PI) / 2).translate(s * 0.494, 0, 0), 0.83, 0.74, 0.60));
    for (const r of [0.28, 0.52, 0.76]) parts.push(dyed(new THREE.TorusGeometry(r, 0.06, 5, 24).rotateY(Math.PI / 2).scale(0.03, 1, 1).translate(s * 0.497, 0, 0), 0.99, 0.94, 0.83));
  }
  return mergeGeometries(parts);
}
/* a red ribbon round it, tied in a bow. Its measure is the roll's thickness */
function ribbon() {
  const red = (g) => dyed(g, 0.80, 0.19, 0.15), parts = [red(new THREE.CylinderGeometry(1.07, 1.07, 0.62, 28, 1, true).rotateZ(Math.PI / 2))];
  const tied = (g) => parts.push(red(g.rotateX(-0.6).translate(0, 0.66, 0.98)));   /* on the side you see it from */
  tied(new THREE.SphereGeometry(0.30, 12, 8).scale(1, 0.9, 0.8));
  for (const s of [-1, 1]) {
    tied(new THREE.TorusGeometry(0.46, 0.13, 6, 18).scale(1.35, 0.74, 1.7).rotateZ(s * 0.28).translate(s * 0.82, 0.20, 0));
    tied(new THREE.BoxGeometry(0.26, 1.15, 0.05).translate(0, -0.6, 0).rotateZ(s * 0.62).translate(s * 0.08, -0.05, 0.02));
  }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}

/* file: owl.glb, or null if it could not be had; place: the group everything happens in; paint: what the roll is painted with */
export function makeOwl(file, place, paint) {
  const group = new THREE.Group(), scroll = new THREE.Group(), bird = new THREE.Group(), coat = plumage();
  group.visible = false;
  place.add(group);
  if (!file) return { group, call() {}, update() {} };
  const body = new THREE.Mesh(assemble(file, [['owl', 0], ['owl_wing', 1]]), coat), sheet = new THREE.Mesh(roll(), paint), bow = new THREE.Mesh(ribbon(), paint);
  body.frustumCulled = false;   /* its wings reach further than its shape at rest */
  bird.name = 'owl-bird';
  bird.add(body);
  scroll.add(sheet, bow);
  group.add(bird, scroll);

  let time = 99, mine = null, beat = 0, side = 0, WAY = WIDE_WAY;
  /* along its way at an even, rounded pace */
  const ahead = new THREE.Vector3(), behind = new THREE.Vector3();
  const slope = (i, k) => { const a = WAY[Math.max(0, i - 1)], b = WAY[Math.min(WAY.length - 1, i + 1)]; return (b[k] - a[k]) / (b[0] - a[0]); };
  function along(s, out) {
    s = clamp(s, WAY[0][0], GONE);
    let i = 0;
    while (i < WAY.length - 2 && s >= WAY[i + 1][0]) i++;
    const a = WAY[i], b = WAY[i + 1], d = b[0] - a[0], u = (s - a[0]) / d, u2 = u * u, u3 = u2 * u;
    return out.fromArray([1, 2, 3].map((k) => a[k] * (2 * u3 - 3 * u2 + 1) + b[k] * (3 * u2 - 2 * u3) + d * (slope(i, k) * (u3 - 2 * u2 + u) + slope(i + 1, k) * (u3 - u2))));
  }
  const near = (s, when, before, after) => (s < when ? ease(1 - (when - s) / before) : ease(1 - (s - when) / after));
  /* where it is at a moment, how it lies in the air, and where its feet are */
  const heading = (s, by = 0.22) => { along(s + by, ahead).sub(along(s - by, behind)); return Math.atan2(ahead.x, ahead.z); };
  const legs = (s) => mix(mix(1.25, -0.5, ease((s - CATCH + 0.75) / 0.6)), 0, ease((s - CATCH) / 0.35));
  function pose(s, to, grip, held) {
    const turn = heading(s), climb = ahead.y / Math.max(0.001, ahead.length()), veer = Math.atan2(Math.sin(heading(s + 0.12) - heading(s - 0.12)), Math.cos(heading(s + 0.12) - heading(s - 0.12))) / 0.24;
    along(s, to.position);
    to.rotation.set(Math.max(-0.72, -Math.asin(climb) * 0.75 - 0.42 * near(s, CATCH, 0.5, 0.5)), turn, clamp(-veer * 0.3, -0.6, 0.6), 'YXZ');
    const a = legs(s), y = GRIP[0] - HIP[0], z = GRIP[1] - HIP[1];
    grip.set(0, HIP[0] + y * Math.cos(a) - z * Math.sin(a), HIP[1] + y * Math.sin(a) + z * Math.cos(a)).multiplyScalar(SIZE).applyQuaternion(to.quaternion).add(to.position);
    held.setFromEuler(hang.set(0, -1.0, 0)).premultiply(to.quaternion);
  }
  const hang = new THREE.Euler(), grip = new THREE.Vector3(), held = new THREE.Quaternion(), caughtAt = new THREE.Vector3(), caughtSo = new THREE.Quaternion(), ghost = new THREE.Object3D(), tumble = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), eye = new THREE.Vector3(), from = new THREE.Vector3();
  const gaze = new THREE.Vector3(), look = new THREE.Quaternion(), unbent = new THREE.Quaternion(), level = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);

  function call(letter, tall) {
    if (!letter?.curl || time < HUNG) return;
    WAY = tall ? TALL_WAY : WIDE_WAY;
    time = 0;
    beat = 0;
    letter.held = true;   /* the written words stay on it until it is gone */
  }

  /* how the sheet hangs: rolled up, gone, or rolling down anew */
  function paper(letter) {
    const rolled = time < FRESH ? ease((time - ROLL) / (ROLLED - ROLL)) : 1 - ease((time - FRESH) / (HUNG - FRESH));
    letter.curl.uCurl.value.set(rolled * letter.h, Math.sqrt(mix(THIN * THIN, THICK * THICK, rolled)), letter.h);
    letter.away = time >= ROLLED && time < FRESH;
    letter.held = time < ROLLED;
    letter.live = time >= HUNG;
    letter.sheet.visible = !letter.away;
    letter.sheet.scale.x = letter.w * (time >= FRESH ? 0.15 + 0.85 * ease((time - FRESH) / 0.25) : 1);
  }

  function update(t, dt, letter, unit, camera) {
    if (time >= GONE) { if (mine !== letter && letter?.curl) { mine = letter; paper(letter); } group.visible = false; return; }
    const was = time, passes = (s) => was < s && time >= s && dt < 1;
    time += dt;
    if (!letter?.curl) return;
    mine = letter;
    paper(letter);
    /* the middle of the letter is where everything is measured from */
    letter.body.updateWorldMatrix(true, false);
    place.worldToLocal(group.position.setFromMatrixPosition(letter.body.matrixWorld));
    if (passes(ROLL)) rustle();
    if (passes(CATCH - 0.12)) flutter(1.75, side);

    group.visible = time >= ROLLED && time < GONE;
    if (!group.visible) return;
    pose(time, bird, grip, held);
    bird.visible = time > WAY[0][0];
    bird.scale.setScalar(SIZE * clamp((GONE - time) * 1.2, 0.001, 1));
    /* gliding in, hard strokes to stop and lift the letter, then long even ones, with a glide now and then */
    const work = time < CATCH - 0.55 ? 0.12 : time < 5.2 ? ease((time - CATCH + 0.55) / 0.3) : 0.25 + 0.75 * ease(0.5 + 1.6 * Math.sin((time - 5.2) * 1.5 + 1));
    beat += dt * mix(13, 19, near(time, CATCH + 0.25, 0.6, 1.1));
    const a = Math.sin(beat), up = Math.cos(beat);
    coat.uniforms.uFly.value.set(mix(0.14, a * 0.80 + 0.20, work), mix(-0.13, up > 0 ? -1.0 * up : -0.22 * up, work), legs(time));
    bird.position.y -= a * 0.045 * work;   /* each stroke lifts it */
    /* it looks at what it is after, and then, in passing, at you */
    const greet = near(time, CATCH + 0.45, 0.5, 1.1), turn = bird.rotation.y;
    group.worldToLocal(eye.copy(camera.position)).sub(bird.position).normalize();
    gaze.set(Math.sin(turn), -0.45 * near(time, CATCH - 0.3, 0.9, 0.5), Math.cos(turn)).normalize().lerp(eye, greet);
    look.setFromRotationMatrix(level.lookAt(gaze, from.set(0, 0, 0), UP)).premultiply(unbent.copy(bird.quaternion).invert());
    if (look.w < 0) look.set(-look.x, -look.y, -look.z, -look.w);   /* the short way round, or the neck is wrung */
    coat.uniforms.uHead.value.identity().rotateTowards(look, 1.5);
    bird.updateWorldMatrix(true, false);
    side = clamp(eye.setFromMatrixPosition(bird.matrixWorld).project(camera).x, -1, 1);

    /* the letter: on the frame, through the air, in its claws */
    const u = clamp((time - SPRING) / (CATCH - SPRING)), k = ease(u), long = letter.w * unit, thick = THICK * unit;
    if (u < 1) {
      pose(CATCH, ghost, caughtAt, caughtSo);
      from.set(0, (letter.h / 2) * unit, thick + 0.01);
      scroll.position.lerpVectors(from, caughtAt, u).y += 4 * 0.34 * u * (1 - u);
      scroll.quaternion.identity().slerp(caughtSo, k).multiply(tumble.setFromAxisAngle(X, k * Math.PI * 4));
    } else {
      scroll.position.copy(grip).y -= a * 0.045 * work;
      scroll.quaternion.copy(held).multiply(tumble.setFromAxisAngle(eye.set(0, 0, 1), Math.sin(t * 5) * 0.06));
    }
    const fit = clamp((GONE - time) * 1.2, 0.001, 1), r = mix(thick, WIDE, k) * fit;
    sheet.scale.set(mix(long, LONG, k) * fit, r, r);
    bow.scale.setScalar(r * ease((time - ROLLED) / 0.22));
    bow.visible = time > ROLLED;
  }
  return { group, call, update };
}
