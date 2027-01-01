/* The valley's sounds: recordings of water, wings and birds, and bells, wind and paper made on the spot; silent when the sound switch is off or before the first click. */
let audio = null, touched = false, out = null, noise = null;
/* a finger may start sound only as it lifts, a mouse as it presses: both are tried */
for (const name of ['pointerdown', 'pointerup']) addEventListener(name, () => { touched = true; if (!audio) setTimeout(context); else if (audio.state === 'suspended') context(); }, { capture: true });
addEventListener('keydown', () => (touched = true), { capture: true });
const any = (a, b) => a + Math.random() * (b - a);

/* read as a page, the valley is out of earshot */
const page = document.documentElement.classList;
const heed = () => { const away = page.contains('plain') || document.hidden; if (audio && away !== (audio.state === 'suspended')) away ? audio.suspend() : touched && audio.resume(); };
new MutationObserver(heed).observe(document.documentElement, { attributeFilter: ['class'] });
document.addEventListener('visibilitychange', heed);   /* nor does the stream run on behind another tab */

function context() {
  if (page.contains('plain')) return null;
  if (!touched || !window.valley.sound?.()) return null;
  if (!audio) {
    audio = new AudioContext();
    /* everything passes through the open air: a little of each sound comes back, late and soft, off the slopes */
    out = audio.createGain();
    const limit = audio.createDynamicsCompressor(), far = audio.createConvolver(), wet = audio.createGain(), n = Math.ceil(audio.sampleRate * 1.3), echo = audio.createBuffer(2, n, audio.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = echo.getChannelData(c);
      for (let i = 0, low = 0; i < n; i++) { const k = i / n; low += (Math.random() * 2 - 1 - low) * (0.42 - 0.36 * k); d[i] = low * (1 - k) ** 3.2 * Math.min(1, i / 500); }
    }
    far.buffer = echo;
    wet.gain.value = 0.5;
    out.connect(limit);
    out.connect(far).connect(wet).connect(limit);
    limit.connect(audio.destination);
    /* four seconds of soft noise, the same stuff for splashes, feathers and wind */
    noise = audio.createBuffer(1, audio.sampleRate * 4, audio.sampleRate);
    const d = noise.getChannelData(0), fade = audio.sampleRate * 0.5;
    for (let i = 0, a = 0, b = 0, c = 0; i < d.length + fade; i++) {
      const w = Math.random() * 2 - 1;
      a = 0.997 * a + w * 0.03; b = 0.963 * b + w * 0.075; c = 0.57 * c + w * 0.26;
      const v = (a + b + c + w * 0.05) * 1.1, k = i - d.length;
      if (k < 0) d[i] = v; else d[k] = d[k] * Math.sqrt(k / fade) + v * Math.sqrt(1 - k / fade);   /* its end runs into its beginning */
    }
  }
  reel('valley');
  reel('fox');
  reel('water');
  if (audio.state === 'suspended') audio.resume();
  return audio;
}
/* a note: pitch and loudness given as [moment, value] pairs */
function note(shape, pitch, loud, delay = 0, to = out) {
  const t = audio.currentTime + delay, o = audio.createOscillator(), g = audio.createGain();
  o.type = shape;
  pitch.forEach(([s, f], i) => (i ? o.frequency.exponentialRampToValueAtTime(f, t + s) : o.frequency.setValueAtTime(f, t + s)));
  g.gain.setValueAtTime(0.00001, t);
  loud.forEach(([s, v]) => g.gain.linearRampToValueAtTime(v, t + s));
  o.connect(g).connect(to);
  o.start(t);
  o.stop(t + loud.at(-1)[0] + 0.02);
}
/* a breath of noise through a filter */
function puff(type, freq, q, loud, delay = 0, to = out) {
  const t = audio.currentTime + delay, s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
  s.buffer = noise;
  f.type = type;
  freq.forEach(([k, v], i) => (i ? f.frequency.exponentialRampToValueAtTime(v, t + k) : f.frequency.setValueAtTime(v, t + k)));
  f.Q.value = q;
  g.gain.setValueAtTime(0, t);
  loud.forEach(([k, v]) => g.gain.linearRampToValueAtTime(v, t + k));
  s.connect(f).connect(g).connect(to);
  s.start(t, Math.random() * 3);
  s.stop(t + loud.at(-1)[0] + 0.05);
}

export function ring(freq, delay = 0, loud = 1) {
  if (!context()) return;
  [1, 2.76, 5.4].forEach((m, i) => {
    const long = 1.8 / (i + 1), top = (0.06 * loud) / (i + 1) ** 2;
    note('sine', [[0, freq * m]], [[0.008, top], [long * 0.25, top * 0.35], [long * 0.6, top * 0.08], [long, 0]], delay);
  });
}

