/* The faces things show in the valley: paper and wood that carry words, and the words themselves, which are laid on last,
   over the finished picture, so that they stay crisp. A page can bend as it is turned, and lie wet on the water. */
import * as THREE from 'three';
import { material, NOISE_GLSL, LIGHT_GLSL, pen, inked } from './shared.js';

/* BEND: a leaf turning about its spine. Its slope runs evenly from uBend.x at the spine to uBend.y at its free edge; the
   corner nearest the reader goes ahead by uBend.z. Points come as (from the spine, 0, towards the reader).
   WAVE: a sheet riding on the stream, more or less (uAfloat).
   CURL: a sheet rolled up from its foot: how much of it is on the roll, how thick that is, and how high the sheet. */
const VERT = `out vec3 vW; out vec3 vN; out vec2 vUv;
#ifdef BEND
uniform vec4 uBend; uniform vec3 uLeaf;
#endif
#ifdef WAVE
uniform float uAfloat, uTime, uPhase;
#endif
#ifdef CURL
uniform vec3 uCurl;
#endif
void main(){ vec3 p = position, n = normal; vUv = uv;
  #ifdef BEND
  float ahead = smoothstep(-.35,1.,p.z/uLeaf.y), tip = clamp(uBend.y + uBend.z*ahead, 0., 3.14159), a = (tip-uBend.x)/uLeaf.x*p.x*.5, c = a < .001 ? 1. : sin(a)/a, f = uBend.x+2.*a;
  n = vec3(-sin(f), cos(f), 0.);
  p = vec3(p.x*c*cos(uBend.x+a), p.x*c*sin(uBend.x+a) + uBend.w, p.z) + n*uLeaf.z; n *= sign(uLeaf.z);
  #endif
  #ifdef WAVE
  vec2 q = uv*vec2(5.2,6.6) + uPhase; float s = uTime*1.5;
  float h = sin(q.x+s)*.5 + sin(q.y*.8-s*1.2+q.x*.4)*.5, e = pow(abs(uv.x*2.-1.)*abs(uv.y*2.-1.), 3.);
  p.z += (h*3.4 + e*13.)*uAfloat;
  n = normalize(vec3(-cos(q.x+s)*.13 - e*.9*sign(uv.x-.5), -cos(q.y*.8-s*1.2+q.x*.4)*.13 - e*.9*sign(uv.y-.5), 1.)*vec3(uAfloat,uAfloat,1.));
  #endif
  #ifdef CURL
  float turn = max(uCurl.x - (p.y+.5)*uCurl.z, 0.)/uCurl.y, r = uCurl.y*max(1.-.03*turn, .4);
  if(turn > 0.){ p.y = (uCurl.x - r*sin(turn))/uCurl.z - .5; p.z += uCurl.y - r*cos(turn); n = vec3(0., sin(turn)/uCurl.z, cos(turn)); }
  #endif
  vec4 w = modelMatrix*vec4(p,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*n);
  gl_Position = projectionMatrix*viewMatrix*w; }`;

export const timber = (map) => material(VERT,
  `uniform float uClipY; uniform sampler2D map; in vec3 vW; in vec3 vN; in vec2 vUv; out vec4 o;
  ${NOISE_GLSL}${LIGHT_GLSL}
  void main(){ if(vW.y < uClipY) discard;
    vec3 N = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
    vec3 c = paint(texture(map, vUv).rgb, N, vW, mix(1., shadowAt(vW + N*.03), .6));
    o = vec4(haze(c, vW), 1.); }`, { map: { value: map } }, { side: THREE.DoubleSide });

const shaped = (bend) => ({ [bend.uCurl ? 'CURL' : 'BEND']: 1 });
/* faces that carry words are lit gently and never thrown into shadow */
export const face = (map, lit = { value: 0 }, bend = null) => material(VERT,
  `uniform float uClipY, uLit; uniform vec3 uSun; uniform sampler2D map; in vec3 vW; in vec3 vN; in vec2 vUv; out vec4 o;
  void main(){ if(vW.y < uClipY) discard;
    float lit = smoothstep(-.2, .5, dot(normalize(vN), uSun));
    o = vec4(texture(map, vUv).rgb * mix(vec3(.91,.89,.96), vec3(1.02,1.,.96), lit)*(1. + uLit*.16), 1.);
    #ifdef CURL
    if(!gl_FrontFacing) o.rgb = vec3(.99,.95,.85)*mix(vec3(.66,.62,.72), vec3(1.03,1.,.95), smoothstep(-.5,.7, dot(normalize(-vN), uSun)));   /* its blank back, round the roll */
    #endif
  }`,
  { map: { value: map }, uLit: lit, ...bend }, bend ? { defines: shaped(bend), side: bend.uCurl ? THREE.DoubleSide : THREE.FrontSide } : {});

