(() => {
  'use strict';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------------
     Hero: the Schlögl model, simulated with Gillespie's direct method.
       2X + A -> 3X   a1 = C1 x(x-1)/2
       3X -> 2X + A   a2 = C2 x(x-1)(x-2)/6
       B -> X         a3 = C3
       X -> B         a4 = C4 x
     Bistable: stable near x = 85 and x = 565, unstable near x = 250.
     A walker that reaches the end of its drawn life restarts at 250.
     ------------------------------------------------------------------ */
  const C1 = 0.03, C2 = 1e-4, C3 = 200, C4 = 3.5;
  const XMAX = 760, X0 = 250, N = 200, DRAWN = 72;
  const SPEED = 0.22;      // simulated time units per second of wall clock
  const PX_PER_S = 44;     // strip-chart scroll speed, CSS px per second
  const LO = 'rgba(63,208,192,.55)', HI = 'rgba(255,179,71,.55)';

  const cv = document.getElementById('ssa');
  const hc = document.getElementById('hist');
  const hero = document.querySelector('.hero');
  if (!cv || !hc) return;
  const ctx = cv.getContext('2d'), hx = hc.getContext('2d');

  const x = new Int32Array(N), death = new Float64Array(N), prevY = new Float64Array(N);
  const fresh = new Uint8Array(N);
  let rng = [], seed = 0, T = 0, events = 0;
  let W = 0, H = 0, dpr = 1, scrollAcc = 0, simAcc = 0;

  function mulberry(a) {
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function reseed(s) {
    seed = s >>> 0;
    rng = [];
    for (let i = 0; i < N; i++) rng.push(mulberry((seed + Math.imul(i + 1, 0x9E3779B9)) | 0));
    T = 0; events = 0; scrollAcc = 0; simAcc = 0;
    dropAll();
    ctx.clearRect(0, 0, W, H);
    document.getElementById('r-seed').textContent = '0x' + seed.toString(16).padStart(8, '0');
  }

  function dropAll() {
    for (let i = 0; i < N; i++) {
      x[i] = X0;
      death[i] = T + 5 + rng[i]() * 10;
      fresh[i] = 1;
    }
  }

  const yOf = v => H - (v / XMAX) * H;

  // advance walker i to time T1 (memoryless, so the unused waiting time is dropped)
  function advance(i, t0, T1) {
    const r = rng[i];
    let xi = x[i], t = t0, n = 0;
    for (;;) {
      const a1 = C1 * xi * (xi - 1) / 2;
      const a2 = C2 * xi * (xi - 1) * (xi - 2) / 6;
      const a0 = a1 + a2 + C3 + C4 * xi;
      t -= Math.log(1 - r()) / a0;
      if (t > T1) break;
      const u = r() * a0;
      if (u < a1) xi++;
      else if (u < a1 + a2) xi--;
      else if (u < a1 + a2 + C3) xi++;
      else xi--;
      n++;
    }
    x[i] = xi;
    events += n;
  }

  function step(s, dt) {
    const T0 = T;
    T += dt;
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(cv, -s, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineWidth = dpr;
    ctx.lineJoin = 'round';

    const lo = new Path2D(), hi = new Path2D(), dots = new Path2D();
    for (let i = 0; i < N; i++) {
      let born = fresh[i];
      if (T > death[i]) {
        x[i] = X0;
        death[i] = T + 5 + rng[i]() * 10;
        born = 1;
      }
      fresh[i] = 0;
      advance(i, T0, T);
      if (i >= DRAWN) continue;
      const y = yOf(x[i]);
      if (born) {
        dots.moveTo(W - s + 2.2 * dpr, yOf(X0));
        dots.arc(W - s, yOf(X0), 2.2 * dpr, 0, 6.2832);
        prevY[i] = yOf(X0);
      }
      const p = x[i] < X0 ? lo : hi;
      p.moveTo(W - s, prevY[i]);
      p.lineTo(W, y);
      prevY[i] = y;
    }
    ctx.strokeStyle = LO; ctx.stroke(lo);
    ctx.strokeStyle = HI; ctx.stroke(hi);
    ctx.fillStyle = 'rgba(236,232,223,.9)'; ctx.fill(dots);
  }

  /* histogram of all N walkers, eased toward the current counts */
  const BINS = 38, disp = new Float32Array(BINS);
  function drawHist(ease) {
    const w = hc.width, h = hc.height;
    if (!w) return;
    const cnt = new Float32Array(BINS);
    for (let i = 0; i < N; i++) cnt[Math.min(BINS - 1, Math.max(0, (x[i] / XMAX * BINS) | 0))]++;
    let m = 1;
    for (let b = 0; b < BINS; b++) { disp[b] += (cnt[b] - disp[b]) * ease; if (disp[b] > m) m = disp[b]; }
    hx.clearRect(0, 0, w, h);
    const bh = h / BINS;
    for (let b = 0; b < BINS; b++) {
      if (disp[b] < 0.05) continue;
      hx.fillStyle = (b + 0.5) / BINS * XMAX < X0 ? 'rgba(63,208,192,.85)' : 'rgba(255,179,71,.85)';
      hx.fillRect(0, h - (b + 1) * bh + dpr, disp[b] / m * w * 0.86, Math.max(1, bh - 2 * dpr));
    }
  }

  function staticRender() {            // reduced motion: one finished picture, no scrolling
    ctx.clearRect(0, 0, W, H);
    const s = Math.max(2, Math.round(2 * dpr));
    for (let px = 0; px < W; px += s) step(s, SPEED * s / (PX_PER_S * dpr));
    drawHist(1);
    readout();
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const r = cv.getBoundingClientRect(), q = hc.getBoundingClientRect();
    W = cv.width = Math.max(1, Math.round(r.width * dpr));
    H = cv.height = Math.max(1, Math.round(r.height * dpr));
    hc.width = Math.round(q.width * dpr);
    hc.height = Math.round(q.height * dpr);
    for (let i = 0; i < N; i++) prevY[i] = yOf(x[i]);
    if (reduce) staticRender();
  }

  const fmt = new Intl.NumberFormat('en-US');
  const elEv = document.getElementById('r-ev'), elT = document.getElementById('r-t');
  function readout() {
    elEv.textContent = fmt.format(events);
    elT.textContent = T.toFixed(1);
  }

  let active = true, userPaused = false, visible = true, raf = 0, last = 0, lastRead = 0;
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    scrollAcc += PX_PER_S * dpr * dt;
    simAcc += SPEED * dt;
    const s = Math.floor(scrollAcc);
    if (s >= 1) { scrollAcc -= s; step(s, simAcc); simAcc = 0; }
    drawHist(0.12);
    if (now - lastRead > 110) { readout(); lastRead = now; }
    schedule();
  }
  function schedule() {
    if (reduce || !active || userPaused || !visible || document.hidden || raf) return;
    last = performance.now();
    raf = requestAnimationFrame(t => { last = Math.min(last, t - 16); frame(t); });
  }

  reseed((Math.random() * 4294967296) >>> 0);
  resize();
  let rz = 0;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(resize, 120); });
  const wake = () => { schedule(); waves.wake(); towns.wake(); luck.wake(); rotors.wake(); dishes.wake(); middle.wake(); sleep.wake(); steer.wake(); };
  document.addEventListener('visibilitychange', wake);
  new IntersectionObserver(e => { visible = e[0].isIntersecting; wake(); }).observe(hero);

  const pauses = document.querySelectorAll('.b-pause');
  pauses.forEach(b => {
    if (reduce) b.hidden = true;
    b.addEventListener('click', () => {
      userPaused = !userPaused;
      pauses.forEach(p => { p.textContent = userPaused ? 'Resume' : 'Pause'; p.setAttribute('aria-pressed', String(userPaused)); });
      hero.classList.toggle('paused', userPaused);
      wake();
    });
  });

  /* ------------------------------------------------------------------
     Hero, second model: rock, paper, scissors on a grid, from the blog post.
     The post's own simulator (a web worker) does the work; fetched when first needed.
     ------------------------------------------------------------------ */
  const waves = (() => {
    const DIR = 'blog/rock-paper-scissors/live/', c = document.getElementById('waves'), g = c.getContext('2d');
    const ev = document.getElementById('w-ev'), gen = document.getElementById('w-t'), sd = document.getElementById('w-seed');
    let w = null, on = false, was = false, loading = null, first = null, told = 0;
    const wake = () => {
      const go = on && !reduce && !userPaused && visible && !document.hidden;
      if (w && go !== was) { was = go; w.postMessage({ going: go }); }
    };
    const load = () => loading = loading || fetch(DIR + 'pattern.bin').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(P => {
      const r = c.getBoundingClientRect(), cols = r.width < 700 ? 112 : 200, rows = Math.min(256, Math.max(40, Math.round(cols * r.height / r.width)));
      c.width = cols; c.height = rows;
      w = new Worker(DIR + 'sim.js');
      w.onmessage = e => {
        g.putImageData(new ImageData(new Uint8ClampedArray(e.data.px), cols, rows), 0, 0);
        const now = performance.now();
        if (now - told > 110 || !e.data.events) { told = now; ev.textContent = fmt.format(e.data.events); gen.textContent = e.data.t.toFixed(1); }
        if (first) { first(); first = null; }
      };
      w.postMessage({ pattern: P, side: 256, cols, rows });
    });
    const fresh = () => {
      const s = (Math.random() * 4294967296) >>> 0;
      sd.textContent = '0x' + s.toString(16).padStart(8, '0'); w.postMessage({ seed: s });
    };
    document.getElementById('w-new').addEventListener('click', () => { if (w) fresh(); });
    document.getElementById('w-mix').addEventListener('click', () => { if (w) w.postMessage({ scramble: true }); });
    return {
      wake, load, secs: () => 25,
      start: () => load().then(() => new Promise((ok, no) => { first = ok; w.onerror = no; fresh(); setTimeout(no, 8000); })).then(() => { on = true; wake(); }),
      stop: () => { on = false; wake(); }
    };
  })();

  /* ------------------------------------------------------------------
     Hero, third model: the toy town of the measles post, once per tile. Same rules, same start, different chance.
     The post's own simulator (town.js) does the work, one infection or recovery at a time; fetched when first needed.
     ------------------------------------------------------------------ */
  const towns = (() => {
    const c = document.getElementById('towns'), g = c.getContext('2d'), P = 4, TW = 40, TH = 25, GAP = 3;     // a person is a dot in P x P pixels
    const DAYS = 6, HOLD = 3, CUT = 200, INK = [[35, 41, 54], [255, 179, 71], [70, 108, 184]];               // days a second; seconds between rounds
    const out = ['o-t', 'o-fizz', 'o-swept', 'o-seed'].map(i => document.getElementById(i));
    let on = false, loading = null, sims = [], img = null, nx = 0, day = 0, held = 0, pid = 0, prev = 0, told = 0;
    const load = () => loading = loading || new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'blog/one-sick-traveler/town.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s);
    }).catch(e => { loading = null; throw e; });
    function draw() {
      const w = img.width, px = img.data;
      sims.forEach((s, k) => {
        const x0 = ((k % nx) * (TW + GAP) + 1) * P, y0 = (Math.floor(k / nx) * (TH + GAP) + 1) * P;
        for (let p = 0; p < 1000; p++) {
          const q = INK[s.is[p]], x = x0 + (p % TW) * P, y = y0 + Math.floor(p / TW) * P;
          for (let j = 0; j < P - 1; j++) for (let i = 0; i < P - 1; i++) { const o = 4 * ((y + j) * w + x + i); px[o] = q[0]; px[o + 1] = q[1]; px[o + 2] = q[2]; px[o + 3] = 255; }
        }
      });
      g.putImageData(img, 0, 0);
    }
    function tell() {
      out[0].textContent = Math.floor(day);
      out[1].textContent = sims.filter(s => !s.I && s.size() < CUT).length;
      out[2].textContent = sims.filter(s => s.size() >= CUT).length;
    }
    function fresh() {
      const r = c.getBoundingClientRect(), seed = (Math.random() * 4294967296) >>> 0;
      nx = r.width < 700 ? 3 : 6;
      const ny = Math.max(2, Math.ceil(nx * (TW + GAP) * r.height / Math.max(1, r.width) / (TH + GAP)));
      c.width = (nx * (TW + GAP) - GAP + 2) * P; c.height = (ny * (TH + GAP) - GAP + 2) * P;
      img = g.createImageData(c.width, c.height);
      sims = Array.from({ length: nx * ny }, (_, k) => new window.OutbreakTown.Sim(seed, k + 1));
      day = 0; held = 0;
      out[3].textContent = '0x' + seed.toString(16).padStart(8, '0');
      if (reduce) { sims.forEach(s => s.finish()); day = Math.max(...sims.map(s => s.t)); }
      draw(); tell();
    }
    function loop(now) {
      pid = 0;
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
      if (sims.some(s => s.I)) {
        day += dt * DAYS; sims.forEach(s => s.until(day)); draw();
        if (now - told > 110) { told = now; tell(); }
      } else { if (!held) tell(); held += dt; if (held > HOLD) fresh(); }
      wake();
    }
    function wake() {
      if (!on || reduce || userPaused || !visible || document.hidden || pid) return;
      prev = performance.now();
      pid = requestAnimationFrame(t => { prev = Math.min(prev, t - 16); loop(t); });
    }
    document.getElementById('o-new').addEventListener('click', () => { if (on) fresh(); });
    return { wake, load, secs: () => 25, start: () => load().then(() => { fresh(); on = true; wake(); }), stop: () => { on = false; } };
  })();

  /* ------------------------------------------------------------------
     Hero, fourth model: the colony of the color-of-luck post, a few plates of it at once.
       a cell with an empty site beside it divides into that site, rate 1, daughter the same color
     Every plate starts from the same drop of 49 cells, seven of each color, and differs only in
     which of the equally likely chances came next. A color with no empty site left beside any of
     its cells can never divide again. The post's own simulator (colony.js) does the work, one
     division at a time; fetched when first needed.
     ------------------------------------------------------------------ */
  const luck = (() => {
    const c = document.getElementById('luck'), g = c.getContext('2d');
    const GROW = 9, HOLD = 1.2, USUAL = 41;     // seconds a colony takes on screen; seconds the finished colony is held; division times it needs
    const INK = [[255, 107, 94], [45, 200, 178], [255, 200, 87], [167, 139, 250], [96, 180, 255], [240, 240, 245], [226, 72, 160]];   // the seven colors of the post
    const out = ['l-div', 'l-left', 'l-seed'].map(i => document.getElementById(i));
    let on = false, loading = null, sims = [], img = null, S = 257, NONE = 255;
    let nx = 1, ny = 1, base = 0, clock = 0, held = 0, round = 0, seed = 0, pid = 0, prev = 0, told = 0;
    const load = () => loading = loading || new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'blog/color-of-luck/colony.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s);
    }).then(() => { S = window.LuckColony.SIDE; NONE = window.LuckColony.NONE; }).catch(e => { loading = null; throw e; });
    function draw() {
      const w = img.width, px = img.data;
      sims.forEach((s, k) => {
        const x0 = (k % nx) * S, y0 = Math.floor(k / nx) * S, col = s.color, free = s.free;
        for (let y = 0; y < S; y++) {
          let o = 4 * ((y0 + y) * w + x0), q = y * S;
          for (let i = 0; i < S; i++, o += 4, q++) {
            const v = col[q];
            if (v === NONE) { px[o + 3] = 0; continue; }
            const p = INK[v], a = free[q] ? 0.45 : 0;          // paler where empty ground is still beside it: the growing edge
            px[o] = p[0] + (255 - p[0]) * a; px[o + 1] = p[1] + (255 - p[1]) * a; px[o + 2] = p[2] + (255 - p[2]) * a; px[o + 3] = 255;
          }
        }
      });
      g.putImageData(img, 0, 0);
    }
    function tell() {                                      // one figure per plate: colors that still have an empty site beside them
      let cells = 0;
      for (const s of sims) cells += s.cells;
      out[0].textContent = fmt.format(cells - base);
      out[1].textContent = sims.map(s => s.left()).join(' ');
    }
    function fresh(drop) {
      const r = c.getBoundingClientRect();
      if (drop) { seed = (Math.random() * 4294967296) >>> 0; round = 0; }
      const asp = r.width / Math.max(1, r.height);                         // plates enough to fill the band, whatever its shape
      nx = Math.min(4, Math.max(1, Math.round(asp)));
      ny = Math.min(Math.ceil(6 / nx), Math.max(1, Math.round(nx / asp)));
      c.width = nx * S; c.height = ny * S;
      img = g.createImageData(c.width, c.height);
      sims = Array.from({ length: nx * ny }, (_, k) => new window.LuckColony.Sim(seed, round * nx * ny + k + 1));
      base = sims.reduce((n, s) => n + s.cells, 0);
      round++; clock = 0; held = 0;
      out[2].textContent = '0x' + seed.toString(16).padStart(8, '0');
      if (reduce) sims.forEach(s => s.finish());
      draw(); tell();
    }
    function loop(now) {
      pid = 0;
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
      if (sims.some(s => !s.done())) {
        clock += dt * USUAL / GROW; sims.forEach(s => s.until(clock)); draw();
        if (now - told > 110) { told = now; tell(); }
      } else { if (!held) { draw(); tell(); } held += dt; if (held > HOLD) fresh(false); }
      wake();
    }
    function wake() {
      if (!on || reduce || userPaused || !visible || document.hidden || pid) return;
      prev = performance.now();
      pid = requestAnimationFrame(t => { prev = Math.min(prev, t - 16); loop(t); });
    }
    document.getElementById('l-new').addEventListener('click', () => { if (on) fresh(true); });
    return { wake, load, secs: () => 25, start: () => load().then(() => { fresh(true); on = true; wake(); }), stop: () => { on = false; } };
  })();

  /* ------------------------------------------------------------------
     Hero, fifth model: the motor factory of the unlucky-twice post, with a machine that never fails.
       flaws land at random on each casting; a bad rotor's width is the shortest stretch holding every bad bar
     It casts until 1,041 rotors are bad, as many as in the real table, and drops each on the pile for its
     width: gray had one flaw, teal two or more. The gold lines are the real counts of 1989. The big rotor is
     the next one nine bars wide or more. The post's own simulator (rotors.js) does the work; fetched when first needed.
     ------------------------------------------------------------------ */
  const rotors = (() => {
    const c = document.getElementById('rotors'), g = c.getContext('2d'), base = document.createElement('canvas'), b = base.getContext('2d');
    const FILL = 15, HOLD = 7, SHOW = 3.4, TAU = Math.PI * 2;            // seconds to cast them all; to hold the full picture; for each big rotor
    const FLAW = ['#ff6b5e', '#60b4ff', '#e248a0'], GOLD = '#ffc857', TEAL = '#2dc8b2', GRAY = '#9aa2b1', INK = '#0b0c0e';
    const out = ['u-cast', 'u-bad', 'u-wide', 'u-seed'].map(i => document.getElementById(i));
    let on = false, loading = null, F = null, all = [], air = [], n = [], landed = 0, wide = 0, castings = 0;
    let w = 0, h = 0, d = 1, s = 1, cols = 1, cw = 1, x0 = 0, floor = 0, big = null, bigAt = 0, clock = 0, held = 0, pid = 0, prev = 0, told = 0;
    const load = () => loading = loading || new Promise((ok, no) => {
      const e = document.createElement('script');
      e.src = 'blog/unlucky-twice/rotors.js'; e.onload = ok; e.onerror = no; document.head.appendChild(e);
    }).catch(e => { loading = null; throw e; });
    const pile = r => Math.min(9, r.width) - 1, ang = (r, i) => i / r.bars * TAU - TAU / 4;

    function layout() {                                    // the piles fill the band, whatever its shape
      const q = c.getBoundingClientRect();
      d = Math.min(window.devicePixelRatio || 1, 2);
      w = c.width = base.width = Math.max(1, Math.round(q.width * d)); h = c.height = base.height = Math.max(1, Math.round(q.height * d));
      x0 = Math.min(24 * d, w * 0.03); cw = (w - 2 * x0) / 9; floor = h - 36 * d;
      const room = cw * 0.88;
      cols = Math.max(3, Math.round(room / Math.sqrt(0.6 * h * room / 330))); s = room / cols;
      b.clearRect(0, 0, w, h);
      b.font = `500 ${12 * d}px "IBM Plex Mono", monospace`; b.textAlign = 'center';
      for (let k = 0; k < 9; k++) {
        b.fillStyle = k === 8 ? TEAL : '#98958d';
        b.fillText(k === 8 ? '9+' : k + 1, x0 + (k + 0.5) * cw, floor + 16 * d);
      }
      b.fillStyle = '#98958d'; b.textAlign = 'right'; b.font = `400 ${11 * d}px "IBM Plex Mono", monospace`;
      b.fillText('width of the damage, in bars', w - x0, floor + 30 * d);
      all.forEach(o => { if (o.down) small(b, o); });
    }
    const spot = o => [x0 + o.k * cw + cw * 0.06 + (o.i % cols + 0.5) * s, floor - (Math.floor(o.i / cols) + 0.5) * s];
    function small(p, o, y) {
      const [x, y1] = spot(o), r = o.r, R = s * 0.46;
      if (y === undefined) y = y1;
      p.fillStyle = r.flaws.length > 1 ? TEAL : GRAY;
      p.beginPath(); p.arc(x, y, R, 0, TAU); p.fill();
      p.lineWidth = R * 0.42;
      r.flaws.forEach((f, j) => { p.strokeStyle = FLAW[j % 3]; p.beginPath(); p.arc(x, y, R * 0.75, ang(r, f.start - 0.5), ang(r, f.start + f.size - 0.5)); p.stroke(); });
      p.fillStyle = INK; p.beginPath(); p.arc(x, y, R * 0.32, 0, TAU); p.fill();
    }
    function large() {                                     // measured bar by bar, from the first bad one to the last
      if (!big || w < 860 * d) return;
      const r = big, t = clock - bigAt, R = Math.min(w * 0.115, h * 0.2), x = w * 0.84, y = h * 0.37;
      g.save(); g.globalAlpha = reduce ? 1 : Math.max(0, Math.min(1, t / 0.35, held ? 1 : (SHOW - t) / 0.35));
      const f = g.createRadialGradient(x - R * 0.4, y - R * 0.5, R * 0.1, x, y, R);
      f.addColorStop(0, '#5b647c'); f.addColorStop(1, '#2a3040');
      g.fillStyle = f; g.beginPath(); g.arc(x, y, R, 0, TAU); g.arc(x, y, R * 0.34, 0, TAU, true); g.fill();
      g.lineCap = 'round'; g.lineWidth = TAU * R * 0.8 / r.bars * 0.5;
      const ink = new Array(r.bars).fill('#aab2c4');
      r.flaws.forEach((q, j) => { for (let i = 0; i < q.size; i++) ink[(q.start + i) % r.bars] = FLAW[j % 3]; });
      for (let i = 0; i < r.bars; i++) {
        const a = ang(r, i); g.strokeStyle = ink[i];
        g.beginPath(); g.moveTo(x + Math.cos(a) * R * 0.68, y + Math.sin(a) * R * 0.68); g.lineTo(x + Math.cos(a) * R * 0.89, y + Math.sin(a) * R * 0.89); g.stroke();
      }
      const m = reduce ? r.width : Math.max(0, Math.min(1, (t - 0.5) / 1.1)) * r.width;
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ece8df';
      if (m > 0) {
        g.strokeStyle = '#ece8df'; g.lineWidth = 2.5 * d;
        g.beginPath(); g.arc(x, y, R * 1.1, ang(r, r.start - 0.5), ang(r, r.start - 0.5 + m)); g.stroke();
        g.font = `800 ${R * 0.4}px "Bricolage Grotesque", sans-serif`; g.fillText(Math.max(1, Math.floor(m)), x, y + R * 0.02);
      }
      g.font = `500 ${13 * d}px "IBM Plex Mono", monospace`;
      g.fillText(r.width + ' bars wide, from ' + (r.flaws.length === 1 ? 'one flaw' : (['', '', 'two', 'three', 'four'][r.flaws.length] || r.flaws.length) + ' flaws'), x, y + R * 1.1 + 24 * d);
      g.restore();
    }
    function draw() {
      g.clearRect(0, 0, w, h); g.drawImage(base, 0, 0);
      air.forEach(o => small(g, o, o.y));
      g.fillStyle = GOLD;
      window.Rotors.SEEN.forEach((v, k) => g.fillRect(x0 + k * cw + cw * 0.02, floor - v / cols * s - d, cw * 0.96, 2 * d));
      large();
    }
    function tell() { [castings, landed, wide].forEach((v, i) => { out[i].textContent = fmt.format(v); }); }
    function land(o) { o.down = true; landed++; castings = o.at; if (o.k === 8) wide++; small(b, o); }
    function cast() {
      const r = F.nextBad(), o = { r, k: pile(r), at: F.castings, y: -s, v: 0 };
      o.i = n[o.k]++; all.push(o);
      if (o.k === 8 && (!big || clock - bigAt > SHOW)) { big = r; bigAt = clock; }
      return o;
    }
    function fresh() {
      const seed = (Math.random() * 4294967296) >>> 0;
      F = new window.Rotors.Factory(seed); all = []; air = []; n = new Array(9).fill(0);
      landed = wide = castings = clock = held = 0; big = null;
      out[3].textContent = '0x' + seed.toString(16).padStart(8, '0');
      layout();
      if (reduce) while (all.length < window.Rotors.BAD) land(cast());
      draw(); tell();
    }
    function loop(now) {
      pid = 0;
      const dt = Math.min(0.05, (now - prev) / 1000), BAD = window.Rotors.BAD; prev = now; clock += dt;
      const due = Math.min(BAD, Math.ceil(BAD * Math.pow(clock / FILL, 1.6)));        // slowly at first, so the first few can be followed
      while (all.length < due) air.push(cast());
      air = air.filter(o => {
        o.v += 2.6 * h * dt; o.y += o.v * dt;
        if (o.y < spot(o)[1]) return true;
        land(o); return false;
      });
      if (landed === BAD) held += dt;
      if (held > HOLD) fresh(); else draw();
      if (now - told > 110) { told = now; tell(); }
      wake();
    }
    function wake() {
      if (!on || reduce || userPaused || !visible || document.hidden || pid) return;
      prev = performance.now();
      pid = requestAnimationFrame(t => { prev = Math.min(prev, t - 16); loop(t); });
    }
    let rz3 = 0;
    addEventListener('resize', () => { clearTimeout(rz3); rz3 = setTimeout(() => { if (on) { layout(); draw(); } }, 150); });
    document.getElementById('u-new').addEventListener('click', () => { if (on) fresh(); });
    return { wake, load, secs: () => 22, start: () => load().then(() => { fresh(); on = true; wake(); }), stop: () => { on = false; } };
  })();

  /* ------------------------------------------------------------------
     Hero, sixth model: the forgetful bacteria of the how-bacteria-vote post, with and without walls.
       a lit cell goes dark at rate 1; a dark one lights up sooner the more signal its room holds
     Two dishes of 128 cells. Walls split the left one into rooms that share no signal. The chart is the share of
     cells lit: teal, one line for each room; gold, the dish without walls. The post's own simulator (dish.js) does the
     work; fetched when first needed.
     ------------------------------------------------------------------ */
  const dishes = (() => {
    const c = document.getElementById('dishes'), g = c.getContext('2d'), CELLS = 128, END = 240, RATE = 11, HOLD = 4, TAU = Math.PI * 2;
    const GOLD = '#ffc857', TEAL = '#2dc8b2', out = ['d-rooms', 'd-open', 'd-t', 'd-seed'].map(i => document.getElementById(i));
    const PLACE = [];
    for (let k = 0; k < 8; k++) [[1, .22], [2, .4], [3, .57], [4, .74], [6, .915]].forEach(([n, r]) => {
      for (let j = 0; j < n; j++) { const a = -TAU / 4 + (k + (j + .5) / n) * TAU / 8; PLACE.push([r * Math.cos(a), r * Math.sin(a)]); }
    });
    let on = false, loading = null, rooms = [], open = null, size = 16, t = 0, past = [], glowL, glowR, held = 0, pid = 0, prev = 0, told = 0, w = 0, h = 0, d = 1;
    const load = () => loading = loading || new Promise((ok, no) => {
      const e = document.createElement('script');
      e.src = 'blog/how-bacteria-vote/dish.js'; e.onload = ok; e.onerror = no; document.head.appendChild(e);
    }).catch(e => { loading = null; throw e; });

    function layout() {
      const q = c.getBoundingClientRect(); d = Math.min(window.devicePixelRatio || 1, 2);
      w = c.width = Math.max(1, Math.round(q.width * d)); h = c.height = Math.max(1, Math.round(q.height * d));
    }
    function keep() { past.push([t, rooms.map(r => r.count() / size), open.count() / CELLS]); }
    function step(dt) {
      t = Math.min(END, t + dt); rooms.forEach(r => r.run(t)); open.run(t);
      if (t - past[past.length - 1][0] >= .5) keep();
    }
    function glow(f) {                                     // cells fade in and out, so that nothing flashes
      for (let i = 0; i < CELLS; i++) {
        glowL[i] += (rooms[Math.floor(i / size)].lit[i % size] - glowL[i]) * f; glowR[i] += (open.lit[i] - glowR[i]) * f;
      }
    }
    function dish(x, y, r, list, b) {
      const n = list.length;
      list.forEach((o, q) => {                             // the haze is the signal in each room
        const s = Math.min(1, o.signal / (10 * o.N));
        g.beginPath(); if (n > 1) g.moveTo(x, y); g.arc(x, y, r, -TAU / 4 + q * TAU / n, -TAU / 4 + (q + 1) * TAU / n); g.closePath();
        g.fillStyle = `rgb(${[14 + 14 * s, 22 + 78 * s, 38 + 112 * s].map(Math.round)})`; g.fill();
      });
      g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); g.globalCompositeOperation = 'lighter';
      const k = r * .17;
      for (let i = 0; i < CELLS; i++) if (b[i] > .03) {
        const u = x + PLACE[i][0] * r, v = y + PLACE[i][1] * r, z = g.createRadialGradient(u, v, 0, u, v, k);
        z.addColorStop(0, `rgba(95,240,215,${.5 * b[i]})`); z.addColorStop(1, 'rgba(95,240,215,0)');
        g.fillStyle = z; g.fillRect(u - k, v - k, 2 * k, 2 * k);
      }
      g.restore();
      for (let i = 0; i < CELLS; i++) {
        const v = b[i]; g.beginPath(); g.arc(x + PLACE[i][0] * r, y + PLACE[i][1] * r, r * .042, 0, TAU);
        g.fillStyle = `rgb(${[52 + 118 * v, 72 + 183 * v, 108 + 132 * v].map(Math.round)})`; g.fill();
      }
      g.strokeStyle = '#ece8df'; g.lineWidth = Math.max(2 * d, r * .016); g.lineCap = 'round'; g.beginPath();
      if (n > 1) for (let i = 0; i < n; i++) { const a = -TAU / 4 + i * TAU / n; g.moveTo(x, y); g.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); }
      g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); g.stroke();
    }
    function draw() {
      g.clearRect(0, 0, w, h);
      const wide = w >= 860 * d, top = h * (wide ? .64 : .2), floor = h - 26 * d, X = v => (w - (wide ? 56 : 0) * d) * v / END, Y = v => floor + (top - floor) * v;
      g.font = `400 ${11 * d}px "IBM Plex Mono", monospace`; g.textAlign = 'right'; g.textBaseline = 'bottom'; g.lineWidth = d;
      [[0, '0%'], [.5, '50%'], [1, '100% of cells lit']].forEach(([v, s]) => {
        g.strokeStyle = '#262a31'; g.beginPath(); g.moveTo(0, Y(v)); g.lineTo(w, Y(v)); g.stroke();
        g.fillStyle = '#98958d'; g.fillText(s, w - 12 * d, Y(v) - 4 * d);
      });
      const line = (f, ink, lw, al) => {
        let s = null; g.beginPath();
        past.forEach((p, i) => { s = s === null ? f(p) : s + (f(p) - s) * .3; g[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(s)); });
        g.strokeStyle = ink; g.globalAlpha = al; g.lineWidth = lw * d; g.lineJoin = 'round'; g.stroke(); g.globalAlpha = 1;
      };
      rooms.forEach((r, i) => line(p => p[1][i], TEAL, 1.5, .7)); line(p => p[2], GOLD, 2.6, 1);
      if (!wide) return;
      const r = Math.min(w * .115, h * .215), y = 84 * d + r, x2 = w - 40 * d - r, x1 = x2 - 2 * r - 28 * d;
      dish(x1, y, r, rooms, glowL); dish(x2, y, r, [open], glowR);
      g.textAlign = 'center'; g.textBaseline = 'top'; g.font = `500 ${13 * d}px "IBM Plex Mono", monospace`;
      g.fillStyle = TEAL; g.fillText(rooms.length + ' rooms of ' + size + ' cells', x1, y + r + 12 * d);
      g.fillStyle = GOLD; g.fillText('no walls, 128 cells', x2, y + r + 12 * d);
    }
    function tell() {
      out[0].textContent = rooms.filter(r => r.isLit).length + ' of ' + rooms.length; out[1].textContent = open.count() + ' of 128'; out[2].textContent = Math.floor(t);
    }
    function fresh() {
      const seed = (Math.random() * 4294967296) >>> 0, u = window.Dish.random(seed);
      rooms = Array.from({ length: CELLS / size }, () => new window.Dish.Room(size, u)); open = new window.Dish.Room(CELLS, u);
      glowL = new Float32Array(CELLS); glowR = new Float32Array(CELLS); t = held = 0; past = []; keep(); glow(1);
      out[3].textContent = '0x' + seed.toString(16).padStart(8, '0');
      layout();
      if (reduce) { while (t < END) step(.5); glow(1); }
      draw(); tell();
    }
    function loop(now) {
      pid = 0;
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
      if (t < END) { step(dt * RATE); glow(1 - Math.exp(-dt / .26)); draw(); } else held += dt;
      if (held > HOLD) fresh();
      if (now - told > 110) { told = now; tell(); }
      wake();
    }
    function wake() {
      if (!on || reduce || userPaused || !visible || document.hidden || pid) return;
      prev = performance.now();
      pid = requestAnimationFrame(t => { prev = Math.min(prev, t - 16); loop(t); });
    }
    let rz4 = 0;
    addEventListener('resize', () => { clearTimeout(rz4); rz4 = setTimeout(() => { if (on) { layout(); draw(); } }, 150); });
    document.getElementById('d-walls').addEventListener('click', () => { if (on) { size = size === 64 ? 16 : size * 2; fresh(); } });
    document.getElementById('d-new').addEventListener('click', () => { if (on) fresh(); });
    return { wake, load, secs: () => END / RATE + 3, start: () => load().then(() => { fresh(); on = true; wake(); }), stop: () => { on = false; } };
  })();

  /* ------------------------------------------------------------------
     Hero, seventh model: the cell of the finding-the-middle post, stood on end.
       MinD sticks to the membrane and pulls in more; MinE throws it off; for a while it cannot stick again
     Each dot is one MinD on the membrane, coral while MinE holds it. The bands streaming left are the same cell over
     the last minutes, brighter where more MinD sat; the gold curve is the average since the first minute. The post's
     own simulator (cell.js) does the work, one hop or reaction at a time; fetched when first needed.
     ------------------------------------------------------------------ */
  const middle = (() => {
    const c = document.getElementById('middle'), g = c.getContext('2d'), tape = document.createElement('canvas'), tg = tape.getContext('2d');
    const RATE = 12, STEP = .5, SKIP = 60, SPAN = 5, COLS = 900, MANY = 700, STILL = 300, RO = .55, TAU = Math.PI * 2;      // SPAN: CSS px for one second of the cell
    const TEAL = '#2dc8b2', CORAL = '#ff6b5e', GOLD = '#ffc857', MUTE = '#98958d', out = ['m-quiet', 'm-t', 'm-seed'].map(i => document.getElementById(i)), btn = document.getElementById('m-long');
    let on = false, loading = null, sim = null, len = 4.6, sum = null, kept = 0, next = STEP, spots = null, round = 0, pid = 0, prev = 0, told = 0, w = 0, h = 0, d = 1;
    const load = () => loading = loading || new Promise((ok, no) => {
      const e = document.createElement('script');
      e.src = 'blog/finding-the-middle/cell.js'; e.onload = ok; e.onerror = no; document.head.appendChild(e);
    }).catch(e => { loading = null; throw e; });

    function layout() {
      const q = c.getBoundingClientRect(); d = Math.min(window.devicePixelRatio || 1, 2);
      w = c.width = Math.max(1, Math.round(q.width * d)); h = c.height = Math.max(1, Math.round(q.height * d));
    }
    function column() {                                    // one more column of the record, and of the average
      const S = sim.S, im = tg.createImageData(1, S);
      tg.globalCompositeOperation = 'copy'; tg.drawImage(tape, -1, 0); tg.globalCompositeOperation = 'source-over';
      for (let i = 0; i < S; i++) {
        const m = sim.d[i] + sim.de[i], b = 1 - Math.exp(-m * S / sim.nD / 1.3);
        im.data.set([11 + 30 * b, 12 + 150 * b, 14 + 134 * b, 255], 4 * i);
        if (sim.t > SKIP) sum[i] += m / sim.nD;
      }
      tg.putImageData(im, COLS - 1, 0);
      if (sim.t > SKIP) kept += STEP;
    }
    function advance(dt, ms) {                             // dt seconds of the cell, or as far as ms of work go
      const goal = sim.t + dt, stop = performance.now() + ms;
      while (sim.t < goal) {
        const left = stop - performance.now();
        if (left <= 0 || !sim.run(Math.min(goal, next), left)) break;
        if (sim.t >= next) { column(); next += STEP; }
      }
    }
    function draw() {
      g.clearRect(0, 0, w, h);
      const S = sim.S, wide = w >= 860 * d, top = wide ? 78 * d : 0, end = wide ? h - 46 * d : h, k = (end - top) / len, R = RO * k;
      const avg = wide ? Math.min(110 * d, w * .08) : 0, x = wide ? w - 28 * d - avg - 14 * d - R : w, px = SPAN * STEP * d;
      g.imageSmoothingEnabled = true;
      g.drawImage(tape, x - COLS * px - (sim.t - next + STEP) / STEP * px + px, top, COLS * px, end - top);
      if (!wide) return;
      g.beginPath(); g.arc(x, top + R, R, TAU / 2, TAU); g.arc(x, end - R, R, 0, TAU / 2); g.closePath();
      const f = g.createLinearGradient(x - R, 0, x + R, 0); f.addColorStop(0, '#1b2740'); f.addColorStop(.45, '#131d31'); f.addColorStop(1, '#0c1322');
      g.save(); g.shadowColor = '#0b0c0e'; g.shadowBlur = 26 * d; g.fillStyle = f; g.fill(); g.restore();
      g.fillStyle = '#0b0c0e'; g.fillRect(x + R + 2 * d, 0, w, h);
      const a = Math.max(1.4 * d, k * .017);               // the n-th MinD of a slice always has the same spot: a dot comes or goes only when the number does
      [[sim.d, 0, TEAL], [sim.de, MANY, CORAL]].forEach(([n, o, ink]) => {
        g.fillStyle = ink;
        for (let front = 0; front < 2; front++) {
          g.globalAlpha = front ? .95 : .4;
          for (let i = 0; i < S; i++) for (let j = 0, s = 3 * (2 * i * MANY + o); j < n[i] && j < MANY; j++, s += 3)
            if (spots[s + 2] === front) g.fillRect(x + spots[s + 1] * k - a / 2, top + spots[s] * k - a / 2, a, a);
        }
      });
      g.globalAlpha = 1;
      g.beginPath(); g.arc(x, top + R, R, TAU / 2, TAU); g.arc(x, end - R, R, 0, TAU / 2); g.closePath();
      g.strokeStyle = '#8d97ad'; g.lineWidth = 2 * d; g.stroke();
      const x0 = x + R + 14 * d, Y = i => top + (i + .5) * (end - top) / S;
      g.strokeStyle = '#3a404b'; g.lineWidth = d; g.beginPath(); g.moveTo(x0, top); g.lineTo(x0, end); g.stroke();
      if (kept) {
        const X = i => x0 + Math.min(1, sum[i] * STEP / kept * S / 1.35) * avg;
        g.beginPath(); g.moveTo(x0, Y(0)); for (let i = 0; i < S; i++) g.lineTo(X(i), Y(i)); g.lineTo(x0, Y(S - 1)); g.closePath();
        g.fillStyle = GOLD; g.globalAlpha = .18; g.fill(); g.globalAlpha = 1;
        g.beginPath(); for (let i = 0; i < S; i++) g[i ? 'lineTo' : 'moveTo'](X(i), Y(i));
        g.strokeStyle = GOLD; g.lineWidth = 2.5 * d; g.lineJoin = 'round'; g.stroke();
      }
      g.font = `400 ${11 * d}px "IBM Plex Mono", monospace`; g.textBaseline = 'top';
      g.textAlign = 'center'; g.fillStyle = MUTE; g.fillText('now', x, end + 12 * d);
      g.textAlign = 'right'; g.fillText('← earlier', x - R - 16 * d, end + 12 * d);
      g.textAlign = 'left'; g.fillStyle = GOLD; g.fillText('average', x0, end + 12 * d);
    }
    function tell() {
      const q = kept >= 90 ? window.Cell.quiet(sum) : [], t = Math.floor(sim.t);
      out[0].textContent = q.length ? q.map(v => Math.round(100 * v) + '%').join(', ') : '–';
      out[1].textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
    }
    function fresh() {
      const seed = (Math.random() * 4294967296) >>> 0, me = ++round;
      sim = new window.Cell.Sim(len, seed, { cuts: [] });
      const S = sim.S, u = window.Cell.random(seed + 1);
      sum = new Float64Array(S); kept = 0; next = STEP;
      spots = new Float32Array(S * MANY * 6);
      for (let i = 0; i < S * MANY * 2; i++) {
        const z = (Math.floor(i / 2 / MANY) + u()) * sim.dz, e = Math.max(RO - z, z - (len - RO), 0), a = u() * TAU;
        spots[3 * i] = z; spots[3 * i + 1] = Math.sqrt(Math.max(0, RO * RO - e * e)) * Math.cos(a) * .95; spots[3 * i + 2] = Math.sin(a) > 0 ? 1 : 0;
      }
      tape.width = COLS; tape.height = S;
      out[2].textContent = '0x' + seed.toString(16).padStart(8, '0');
      btn.textContent = len > 5 ? 'Normal cell' : 'Longer cell';
      layout(); draw(); tell();
      if (reduce) (function still() {                      // no motion: work it out in short pieces, then show the finished picture
        if (me !== round) return;
        advance(STILL - sim.t, 30);
        if (sim.t < STILL) setTimeout(still, 4); else { draw(); tell(); }
      })();
    }
    function loop(now) {
      pid = 0;
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
      advance(dt * RATE, 9); draw();
      if (now - told > 110) { told = now; tell(); }
      wake();
    }
    function wake() {
      if (!on || reduce || userPaused || !visible || document.hidden || pid) return;
      prev = performance.now();
      pid = requestAnimationFrame(t => { prev = Math.min(prev, t - 16); loop(t); });
    }
    let rz5 = 0;
    addEventListener('resize', () => { clearTimeout(rz5); rz5 = setTimeout(() => { if (on) { layout(); draw(); } }, 150); });
    btn.addEventListener('click', () => { if (on) { len = len > 5 ? 4.6 : 10; fresh(); } });
    document.getElementById('m-new').addEventListener('click', () => { if (on) fresh(); });
    return { wake, load, secs: () => 30, start: () => load().then(() => { len = 4.6; fresh(); on = true; wake(); }), stop: () => { on = false; round++; } };
  })();

  /* ------------------------------------------------------------------
     Hero, eighth model: the colony of the sleeping-through-the-drug post.
       growing cells divide; now and then one falls asleep (blue) and wakes at random; the drug kills growing cells only
     The post's own simulator (colony.js, the live colony) does the work, one event at a time: a few cells grow, the drug
     comes and kills every growing cell, the sleepers get through and the colony grows back after the wash (or, with no
     sleeper, is cleared). Where a cell lies is drawn; who divides, sleeps, wakes and dies, and when, is the simulation.
     Fetched when first needed.
     ------------------------------------------------------------------ */
  const sleep = (() => {
    const c = document.getElementById('sleep'), g = c.getContext('2d'), TAU = Math.PI * 2;
    const PACE = .55, MAXC = 700, REGROW = 4.5, HOLD = 2.2;        // hours of the colony per second; hours of regrowth shown; seconds an ending stays
    const TEAL = '#2dc8b2', CORAL = '#ff6b5e', GOLD = '#ffc857', BLUE = '#60b4ff', GRAY = '#8d97ad', MUTE = '#98958d';
    const out = ['s-phase', 's-cells', 's-asleep', 's-seed'].map(i => document.getElementById(i));
    let on = false, loading = null, col = null, M = null, phase = 'grow', tDose = 0, tWash = 0, ended = 0, hist = [], ghosts = [], pos = new Map();
    let pid = 0, prev = 0, told = 0, w = 0, h = 0, d = 1, round = 0;
    const load = () => loading = loading || new Promise((ok, no) => {
      const e = document.createElement('script');
      e.src = 'blog/sleeping-through-the-drug/colony.js'; e.onload = ok; e.onerror = no; document.head.appendChild(e);
    }).catch(e => { loading = null; throw e; });

    function layout() {
      const q = c.getBoundingClientRect(); d = Math.min(window.devicePixelRatio || 1, 2);
      w = c.width = Math.max(1, Math.round(q.width * d)); h = c.height = Math.max(1, Math.round(q.height * d));
    }
    function place(cell, from) {                           // drawn: a daughter starts beside its mother, then cells push apart
      const p = from && pos.get(from), a = Math.random() * TAU;
      pos.set(cell, p ? { x: p.x + Math.cos(a) * 7, y: p.y + Math.sin(a) * 7, a: p.a + (Math.random() - .5) * .8 } : { x: (Math.random() - .5) * 20, y: (Math.random() - .5) * 20, a: Math.random() * TAU });
    }
    function relax() {
      const cs = col.cells(), n = cs.length, P = cs.map(x => pos.get(x)), R = 11;
      for (let i = 0; i < n; i++) {
        const p = P[i]; if (!p) continue;
        p.x *= .996; p.y *= .996;                          // a gentle pull to the middle keeps the colony round
        for (let j = i + 1; j < n; j++) {
          const q = P[j]; if (!q) continue;
          const dx = q.x - p.x, dy = q.y - p.y, r2 = dx * dx + dy * dy;
          if (r2 < R * R && r2 > 1e-6) { const r = Math.sqrt(r2), f = (R - r) / r * .25; p.x -= dx * f; p.y -= dy * f; q.x += dx * f; q.y += dy * f; }
        }
      }
    }
    function fresh(tries) {
      const seed = (Math.random() * 4294967296) >>> 0; round++;
      M = window.Colony.MODEL; col = new window.Colony.Colony(M, seed);
      pos = new Map(); ghosts = []; hist = []; phase = 'grow'; ended = 0; tDose = M.growH; tWash = M.growH + M.doseH;
      col.cells().forEach(x => place(x, null));
      col.on = (kind, cell, baby) => {
        if (kind === 'divide') place(baby, cell);
        else if (kind === 'kill') { const p = pos.get(cell); if (p) ghosts.push({ x: p.x, y: p.y, a: p.a, t: performance.now() }); pos.delete(cell); }
      };
      out[3].textContent = '0x' + seed.toString(16).padStart(8, '0');
      layout(); draw(); tell();
      if (reduce) {                                        // no motion: the finished story, still (curve built in steps, cells settled, no ghosts)
        for (let t = .05; t <= tWash + REGROW * .8 && phase !== 'done'; t += .05) { run(t, 1e6); relax(); }
        for (let i = 0; i < 60; i++) relax();
        if (col.counts().living === 0 && (tries || 0) < 12) return fresh((tries || 0) + 1);   // the one still picture shows a colony that grew back
        ghosts = []; draw(); tell();
      }
    }
    function run(to, most) {                               // play the colony to hour `to`, switching the drug on and off on time
      while (col.t < to && phase !== 'done') {
        const stop = phase === 'grow' ? Math.min(to, tDose) : phase === 'drug' ? Math.min(to, tWash) : Math.min(to, tWash + REGROW);
        col.advance(stop, most);
        if (col.cells().length > MAXC) { phase = 'done'; ended = performance.now(); break; }
        if (col.t >= tDose && phase === 'grow') { phase = 'drug'; col.dose(); }
        else if (col.t >= tWash && phase === 'drug') { phase = 'back'; col.wash(); }
        else if (col.t >= tWash + REGROW && phase === 'back') { phase = 'done'; ended = performance.now(); }
        if (col.cells().length === 0 && phase !== 'grow') { phase = 'done'; ended = performance.now(); }
        if (stop >= to) break;
      }
      const n = col.counts(); if (!hist.length || col.t - hist[hist.length - 1][0] > .02) hist.push([col.t, n.living, n.asleep]);
    }
    function draw() {
      g.clearRect(0, 0, w, h);
      const wide = w >= 860 * d, cx = wide ? w * .64 : w * .74, cy = wide ? h * .5 : h * .8, k = d * (wide ? Math.min(2.4, Math.max(1.2, h / d / 330)) : .9);
      g.globalAlpha = 1; if (!wide) g.globalAlpha = .55;          // on a phone the colony sits low and faint, under the words
      if (col.drug) { const r = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * .6); r.addColorStop(0, 'rgba(255,107,94,.22)'); r.addColorStop(1, 'rgba(255,107,94,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); }
      const now = performance.now(), L = 12 * k, W = 5.5 * k;
      const rod = (p, ink, alpha) => {
        g.globalAlpha = alpha; g.strokeStyle = ink; g.lineWidth = W; g.lineCap = 'round';
        const dx = Math.cos(p.a) * L / 2, dy = Math.sin(p.a) * L / 2, x = cx + p.x * k, y = cy + p.y * k;
        g.beginPath(); g.moveTo(x - dx, y - dy); g.lineTo(x + dx, y + dy); g.stroke();
      };
      ghosts = ghosts.filter(q => now - q.t < 1600);
      ghosts.forEach(q => rod(q, now - q.t < 250 ? CORAL : GRAY, (wide ? .55 : .3) * (1 - (now - q.t) / 1600)));
      const full = wide ? 1 : .55;
      col.cells().forEach(x => { const p = pos.get(x); if (p) rod(p, col.asleep(x) ? BLUE : TEAL, full); });
      g.globalAlpha = 1;
      if (!wide || hist.length < 2) return;
      // the living cells on a log scale, over the whole story (gold), and the sleepers (blue)
      const bw = Math.min(260 * d, w * .2), bh = 110 * d, x0 = w - bw - 40 * d, y0 = h - bh - 40 * d, T = tWash + REGROW, top = Math.log10(MAXC);
      const X = t => x0 + Math.min(1, t / T) * bw, Y = v => y0 + bh - Math.log10(Math.max(1, v)) / top * bh;
      g.strokeStyle = '#3a404b'; g.lineWidth = d; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0, y0 + bh); g.lineTo(x0 + bw, y0 + bh); g.stroke();
      g.fillStyle = 'rgba(255,107,94,.14)'; g.fillRect(X(tDose), y0, X(tWash) - X(tDose), bh);
      [[1, GOLD], [2, BLUE]].forEach(([j, ink]) => {
        g.beginPath(); let started = false;
        hist.forEach(r => { if (r[j] > 0) { g[started ? 'lineTo' : 'moveTo'](X(r[0]), Y(r[j])); started = true; } });
        g.strokeStyle = ink; g.lineWidth = 2 * d; g.lineJoin = 'round'; g.stroke();
      });
      g.font = `400 ${11 * d}px "IBM Plex Mono", monospace`; g.textBaseline = 'top'; g.textAlign = 'left';
      g.fillStyle = MUTE; g.fillText('living cells, log scale', x0, y0 + bh + 10 * d);
      g.fillStyle = CORAL; g.textAlign = 'center'; g.fillText('drug', (X(tDose) + X(tWash)) / 2, y0 - 16 * d);
    }
    function tell() {
      const n = col.counts(), gone = phase === 'done' && n.living === 0;
      out[0].textContent = gone ? 'cleared' : phase === 'grow' ? 'growing' : phase === 'drug' ? 'the drug' : phase === 'back' ? 'growing back' : 'grown back';
      out[1].textContent = String(n.living); out[2].textContent = String(n.asleep);
    }
    function loop(now) {
      pid = 0;
      const dt = Math.min(.05, (now - prev) / 1000); prev = now;
      if (phase === 'done') { if (now - ended > HOLD * 1000) fresh(); }
      else run(col.t + dt * PACE, 4000);
      relax(); draw();
      if (now - told > 120) { told = now; tell(); }
      wake();
    }
    function wake() {
      if (!on || reduce || userPaused || !visible || document.hidden || pid) return;
      prev = performance.now();
      pid = requestAnimationFrame(t => { prev = Math.min(prev, t - 16); loop(t); });
    }
    let rz6 = 0;
    addEventListener('resize', () => { clearTimeout(rz6); rz6 = setTimeout(() => { if (on) { layout(); draw(); } }, 150); });
    document.getElementById('s-new').addEventListener('click', () => { if (on) fresh(); });
    return { wake, load, secs: () => 28, start: () => load().then(() => { fresh(); on = true; wake(); }), stop: () => { on = false; round++; } };
  })();
  /* ------------------------------------------------------------------
     Hero, ninth model: the swimming cells of the too-small-to-steer post.
       a cell swims straight, tumbles, and sets off at random; while it meets more and more food it tumbles less
     The post's own simulator (swim.js, the live swimmers) does the work, one event at a time, in open water. All the
     cells are let go at one point; the food (the glow) moves every MOVE seconds, or to where the visitor clicks.
     Where each cell is, which way it points and when it tumbles is the simulation; its size, tail and colors are drawn.
     Fetched when first needed.
     ------------------------------------------------------------------ */
  const steer = (() => {
    const c = document.getElementById('steer'), g = c.getContext('2d'), TAU = Math.PI * 2;
    const PACE = 20, MOVE = 12, TRAIL = 9, NEAR = 150, SPAN = 480;    // times life; seconds between moves; s of trail (the cells' time); um; s of curve
    const TEAL = '45,200,178', CORAL = '#ff6b5e', GOLD = '#ffc857', MUTE = '#98958d';
    const out = ['c-near', 'c-tum', 'c-t', 'c-seed'].map(i => document.getElementById(i));
    let on = false, loading = null, sc = null, N = 160, spot = [0, 0], mark = [0, 0], trails = [], hist = [], tum = 0, moved = 0, clock = 0;
    let pid = 0, prev = 0, told = 0, w = 0, h = 0, d = 1, k = 1, wide = true;
    const load = () => loading = loading || new Promise((ok, no) => {
      const e = document.createElement('script');
      e.src = 'blog/too-small-to-steer/swim.js'; e.onload = ok; e.onerror = no; document.head.appendChild(e);
    }).catch(e => { loading = null; throw e; });

    // the picture: k canvas pixels per micrometer, (0, 0) at the middle of the cells' part of the header
    function layout() {
      const q = c.getBoundingClientRect(); d = Math.min(window.devicePixelRatio || 1, 2);
      w = c.width = Math.max(1, Math.round(q.width * d)); h = c.height = Math.max(1, Math.round(q.height * d));
      wide = w >= 860 * d; k = wide ? Math.min(h / 1050, w / 1700) : w / 760;
    }
    const X = x => (wide ? w * .69 : w * .5) + x * k, Y = y => (wide ? h * .5 : h * .76) + y * k;
    const food = () => ({ kind: 2, p: [1, 1000, spot[0], spot[1], 250] });
    const dist = z => Math.hypot(z.x - spot[0], z.y - spot[1]);
    function elsewhere() {                                 // a new place for the food, in view and well away from the last one
      const a = (wide ? w * .2 : w * .32) / k, b = (wide ? h * .28 : h * .12) / k;
      let q, n = 0;
      do { q = [(Math.random() * 2 - 1) * a, (Math.random() * 2 - 1) * b]; } while (Math.hypot(q[0] - spot[0], q[1] - spot[1]) < (wide ? 420 : 260) && ++n < 60);
      return q;
    }
    function put(q) { spot = q; sc.setFood(food()); moved = clock; }
    function fresh() {
      const seed = (Math.random() * 4294967296) >>> 0;
      layout(); N = wide ? 160 : 70; clock = 0; moved = 0; tum = 0; hist = [];
      spot = [0, 0]; const from = elsewhere(); spot = from; spot = elsewhere(); mark = spot.slice();
      sc = new window.Swim.School({ n: N, seed, food: food(), pond: 0, enzymes: 'poisson', start: from });
      trails = sc.cells.map(z => [[0, z.x, z.y, 0]]);
      sc.on = (kind, z, t) => { trails[z.id].push([t, z.x, z.y, kind === 'tumble' ? 1 : 0]); if (kind === 'tumble') tum++; };
      out[3].textContent = '0x' + seed.toString(16).padStart(8, '0');
      if (reduce) for (let i = 0; i < 400; i++) run(.5);   // no motion: the crowd after 200 s, still
      draw(); tell();
    }
    function run(dt) {
      sc.advance(sc.t + dt);
      for (const a of trails) while (a.length > 1 && a[1][0] < sc.t - TRAIL) a.shift();
      if (!hist.length || sc.t - hist[hist.length - 1][0] > 2) { hist.push([sc.t, near() / N]); while (hist.length > 2 && hist[1][0] < sc.t - SPAN) hist.shift(); }
    }
    const near = () => sc.cells.reduce((n, z) => n + (dist(z) < NEAR), 0);
    function draw() {
      g.clearRect(0, 0, w, h);
      const full = wide ? 1 : .5;                          // on a phone the cells sit low and faint, under the words
      const gx = X(mark[0]), gy = Y(mark[1]), R = 620 * k, glow = g.createRadialGradient(gx, gy, 0, gx, gy, R);
      glow.addColorStop(0, `rgba(255,200,87,${.5 * full})`); glow.addColorStop(.38, `rgba(255,200,87,${.2 * full})`); glow.addColorStop(1, 'rgba(255,200,87,0)');
      g.fillStyle = glow; g.fillRect(0, 0, w, h);
      g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 1.2 * d;
      sc.cells.forEach((z, i) => {                         // trails, fading with age, a coral dot at each tumble
        const a = trails[i], m = a.length;
        for (let j = 0; j < m; j++) {
          const p = a[j], q = j + 1 < m ? a[j + 1] : [sc.t, z.x, z.y], f = 1 - (sc.t - q[0]) / TRAIL;
          if (f <= 0) continue;
          g.strokeStyle = `rgba(${TEAL},${(.34 * f * full).toFixed(3)})`; g.beginPath(); g.moveTo(X(p[1]), Y(p[2])); g.lineTo(X(q[1]), Y(q[2])); g.stroke();
          if (p[3]) { g.globalAlpha = Math.max(0, 1 - (sc.t - p[0]) / TRAIL) * .55 * full; g.fillStyle = CORAL; g.beginPath(); g.arc(X(p[1]), Y(p[2]), 1.6 * d, 0, TAU); g.fill(); g.globalAlpha = 1; }
        }
      });
      const L = (wide ? 9 : 7) * d, wob = clock * 9;
      sc.cells.forEach(z => {                              // the cells, drawn far bigger than life: gold at the food, coral while tumbling
        const a = z.th + (z.tum && !reduce ? .7 * Math.sin(wob * 2 + z.id) : 0), ux = Math.cos(a), uy = Math.sin(a), x = X(z.x), y = Y(z.y);
        if (x < -20 * d || y < -20 * d || x > w + 20 * d || y > h + 20 * d) return;
        const ink = z.tum ? CORAL : dist(z) < NEAR ? GOLD : `rgb(${TEAL})`;
        g.globalAlpha = .55 * full; g.strokeStyle = ink; g.lineWidth = d; g.beginPath();
        for (let i = 0; i <= 5; i++) { const s = L * (.5 + i * .22), v = Math.sin(i * 1.5 + wob + z.id) * L * .14, px = x - ux * s - uy * v, py = y - uy * s + ux * v; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
        g.stroke(); g.globalAlpha = full; g.lineWidth = L * .5; g.beginPath(); g.moveTo(x - ux * L * .28, y - uy * L * .28); g.lineTo(x + ux * L * .28, y + uy * L * .28); g.stroke();
      });
      g.globalAlpha = 1;
      if (!wide || hist.length < 2) return;
      // the share of the cells at the food: it falls when the food moves and climbs again
      const bw = Math.min(220 * d, w * .16), bh = 64 * d, x0 = w - bw - 40 * d, y0 = h - bh - 44 * d, t0 = Math.max(0, sc.t - SPAN);
      g.fillStyle = 'rgba(12,13,16,.62)'; g.fillRect(x0 - 14 * d, y0 - 12 * d, bw + 28 * d, bh + 42 * d);
      g.strokeStyle = '#3a404b'; g.lineWidth = d; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0, y0 + bh); g.lineTo(x0 + bw, y0 + bh); g.stroke();
      g.strokeStyle = GOLD; g.lineWidth = 2 * d; g.beginPath();
      hist.forEach((r, i) => { const px = x0 + Math.max(0, r[0] - t0) / SPAN * bw, py = y0 + bh * (1 - r[1]); if (i) g.lineTo(px, py); else g.moveTo(px, py); });
      g.stroke();
      g.font = `400 ${11 * d}px "IBM Plex Mono", monospace`; g.textBaseline = 'top'; g.textAlign = 'left'; g.fillStyle = MUTE; g.fillText('share at the food', x0, y0 + bh + 9 * d);
    }
    function tell() {
      out[0].textContent = near() + '/' + N; out[1].textContent = tum.toLocaleString('en-US');
      out[2].textContent = Math.floor(sc.t / 60) + ':' + String(Math.floor(sc.t % 60)).padStart(2, '0');
    }
    function loop(now) {
      pid = 0;
      const dt = Math.min(.05, (now - prev) / 1000); prev = now; clock += dt;
      if (clock - moved > MOVE) put(elsewhere());
      run(dt * PACE);
      for (const i of [0, 1]) mark[i] += (spot[i] - mark[i]) * (1 - Math.exp(-dt * 7));       // the glow glides to the food's new place (a drawn touch, under half a second)
      draw();
      if (now - told > 120) { told = now; tell(); }
      wake();
    }
    function wake() {
      if (!on || reduce || userPaused || !visible || document.hidden || pid) return;
      prev = performance.now();
      pid = requestAnimationFrame(t => { prev = Math.min(prev, t - 16); loop(t); });
    }
    function byHand(q) {
      if (!on || !sc) return; put(q);
      if (reduce) for (let i = 0; i < 400; i++) run(.5);
      if (reduce || userPaused) { mark = spot.slice(); draw(); tell(); }
    }
    let rz7 = 0;
    addEventListener('resize', () => { clearTimeout(rz7); rz7 = setTimeout(() => { if (on) { layout(); draw(); } }, 150); });
    document.querySelector('.stage').addEventListener('click', e => {
      if (!on || e.target.closest('a, button, .hero-body > *')) return;
      const q = c.getBoundingClientRect(); byHand([((e.clientX - q.left) * d - X(0)) / k, ((e.clientY - q.top) * d - Y(0)) / k]);
    });
    document.getElementById('c-move').addEventListener('click', () => byHand(elsewhere()));
    return { wake, load, secs: () => 36, start: () => load().then(() => { fresh(); on = true; wake(); }), stop: () => { on = false; } };
  })();
  /* The models take turns. To add one: a tab and a .readout in index.html, and an entry here with
     start() (a promise is fine), stop(), secs() on screen, a class for the header, and load() to fetch early. */
  const schlogl = {
    secs: () => Math.min(30, Math.max(18, cv.clientWidth / PX_PER_S)),        // one sweep of the chart
    start: () => { active = true; reseed((Math.random() * 4294967296) >>> 0); disp.fill(0); if (reduce) staticRender(); schedule(); },
    stop: () => { active = false; }
  };
  const SCENES = [{ m: schlogl, cls: 'show-schlogl' }, { m: waves, cls: 'show-waves' }, { m: towns, cls: 'show-towns' }, { m: luck, cls: 'show-luck' }, { m: rotors, cls: 'show-rotors' }, { m: dishes, cls: 'show-dishes' }, { m: middle, cls: 'show-middle' }, { m: sleep, cls: 'show-sleep' }, { m: steer, cls: 'show-steer' }];
  const tabs = [...document.querySelectorAll('#tabs button')], outs = [...document.querySelectorAll('.deck .readout')];
  let cur = 0, spent = 0, busy = false;
  function show(k) {
    if (busy || k === cur) return;
    busy = true;
    Promise.resolve().then(() => SCENES[k].m.start()).then(() => {
      const old = cur;
      SCENES.forEach((s, i) => hero.classList.toggle(s.cls, i === k));
      tabs.forEach((t, i) => t.setAttribute('aria-pressed', String(i === k)));
      outs.forEach((o, i) => o.classList.toggle('off', i !== k));
      cur = k; spent = 0; busy = false;
      SCENES[old].m.stop();
    }).catch(() => { SCENES[k].m.stop(); spent = 0; busy = false; });         // could not load: stay with this one
  }
  tabs.forEach((t, k) => t.addEventListener('click', () => show(k)));
  let before = performance.now();
  if (!reduce) setInterval(() => {
    const now = performance.now(), dt = Math.min(1, (now - before) / 1000), S = SCENES[cur].m.secs(), next = (cur + 1) % SCENES.length;
    before = now;
    if (busy || userPaused || !visible || document.hidden) return;
    spent += dt;
    tabs.forEach((t, i) => { t.lastElementChild.style.transform = 'scaleX(' + (i === cur ? Math.min(1, spent / S) : 0) + ')'; });
    if (spent > S - 6 && SCENES[next].m.load) SCENES[next].m.load().catch(() => {});
    if (spent >= S) show(next);
  }, 100);
  schedule();
  document.getElementById('b-seed').addEventListener('click', () => {
    reseed((Math.random() * 4294967296) >>> 0);
    if (reduce) staticRender();
  });
  document.getElementById('b-drop').addEventListener('click', () => {
    dropAll();
    if (reduce) staticRender();
  });

  /* ------------------------------------------------------------------
     Work: a field of cells, each running the same gene switch exactly.
       gene off -> on   KON (much faster near a signal)
       gene on -> off   KOFF
       on: make protein B        protein: lost at D per molecule
     One signal drifts across by itself; the pointer is a second one.
     ------------------------------------------------------------------ */
  (() => {
    const c = document.getElementById('cells');
    if (!c) return;
    const g = c.getContext('2d');
    const KON = 0.035, KOFF = 0.16, B = 46, D = 1.1, BOOST = 60, REACH = 120;
    let w = 0, h = 0, d = 1, cols = 0, rows = 0, gap = 26, n = 0;
    let on, cnt, rad, px, py;
    let mx = -1e4, my = -1e4, clock = 0, seen = false, pid = 0, prev = 0;

    function build() {
      d = Math.min(window.devicePixelRatio || 1, 2);
      const r = c.getBoundingClientRect();
      w = c.width = Math.max(1, Math.round(r.width * d));
      h = c.height = Math.max(1, Math.round(r.height * d));
      gap = (r.width < 600 ? 20 : 26) * d;
      cols = Math.max(1, Math.floor(w / gap));
      rows = Math.max(1, Math.floor(h / (gap * 0.866)));
      n = cols * rows;
      on = new Uint8Array(n); cnt = new Int32Array(n); rad = new Float32Array(n);
      px = new Float32Array(n); py = new Float32Array(n);
      const ox = (w - (cols - 0.5) * gap) / 2, oy = (h - (rows - 1) * gap * 0.866) / 2;
      for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++, k++) {
        px[k] = ox + (i + (j & 1) * 0.5) * gap;
        py[k] = oy + j * gap * 0.866;
        if (Math.random() < 0.18) { on[k] = 1; cnt[k] = (Math.random() * 40) | 0; }
      }
    }

    function near(k, sx, sy, reach) {
      const dx = px[k] - sx, dy = py[k] - sy;
      return dx * dx + dy * dy < reach * reach;
    }

    function tick(dt) {
      clock += dt;
      // the wandering signal
      const sx = w * (0.5 + 0.44 * Math.sin(clock * 0.21)), sy = h * (0.5 + 0.36 * Math.sin(clock * 0.34 + 1.3));
      const reach = REACH * d;
      for (let k = 0; k < n; k++) {
        const kon = (near(k, sx, sy, reach) || near(k, mx, my, reach)) ? KON * BOOST : KON;
        let t = 0, o = on[k], m = cnt[k];
        for (;;) {
          const a1 = o ? KOFF : kon, a2 = o ? B : 0, a3 = D * m, a0 = a1 + a2 + a3;
          t -= Math.log(1 - Math.random()) / a0;
          if (t > dt) break;
          const u = Math.random() * a0;
          if (u < a1) o ^= 1; else if (u < a1 + a2) m++; else m--;
        }
        on[k] = o; cnt[k] = m;
      }
      return [sx, sy, reach];
    }

    function draw(sig, ease) {
      g.clearRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      for (let pass = 0; pass < 3; pass++) {           // 0 idle, 1 fading, 2 on
        g.beginPath();
        for (let k = 0; k < n; k++) {
          const kind = on[k] ? 2 : (cnt[k] > 2 ? 1 : 0);
          if (kind !== pass) continue;
          if (pass === 0) rad[k] += (1.1 * d - rad[k]) * ease;
          else rad[k] += ((1.4 + Math.sqrt(cnt[k]) * 1.25) * d - rad[k]) * ease;
          g.moveTo(px[k] + rad[k], py[k]);
          g.arc(px[k], py[k], rad[k], 0, 6.2832);
        }
        g.fillStyle = pass === 0 ? 'rgba(120,126,138,.55)' : pass === 1 ? 'rgba(63,208,192,.6)' : 'rgba(255,179,71,.82)';
        g.fill();
      }
      g.globalCompositeOperation = 'source-over';
      g.lineWidth = d;
      for (const [x0, y0] of [[sig[0], sig[1]], [mx, my]]) {
        g.beginPath(); g.arc(x0, y0, sig[2], 0, 6.2832);
        g.strokeStyle = 'rgba(236,232,223,.13)'; g.stroke();
      }
    }

    function loop(now) {
      pid = 0;
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
      draw(tick(dt), 0.2);
      go();
    }
    function go() {
      if (reduce || !seen || document.hidden || pid) return;
      prev = performance.now();
      pid = requestAnimationFrame(t => { prev = Math.min(prev, t - 16); loop(t); });
    }
    function still() { let s; for (let i = 0; i < 120; i++) s = tick(0.05); draw(s, 1); }

    build();
    if (reduce) still();
    let rz2 = 0;
    addEventListener('resize', () => { clearTimeout(rz2); rz2 = setTimeout(() => { build(); if (reduce) still(); }, 150); });
    c.addEventListener('pointermove', e => {
      const r = c.getBoundingClientRect();
      mx = (e.clientX - r.left) * d; my = (e.clientY - r.top) * d;
    });
    c.addEventListener('pointerleave', () => { mx = my = -1e4; });
    document.addEventListener('visibilitychange', go);
    new IntersectionObserver(e => { seen = e[0].isIntersecting; go(); }).observe(c);
  })();

  /* ------------------------------ page ------------------------------ */
  // name: one span per letter, so each can rise on load
  const h1 = document.getElementById('name');
  if (h1 && !reduce) {
    const txt = h1.textContent;
    h1.textContent = '';
    [...txt].forEach((c, i) => {
      const sp = document.createElement('span');
      sp.setAttribute('aria-hidden', 'true');
      if (c === ' ') sp.className = 'sp';
      else { sp.className = 'ch'; sp.textContent = c; sp.style.setProperty('--i', i); }
      h1.appendChild(sp);
    });
  }

  document.querySelectorAll('.code .ln').forEach((l, i) => l.style.setProperty('--i', i));
  document.querySelectorAll('.stats .reveal, .papers .reveal, .cv .reveal')
    .forEach(el => el.style.setProperty('--d', ([...el.parentNode.children].indexOf(el) * 90) + 'ms'));

  function countUp(el) {
    const end = parseFloat(el.dataset.count), dec = +(el.dataset.dec || 0);
    if (reduce) return;
    const t0 = performance.now(), dur = 1400;
    (function tick(now) {
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 4);
      el.textContent = (end * e).toFixed(dec);
      if (p < 1) requestAnimationFrame(tick);
    })(t0);
  }

  const io = new IntersectionObserver(entries => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      en.target.classList.add('in');
      en.target.querySelectorAll('[data-count]').forEach(countUp);
      io.unobserve(en.target);
    }
  }, { threshold: 0.18 });
  document.querySelectorAll('.reveal, .code').forEach(el => io.observe(el));

  document.querySelectorAll('.card').forEach(card => {
    card.addEventListener('pointermove', e => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      card.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  });
})();
