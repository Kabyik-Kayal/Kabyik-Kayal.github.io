/* How things hang. Each wind bell is a weight on a string tied to a real pole of the arbor (or, on a narrow screen, to the
   strip above it), with its paper strip swinging below it in turn: gravity pulls, strings keep their length, and
   neighbours knock into each other and pass the blow on. Lanterns, tickets and the boards on the bridge are single
   pendulums. Lengths are in the layout's own units, `unit` metres each. */
const STEP = 1 / 120, WORK = 8;

/* ---- wind bells ---- */
/* part.tie: [x, y] where its string is tied, or part.under: the bell whose strip it is tied to */
export function bells(parts, unit, post) {
  const g = 9.8 / unit, all = parts.map((p) => {
    const top = p.under ? 0 : p.tie[1] - p.home.y, rod = p.bell + p.h;
    return { p, rod, string: p.under ? p.under.home.y - p.under.bell - p.under.h - p.home.y : top, mid: (p.bell + p.h / 2) / rod,
      x: p.home.x, y: p.home.y, u: p.home.x, v: p.home.y - rod, x0: 0, y0: 0, u0: 0, v0: 0, a: 0, b: 0, c: 0, d: 0, twist: 0, spin: 0 };   /* x, y: the bell's hook; u, v: the foot of its strip */
  });
  const of = new Map(all.map((k) => [k.p, k]));
  all.forEach((k) => (k.up = k.p.under && of.get(k.p.under)));
  const pairs = [];
  for (const k of all) {
    const next = all.filter((o) => o.p.home.x > k.p.home.x && Math.abs(o.p.home.y - k.p.home.y) < k.p.h * 0.6).sort((o, q) => o.p.home.x - q.p.home.x)[0];
    if (next) pairs.push([k, next]);
  }
  const rest = () => all.forEach((k) => { k.x = k.p.home.x; k.y = k.p.home.y; k.u = k.x; k.v = k.y - k.rod; k.a = k.b = k.c = k.d = k.twist = k.spin = 0; });
  let left = 0;

  /* keep a rod its length; wa, wb: how readily each end gives way */
  const tie = (ax, ay, bx, by, long) => { const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1e-6; return [(dx * (d - long)) / d, (dy * (d - long)) / d]; };
  const across = (k, d) => { k.u += d; k.x += d * 0.35; };
  function step(t, gust) {
    const keep = Math.exp(-0.95 * STEP);
    for (const k of all) {
      const blow = gust(k.p.home.x * unit * 0.5, t), wind = g * (0.034 * blow + 0.006 * Math.sin(t * 1.7 + k.p.phase) + 0.012 * blow * Math.sin(t * 4.3 + k.p.phase * 2));
      k.x0 = k.x; k.y0 = k.y; k.u0 = k.u; k.v0 = k.v;
      k.a = (k.a + wind * 0.45 * STEP) * keep; k.b = (k.b - g * STEP) * keep;
      k.c = (k.c + wind * 1.25 * STEP) * keep; k.d = (k.d - g * STEP) * keep;
      k.x += k.a * STEP; k.y += k.b * STEP; k.u += k.c * STEP; k.v += k.d * STEP;
      k.spin += (-16 * k.twist - 1.1 * k.spin + 1.6 * blow * Math.sin(t * 1.3 + k.p.phase * 2) + 0.25 * Math.sin(t * 0.9 + k.p.phase)) * STEP;   /* the string winds up, and unwinds */
      k.twist += k.spin * STEP;
    }
    for (let n = 0; n < (all[0].up || all.some((k) => k.up) ? WORK * 3 : WORK); n++) {
      for (const k of all) {
        let [dx, dy] = k.up ? tie(k.up.u, k.up.v, k.x, k.y, k.string) : tie(k.p.tie[0], k.p.tie[1], k.x, k.y, k.string);
        if (k.up) { k.up.u += dx * 0.5; k.up.v += dy * 0.5; dx *= 0.5; dy *= 0.5; }
        k.x -= dx; k.y -= dy;
        [dx, dy] = tie(k.x, k.y, k.u, k.v, k.rod);
        k.x += dx * 0.4; k.y += dy * 0.4; k.u -= dx * 0.6; k.v -= dy * 0.6;
      }
      for (const [k, o] of pairs) {
        const over = k.x + (k.u - k.x) * k.mid + k.p.w / 2 + 1.5 - (o.x + (o.u - o.x) * o.mid - o.p.w / 2);
        if (over > 0) { across(k, -over / 2); across(o, over / 2); }
      }
      if (post) for (const k of all) {   /* the posts at either end */
        const at = k.x + (k.u - k.x) * k.mid, over = Math.abs(at) + k.p.w / 2 - post;
        if (over > 0) across(k, -Math.sign(at) * over);
      }
    }
    for (const k of all) { k.a = (k.x - k.x0) / STEP; k.b = (k.y - k.y0) / STEP; k.c = (k.u - k.u0) / STEP; k.d = (k.v - k.v0) / STEP; }
  }

  return {
    all,
    run(t, dt, gust, quiet) {
      if (quiet) rest();
      else for (left = Math.min(left + dt, 0.07); left >= STEP; left -= STEP) step(t - left, gust);
      for (const k of all) {
        k.p.holder.position.set(k.x, k.y, k.p.home.z);
        k.p.holder.rotation.set(0, k.twist, Math.atan2(k.u - k.x, k.y - k.v), 'ZYX');
      }
    },
    /* the two ends of a bell's string */
    ends: (k) => [k.up ? k.up.u : k.p.tie[0], k.up ? k.up.v : k.p.tie[1], k.x, k.y],
    /* a push, in metres a second */
    push(p, speed) { const k = of.get(p); if (k) { const most = Math.abs(speed) / unit; k.c = Math.max(-most, Math.min(most, k.c + speed / unit)); k.a += (speed / unit) * 0.3; k.spin += speed * 1.5; } },
  };
}

/* ---- one weight on one string, `long` metres ---- */
export function swinging(long) {
  const w = Math.sqrt(9.8 / long);
  return {
    a: 0, v: 0,
    run(t, dt, wind) {
      for (let left = Math.min(dt, 0.07); left > 0; left -= STEP) { const h = Math.min(STEP, left); this.v += (w * w * (wind - Math.sin(this.a)) - 0.9 * this.v) * h; this.a += this.v * h; }
    },
    push(angle) { this.v += angle * w; },
  };
}
