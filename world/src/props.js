/* Places the Blender-built pieces and hangs foliage on the tree limbs. */
import * as THREE from 'three';
import { clumpFoliage } from './foliage.js';
import { small, U, material, height, shore, streamX, streamHalf, pathX, pathDist, within, footing, rng, HOUSE, STATIONS, NOISE_GLSL, LIGHT_GLSL, breath } from './shared.js';

const VERT = `in vec3 aCol; out vec3 vW; out vec3 vN; out vec3 vC;
#ifndef CLEAN
in vec2 uv1; out vec2 vL; flat out vec2 vKind;
#endif
void main(){
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = modelMatrix*instanceMatrix;
  #endif
  #ifndef CLEAN
  vL = uv; vKind = vec2(floor(uv1.x*16.+.5), 1.-uv1.y);
  #endif
  vec3 p = position;
  vec4 w = m*vec4(p,1.); vW = w.xyz; vN = normalize(mat3(m)*normal); vC = aCol;
  gl_Position = projectionMatrix*viewMatrix*w;
}`;

/* what each thing is made of (MADE_OF in blender/build.py), painted from where a spot lies along and across its own
   piece. Returns the colour; h is how far the surface stands up there, in metres; gloss how much it shines. */
const KINDS = `
float thin = 1.;   /* lines finer than a dot of the screen break up into specks, so they are gone before that */
vec3 made(int kind, vec2 p, float each, vec3 alb, vec3 w, float crackle, float soft, float near, inout float h, inout float gloss){
  vec2 q = p + vec2(each*17.3, each*31.7);
  if(kind == 1 || kind == 8){
    if(kind == 8){
      float j = abs(fract(p.x/.105)-.5)*2., n = h12(vec2(floor(p.x/.105), 3.));
      alb *= (.86 + .26*n)*(1.-.55*smoothstep(.84,.97,j)); h -= .006*smoothstep(.82,.98,j); q.y += n*9.;
    }
    float bend = vn(q*vec2(5.,.9))*.045 + vn(q*vec2(11.,2.6))*.012;
    float line = vn(vec2((q.x+bend)*58., q.y*1.3)), fine = vn(vec2((q.x+bend)*190., q.y*6.));
    float dark = smoothstep(.56,.86,line);
    alb *= .87 + .26*vn(q*vec2(3.,.55));
    dark = mix(.22, dark, thin);
    alb = mix(alb, alb*vec3(.60,.50,.46), dark*.62);
    alb *= 1. + (fine-.5)*.20*near;
    vec2 c = q/vec2(.31,.93), i = floor(c), f = (fract(c)-.5-(vec2(h12(i+7.), h12(i+13.))-.5)*.4)*vec2(.31,.93);
    float knot = length(f*vec2(1.,.5)) + .004*vn(q*40.);
    if(h12(i) > .74){ alb *= 1.-.55*smoothstep(.019,.010,knot); alb *= 1.-.25*smoothstep(.006,.0,abs(knot-.026)); }
    h -= dark*.0022 - fine*.0005*near;
  } else if(kind == 2){
    vec2 a = vec2(w.x+w.y*.63, w.z-w.y*.71);
    float blot = fbm(a*3.1 + each*9.), grit = vn(a*41.), seam = abs(crackle-.5);
    alb *= .90 + .20*smoothstep(.40,.56,blot);
    alb = mix(alb, alb*vec3(.88,.86,.90), smoothstep(.46,.66,fbm(a*6.3+11.))*.8);
    alb *= 1. + (grit-.5)*.24*near;
    alb *= 1. - .16*smoothstep(.022+soft,.0,seam)*(.022/(.022+soft))*thin*smoothstep(.45,.6,blot);
    alb = mix(alb, vec3(.72,.72,.52), smoothstep(.72,.80,vn(a*8.3+5.))*.34);   /* lichen */
    h += blot*.02 + grit*.0022*near;
  } else if(kind == 3){
    vec2 a = vec2(w.x+w.z, w.y);
    float wash = fbm(a*vec2(1.3,2.1)), trowel = vn(a*vec2(7.,19.)+fbm(a*2.)*3.);
    alb *= .93 + .12*wash + .05*trowel;
    alb = mix(alb, alb*vec3(.90,.83,.72), smoothstep(.56,.74,fbm(a*vec2(2.6,.9)+20.))*.55);
    h += trowel*.0026 + wash*.004;
  } else if(kind == 4){
    float streak = vn(vec2(q.x*34., q.y*3.)), wash = vn(q*vec2(7.,5.));
    alb *= (.80 + .36*each)*(.90 + .20*wash)*(.93 + .14*streak);
    alb = mix(alb, alb*vec3(1.16,.96,.80), step(.72, fract(each*7.3))*.5);
    h += streak*.0016 + wash*.003; gloss = .16;
  } else if(kind == 5){
    float bend = vn(q*vec2(4.,1.2))*.20, ridge = 1.-abs(2.*vn(vec2((q.x+bend)*9.5, q.y*1.5))-1.), fine = 1.-abs(2.*vn(vec2((q.x+bend*.7)*25., q.y*4.2))-1.);
    float groove = smoothstep(.70,.99,ridge), crack = smoothstep(.80,1.,fine);
    alb *= 1.10 + .16*(vn(q*vec2(3.,2.))-.5);
    alb = mix(alb, alb*vec3(.46,.38,.42), groove*.85);
    alb = mix(alb, alb*vec3(.64,.58,.62), crack*.6*near);
    alb = mix(alb, alb*vec3(1.22,1.14,1.02), smoothstep(.42,.10,ridge)*.55);
    alb = mix(alb, vec3(.42,.52,.24), smoothstep(.58,.74,fbm(q*vec2(2.2,1.3)+4.))*.45);
    h -= groove*.020 + crack*.005*near;
  } else if(kind == 6){
    float line = vn(vec2(q.x*70., q.y*1.8)), worn = fbm(q*vec2(6.,2.));
    alb *= .93 + .12*worn;
    alb = mix(alb, alb*vec3(.80,.66,.62), mix(.18, smoothstep(.62,.9,line), thin)*.45);
    h -= smoothstep(.6,.9,line)*.0010; gloss = .34;
  } else if(kind == 7){
    vec2 c = p - vec2(0.,1.); float r = length(c) + .010*vn(c*13.), ring = vn(vec2(r*72., each*9.)), turn = atan(c.y,c.x);
    alb *= .86 + .22*smoothstep(.25,.7,ring);
    alb *= 1. - .30*smoothstep(.965,1.,vn(vec2(turn*7.,each*5.)))*smoothstep(.05,.2,r);
    h += ring*.0016;
  } else alb *= .95 + .10*fbm(w.xz*3. + w.y*2.6);
  return alb;
}`;

