/* Brings the picture of the stream to life: the pages follow its bends, light runs down the water and breaks into rings
   round whatever floats in it or touches it, and petals drift by. The picture is a still of the valley itself, taken from
   straight above; the shapes of the stream and of its ripples are those of ../world/src/shared.js and water.js. */
(() => {
  const box = document.querySelector('.stream'), canvas = box.querySelector('.flow'), fallen = box.querySelector('.fallen');
  const plank = document.querySelector('h1'), pages = [...document.querySelectorAll('.adrift li')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const LEFT = -6.6, FOOT = -34.5, WIDE = 16;   /* the picture, in metres of the valley */
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const streamX = (z) => 2.6 * Math.sin(z * 0.085) * smooth(3, 16, Math.abs(z)) + 1.2 * Math.sin(z * 0.031 + 1) * smooth(10, 40, Math.abs(z));

  let long = 38.5, m = 100, cam = 1.4, W = 0, H = 0, afloat = [];
  const toX = (x) => W / 2 + (x - cam) * m, toY = (z) => H + (z - FOOT) * m;   /* valley to page */

  function lay() {
    W = box.clientWidth;
    const narrow = innerWidth < 900;   /* a narrow screen has a picture that reaches further up the valley */
    long = narrow ? 55 : 38.5;
    cam = narrow ? 0.7 : 1.4;
    m = narrow ? Math.max(46, W / 11) : W / 16;
    /* the room under the last page grows with the scale, so a long page may need a second look */
    for (let i = 0; i < 4; i++) {
      box.style.setProperty('--m', m.toFixed(2) + 'px');
      H = box.offsetHeight;
      if (H <= long * m) break;
      m = H / long + 0.5;
    }
    const top = box.getBoundingClientRect().top, things = [plank, ...pages];
    const at = things.map((e) => { let x = 0, y = 0; for (let p = e; p && p !== box; p = p.offsetParent) { x += p.offsetLeft; y += p.offsetTop; } return { x, y, w: e.offsetWidth, h: e.offsetHeight }; });
    const group = at.slice(1), from = Math.min(...group.map((a) => a.x)), to = Math.max(...group.map((a) => a.x + a.w));
    afloat = things.map((e, i) => {
      const a = at[i], z = FOOT - (H - a.y - a.h / 2) / m, room = Math.max(0, W / 2 - (to - from) / 2 - 10);
      const aside = Math.max(-room, Math.min(room, (streamX(z) - cam) * m));
      e.style.setProperty('--aside', aside.toFixed(1) + 'px');
      return [(a.x + a.w / 2 + aside - W / 2) / m + cam, z, a.w / 2 / m, a.h / 2 / m];
    });
    const src = `../world/img/stream${narrow ? '-small' : ''}-water.webp`;
    if (program && water.getAttribute('src') !== src) water.src = src;
    if (program) size();
  }

  /* ---- light on the water: only what the picture cannot have, laid over it ---- */
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  const N = pages.length + 1, RINGS = 8, rings = new Float32Array(RINGS * 4).fill(-100);
  let at = {}, share = 1, next = 0, ready = false;
  const water = new Image(), program = gl && (() => {
    const p = gl.createProgram();
    const add = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); };
    add(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }');
    add(gl.FRAGMENT_SHADER, `precision highp float;
      uniform float uTime, uM, uLong; uniform vec3 uFrom; uniform sampler2D uWater; uniform vec4 uPage[${N}], uRings[${RINGS}];
      float h12(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*(3.-2.*f); return mix(mix(h12(i), h12(i+vec2(1,0)), u.x), mix(h12(i+vec2(0,1)), h12(i+vec2(1,1)), u.x), u.y); }
      float streamX(float z){ return 2.6*sin(z*.085)*smoothstep(3.,16.,abs(z)) + 1.2*sin(z*.031+1.)*smoothstep(10.,40.,abs(z)); }
      float current(vec2 p){
        vec2 q = vec2(p.x - streamX(p.y), p.y);
        return vn(q*vec2(.85,1.25) - vec2(0.,uTime*.75))*.55 + vn(q*vec2(1.9,3.3) - vec2(uTime*.17,uTime*1.6))*.3 + vn(q*vec2(4.6,7.6) - vec2(-uTime*.3,uTime*2.6))*.15;
      }
      float touched(vec2 p){
        float h = 0.;
        for(int i=0;i<${N};i++){   /* water lapping at the edges of a page, loosening into the current */
          vec2 d = p - uPage[i].xy, b = abs(d) - uPage[i].zw + .5; if(max(b.x,b.y) > 1.5) continue;
          float r = length(max(b,0.)) + min(max(b.x,b.y),0.) - .5 + (vn(p*1.7 + float(i)*9. - vec2(0.,uTime*.35)) - .5)*.34;
          float lap = smoothstep(.34,.74, vn(p*1.3 + float(i)*5. + vec2(uTime*.12,-uTime*.3)));
          h += sin(r*15. - uTime*2.2 + float(i))*exp(-max(r,0.)*4.2)*.085*lap;
        }
        for(int i=0;i<${RINGS};i++){
          float age = uTime - uRings[i].z; if(age > 3.2) continue;
          float r = length(p - uRings[i].xy) - age*1.15;
          h += sin(r*15.)*exp(-r*r*(9./(.4+age)))*exp(-age*1.25)*uRings[i].w;
        }
        return h;
      }
      void main(){
        vec2 p = vec2(uFrom.x + gl_FragCoord.x/uM, uFrom.y - gl_FragCoord.y/uM);
        float wet = texture2D(uWater, vec2((p.x - ${LEFT.toFixed(1)})/${WIDE.toFixed(1)}, 1. + (p.y - ${FOOT.toFixed(1)})/uLong)).r;
        if(wet < .02){ gl_FragColor = vec4(0.); return; }
        float e = .05;
        float s = (current(p + vec2(0.,e)) - current(p))/e*.026;
        float t0 = touched(p); vec2 t = vec2(touched(p + vec2(e,0.)) - t0, touched(p + vec2(0.,e)) - t0)/e*.026;
        vec3 col = vec3(.20,.27,.32)*.62*smoothstep(.014,.046,s);
        col += vec3(.24,.30,.33)*smoothstep(.014,.085,max(t.y - t.x*.6, 0.));
        float dark = .10*smoothstep(.02,.09,max(t.x*.6 - t.y, 0.));
        gl_FragColor = vec4(col, dark)*wet;   /* light is added, the back of a ring darkens */
      }`);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(gl.getAttribLocation(p, 'a'));
    gl.vertexAttribPointer(gl.getAttribLocation(p, 'a'), 2, gl.FLOAT, false, 0, 0);
    for (const u of ['uTime', 'uM', 'uLong', 'uFrom', 'uWater', 'uPage', 'uRings']) at[u] = gl.getUniformLocation(p, u);
    water.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, water);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      ready = true;
      if (calm.matches) draw(8, true);
    };
    return p;
  })();

  function size() {
    share = Math.min(1, Math.sqrt(3e6 / (W * H)), gl.getParameter(gl.MAX_TEXTURE_SIZE) / H);
    canvas.width = Math.round(W * share);
    canvas.height = Math.round(H * share);
    if (ready && calm.matches) draw(8, true);
  }
  /* only the part of the page that is on the screen */
  function draw(t, all) {
    if (!program || !ready) return;
    const h = canvas.height, top = all ? 0 : Math.max(0, scrollY * share - 80), foot = all ? h : Math.min(h, (scrollY + innerHeight) * share + 80);
    gl.viewport(0, 0, canvas.width, h);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, Math.floor(h - foot), canvas.width, Math.ceil(foot - top));
    gl.uniform1f(at.uTime, t);
    gl.uniform1f(at.uM, m * share);
    gl.uniform1f(at.uLong, long);
    gl.uniform3f(at.uFrom, cam - W / 2 / m, FOOT, 0);
    gl.uniform4fv(at.uPage, afloat.flat());
    gl.uniform4fv(at.uRings, rings);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const ring = (x, y, strength, t = now) => { rings.set([(x - W / 2) / m + cam, FOOT - (H - y) / m, t, strength], 4 * (next++ % RINGS)); };

  /* ---- petals ---- */
  const petals = Array.from({ length: 16 }, (_, i) => {
    const e = document.createElement('i'), r = (k) => { const s = Math.sin(i * 91.7 + k * 47.3) * 43758.5; return s - Math.floor(s); };
    fallen.append(e);
    return { e, side: (r(1) - 0.5) * 7.4, start: r(2), pace: 0.5 + r(3) * 0.35, turn: r(4) * 360, spin: (r(5) - 0.5) * 50, size: 0.75 + r(6) * 0.5 };
  });
  const carry = (t) => {
    const way = H / m + 1;
    for (const p of petals) {
      const z = FOOT - way + ((p.start * way + t * p.pace) % (way + 0.5)), x = streamX(z) + p.side + 0.25 * Math.sin(t * 0.6 + p.turn);
      p.e.style.transform = `translate(${toX(x).toFixed(1)}px, ${toY(z).toFixed(1)}px) rotate(${(p.turn + t * p.spin).toFixed(1)}deg) scale(${p.size.toFixed(2)})`;
    }
  };

  let now = 8, last = 0, before = 0;
  const loop = (ms) => {
    if (calm.matches) return;
    requestAnimationFrame(loop);
    if (ms - last < 31) return;   /* thirty times a second is plenty for slow water */
    now += Math.min(0.1, (ms - last) / 1000);
    last = ms;
    carry(now);
    draw(now);
  };
  const begin = () => { if (calm.matches) { carry(now); draw(now, true); } else requestAnimationFrame(loop); };

  addEventListener('pointerdown', (e) => { if (!e.target.closest('a')) ring(e.pageX, e.pageY, 0.6); });
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && now - before > 0.22 && !e.target.closest('a')) { before = now; ring(e.pageX, e.pageY, 0.3); } }, { passive: true });
  calm.addEventListener('change', begin);

  lay();
  begin();
  new ResizeObserver(() => { if (box.clientWidth !== W || box.offsetHeight !== H) lay(); }).observe(box);
  document.fonts?.ready.then(lay);
})();