const OVER = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
/* shows only where this face is the nearest thing, give or take uNear_ */
const NEAREST = `uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar, uSlack;
  bool hidden(){ float w = 1./gl_FragCoord.w; return uNear*uFar/(uFar - texture(uDepth, gl_FragCoord.xy/uRes).r*(uFar-uNear)) < w - uSlack - fwidth(w); }`;
const seen = (post, slack) => ({ uDepth: post.uDepth, uRes: post.uRes, uNear: post.uNear, uFar: post.uFar, uSlack: { value: slack } });
export const laid = (post, map, bend = null) => material(VERT,
  `${NEAREST} uniform sampler2D map; in vec2 vUv; out vec4 o;
  #ifdef CURL
  uniform vec3 uCurl;
  #endif
  void main(){ if(hidden()) discard;
    #ifdef CURL
    if(vUv.y*uCurl.z < uCurl.x) discard;   /* rolled in */
    #endif
    o = texture(map, vUv, -.6); }`, { map: { value: map }, ...seen(post, bend && !bend.uCurl ? 0.0012 : 0.05), ...bend },
  { ...OVER, ...(bend ? { defines: shaped(bend), side: THREE.FrontSide } : {}) });

/* ---- a post as it drifts by: a printed sheet soaked by the stream. Taken up, it becomes the page (skin) to be read ---- */
const DAMP = `
  float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
  float nz(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*(3.-2.*f); return mix(mix(h1(i), h1(i+vec2(1,0)), u.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), u.x), u.y); }
  /* how wet: creeping in from every edge, most of all from the foot, where the water gathers */
  float damp(vec2 uv, float foot){ vec2 e = min(uv, 1.-uv)*vec2(1.,1.3); float n = nz(uv*7.)*.6 + nz(uv*19.)*.3;
    float d = smoothstep(.16,.0, min(e.x,e.y) - (n-.45)*.17); return max(d, smoothstep(foot, 0., uv.y - (n-.45)*.16)); }
  float tide(float d){ return smoothstep(.02,.16,d)*smoothstep(.42,.16,d); }
  vec3 soak(vec3 c, float d){ c = mix(c, c*vec3(.74,.80,.86), d*.85); return c*(1. - tide(d)*.13); }`;
/* (it still asks for every dot whether it is under water, spelled so that shared.js leaves it in: the film's light depends on it) */
export const drifting = (skin, poster, own) => material(VERT,
  `uniform float uClipY, uTime, uAfloat, uPhase, uWarm; uniform vec3 uSun; uniform sampler2D uSkin, uPoster; in vec3 vW; in vec3 vN; in vec2 vUv; out vec4 o; ${DAMP}
  void main(){ if(vW.y<uClipY) discard;
    vec3 N = normalize(vN), V = normalize(cameraPosition-vW); if(dot(N,V) < 0.) N = -N;
    vec3 c = mix(texture(uSkin, vUv).rgb, texture(uPoster, vUv).rgb, smoothstep(.35,.75,uAfloat));
    float d = damp(vUv, .10 + .10*uAfloat);
    c = soak(c, max(d, .30*uAfloat));
    c *= mix(vec3(.90,.91,.98), vec3(1.05,1.03,.98), smoothstep(-.1,.7,dot(N,uSun)))*(1. + uWarm*.10);
    /* a film of water runs over it, its edges drawn in light */
    vec2 q = vUv*vec2(3.1,4.1) + uPhase + vec2(uTime*.10, uTime*.16); float a = nz(q*1.7), b = nz(q*2.1 - uTime*.13);
    c += vec3(.80,.90,.86)*pow(1.-abs(a-b), 15.)*.20*uAfloat;
    vec3 M = normalize(N + vec3(a-.5, 0., b-.5)*.34);
    c += vec3(1.,.97,.88)*pow(max(dot(reflect(-V,M), normalize(vec3(uSun.x,.62,uSun.z))),0.), 42.)*.40*uAfloat;
    c = mix(c, vec3(.62,.86,.93), pow(1.-max(dot(M,V),0.),3.)*.34*uAfloat);
    o = vec4(min(c,1.), 1.); }`, { uSkin: { value: skin }, uPoster: { value: poster }, ...own }, { defines: { WAVE: 1 }, side: THREE.DoubleSide });