/* clean: a creature or a toy, which gathers no moss and stays bright at the water. */
export const solid = (tint = [1, 1, 1], defines = {}, uniforms = {}) => material(VERT,
  `uniform float uClipY; uniform vec3 uTint; in vec3 vW; in vec3 vN; in vec3 vC; out vec4 o;
  #ifndef CLEAN
  in vec2 vL; flat in vec2 vKind;
  #endif
  ${NOISE_GLSL}${LIGHT_GLSL}
  #ifndef CLEAN
  ${KINDS}
  #endif
  void main(){
    if(vW.y < uClipY) discard;
    vec3 N = normalize(vN) * (gl_FrontFacing ? 1. : -1.), V = normalize(cameraPosition - vW);
    float gloss = 0.;
    vec3 S = N;   /* the surface itself, before its texture */
    #ifdef CLEAN
    vec3 alb = vC * uTint * (.97 + .07*fbm(vW.xz*2.6 + vW.y*2.));
    #else
    float h = 0., far = length(cameraPosition - vW), dot_ = far*.0008/max(.25, abs(dot(S,V))), near = 1.-smoothstep(.0035,.010,dot_);
    vec3 alb = vC*uTint;
    thin = 1.-smoothstep(.0016,.0045,dot_); brushAt = vKind.y*vec3(13.1,7.7,29.3) + vKind.x*3.7; brush = .55;
    float crackle = vn(vec2(vW.x+vW.y*.63, vW.z-vW.y*.71)*3.7+vKind.y*20.), soft = fwidth(crackle)*1.5;   /* asked out here: an fwidth in a branch makes the card work out every branch */
    if(uClipY < -1. && far < 55.) alb = made(int(vKind.x), vL, vKind.y, alb, vW, crackle, soft, near, h, gloss);   /* the water's reflection needs no grain */
    if(far < 26.) N = bump(N, vW, h*(vKind.x == 5. ? 1.-smoothstep(.005,.016,dot_) : thin));
    float damp = vKind.x == 2. || vKind.x == 5. ? 1. : vKind.x == 1. || vKind.x == 8. ? .28 : 0.;
    if(damp > 0. && vW.y < .9 && uClipY < -1.) alb = mix(alb, vec3(.36,.49,.20)*(.85+.3*vn(vW.xz*23.)), damp*smoothstep(.55,.68,fbm(vW.xz*1.4+vW.y))*smoothstep(.35,.9,S.y)*(1.-smoothstep(.3,.9,vW.y)));  /* moss near water */
    alb *= mix(.66, 1., smoothstep(.02,.16,vW.y));  /* wet foot */
    #endif
    float sh = shadowAt(vW + S*.03);
    vec3 c = paint(alb, N, vW, sh);
    #ifdef CLEAN
    c = mix(c, alb*vec3(1.05,1.02,.96), .34);   /* kept a little brighter than the land, so it is easy to find */
    #endif
    c += vec3(1.,.95,.84) * pow(max(dot(reflect(-uSun,N),V),0.), 26.) * gloss * sh;
    c += vec3(.55,.68,.88) * pow(1.-max(dot(N,V),0.),4.) * gloss * .5;
    c += vec3(1.,.82,.55) * pow(1.-abs(dot(S,V)),3.) * smoothstep(-.2,.6,dot(S,uSun)) * .26 * sh;
    o = vec4(haze(c, vW), 1.);
  }`, { uTint: { value: new THREE.Vector3(...tint) }, ...uniforms }, { side: THREE.DoubleSide, defines });

