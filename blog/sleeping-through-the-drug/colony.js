/* The live colony of day 8 (persisters): a small colony the reader doses with a drug, washes, and watches grow back, simulated exactly.
   The rules are the modeller's switch (T/model/model.py, T/model/chance.py, setting "live"): a growing cell divides, now and then it falls
   asleep, a sleeping cell wakes now and then, and the drug kills growing cells only (at kmax times their growth rate). Before and during the
   dose the food is plenty; the wash brings a dish of fresh food, and from then on each division eats one unit of it. Every event is drawn one at a
   time (Gillespie's direct method) from the colony's counts, and then the cell it happens to is picked evenly among the cells of its kind,
   so the colony is the same random process as model.py, with the rates of MODEL below, and every drawn cell is a cell of that process.
   In a page: Colony.mount(element). In node: require("./colony.js") gives the same Colony and MODEL, for test_colony.js. */
(function (root) {
  "use strict";
  /* The model: copied from the modeller's results.json (test_colony.js reads both and fails if they differ). Rates are per hour.
     grow: division rate of a growing cell with plenty of food; food: units of food the wash brings (one division eats one);
     fall / wake: falling asleep / waking, per cell; kmax: the drug kills a growing cell at kmax x grow; n0: growing cells at the start;
     growH / doseH: the hours of growth before the dose and of the dose in the modeller's setting (the page waits for the reader there). */
  var MODEL = /*MODEL*/{"grow": 1.04, "fall": 0.01, "wake": 0.33, "kmax": 5, "n0": 4, "food": 300, "growH": 4.15, "doseH": 3}/*END*/;
  /* The slider moves `fall`, on a log scale; `main` is model.py's rate (from the toxin model), marked on the slider. */
  var SLIDER = { key: "fall", lo: 3e-5, hi: 0.1, main: 6.57e-5 };

  function mix(h) { h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return h ^ (h >>> 16); }
  /* Random numbers from `seed` (sfc32), 53 bits, between 0 and 1, never 0 or 1. */
  function random(seed) {
    var a = mix(seed + 0x9e3779b9 | 0), b = mix(seed + 0x3c6ef372 | 0), c = mix(seed + 0xdaa66d2b | 0), n = 1;
    function u32() { var r = (((a + b) | 0) + n) | 0; n = (n + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + r) | 0; return r >>> 0; }
    for (var i = 0; i < 20; i++) u32();
    return function () { return ((u32() >>> 5) * 67108864 + (u32() >>> 6) + 0.5) / 9007199254740992; };
  }

  /* The colony: G growing cells, S asleep, F food (F = Infinity: plenty, before the first wash). Four channels:
       fall   G -> S        G fall            wake   S -> G        S wake
       divide G -> 2 G      G grow (plenty)   kill   G -> (dead)   G kmax grow, while the drug is on
              G + F -> 2 G  G grow F / food (after a wash: mass action with rate constant grow / food, as model.py)
     The cells are kept in two lists (growing, asleep) so that the one an event happens to is picked evenly in one step.
     `fault` is for test_colony.js only, planted errors the test must catch: "sleepers" (the drug kills sleepers too), "wake" (waking twice as
     fast), "food" (division ignores the food), "wash" (the wash brings no food). */
  function Colony(model, seed, fault) {
    var m = {}, k; for (k in model) m[k] = model[k];
    var uni = random(seed >>> 0), me = this, G = [], S = [], ev = 0;
    me.t = 0; me.drug = false; me.events = 0; me.model = m; me.F = Infinity; me.G = G; me.S = S;
    function push(L, c) { c.at = L.length; c.L = L; L.push(c); }
    function drop(c) { var L = c.L, last = L.pop(); if (last !== c) { L[c.at] = last; last.at = c.at; } c.L = null; }
    function pick(L) { return L[Math.min(L.length - 1, Math.floor(uni() * L.length))]; }
    me.counts = function () { return { living: G.length + S.length, asleep: S.length, food: me.F }; };
    me.set = function (key, v) { m[key] = v; };
    me.dose = function () { me.drug = true; };
    me.wash = function () { me.drug = false; if (fault !== "wash") me.F = m.food; };
    me.asleep = function (c) { return c.L === S; };
    me.cells = function () { return G.concat(S); };
    /* `on` hears every event: on(kind, cell, daughter) with kind "fall" / "wake" / "divide" / "kill". */
    me.on = null;
    /* Play the colony forward to time `end` (hours), or `most` events, whichever comes first. Stopping between events is exact (no memory). */
    me.advance = function (end, most) {
      if (!(end > me.t)) return 0;                                   /* the clock never runs backwards */
      var n = 0;
      while (n < (most || Infinity)) {
        var g = G.length, s = S.length, F = me.F;
        var r0 = g * m.fall, r1 = s * m.wake * (fault === "wake" ? 2 : 1), r2 = F === Infinity || fault === "food" ? g * m.grow : F > 0 ? g * m.grow * F / m.food : 0;
        var r3 = me.drug ? g * m.kmax * m.grow : 0, r4 = me.drug && fault === "sleepers" ? s * m.kmax * m.grow : 0, A = r0 + r1 + r2 + r3 + r4;
        if (!(A > 0)) { me.t = end; break; }
        var dt = -Math.log(uni()) / A; if (me.t + dt > end) { me.t = end; break; }
        me.t += dt; n++; me.events++;
        var u = uni() * A, c;
        if (u < r0) { c = pick(G); drop(c); push(S, c); if (me.on) me.on("fall", c); }
        else if (u < r0 + r1) { c = pick(S); drop(c); push(G, c); if (me.on) me.on("wake", c); }
        else if (u < r0 + r1 + r2) { c = pick(G); if (me.F > 0) me.F--; c.born = me.t; var b = { id: ev++, born: me.t, from: c }; push(G, b); if (me.on) me.on("divide", c, b); }
        else { c = u < r0 + r1 + r2 + r3 ? pick(G) : pick(S); drop(c); if (me.on) me.on("kill", c); }
      }
      return n;
    };
    /* `start` ({G, S, F}) is for test_colony.js: another start than n0 growing cells with plenty of food. */
    var st = arguments[3] || { G: m.n0, S: 0, F: Infinity }, f; me.F = st.F;
    for (f = 0; f < st.G; f++) push(G, { id: ev++, born: 0, from: null });
    for (f = 0; f < st.S; f++) push(S, { id: ev++, born: 0, from: null });
  }
  /* ------------------------------------------------------------------------------------------------------------ the page */
  var TEAL = "#2dc8b2", GOLD = "#ffc857", CORAL = "#ff6b5e", BLUE = "#60b4ff", GRAY = "#c3c9d6", INK = "#f2f4f8", DIM = "#a9b0bf", BG = "#080c14";
  var GHOST = 1100, PACE = 1.2, WAIT = 3, DRUG_MAX = 12, MIN_VIEW = 11, TAU = Math.PI * 2; /* hours of the colony per second on screen; hours the clock goes on
     after the colony grew back, and after a dose; the dish shows at least MIN_VIEW cell widths from the middle (about 350 cells), more as it grows */
  var HTML = '<div class="pc-grid"><canvas class="pc-dish" role="img" tabindex="-1"></canvas><div class="pc-side">' +
    '<div class="pc-say"><p class="pc-status"></p><p class="pc-sub"></p></div>' +
    '<div class="pc-btns"><button type="button" class="pc-btn pc-dose">Add the drug</button><button type="button" class="pc-btn pc-wash" disabled>Wash it away</button>' +
    '<button type="button" class="pc-btn pc-new">New colony</button></div>' +
    '<label class="pc-lab">How often cells fall asleep <span class="pc-val"></span><input class="pc-range" type="range" min="0" max="1000" step="1"></label>' +
    '<p class="pc-title">Living cells, on a log scale</p><canvas class="pc-chart" role="img"></canvas>' +
    '<p class="pc-key"><span><i style="background:' + GOLD + '"></i>all living cells</span><span><i style="background:' + BLUE + '"></i>asleep</span><span><i class="pc-band"></i>drug on</span></p>' +
    '<p class="pc-small"><span class="pc-note"></span> <span class="pc-seed"></span></p></div></div><p class="pc-live" aria-live="polite"></p>';

  function mount(el, opt) {
    opt = opt || {};
    el.classList.add("pc-root"); el.innerHTML = HTML;
    var $ = function (c) { return el.querySelector(".pc-" + c); }, D = $("dish"), G = $("chart"), range = $("range");
    var calm = !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches), seen = !root.IntersectionObserver, raf = 0, before = 0;
    var seed, col, slots, where, hist, bands, ghosts, atDose, woke, washAt, doseAt, fullAt, phase, viewR, told = "", sl = SLIDER, rate = MODEL[sl.key];
    function clock() { return root.performance ? root.performance.now() : Date.now(); }
    function lg(v) { return Math.log(v); }
    function toRange(v) { return Math.round(1000 * (lg(v) - lg(sl.lo)) / (lg(sl.hi) - lg(sl.lo))); }
    function fromRange(p) { var v = Math.exp(lg(sl.lo) + p / 1000 * (lg(sl.hi) - lg(sl.lo))); var e = Math.pow(10, Math.floor(Math.log10(v)) - 1); return Math.round(v / e) * e; }
    function oneIn(v) { var n = 1 / v, e = n >= 100 ? Math.pow(10, Math.floor(Math.log10(n)) - 1) : 1; return Math.round(n / e) * e; }
    function sayRate(v) { return "about 1 growing cell in " + oneIn(v).toLocaleString("en-US") + " each hour"; }
    /* The dish: places on a hex grid inside a circle, nearest the middle first. A daughter takes the free place nearest its mother. */
    function places(n) {
      var out = [], r = Math.sqrt(n / (Math.PI * 0.9069)) + 1.5, i, j, y, x;
      for (j = -Math.ceil(r); j <= Math.ceil(r); j++) for (i = -Math.ceil(r); i <= Math.ceil(r); i++) { x = i + (j & 1) * 0.5; y = j * 0.866; if (x * x + y * y <= r * r) out.push({ x: x, y: y, d: x * x + y * y, who: null }); }
      out.sort(function (a, b) { return a.d - b.d; }); var far = 0; out.forEach(function (p) { far = Math.max(far, Math.sqrt(p.d)); }); out.R = far + 0.8; return out;
    }
    function seat(c, near) {
      var best = null, bd = Infinity; for (var i = 0; i < slots.length; i++) { var p = slots[i]; if (p.who) continue; var d = near ? (p.x - near.x) * (p.x - near.x) + (p.y - near.y) * (p.y - near.y) : p.d; if (d < bd) { bd = d; best = p; } }
      if (best) { best.who = c; where.set(c, { p: best, ang: (seed * 0.001 + c.id * 2.399) % TAU }); }
    }
    function fresh(s) {
      seed = s >>> 0; col = new Colony(MODEL, seed); col.set(sl.key, rate); slots = places(4000); where = new Map(); ghosts = []; hist = []; bands = [];
      atDose = null; woke = 0; washAt = null; doseAt = null; fullAt = null; phase = "grow"; viewR = 0;
      col.cells().forEach(function (c) { seat(c, null); });
      col.on = function (kind, c, b) {
        if (kind === "divide") seat(b, where.get(c) ? where.get(c).p : null);
        else if (kind === "kill") { var w = where.get(c); if (w) { if (!calm) ghosts.push({ p: w.p, ang: w.ang, wall: clock() }); w.p.who = null; where.delete(c); } }
        else if (kind === "wake" && washAt !== null) woke++;
        note();
      };
      note(); $("seed").textContent = "Colony " + seed + "."; range.value = toRange(rate); show();
    }
    function note() { var n = col.counts(); var h = hist[hist.length - 1]; if (!h || h.l !== n.living || h.s !== n.asleep) hist.push({ t: col.t, l: n.living, s: n.asleep }); }
    function state() { var n = col.counts(); return { t: col.t, living: n.living, asleep: n.asleep, food: n.food, drug: col.drug, phase: phase, atDose: atDose, woke: woke, seed: seed, rate: rate, events: col.events, hist: hist.length, drawn: where.size }; }
    /* What the colony does by itself, and where the clock waits for the reader (waiting is not part of the model: nothing happens then).
       grow:   plenty of food; the clock waits at growH hours (the modeller's dose time), the reader may dose before.
       drug:   until the reader washes; the clock waits DRUG_MAX hours after the dose.
       washed: a dish of fresh food; the colony eats it (phase back, the clock waits WAIT hours more) or no cell is left (cleared). */
    function limit() {
      if (phase === "grow") return MODEL.growH; if (phase === "drug") return doseAt + DRUG_MAX; if (phase === "back") return fullAt + WAIT; return Infinity;
    }
    function step(h) {
      var end = Math.min(col.t + h, limit()); if (end > col.t) col.advance(end);
      var n = col.counts();
      if (n.living === 0) phase = "cleared";
      else if (phase === "washed" && n.food === 0) { phase = "back"; fullAt = col.t; }
    }
    function stopped() { return phase === "cleared" || col.t >= limit() - 1e-9; }
    function dose() {
      if (col.drug || phase === "cleared") return; atDose = col.counts().asleep; col.dose(); doseAt = col.t; bands.push([col.t, null]); phase = "drug"; washAt = null; woke = 0;
      if (calm) step(MODEL.doseH); go(); show();
    }
    function wash() {
      if (!col.drug) return; col.wash(); bands[bands.length - 1][1] = col.t; washAt = col.t; woke = 0; fullAt = null; phase = col.counts().living ? "washed" : "cleared";
      if (calm) { var t0 = col.t; while (phase === "washed" && col.t - t0 < 96) step(1); } go(); show();
    }
    function words() {
      var n = col.counts(), was = atDose === 1 ? "1 was" : atDose + " were";
      if (phase === "grow") return stopped() ? ["Ready for the drug", n.living + " cells, " + n.asleep + " asleep. Add the drug when you like."] : ["The colony grows", n.living + " cells, " + n.asleep + " asleep."];
      if (phase === "drug") return [n.living + " still living", was + " asleep when the drug came. " + n.asleep + " asleep now." + (col.t - doseAt >= MODEL.doseH ? " Wash it away when you like." : "")];
      if (phase === "washed") return ["Drug washed away", was + " asleep when the drug came. " + n.living + " living, " + woke + " woke since the wash."];
      if (phase === "cleared") return ["Cleared: no cell left", atDose === null ? "" : was + " asleep when the drug came."];
      return ["The colony grew back", was + " asleep when the drug came. " + woke + " woke. Dose it again: the new cells are just as easy to kill."];
    }
    /* Drawing. */
    function size(C, w, h) { var r = Math.min(2, root.devicePixelRatio || 1); if (C.width !== Math.round(w * r) || C.height !== Math.round(h * r)) { C.width = Math.round(w * r); C.height = Math.round(h * r); } var x = C.getContext("2d"); x.setTransform(r, 0, 0, r, 0, 0); return x; }
    function rod(x, cx, cy, ang, len, wid, fill, line) {
      var dx = Math.cos(ang) * (len - wid) / 2, dy = Math.sin(ang) * (len - wid) / 2;
      x.lineCap = "round"; x.lineWidth = wid; x.strokeStyle = fill; x.beginPath(); x.moveTo(cx - dx, cy - dy); x.lineTo(cx + dx, cy + dy); x.stroke();
      if (line) { x.lineWidth = 1.2; x.strokeStyle = line; x.stroke(); }
    }
    function drawDish() {
      var w = D.clientWidth; if (w < 60) return; var x = size(D, w, w), c = w / 2, now = col.t, far = MIN_VIEW;
      where.forEach(function (w2) { far = Math.max(far, Math.sqrt(w2.p.d) + 1.2); }); ghosts.forEach(function (g) { far = Math.max(far, Math.sqrt(g.p.d) + 1.2); });
      viewR = calm || !viewR ? far : viewR + Math.max(0, far - viewR) * 0.08; var k = (w / 2 - 10) / viewR;
      x.clearRect(0, 0, w, w); x.beginPath(); x.arc(c, c, w / 2 - 3, 0, TAU); x.fillStyle = col.drug ? "rgba(255,107,94,0.16)" : "rgba(195,201,214,0.05)"; x.fill();
      x.lineWidth = 2; x.strokeStyle = col.drug ? "rgba(255,107,94,0.7)" : "rgba(195,201,214,0.35)"; x.stroke();
      var wall = clock(); ghosts = ghosts.filter(function (g) { return wall - g.wall < GHOST; });       /* a killed cell: a coral flash, then a gray ghost that fades */
      ghosts.forEach(function (g) { var age = (wall - g.wall) / GHOST; rod(x, c + g.p.x * k, c + g.p.y * k, g.ang, 0.8 * k, 0.4 * k, age < 0.2 ? CORAL : "rgba(195,201,214," + (0.45 * (1 - age) / 0.8).toFixed(3) + ")"); });
      var sleepers = [];                                  /* growing cells lengthen after birth; a sleeper is the same rod, shorter, blue, with a soft halo, drawn on top */
      where.forEach(function (w2, cell) {
        if (col.asleep(cell)) { sleepers.push(w2); return; }
        var grow = Math.min(1, (now - cell.born) * MODEL.grow / Math.LN2 * 0.7);
        rod(x, c + w2.p.x * k, c + w2.p.y * k, w2.ang, (0.66 + 0.3 * grow) * k, 0.4 * k, TEAL);
      });
      sleepers.forEach(function (w2) {
        var cx = c + w2.p.x * k, cy = c + w2.p.y * k; x.fillStyle = "rgba(96,180,255,0.28)"; x.beginPath(); x.arc(cx, cy, Math.max(0.75 * k, 6), 0, TAU); x.fill();
        rod(x, cx, cy, w2.ang, Math.max(0.62 * k, 7), Math.max(0.4 * k, 4), BLUE);
      });
      var n = col.counts(); D.setAttribute("aria-label", "A dish of " + n.living + " living cells, " + n.asleep + " asleep" + (col.drug ? ", with the drug in it." : "."));
    }
    function drawChart() {
      var w = G.clientWidth; if (w < 60) return; var h = Math.round(Math.min(240, Math.max(170, w * 0.5))), x = size(G, w, h), L = 44, B = h - 26, T = 8, Rr = w - 8;
      var t1 = Math.max(12, Math.ceil(col.t / 6) * 6), most = 1; hist.forEach(function (p) { most = Math.max(most, p.l); }); var top = Math.max(1000, Math.pow(10, Math.ceil(Math.log10(most * 1.05))));
      var X = function (t) { return L + (Rr - L) * t / t1; }, Y = function (v) { return B - (B - T) * Math.log10(Math.max(v, 1)) / Math.log10(top); };
      x.clearRect(0, 0, w, h); x.font = "13px " + '"Segoe UI",system-ui,sans-serif'; x.fillStyle = DIM; x.textAlign = "right"; x.textBaseline = "middle";
      bands.forEach(function (b) { x.fillStyle = "rgba(255,107,94,0.18)"; x.fillRect(X(b[0]), T, X(b[1] === null ? col.t : b[1]) - X(b[0]), B - T); });
      for (var v = 1; v <= top; v *= 10) { x.strokeStyle = "rgba(195,201,214,0.15)"; x.lineWidth = 1; x.beginPath(); x.moveTo(L, Y(v)); x.lineTo(Rr, Y(v)); x.stroke(); x.fillStyle = DIM; x.fillText(v.toLocaleString("en-US"), L - 6, Y(v)); }
      x.textBaseline = "top"; for (var t = 0; t <= t1; t += t1 > 36 ? 12 : 6) { x.textAlign = t === 0 ? "left" : t + (t1 > 36 ? 12 : 6) > t1 ? "right" : "center"; x.fillText(t + " h", X(t), B + 6); }
      function line(key, color, wid) {
        x.strokeStyle = color; x.lineWidth = wid; x.lineJoin = "round"; x.beginPath(); var on = false;
        for (var i = 0; i < hist.length; i++) { var p = hist[i], nx = i + 1 < hist.length ? hist[i + 1].t : col.t, v = p[key];
          if (v < 1) { on = false; continue; } if (!on) { x.moveTo(X(p.t), Y(v)); on = true; } else x.lineTo(X(p.t), Y(v)); x.lineTo(X(nx), Y(v)); }
        x.stroke();
      }
      line("s", BLUE, 2); line("l", GOLD, 3);
      if (phase === "cleared") { var e = hist[hist.length - 1]; x.fillStyle = GOLD; x.beginPath(); x.arc(X(e.t), Y(1), 5, 0, TAU); x.fill(); }
      var n = col.counts(); G.setAttribute("aria-label", "The living cells over " + Math.round(col.t) + " hours, on a log scale: now " + n.living + ", " + n.asleep + " asleep.");
    }
    function show() {
      drawDish(); drawChart(); var s = words(); $("status").textContent = s[0]; $("sub").textContent = s[1];
      $("dose").disabled = col.drug || phase === "cleared"; $("wash").disabled = !col.drug; $("val").textContent = sayRate(rate);
      range.setAttribute("aria-valuetext", sayRate(rate)); $("note").textContent = (calm ? "Still pictures: each button shows what happens next at once. " : "") + "The slider starts at " + sayRate(MODEL[sl.key]) + ", far more often than in our toxin model (" + sayRate(sl.main) + "), so that a small dish holds a few sleepers.";
      var say = s[0] + ". " + s[1]; if (say !== told && (phase !== "grow" && phase !== "drug" && phase !== "washed")) { $("live").textContent = say; told = say; }
    }
    /* The clock: it runs while the colony is on screen and something is happening. */
    function frame(now) {
      raf = 0; if (!seen || calm) return; var dt = Math.min(0.1, (now - (before || now)) / 1000); before = now;
      if (!stopped()) step(dt * PACE);
      show(); if (!stopped() || ghosts.length) raf = requestAnimationFrame(frame); else before = 0;
    }
    function go() { if (calm) { show(); return; } if (!raf && seen) { before = 0; raf = requestAnimationFrame(frame); } }
    function halt() { if (raf) cancelAnimationFrame(raf); raf = 0; before = 0; }
    function begin(s) { halt(); fresh(s); if (calm) { while (!stopped()) step(0.5); show(); } else go(); }
    $("dose").addEventListener("click", dose); $("wash").addEventListener("click", wash);
    $("new").addEventListener("click", function () { begin(Math.random() * 4294967296 >>> 0); });
    range.addEventListener("input", function () { rate = fromRange(+range.value); col.set(sl.key, rate); show(); go(); });
    if (root.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; if (seen) go(); else halt(); }, { threshold: 0.1 }).observe(el);
    document.addEventListener("visibilitychange", function () { if (document.hidden) halt(); else go(); });
    if (root.ResizeObserver) new ResizeObserver(function () { if (!raf) show(); }).observe(el);
    begin(opt.seed === undefined ? Math.random() * 4294967296 >>> 0 : opt.seed);
    return { state: state, dose: dose, wash: wash, set: function (v) { rate = v; col.set(sl.key, v); range.value = toRange(v); show(); }, fresh: begin };
  }

  var api = { Colony: Colony, MODEL: MODEL, SLIDER: SLIDER, random: random, mount: mount };
  if (typeof module === "object" && module.exports) module.exports = api; else root.Colony = api;
})(typeof window !== "undefined" ? window : globalThis);