/* Recordings of the real things, one after another in a single file: where each begins, and how long it is (seconds).
   All from freesound.org, given to the public domain (CC0) by the people who made them:
   a bird taking off (Ambient-X, 682534), a cockatiel's wings (todorrobot, 714210), hands slapping water (N-RAZM, 390391),
   a fish jumping (paulprit, 507091), a mallard (WavJunction.com, 456770), sparrows (Kimskell, 628951).
   The fox has a file of its own, its cries raised and drawn out from a laugh (Reitanna, 323704) and a small furry
   creature's purr (Sol5, 447062). The running water too: two small brooks laid together (andrew1280, 728092, and
   hoshisato, 853672) and a mill wheel turning (Berwitz, 263583), each joined end to beginning */
const TAPE = {
  wings: [0.1, 1.78], launch: [2.03, 0.46], launch2: [2.64, 0.305], splashA: [3.095, 0.623],
  splashB: [3.868, 0.742], splashC: [4.76, 0.876], rise: [5.786, 0.88], stir: [6.816, 3.9],
  quack0: [10.866, 0.374], quack1: [11.39, 0.37], quack2: [11.91, 0.374], quack3: [12.434, 0.392],
  quack4: [12.976, 0.379], quack5: [13.505, 0.37], chirp0: [14.024, 0.23], chirp1: [14.404, 0.26],
  chirp2: [14.814, 0.26], chirp3: [15.224, 0.24], chirp4: [15.614, 0.28], chirp5: [16.044, 0.28],
};
const CRIES = { kyu: [0.1, 0.244], kyukyu: [0.504, 0.406], mrrp: [1.07, 0.308], mrrpkyu: [1.538, 0.533] };
const tapes = {};   /* each file: on its way, then its sound, or null if it could not be had */
function reel(file) {
  if (!(file in tapes)) tapes[file] = fetch(new URL(`../sound/${file}.mp3`, import.meta.url)).then((r) => r.arrayBuffer()).then((b) => audio.decodeAudioData(b)).catch(() => null).then((b) => (tapes[file] = b));
  return tapes[file];
}
/* play one of them. rate: higher and quicker, or deeper and slower; from: where in it to begin; side: -1 left to 1 right */
function play(name, loud = 1, how = {}, late = false) {
  const { rate = 1, delay = 0, side = 0, from = 0, long = 0, dull = 0, fall = 0 } = how;
  if (!context()) return;
  const cry = CRIES[name], tape = reel(cry ? 'fox' : 'valley');
  if (!(tape instanceof AudioBuffer)) {   /* the very first one waits a moment for the tape */
    const asked = performance.now();
    if (!late) tape?.then(() => performance.now() - asked < 700 && play(name, loud, how, true));
    return;
  }
  const [start, all] = cry || TAPE[name], length = Math.min(long || all, all - from), t = audio.currentTime + delay, end = t + length / rate;
  const s = audio.createBufferSource(), g = audio.createGain(), pan = audio.createStereoPanner();
  s.buffer = tape;
  s.playbackRate.value = rate;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(loud, t + (from || long ? 0.07 : 0.003));
  if (fall) g.gain.linearRampToValueAtTime(loud * (1 - fall), end - 0.05);   /* going away */
  else g.gain.setValueAtTime(loud, Math.max(t + 0.08, end - (long ? 0.3 * length : 0.03)));
  g.gain.linearRampToValueAtTime(0, end);
  pan.pan.value = Math.max(-0.7, Math.min(0.7, side));
  let last = s;
  if (dull) { const f = audio.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = dull; last = s.connect(f); }
  last.connect(g).connect(pan).connect(out);
  s.start(t, start + from, length);
}
const one = (...names) => names[Math.floor(Math.random() * names.length)];

/* a fish breaks the surface going up, and lands a moment later */
export function surface(size = 1, side = 0) {
  play('rise', 0.55 * size, { rate: any(1.0, 1.2), side });
}
export function plop(size = 1, side = 0) {
  play(one('splashA', 'splashB', 'splashC'), 0.6 * size, { rate: any(0.78, 0.95) / size ** 0.3, side, dull: 5200 });
}
/* water stirred, running off, dripping */
export function trickle(long = 0.6, loud = 1, pitch = 1) {
  const all = TAPE.stir[1], need = Math.min(all, long + 0.5);
  play('stir', 0.42 * loud, { rate: pitch * any(0.95, 1.05), from: Math.random() * (all - need), long: need, dull: 6500 });
}
/* a page turning */
export function rustle() {
  if (!context()) return;
  puff('bandpass', [[0, 1500], [0.20, 3600], [0.34, 2200]], 0.6, [[0.05, 0.035], [0.12, 0.014], [0.20, 0.05], [0.36, 0]]);
  puff('highpass', [[0, 4200]], 0.3, [[0.16, 0.002], [0.23, 0.016], [0.30, 0]]);
}

/* a duck speaks up: a few of her quacks, the first the loudest */
export function quack(times = 3, side = 0) {
  const first = Math.floor(Math.random() * 6), rate = any(0.97, 1.06);
  for (let i = 0, at = 0; i < times; i++) { play(`quack${(first + i) % 6}`, 0.62 * 0.78 ** i, { rate: rate * any(0.98, 1.02), delay: at, side }); at += any(0.27, 0.36); }
}