/* laid over what is behind it, leaving the outline mask alone */
const OVER = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

/* a wind bell's globe: thin blown glass, clear in the middle and bright at its rim, with blossoms painted on it */
export const blown = (tint, flower) => material(
  `out vec3 vL; out vec3 vN; out vec3 vW; void main(){ vL = position; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vN = normalize(transpose(inverse(mat3(modelMatrix)))*normal); gl_Position = projectionMatrix*viewMatrix*w; }`,
  `uniform vec3 uTint, uFlower, uSun; in vec3 vL; in vec3 vN; in vec3 vW; out vec4 o;
  void main(){
    vec3 N = normalize(vN), V = normalize(cameraPosition-vW); if(dot(N,V) < 0.) N = -N;
    float f = pow(1.-max(dot(N,V),0.), 2.1);
    vec3 col = mix(uTint, vec3(.97,1.,1.), f*.75); float a = .20 + .66*f;
    vec3 d = normalize(vL - vec3(0.,-.5,0.));
    for(int i=0;i<6;i++){
      float t = float(i)*1.0472+.45, y = (i%2==0) ? .16 : -.30, big = (i%2==0) ? .44 : .30;
      vec3 c = normalize(vec3(cos(t), y, sin(t))), u = normalize(cross(vec3(0.,1.,0.), c)), v = cross(c,u);
      if(dot(d,c) < .6) continue;
      vec2 p = vec2(dot(d,u), dot(d,v))/big; float r = length(p), g = atan(p.y,p.x)+float(i), leaf = .58+.42*sqrt(abs(cos(g*2.5)));
      float in_ = smoothstep(leaf+.03, leaf-.05, r);
      vec3 ink = mix(uFlower*1.05, mix(uFlower, vec3(1.), .45), smoothstep(.1,.95,r)); ink = mix(ink, vec3(1.,.84,.34), smoothstep(.24,.18,r));
      col = mix(col, ink, in_); a = mix(a, .94, in_);
    }
    vec3 h = normalize(uSun+V); float s = pow(max(dot(N,h),0.), 130.);
    vec3 s2 = (viewMatrix*vec4(N,0.)).xyz; float pane = smoothstep(.09,.05,abs(length(s2.xy)-.70))*smoothstep(.55,.85,dot(normalize(s2.xy+1e-4), vec2(-.72,.69)));
    col = mix(col, vec3(1.), clamp(s + pane*.8, 0., 1.)); a = max(a, clamp(s + pane*.75, 0., 1.));
    o = vec4(col, a); }`, { uTint: { value: new THREE.Vector3(...tint) }, uFlower: { value: new THREE.Vector3(...flower) } }, OVER);