/* the same page held up to be read, its words on it: beads of water stand on the paper and bend what lies under them,
   now and then one grows too heavy and runs, and the sheet dries slowly from the top */
export const dripping = (post, skin, words, own) => material(VERT,
  `${NEAREST} uniform sampler2D uSkin, uWords; uniform float uTime, uAfloat, uPhase, uWet; uniform vec2 uSize; uniform vec3 uSun; in vec3 vN; in vec2 vUv; out vec4 o; ${DAMP}
  /* drop: which way its surface leans (xy), how much of it is here (z), its height (w) */
  vec4 bead(vec2 p, vec2 at, vec2 r){ vec2 d = (p-at)/r; float l = dot(d,d); if(l > 1.) return vec4(0.); float h = sqrt(1.-l); return vec4(d, smoothstep(1.,.72,l), h); }
  /* nothing stands where there is something to read: a picture is solid, lines of text are not */
  bool lettered(vec2 uv){ float a = max(textureLod(uWords, uv, 4.).a, textureLod(uWords, uv, 5.5).a); return a > .02 && a < .86; }
  void main(){ if(hidden()) discard;
    float show = smoothstep(.45,.08,uAfloat); if(show < .01) discard;
    vec2 p = vUv*uSize; vec4 b = vec4(0.);
    for(int k=0;k<3;k++){   /* standing beads, three sizes */
      float each = k==0 ? 46. : k==1 ? 25. : 13.; vec2 g = p/each + float(k)*7.3 + uPhase, id = floor(g), f = fract(g); float r = h1(id);
      float keep = k==0 ? .20 : k==1 ? .22 : .26; vec2 e = min(vUv,1.-vUv); keep *= mix(2.2,.75,smoothstep(.0,.20,min(e.x,e.y)));
      if(r > keep*uWet) continue;
      float s = .13 + .17*h1(id+3.); vec2 c = .32 + .36*vec2(h1(id+1.),h1(id+2.));
      if(lettered((id + c - float(k)*7.3 - uPhase)*each/uSize)) continue;
      vec4 n = bead(f, c, vec2(s, s*(1.05+.3*h1(id+5.))));
      if(n.w > b.w) b = n;
    }
    float trail = 0.;
    for(int k=0;k<7;k++){   /* and those that run */
      float i = float(k), t = uTime*(.050+.022*h1(vec2(i,2.))) + h1(vec2(i,uPhase))*5., n = floor(t), f = fract(t), lane = .05 + .90*h1(vec2(i*3.1+n, 9.+uPhase));
      float fall = f*f*(3.-2.*f)*.55 + f*.45, y = 1.04 - fall*1.10, x = lane + sin(y*23.+i*4.)*.005 + sin(y*7.+n)*.008;
      if(h1(vec2(i,n)) > uWet) continue;
      vec2 at = vec2(x,y)*uSize; float big = 3.1 + 2.1*h1(vec2(i,4.));
      vec4 n4 = bead(p, at, vec2(big, big*1.45)); if(n4.w > b.w) b = n4;
      float px = lane + sin(vUv.y*23.+i*4.)*.005 + sin(vUv.y*7.+n)*.008, up = (vUv.y-y)*uSize.y;
      trail = max(trail, smoothstep(big*.55, big*.15, abs(vUv.x-px)*uSize.x)*smoothstep(0.,8.,up)*exp(-up/95.));
      vec2 sp = vec2(px*uSize.x, (floor(p.y/9.)+.5)*9.);   /* what it leaves behind breaks into small beads */
      if(up > 10. && up < 170. && h1(vec2(floor(p.y/9.),i+n)) > .55 && !lettered(sp/uSize)){ vec4 m = bead(p, sp, vec2(1.1+.7*h1(vec2(floor(p.y/9.),i)))); if(m.w > b.w) b = m; }
    }
    vec2 uv = vUv - b.xy*b.z*b.w*vec2(7.5)/uSize*mix(1.,1.6,b.w) + vec2(trail*.0016, 0.);
    float d = damp(vUv, .17*uWet)*mix(.35,1.,uWet);
    vec3 c = texture(uSkin, uv).rgb; c = soak(c, d*.9); c *= 1. - trail*.07;
    vec4 w = texture(uWords, uv, -.6); c = c*(1.-w.a) + w.rgb*mix(1.,.97,d);
    /* a wet shine lies across the sheet, and every bead has its dark rim, its bright foot and its glint */
    float sheen = smoothstep(.10,.0,abs(vUv.x*.55+vUv.y*.5 - fract(uTime*.055+uPhase)*1.9 + .35 + (nz(vUv*5.)-.5)*.10)); c += vec3(.95,1.,1.)*sheen*.055*uWet*(.5+d);
    if(b.z > 0.){ float rim = smoothstep(.55,.05,b.w); c = mix(c, c*mix(vec3(.66,.74,.82), vec3(1.10,1.10,1.07), smoothstep(.75,-.75,b.y+b.x*.3)), b.z*(.42+.45*rim)); c += vec3(1.)*smoothstep(.30,.12,length(b.xy-vec2(-.34,.44)))*.95*b.z + vec3(.9,.97,1.)*smoothstep(.34,.0,length(b.xy-vec2(.28,-.52)))*.28*b.z; }
    vec2 rimmed = min(vUv,1.-vUv)*uSize; show *= smoothstep(.6,2.,min(rimmed.x,rimmed.y));
    o = vec4(min(c,1.)*show, show); }`, { uSkin: { value: skin }, uWords: { value: words }, ...seen(post, 0.05), ...own }, { ...OVER, defines: { WAVE: 1 } });

