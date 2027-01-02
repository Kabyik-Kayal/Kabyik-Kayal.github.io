/* Everything about the page that must work even if the 3D valley cannot: the walk position, navigation,
   plain view, music and the contact form. Loaded in the head, without imports. */
(() => {
  const root = document.documentElement;
  root.classList.add('js');
  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private browsing */ } },
  };
  const wantsPlain = new URLSearchParams(location.search).has('plain') || store.get('view') === 'plain';
  if (wantsPlain) root.classList.add('plain');

  /* the 3D script reads these; stop is a section index, fractional while travelling between two */
  const valley = (window.valley = { stop: 0, listeners: [] });
  const changed = () => valley.listeners.forEach((f) => f());

  let gone = false;   /* the graphics card let go of a valley that had worked: only a fresh start brings it back */
  window.valleyFailed = () => {
    root.classList.add('plain');
    valley.failed = true;
    const b = document.getElementById('view');
    if (b && !gone) b.hidden = true;
  };

  /* ---- the opening: washes of colour laid over the sketch, sky first and the near bank last ---- */
  const WASH = {   /* middle and width of each, in parts of the picture */
    wide: [[0.62, 0.14, 0.52], [0.24, 0.16, 0.56], [0.9, 0.24, 0.46], [0.60, 0.40, 0.44], [0.22, 0.42, 0.50], [0.86, 0.56, 0.46], [0.46, 0.66, 0.46], [0.13, 0.82, 0.48], [0.56, 0.92, 0.46], [0.90, 0.88, 0.50]],
    tall: [[0.66, 0.10, 0.9], [0.22, 0.20, 0.9], [0.82, 0.34, 0.8], [0.36, 0.42, 0.8], [0.76, 0.54, 0.8], [0.24, 0.62, 0.8], [0.62, 0.72, 0.8], [0.18, 0.84, 0.8], [0.80, 0.88, 0.8], [0.46, 0.96, 0.8]],
  };
  const opening = () => {
    const page = document.querySelector('.open');
    if (!page || root.classList.contains('plain')) return;
    const tall = innerWidth / innerHeight < 0.9, size = tall ? [973, 1081] : [1921, 1081], list = WASH[tall ? 'tall' : 'wide'];
    const k = Math.max(innerWidth / size[0], innerHeight / size[1]), W = size[0] * k, H = size[1] * k, left = (innerWidth - W) / 2, top = (innerHeight - H) / 2;
    const blots = list.map(([x, y, w], i) => [0.55, 1].map((part, late) => {   /* each spreads: a small blot, then the whole of it */
      const e = document.createElement('i'), s = w * W * part * 1.18, px = x * W - s / 2, py = y * H - s / 2;
      e.style.cssText = `left:${left + px}px;top:${top + py}px;width:${s}px;height:${s}px;background-size:${W}px ${H}px;background-position:${-px}px ${-py}px;--blot:url(${new URL(`world/img/open/blot-${(i + late) % 3}.webp`, document.baseURI).href})`;
      if (late) e.className = 'late';
      page.append(e);
      return e;
    }));
    const all = document.createElement('i');
    all.className = 'all';
    page.append(all);
    for (let i = 0; i < 14; i++) {
      const b = document.createElement('b'), t = 7 + (i * 2.7) % 5;
      b.style.cssText = `--x:${(i * 37) % 100 - 25}vw;--t:${t}s;--d:${-(i * 1.9) % t}s`;
      page.append(b);
    }
    let done = 0;
    /* how much has arrived, 0 to 1 */
    valley.arrived = (part) => {
      const n = Math.min(blots.length, Math.floor(part * blots.length + 0.001));
      while (done < n) { blots[done].forEach((e) => e.classList.add('on')); done++; }
    };
    valley.opened = () => {
      valley.arrived(1);
      all.classList.add('on');
      setTimeout(() => page.remove(), 3200);
    };
  };

  /* as soon as the page itself is read, not waiting for the 3D scripts to arrive */
  const begin = (f) => { const look = () => { if (document.readyState === 'loading') return; document.removeEventListener('readystatechange', look); f(); }; document.addEventListener('readystatechange', look); look(); };
  begin(() => {
    opening();
    const sections = [...document.querySelectorAll('main > section')];
    const links = [...document.querySelectorAll('.links a')];
    const view = document.getElementById('view');

    let ticking = false, current = null;
    /* reaching something with the keyboard walks you to it */
    sections.forEach((s, i) => s.addEventListener('focusin', (e) => {
      if (Math.round(valley.stop) !== i && e.target.matches(':focus-visible')) { valley.led = true; s.scrollIntoView({ behavior: 'instant' }); }
    }));

    /* Read as a page, the sections are short and the last ones can never reach the top of the window. So the one you asked
       for counts as the one you are at until you scroll away from it; otherwise it is the one a reading line crosses, and
       that line sinks to the foot of the window as the page runs out. */
    let asked = null, there = false;
    const ask = (i) => { asked = i; there = false; };
    const reading = (y, h) => {
      const last = document.documentElement.scrollHeight - h, top = (i) => sections[i].getBoundingClientRect().top + y;
      if (asked !== null) {
        const off = Math.abs(y - Math.min(last, Math.max(0, top(asked))));
        if (off < 4) there = true;
        if (!there || off < 24) return asked;
        asked = null;
      }
      const line = y + h * (0.3 + 0.7 * Math.min(1, Math.max(0, 1 - (last - y) / (h * 0.7))));
      let i = sections.length - 1;
      while (i > 0 && top(i) > line) i--;
      return i;
    };
    for (const type of ['wheel', 'touchmove']) addEventListener(type, () => { asked = null; valley.led = false; }, { passive: true });
    addEventListener('keydown', (e) => { if (/^(Arrow(Up|Down)|Page(Up|Down)|Home|End| )$/.test(e.key) && !e.target.closest('input, textarea')) { asked = null; valley.led = false; } });

    const measure = () => {
      ticking = false;
      const y = scrollY, h = innerHeight, plain = root.classList.contains('plain');
      let stop = plain ? reading(y, h) : sections.length - 1;
      if (!plain) for (let i = 0; i < sections.length; i++) {
        const top = sections[i].offsetTop, end = top + Math.max(0, sections[i].offsetHeight - h);
        if (y <= end) {
          if (y >= top || i === 0) stop = i;
          else {
            const before = sections[i - 1], from = before.offsetTop + Math.max(0, before.offsetHeight - h);
            stop = i - 1 + Math.min(1, Math.max(0, (y - from) / Math.max(1, top - from)));
          }
          break;
        }
      }
      if (Math.abs(stop - valley.stop) > 1.2) valley.leap = true;   /* not the next place along: no walk past the ones between */
      valley.stop = stop;
      root.classList.toggle('walking', stop > 0.3);
      const here = sections[Math.round(stop)];
      if (here !== current) {
        current = here;
        links.forEach((a) => {
          if (a.hash !== '#' + here.id) return a.removeAttribute('aria-current');
          a.setAttribute('aria-current', 'true');
        });
      }
      changed();
    };
    /* scrolls to a stop, also one between two places: the page has become longer or shorter */
    valley.keep = (stop) => {
      const i = Math.min(sections.length - 1, Math.floor(stop)), s = sections[i], from = s.offsetTop + Math.max(0, s.offsetHeight - innerHeight);
      scrollTo({ top: stop > i ? from + (sections[i + 1].offsetTop - from) * (stop - i) : s.offsetTop, behavior: 'instant' });
      measure();
    };
    const queue = () => { if (!ticking) { ticking = true; requestAnimationFrame(measure); } };
    addEventListener('scroll', queue, { passive: true });
    /* the next place is a walk away, and you are led there at an easy pace (valley.led); any other you go to straight */
    const go = (i, e) => {
      if (root.classList.contains('plain')) { if (e.type !== 'keydown') { ask(i); queue(); } return; }
      e.preventDefault();
      valley.led = true;
      root.style.scrollBehavior = 'auto';
      if (location.hash !== '#' + sections[i].id) location.hash = sections[i].id;
      sections[i].scrollIntoView({ behavior: 'instant' });
      root.style.scrollBehavior = '';
      measure();
    };
    addEventListener('click', (e) => {
      const a = e.target.closest?.('a[href^="#"]'), i = a && !e.ctrlKey && !e.metaKey && !e.shiftKey ? sections.findIndex((s) => '#' + s.id === a.hash) : -1;
      if (i >= 0) go(i, e);
    });
    addEventListener('popstate', (e) => {   /* the browser's own back and forward */
      const i = location.hash ? sections.findIndex((s) => '#' + s.id === location.hash) : 0;
      if (i >= 0) go(i, e);
    });
    addEventListener('keydown', (e) => {
      if ((e.key === 'Home' || e.key === 'End') && !e.ctrlKey && !e.shiftKey && !e.target.closest('input, textarea, [role="tablist"]')) go(e.key === 'Home' ? 0 : sections.length - 1, e);
    });
    addEventListener('resize', queue);
    addEventListener('load', queue);
    if (location.hash) { const i = sections.findIndex((s) => '#' + s.id === location.hash); if (i >= 0) { ask(i); if (history.scrollRestoration === 'manual') sections[i].scrollIntoView({ behavior: 'instant' }); } }
    addEventListener('load', () => setTimeout(() => (history.scrollRestoration = 'auto'), 500));   /* set aside only by a fresh start of the valley, see below */
    measure();

    if ('IntersectionObserver' in window) {
      const seen = new IntersectionObserver((entries) => entries.forEach((e) => e.target.classList.toggle('in', e.isIntersecting)), { threshold: 0.04 });
      document.querySelectorAll('section .card').forEach((c) => seen.observe(c));
    } else document.querySelectorAll('section .card').forEach((c) => c.classList.add('in'));

    /* the projects are a sketchbook: pick a name, see its page (the plain view lays them all out) */
    const book = document.querySelector('#projects .card'), pages = [...book.querySelectorAll('.work')];
    const tabs = document.createElement('div');
    tabs.className = 'tabs';
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Projects');
    const open = (n) => pages.forEach((page, i) => {
      page.classList.toggle('on', i === n);
      tabs.children[i].setAttribute('aria-selected', String(i === n));
      tabs.children[i].tabIndex = i === n ? 0 : -1;
    });
    pages.forEach((page, i) => {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.setAttribute('role', 'tab');
      tab.textContent = page.querySelector('h3').textContent;
      tab.addEventListener('click', () => open(i));
      tabs.append(tab);
    });
    tabs.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const n = ([...tabs.children].indexOf(e.target) + step + pages.length) % pages.length;
      open(n);
      tabs.children[n].focus();
    });
    book.querySelector('.grid').before(tabs);
    valley.showProject = open;   /* in the valley the mill's pictures choose the page */
    book.classList.add('booked');
    open(0);

    const showView = () => {
      const plain = root.classList.contains('plain');
      view.setAttribute('aria-pressed', String(plain));
      view.title = plain ? 'Walk the valley' : 'Read as a page';
      view.setAttribute('aria-label', view.title);
    };
    const stay = (at) => {
      showView();
      ask(at);
      sections[at].scrollIntoView({ behavior: 'instant' });
      measure();
    };
    view.hidden = !!valley.failed;
    showView();
    view.addEventListener('click', () => {
      const at = Math.round(valley.stop), id = sections[at].id;
      const plain = root.classList.toggle('plain');
      store.set('view', plain ? 'plain' : 'world');
      if (gone && !plain) {
        const to = new URL(location.href);
        to.searchParams.delete('plain');
        to.hash = id;
        history.replaceState(null, '', to);
        history.scrollRestoration = 'manual';   /* begin at the section, not at the height it had as a page */
        return location.reload();
      }
      stay(at);
    });
    /* read on as a page, at the same place, with the way back left open */
    valley.lost = () => {
      gone = true;
      if (root.classList.contains('plain')) return;
      const at = Math.round(valley.stop);
      root.classList.add('plain');
      stay(at);
    };

    /* The valley can be long in coming, or never come. After a few seconds the book is held out, and after a while the page opens
       by itself; the valley goes on arriving behind it. Only what is seen counts as waiting. Once its parts are here it is only
       being built, and gets twice the time. Whoever goes back to the valley before it has come waits anew */
    let waited = 0;
    const waiting = setInterval(() => {
      if (root.classList.contains('ready') || valley.failed) return clearInterval(waiting);
      if (root.classList.contains('plain')) { waited = 0; root.classList.remove('slow'); return; }
      if (document.hidden) return;
      waited++;
      if (waited >= 4) root.classList.add('slow');
      if (waited < (valley.part >= 0.4 ? 30 : 15)) return;
      const at = Math.round(valley.stop);
      root.classList.add('plain');
      stay(at);
    }, 1000);

    /* on paper it is always the page */
    let printing = null;
    addEventListener('beforeprint', () => { if (!root.classList.contains('plain')) { printing = valley.stop; root.classList.add('plain'); } });
    addEventListener('afterprint', () => { if (printing === null) return; root.classList.remove('plain'); valley.keep(printing); printing = null; });

    /* music: as before, it starts on the first interaction unless it was switched off */
    const audio = document.getElementById('bgm'), music = document.getElementById('music');
    audio.volume = 0.3;
    let on = store.get('bgm-muted') !== 'true';
    valley.sound = () => on;
    const showMusic = () => music.setAttribute('aria-pressed', String(on && !audio.paused));
    const play = () => audio.play().then(showMusic, () => {});
    /* a finger may start music only as it lifts, a mouse or key as it presses: tried until the browser allows it */
    const STARTS = ['pointerdown', 'pointerup', 'keydown'];
    const settled = () => STARTS.forEach((type) => removeEventListener(type, first));
    const first = (e) => {
      if (!on || music.contains(e.target)) return settled();
      audio.play().then(() => { settled(); showMusic(); }, (why) => why.name !== 'NotAllowedError' && settled());
    };
    STARTS.forEach((type) => addEventListener(type, first));
    music.addEventListener('click', () => {
      if (audio.paused) { on = true; play(); } else { on = false; audio.pause(); }
      store.set('bgm-muted', String(!on));
      showMusic();
      changed();   /* the stream and the mill fall silent with it */
    });
    audio.addEventListener('pause', showMusic);

    const form = document.getElementById('contact-form'), status = form.querySelector('.sent'), send = form.querySelector('button');
    const say = (text, bad) => { status.textContent = text; status.classList.toggle('bad', !!bad); };
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      send.disabled = true;
      say('Sending…');
      try {
        const res = await fetch(form.action, { method: 'POST', headers: { Accept: 'application/json' }, body: new FormData(form) });
        const answer = await res.json().catch(() => null);
        if (!res.ok || answer?.success === false) throw new Error(answer?.message || res.status);
        form.reset();
        say('Message sent successfully!');
        document.dispatchEvent(new Event('valley:sent'));
      } catch {
        say('The message could not be sent. Please try again, or reach me on LinkedIn.', true);
      }
      send.disabled = false;
    });

    document.getElementById('year').textContent = new Date().getFullYear();
  });
})();