/* smoke and steam: soft round puffs that always face you. Place each with its matrix; its scale is its radius. */
export function puffs(count, strength = 0.9) {
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), material(
    `uniform float uTime; out vec2 vP; out float vS; void main(){ mat4 w = modelMatrix*instanceMatrix; float size = length(w[0].xyz); vP = position.xy; vS = float(gl_InstanceID);
      vec4 c = viewMatrix*vec4(w[3].xyz,1.); c.xy += position.xy*size*1.5; gl_Position = projectionMatrix*c; }`,
    `uniform float uTime, uStrength; in vec2 vP; in float vS; out vec4 o; ${NOISE_GLSL}
    void main(){ vec2 q = vP*1.9 + vS*7.3; float n = fbm(q + vec2(0.,-uTime*.25)), r = length(vP) + (n-.5)*.75;
      float a = smoothstep(.98,.42,r)*uStrength; if(a < .01) discard;
      float l = smoothstep(-.7,.7, dot(vP, vec2(.55,.83)) + (n-.5)*1.3);
      o = vec4(mix(vec3(.84,.84,.94), vec3(1.,.99,.96), l), a); }`, { uStrength: { value: strength } }, OVER), count);
  m.frustumCulled = false; m.renderOrder = 4;
  return m;
}
export const over = OVER;

/* lit from within: paper and window glass, brightest where you look straight into them */
export const glow = () => material(VERT.replace('#ifndef CLEAN', '#ifdef NEVER').replace('#ifndef CLEAN', '#ifdef NEVER'),
  `uniform float uClipY, uTime; in vec3 vW; in vec3 vN; in vec3 vC; out vec4 o;
  void main(){ if(vW.y < uClipY) discard;
    float k = abs(dot(normalize(vN), normalize(cameraPosition-vW)));
    o = vec4(vC*mix(vec3(.90,.74,.62), vec3(1.10,1.09,1.04), smoothstep(.0,.9,k)) + vec3(.07,.06,.03)*k*k, .6); }`);

export function mesh(gltf, name, mat) {
  const m = gltf.scene.getObjectByName(name);
  m.geometry.setAttribute('aCol', m.geometry.attributes.color);
  m.material = mat;
  return m;
}