/* ---- a lantern of beaten metal with a mark and a name cut through it: only the fire inside lights them ---- */
export const pierced = (map, lit, phase) => material(
  `out vec3 vL; out vec3 vW; out vec3 vN; out vec3 vE; void main(){ vL = position; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal);
   vE = (inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz - position; gl_Position = projectionMatrix*viewMatrix*w; }`,
  `uniform float uClipY, uTime, uLit, uPhase; uniform sampler2D map; in vec3 vL; in vec3 vW; in vec3 vN; in vec3 vE; out vec4 o; ${NOISE_GLSL}${LIGHT_GLSL}
  const float R = .345, MID = -.545, TALL = .25;
  /* what is cut away at a spot of the wall: the drawing in front, rows of small holes all round */
  float cut(vec3 p, float lod){
    float ang = atan(p.x, p.z), v = (p.y-MID)/TALL; vec2 q = vec2(p.x/R*.5*.99+.5, v*.5+.5);
    float a = p.z > 0. && abs(v) < .98 ? smoothstep(.22, .62, textureLod(map, q, lod).r) : 0.;
    for(int s=0;s<2;s++){ float y = s==0 ? 1.13 : -1.13; vec2 c = vec2((fract(ang*15./6.28318)-.5)*.1445, (v-y)*TALL); a = max(a, smoothstep(.0235+.006*lod, .0195-.004*lod, length(c)*1.25)); }
    return a; }
  void main(){ if(vW.y < uClipY) discard;
    vec3 N = normalize(vN), V = normalize(vE), L = normalize(vec3(vL.x,0.,vL.z));
    float px = length(fwidth(vL))*.7, lod = clamp(log2(px/R*200.), 0., 5.);
    float a = cut(vL, lod);
    /* the sheet is as thick as a finger: look slantwise into a cut and its lit wall shows */
    vec3 in_ = vL - V*(.012/max(dot(V,L),.25)); float through = vL.y < MID-.02 ? 1. : cut(in_, lod);   /* the small letters stay whole */
    float flick = .93 + .05*sin(uTime*7.3+uPhase) + .04*sin(uTime*12.7+uPhase*2.3) + .03*sin(uTime*3.1+uPhase*1.7);
    float heart = exp(-dot((vL.xy-vec2(0.,MID-.04))*vec2(1.,.82), (vL.xy-vec2(0.,MID-.04))*vec2(1.,.82))*13.);
    vec3 fire = mix(vec3(1.,.74,.30), vec3(1.,.97,.76), heart*.9 + .1)*flick*(1. + uLit*.12);
    vec3 wall = vec3(.98,.56,.18)*flick;
    /* beaten bronze, warm where light leaks round the cuts */
    vec2 h = vec2(atan(vL.x,vL.z)*R, vL.y)*30.; vec2 id = floor(h); float dent = 9.; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 c = id+vec2(i,j); dent = min(dent, length(h-c-vec2(h12(c),h12(c+4.1)))); }
    vec3 alb = mix(vec3(.235,.15,.145), vec3(.285,.185,.165), smoothstep(.7,.1,dent)); alb = mix(alb, vec3(.20,.27,.29), smoothstep(.50,.72,fbm(h*.13+uPhase))*.55);
    vec3 c = paint(alb, N, vW, mix(.6,1.,shadowAt(vW+N*.03)));
    vec3 H = normalize(uSun + normalize(cameraPosition-vW)); c += vec3(1.,.88,.66)*pow(max(dot(N,H),0.), 24.)*.30;
    float leak = 0.; for(int i=0;i<6;i++){ float t = float(i)*1.047; leak += cut(vL + vec3(cos(t),sin(t),0.)*.030, 3.); } c += vec3(1.,.52,.16)*leak/6.*.55*flick*(1.+uLit*.5);
    c = mix(c, mix(wall, fire, through), a);
    o = vec4(min(haze(c, vW),1.), 1. - a*through*(.55 + .25*uLit)); }`, { map: { value: map }, uLit: lit, uPhase: { value: phase } });