/* small birds call as they go: each kind (the numbers are those in birds.js) at its own pitch */
export function chirp(kind = 0, side = 0) {
  const rate = [1.0, 1.12, 1.3, 1.18, 1.42][kind] || 1, times = [2, 1, 2, 3, 3][kind] || 2;
  for (let i = 0, at = any(0, 0.08); i < times; i++) { play(`chirp${Math.floor(Math.random() * 6)}`, 0.5 * 0.85 ** i, { rate: rate * any(0.97, 1.04), delay: at, side }); at += any(0.17, 0.3); }
}
/* wings: two or three hard beats to leave the perch, then the quick whirr going away */
export function flutter(size = 1, side = 0) {
  const rate = any(1.12, 1.3) / size;
  play(one('launch', 'launch2'), 0.5, { rate: rate * 0.95, side: side * 0.6, dull: 8000 });
  play('wings', 0.5, { rate, delay: 0.16, side, fall: 0.85 });
}
/* a small computed note that slides: the book's pages answer with it */
export function voice(from, to, long, loud = 0.06, shape = 'triangle', delay = 0) {
  if (context()) note(shape, [[0, from], [long, to]], [[long * 0.2, loud], [long * 0.6, loud * 0.5], [long, 0]], delay);
}

/* the fox when it is patted: one of its four small cries, never the same one twice running */
let cried = -1;
export function yip(side = 0) {
  cried = (cried + 1 + Math.floor(Math.random() * 3)) % 4;
  play(['kyu', 'kyukyu', 'mrrp', 'mrrpkyu'][cried], 0.6, { rate: any(0.97, 1.05), side });
}

/* the wind you walk through: a low breath and the hiss of leaves, as strong as you are fast. Called every picture. */
let air = null;
export function wind(strength, side = 0) {
  if (!air) {
    if (strength < 0.02 || !context()) return;
    const s = audio.createBufferSource(), s2 = audio.createBufferSource(), low = audio.createBiquadFilter(), leaf = audio.createBiquadFilter(), g = audio.createGain(), h = audio.createGain(), pan = audio.createStereoPanner();
    s.buffer = s2.buffer = noise;
    s.loop = s2.loop = true;
    s2.playbackRate.value = 1.27;
    low.type = leaf.type = 'bandpass';
    low.Q.value = 0.8;
    leaf.Q.value = 0.55;
    g.gain.value = h.gain.value = 0;
    s.connect(low).connect(g).connect(pan);
    s2.connect(leaf).connect(h).connect(pan);
    pan.connect(out);
    s.start(0, 0);
    s2.start(0, 1.7);
    air = { low, leaf, g, h, pan, was: 0 };
  }
  const k = window.valley.sound?.() ? strength : 0;
  if (k === 0 && air.was === 0) return;
  air.was = k;
  const t = audio.currentTime, puffed = 0.85 + 0.15 * Math.sin(t * 2.1) * Math.sin(t * 0.83 + 1);
  air.g.gain.setTargetAtTime(0.16 * k * puffed, t, 0.10);
  air.h.gain.setTargetAtTime(0.05 * k * k * puffed, t, 0.16);
  air.low.frequency.setTargetAtTime(230 + 420 * k * puffed, t, 0.14);
  air.leaf.frequency.setTargetAtTime(1700 + 1500 * k * puffed, t, 0.2);
  air.pan.pan.setTargetAtTime(Math.max(-0.5, Math.min(0.5, side)), t, 0.2);
}

/* water that never stops: the stream, and the wheel of the mill. Each has a loudness, a side it comes from, and a speed.
   Called every picture; it begins once the visitor has touched the page. */
const RUNS = { stream: [0.5, 14], mill: [15.5, 13] }, runs = {};
export function flowing(name, loud, side = 0, speed = 1) {
  const on = touched && window.valley.sound?.() && !page.contains('plain');
  let r = runs[name];
  if (!r) {
    if (!on || !context()) return;
    const tape = reel('water');
    if (!(tape instanceof AudioBuffer)) return;
    const s = audio.createBufferSource(), g = audio.createGain(), pan = audio.createStereoPanner(), [from, long] = RUNS[name];
    s.buffer = tape;
    s.loop = true;
    s.loopStart = from;
    s.loopEnd = from + long;
    g.gain.value = 0;
    s.connect(g).connect(pan).connect(audio.destination);   /* past the echo, which would turn it to hiss */
    s.start(0, from + Math.random() * long);
    r = runs[name] = { s, g, pan };
  }
  const t = audio.currentTime;
  r.g.gain.setTargetAtTime(on ? loud : 0, t, on ? 0.35 : 0.08);
  r.pan.pan.setTargetAtTime(Math.max(-0.6, Math.min(0.6, side)), t, 0.3);
  r.s.playbackRate.setTargetAtTime(speed, t, 0.3);
}