export async function props(gltf, anchors, detail = 1) {
  const group = new THREE.Group();
  const paintMat = solid(), glowMat = glow();
  const put = (name, x, z, { y = height(x, z), ry = 0, s = 1, mat = paintMat } = {}) => {
    const m = mesh(gltf, name, mat).clone();
    m.position.set(x, y, z);
    m.rotation.set(0, ry, 0);
    m.scale.setScalar(s);
    group.add(m);
    return m;
  };

  put('bridge', 0, 0, { y: 0 });
  const house = { y: HOUSE.y - 0.05, ry: -0.5 };
  put('cottage', HOUSE.x, HOUSE.z, house);
  put('cottage_glass', HOUSE.x, HOUSE.z, { ...house, mat: glowMat });
  for (const [x, z, ry] of [[-7.0, 2.1, 0], [7.0, 2.1, Math.PI]]) {
    put('lantern', x, z, { ry });
    put('lantern_glow', x, z, { ry, mat: glowMat });
  }
  for (const [x, z, ry] of [[12.6, 2.4, -0.16], [15.8, 2.7, -0.1], [-9.4, -1.9, 0.08], [-12.7, -2.3, 0.2]]) put('fence', x, z, { ry });

  /* the places along the walk, each level on its ground and turned towards whoever arrives */
  const lamps = [];
  for (const s of STATIONS) {
    const y = footing(s), ry = (s.turn * Math.PI) / 180;
    put(s.model, s.x, s.z, { y, ry });
    if (s.model === 'mill') put('flume', s.x, s.z, { y, ry });
    if (gltf.scene.getObjectByName(`${s.model}_glow`)) put(`${s.model}_glow`, s.x, s.z, { y, ry, mat: glowMat });
  }
  /* stone lanterns beside the path, one before each place, on the side away from it */
  for (const s of STATIONS) {
    const z = s.z + 5.6, x = pathX(z) + (s.x < pathX(s.z) ? 1.15 : -1.15);
    put('toro', x, z, { ry: 0.3 });
    put('toro_glow', x, z, { ry: 0.3, mat: glowMat });
    lamps.push(new THREE.Vector3(x, height(x, z) + 1.17, z));
  }
  for (const [x, z, ry] of [[-7.0, 2.1, 0], [7.0, 2.1, Math.PI]]) lamps.push(new THREE.Vector3(x + Math.cos(ry) * 0.46, height(x, z) + 1.42, z));
  lamps.forEach((p, i) => U.uLamps.value[i]?.copy(p));

  /* stepping stones up the walk */
  const T = rng(23), flags = [];
  for (let z = -1.5; z > -55; z -= 0.72) {
    const x = pathX(z) + (T() - 0.5) * 0.75, s = 0.62 + T() * 0.5;
    if (!within(x, z, 0.2)) flags.push(put('flag', x, z + (T() - 0.5) * 0.25, { y: height(x, z) + 0.015, ry: T() * 6.3, s }));
  }
  {   /* laid in one go: the browser is slow at being told of one thing after another */
    const all = new THREE.InstancedMesh(flags[0].geometry, paintMat, flags.length);
    flags.forEach((m, i) => { m.updateMatrix(); all.setMatrixAt(i, m.matrix); group.remove(m); });
    group.add(all);
  }

  /* stream stones: a ragged line down each bank plus a few midstream, returned so the water can foam round them */
  const R = rng(17), stones = [], foam = [];
  for (let z = 17; z > -46; z -= 0.75) {
    for (const side of [-1, 1]) {
      if (R() < 0.28) continue;
      const x = streamX(z) + side * (streamHalf(z) + R() * 1.1 - 0.15), s = 0.12 + Math.pow(R(), 2.4) * 0.62;
      if (Math.abs(z) < 2.2 || within(x, z, 0.5)) continue;
      stones.push([x, Math.max(-0.02, height(x, z)) + s * 0.1, z + R() * 0.5, s]);
    }
  }
  for (const [dx, z, s] of [[-2.6, 6.5, 0.55], [-1.7, 7.1, 0.3], [3.1, 3.6, 0.42], [-3.4, -7.4, 0.3], [-3.0, -9, 0.4], [2.4, -13, 0.34], [-0.8, -19, 0.55], [1.9, -27, 0.5], [-2.2, 12.5, 0.36], [3.6, 8.2, 0.22]]) {
    const x = streamX(z) + dx;
    stones.push([x, -0.02, z, s]);
    foam.push(new THREE.Vector3(x, z, s));
  }
  for (const [x, z, s] of [[-6.6, 1.9, 0.5], [-5.9, -2.1, 0.62], [6.3, 2.0, 0.6], [6.8, -2.2, 0.4], [-7.4, -2.4, 0.3]]) stones.push([x, height(x, z) + s * 0.15, z, s]);

  /* the water breaks round the foot of the mill wheel, and where its buckets pour out */
  const mill = STATIONS.find((s) => s.id === 'projects'), turn = (mill.turn * Math.PI) / 180;
  foam.unshift(new THREE.Vector3(mill.x - 2.4 * Math.cos(turn) + 1.6 * Math.sin(turn), mill.z + 2.4 * Math.sin(turn) + 1.6 * Math.cos(turn), 0.34));
  const byMill = (x, z) => [mill.x + x * Math.cos(turn) + z * Math.sin(turn), mill.z - x * Math.sin(turn) + z * Math.cos(turn)];
  foam.unshift(new THREE.Vector3(...byMill(-3.5, 1.5), 0.30));
  for (const [x, z, s] of [[-4.55, 2.7, 0.42], [-4.62, 1.95, 0.34], [-4.6, 1.25, 0.46], [-4.15, 0.66, 0.36], [-3.45, 0.55, 0.3], [-1.75, 0.5, 0.34], [-1.1, 0.62, 0.3]]) { const [X, Z] = byMill(x, z); stones.push([X, 0.16, Z, s]); }
  /* and a flat stone beside it for the fox */
  const perch = [mill.x + 3.55 * Math.cos(turn) + 1.75 * Math.sin(turn), mill.z - 3.55 * Math.sin(turn) + 1.75 * Math.cos(turn)];
  stones.push([perch[0], 0.02, perch[1], 0.8]);
  foam.push(new THREE.Vector3(...perch, 0.62));

  const o = new THREE.Object3D();
  for (let k = 0; k < 4; k++) {
    /* stretch by stretch along the stream, so those out of sight cost nothing */
    const all = stones.filter((_, i) => i % 4 === k).map((s) => [...s, (R() - 0.5) * 0.3, R() * 6.3, (R() - 0.5) * 0.3]), stretch = (s) => Math.floor(s[2] / 16);
    for (const part of new Set(all.map(stretch))) {
    const list = all.filter((s) => stretch(s) === part);
    const inst = new THREE.InstancedMesh(mesh(gltf, `rock_${k}`, paintMat).geometry, paintMat, list.length);
    list.forEach(([x, y, z, s, a, b, c], i) => {
      o.position.set(x, y, z);
      o.scale.setScalar(s);
      o.rotation.set(a, b, c);
      o.updateMatrix();
      inst.setMatrixAt(i, o.matrix);
    });
    group.add(inst);
    }
  }

  /* each place has its own tree behind it, clear of the view in */
  const behind = (id, across, back) => {
    const s = STATIONS.find((k) => k.id === id), a = (s.turn * Math.PI) / 180;
    return [s.x + Math.cos(a) * across - Math.sin(a) * back, s.z - Math.sin(a) * across - Math.cos(a) * back];
  };
  const trees = [
    ['tree_broad', -14.5, -8, 0.4, 1.05, 'green', 1],
    ['tree_blossom_a', -10.6, 8.2, 3.6, 0.95, 'pink', 1],
    ['tree_blossom_a', ...behind('about', -4.5, 10), 1.3, 0.95, 'pink', 1],
    ['tree_blossom_a', ...behind('projects', 4.4, 6.2), 2.4, 0.95, 'pink', 0.9],
    ['tree_broad', ...behind('projects', -6, 4), 5.0, 0.6, 'green', 0.7],
    ['tree_broad', ...behind('games', 2.4, 5), 2.6, 0.85, 'green', 0.9],
    ['tree_blossom_b', ...behind('blogs', -3.5, 11), 0.8, 1.15, 'pale', 0.6],
    ['tree_blossom_b', ...behind('skills', -5.5, 4.2), 2.2, 1.2, 'pink', 0.7],
    ['tree_blossom_a', ...behind('skills', 5.6, 3.4), 4.1, 1.05, 'pink', 0.7],
    ['tree_blossom_b', ...behind('contact', 5.0, 4.5), 5.2, 1.2, 'pink', 0.7],
    ['tree_broad', 22, -36, 2.0, 0.72, 'green', 0.4],
    ['tree_broad', -23.5, -38, 4.0, 0.85, 'gold', 0.35],
    ['tree_blossom_b', 19.5, 1.5, 4.4, 1.0, 'pale', 0.6],
  ];
  /* pots, window boxes and the arbor: leaves at the foot of every bunch, flowers standing in it (src/life.js grows those) */
  const potted = [], greens = [], spotOf = (id, x, y, z) => {
    const [px, pz] = behind(id, x, -z);
    return new THREE.Vector3(px, footing(STATIONS.find((k) => k.id === id)) + y, pz);
  };
  const G = rng(91), homeOf = (x, y, z) => new THREE.Vector3(HOUSE.x + x * Math.cos(-0.5) + z * Math.sin(-0.5), house.y + y, HOUSE.z - x * Math.sin(-0.5) + z * Math.cos(-0.5));
  const bunch = (at, x, y, z, wide, deep, n, tall = 0.2) => {
    for (let i = 0; i < n; i++) potted.push({ p: at(x + (G() - 0.5) * wide, y, z + (G() - 0.5) * deep), tall: tall * (0.6 + G() * 0.7), kind: [0, 1, 2, 3, 1, 3][Math.floor(G() * 6)], spin: G() });
    for (let i = 0, m = Math.max(3, Math.round(wide / 0.13)); i < m; i++) {
      const p = at(x + ((i + 0.5) / m - 0.5) * wide, y + 0.035, z + (G() - 0.5) * deep * 0.5);
      greens.push({ p, r: Math.max(0.1, deep * 0.5), mass: p, massR: 0.2, kind: 'green', lod: 1, leaf: 0.17, n: Math.round(14 * detail) + 4, tree: -1 });
    }
  };
  const near = (id) => (x, y, z) => spotOf(id, x, y, z);
  bunch(near('projects'), 1.3, 0.52, 1.5, 2.1, 0.2, 34, 0.2);
  bunch(near('games'), 2.5, 0.52, 0.85, 0.34, 0.34, 13, 0.3);
  bunch(near('contact'), -2.75, 0.52, 0.1, 0.42, 0.42, 17, 0.3);
  for (const x of [-2.25, 2.25]) bunch(homeOf, x, 0.84, 2.77, 1.05, 0.2, 14, 0.18);
  /* vines along the beams, and wisteria hanging from them in long tassels */
  const vines = [[], []];
  for (let x = -3.95; x < 4; x += 0.27) for (const z of [0.12, -0.24, -0.62]) {
    const p = spotOf('skills', x + (G() - 0.5) * 0.2, 4.5 + G() * 0.14 + Math.sin(x * 2.1) * 0.04, z + (G() - 0.5) * 0.16);
    vines[x < 0 ? 0 : 1].push({ p, r: 0.24, mass: p.clone().setY(p.y - 0.15), massR: 0.45, kind: 'green', lod: 1, leaf: 0.30, n: Math.round(11 * detail) + 4, tree: -1 });
  }
  for (let i = 0; i < 46; i++) {
    const x = -3.85 + i * 0.171 + (G() - 0.5) * 0.1, edge = Math.abs(x) > 2.95, long = edge ? 0.6 + G() * 0.75 : 0.16 + G() * 0.24, z = 0.1 + G() * 0.24, steps = Math.ceil(long / 0.085);
    for (let k = 0; k < steps; k++) {
      const f = k / steps, p = spotOf('skills', x + Math.sin(k * 0.7 + i) * 0.012, 4.34 - f * long, z);
      vines[x < 0 ? 0 : 1].push({ p, r: 0.085 * (1 - f * 0.72), mass: p.clone().setY(4.9), massR: 1.1, kind: 'wisteria', lod: 1, leaf: 0.19 * (1 - f * 0.55), n: Math.round(5 * detail) + 3, tree: -1 });
    }
  }
  const clumps = [];
  for (const [tree, [name, x, z, ry, s, kind, lod]] of trees.entries()) {
    const y = height(x, z) - 0.1;
    put(name, x, z, { y, ry, s });
    const c = Math.cos(ry), n = Math.sin(ry);
    const at = (ax, ay, az) => new THREE.Vector3(x + (ax * c + az * n) * s, y + ay * s, z + (-ax * n + az * c) * s);
    for (const [cx, cy, cz, r, mx, my, mz, mr] of anchors[name]) clumps.push({ p: at(cx, cy, cz), r: r * s, mass: at(mx, my, mz), massR: mr * s, kind, lod: lod * detail, tree });
  }
  for (const i of trees.keys()) { await breath(); group.add(clumpFoliage(clumps.filter((c) => c.tree === i), i)); }   /* tree by tree, so those out of sight cost nothing */
  for (const [i, list] of [greens.slice(0, 16), greens.slice(16), ...vines].entries()) { await breath(); group.add(clumpFoliage(list, 50 + i)); }
  return { group, foam, clumps, potted };
}

export const onPath = (x, z) => Math.abs(x) > 5.6 && pathDist(x, z) < 0.85;
export const onLand = (x, z) => shore(x, z) > 0.62;