/* the marquee's bulbs, blinking by turns */
export const bulbs = () => material(`void main(){ gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }`,
  `uniform float uTime, uOn; out vec4 o; void main(){ float k = smoothstep(-.3,.3,sin(uTime*3.2 + uOn*3.1416)); o = vec4(mix(vec3(.80,.50,.26), vec3(1.,.93,.66), k), 0.); }`, { uOn: { value: 0 } });

/* the page's own image with its name lettered underneath, as on a printed card; strip: how much of the height the name takes */
export function art(src, w, h, border, name, strip, size) {
  const c = document.createElement('canvas'), g = pen(c);
  c.width = w;
  c.height = h;
  g.fillStyle = '#f6ead0';
  g.fillRect(0, 0, w, h);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  const H = h - strip - border * 2, W = w - border * 2;
  /* as large as fits, over as many lines as it needs */
  const words = name.split(' '), rows = [], letter = () => {
    for (let px = size; px > 12; px -= 2) {
      g.font = `700 ${px}px "Kaisei Decol", Georgia, serif`;
      rows.length = 0;
      for (const word of words) {
        const last = rows[rows.length - 1];
        if (last && g.measureText(`${last} ${word}`).width < W * 0.96) rows[rows.length - 1] = `${last} ${word}`;
        else rows.push(word);
      }
      if (rows.length * px * 1.16 < strip && rows.every((r) => g.measureText(r).width < W * 0.96)) {
        g.fillStyle = '#43232b';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        rows.forEach((r, i) => g.fillText(r, w / 2, h - border * 0.6 - strip / 2 + (i - (rows.length - 1) / 2) * px * 1.16));
        break;
      }
    }
  };
  letter();
  inked(() => { g.fillStyle = '#f6ead0'; g.fillRect(0, border + H, w, h - border - H); letter(); t.needsUpdate = true; });
  const img = new Image();
  const ready = new Promise((done) => {
    img.onload = () => {
      const k = Math.max(W / img.width, H / img.height);
      g.drawImage(img, (img.width - W / k) / 2, 0, W / k, H / k, border, border, W, H);
      t.needsUpdate = true;
      done();
    };
    img.onerror = done;
  });
  img.src = src;
  return { map: t, ready };
}

/* a row of small lamps, lit by turns */
export const blink = () => material(
  `out vec3 vN; out vec3 vE; flat out float vOn; uniform float uTime; void main(){ vec4 w = modelMatrix*instanceMatrix*vec4(position,1.); vN = normal; vE = (inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
   float k = float(gl_InstanceID % 3); vOn = smoothstep(.1,.5, cos(uTime*2.6 - k*2.0944)); gl_Position = projectionMatrix*viewMatrix*w; }`,
  `in vec3 vN; in vec3 vE; flat in float vOn; out vec4 o; void main(){ float f = max(dot(normalize(vN), normalize(vE)),0.);
   vec3 c = mix(mix(vec3(.62,.34,.16), vec3(.90,.62,.32), f), mix(vec3(1.,.72,.30), vec3(1.,.97,.80), f), .25+.75*vOn); o = vec4(c, 0.); }`);
