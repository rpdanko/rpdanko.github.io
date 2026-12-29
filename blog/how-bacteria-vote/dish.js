/* The live dishes of "How bacteria take a vote": the model of the post, simulated exactly, one event at a time.
   A room of N cells shares one pool of signal. A dark cell lights up at rate 4 h(signal), a lit cell goes dark at rate 1, a dark cell makes 1 signal
   molecule per unit of time and a lit one 10, and a molecule is lost at rate 1. Rooms never exchange signal.
   In a page: Dish.mount(element). In node: require("./dish.js") gives the same Room, for test_dish.js. */
(function (root) {
  "use strict";
  var CELLS = 128, LIT = 0.674161789243548, DARK = 0.06864230656245107, TIP = 0.3884735749111681, END = 300;
  function mix(h) { h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return h ^ (h >>> 16); }
  /* Random numbers from `seed` (sfc32), between 0 and 1, never 0 or 1. */
  function random(seed) {
    var a = mix(seed + 0x9e3779b9 | 0), b = mix(seed + 0x3c6ef372 | 0), c = mix(seed + 0xdaa66d2b | 0), n = 1;
    function u32() { var r = (((a + b) | 0) + n) | 0; n = (n + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + r) | 0; return r >>> 0; }
    for (var i = 0; i < 20; i++) u32();
    return function () { return ((u32() >>> 5) * 67108864 + (u32() >>> 6) + 0.5) / 9007199254740992; };
  }
  /* One room, in the lit state at the start. `fault` is for test_dish.js only: it lets a lit cell make 11 molecules instead of 10. */
  function Room(N, uni, fault) {
    var me = this, i, m = Math.round(LIT * N), on = [], off = [], make = fault ? 10 : 9;
    me.N = N; me.t = 0; me.lit = new Uint8Array(N); me.signal = Math.round((1 + 9 * LIT) * N); me.went = null; me.isLit = true;
    for (i = 0; i < N; i++) (i < m ? on : off).push(i);
    for (i = 0; i < m; i++) me.lit[i] = 1;
    var low = Math.max(1, Math.round(DARK * N)), high = Math.ceil(TIP * N), due = null;
    function hears(q) { var x = q / (7 * N); x *= x; x *= x; return 1 / 64 + (1 - 1 / 64) * x / (1 + x); }
    function swap(from, to, v) { var k = Math.floor(uni() * from.length), c = from[k]; from[k] = from[from.length - 1]; from.pop(); to.push(c); me.lit[c] = v; }
    me.count = function () { return on.length; };
    me.run = function (until) {
      while (true) {
        var a = 4 * hears(me.signal) * off.length, b = on.length, c = N + make * on.length, d = me.signal, all = a + b + c + d;
        if (due === null) due = me.t - Math.log(uni()) / all;
        if (due > until) { me.t = until; return; }                      /* the next event is kept for the next call: nothing changes before it */
        me.t = due; due = null; var u = uni() * all;
        if (u < a) swap(off, on, 1); else if (u < a + b) swap(on, off, 0); else if (u < a + b + c) me.signal++; else me.signal--;
        if (me.isLit && on.length <= low) { me.isLit = false; if (me.went === null) me.went = me.t; } else if (!me.isLit && on.length >= high) me.isLit = true;
      }
    };
  }

  /* ------------------------------------------------------------------------------------------------------------ the page */
  var TAU = Math.PI * 2, ROWS = [[1, .22], [2, .4], [3, .57], [4, .74], [6, .915]], PLACE = [], k, j;
  for (k = 0; k < 8; k++) ROWS.forEach(function (r) { for (j = 0; j < r[0]; j++) { var a = -TAU / 4 + (k + (j + .5) / r[0]) * TAU / 8; PLACE.push([r[1] * Math.cos(a), r[1] * Math.sin(a)]); } });
  var HTML = '<div class="di-pair"><div><canvas class="di-left" role="img"></canvas><p class="di-name di-ln"></p><p class="di-say di-ls"></p></div>' +
    '<div><canvas class="di-right" role="img"></canvas><p class="di-name">No walls</p><p class="di-say di-rs"></p></div></div>' +
    '<p class="di-clock"></p><div class="di-btns" role="group" aria-label="Rooms in the left dish"><button type="button" data-n="16">8 rooms of 16</button><button type="button" data-n="32">4 rooms of 32</button><button type="button" data-n="64">2 rooms of 64</button></div>' +
    '<div class="di-btns"><button type="button" class="di-again">Start again</button><button type="button" class="di-fast" aria-pressed="false">Faster</button><button type="button" class="di-pause">Pause</button></div>' +
    '<p class="di-title">Cells lit</p><canvas class="di-chart" role="img"></canvas><p class="di-small">Teal: one line for each room on the left. Gold: the dish without walls. 1 unit of time is how long a cell stays lit, on average. <span class="di-seed"></span></p><p class="di-live" aria-live="polite"></p>';

  function mount(el, opt) {
    opt = opt || {}; el.classList.add("di-root"); el.innerHTML = HTML;
    var $ = function (c) { return el.querySelector(".di-" + c); }, L = $("left"), R = $("right"), C = $("chart"), calm = root.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var seed = opt.seed === undefined ? Math.random() * 4294967296 >>> 0 : opt.seed >>> 0, size = 16, rooms, open, t, glowL, glowR, past, fast = false, held = false, seen = !root.IntersectionObserver, raf = 0, before = 0, told;
    var text = function (c, x) { var e = $(c); if (e.textContent !== x) e.textContent = x; };
    var lit = function () { return rooms.filter(function (r) { return r.isLit; }).length; }, dark = function () { return rooms.filter(function (r) { return r.went !== null; }).length; };

    function begin() {
      var uni = random(seed); rooms = []; for (var i = 0; i < CELLS / size; i++) rooms.push(new Room(size, uni)); open = new Room(CELLS, uni);
      t = 0; told = false; past = []; glowL = new Float32Array(CELLS); glowR = new Float32Array(CELLS); glow(1); keep();
      text("seed", "Seed 0x" + seed.toString(16).padStart(8, "0") + "."); text("live", "");
      el.querySelectorAll("[data-n]").forEach(function (b) { b.setAttribute("aria-pressed", String(+b.dataset.n === size)); });
      if (calm) { while (t < END) step(.5); glow(1); }
      show(); go();
    }
    function step(d) { t = Math.min(END, t + d); rooms.forEach(function (r) { r.run(t); }); open.run(t); if (t - past[past.length - 1].t >= .5) keep(); }
    function keep() { past.push({ t: t, a: rooms.map(function (r) { return r.count() / size; }), b: open.count() / CELLS }); }
    /* A cell fades in and out over about a third of a second, so that the picture does not flash. */
    function glow(f) { for (var i = 0; i < CELLS; i++) { var r = rooms[Math.floor(i / size)]; glowL[i] += (r.lit[i % size] - glowL[i]) * f; glowR[i] += (open.lit[i] - glowR[i]) * f; } }

    function fit(c, h) { var r = Math.min(2, root.devicePixelRatio || 1), w = c.clientWidth, H = h || w; if (c.width !== Math.round(w * r) || c.height !== Math.round(H * r)) { c.width = Math.round(w * r); c.height = Math.round(H * r); } var g = c.getContext("2d"); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, H); return g; }
    function paint(c, list, b) {
      if (c.clientWidth < 20) return;                               /* not laid out yet */
      var g = fit(c), w = c.clientWidth, m = w / 2, r = m - 3, n = list.length, i, x, y;
      list.forEach(function (o, q) { var s = Math.min(1, o.signal / (10 * o.N)); g.beginPath(); if (n > 1) g.moveTo(m, m); g.arc(m, m, r, -TAU / 4 + q * TAU / n, -TAU / 4 + (q + 1) * TAU / n); g.closePath(); g.fillStyle = "rgb(" + [14 + 14 * s, 22 + 78 * s, 38 + 112 * s].map(Math.round) + ")"; g.fill(); });
      g.save(); g.beginPath(); g.arc(m, m, r, 0, TAU); g.clip(); g.globalCompositeOperation = "lighter"; var h = r * .17;
      for (i = 0; i < CELLS; i++) if (b[i] > .03) { x = m + PLACE[i][0] * r; y = m + PLACE[i][1] * r; var z = g.createRadialGradient(x, y, 0, x, y, h); z.addColorStop(0, "rgba(95,240,215," + .5 * b[i] + ")"); z.addColorStop(1, "rgba(95,240,215,0)"); g.fillStyle = z; g.fillRect(x - h, y - h, 2 * h, 2 * h); }
      g.restore();
      for (i = 0; i < CELLS; i++) { var v = b[i]; g.beginPath(); g.arc(m + PLACE[i][0] * r, m + PLACE[i][1] * r, r * .042, 0, TAU); g.fillStyle = "rgb(" + [52 + 118 * v, 72 + 183 * v, 108 + 132 * v].map(Math.round) + ")"; g.fill(); }
      g.strokeStyle = "#e9edf5"; g.lineWidth = Math.max(2.5, r * .018); g.lineCap = "round";
      if (n > 1) for (i = 0; i < n; i++) { var a = -TAU / 4 + i * TAU / n; g.beginPath(); g.moveTo(m, m); g.lineTo(m + r * Math.cos(a), m + r * Math.sin(a)); g.stroke(); }
      g.beginPath(); g.arc(m, m, r, 0, TAU); g.stroke();
    }
    function chart() {
      if (C.clientWidth < 100) return; var H = 170, g = fit(C, H), w = C.clientWidth, x = function (v) { return 44 + (w - 56) * v / END; }, y = function (v) { return 8 + (H - 36) * (1 - v); };
      g.font = "13px sans-serif"; g.lineWidth = 1; [0, .5, 1].forEach(function (v) { g.strokeStyle = "#2a3042"; g.beginPath(); g.moveTo(44, y(v)); g.lineTo(w - 12, y(v)); g.stroke(); g.fillStyle = "#a9b0bf"; g.textAlign = "right"; g.textBaseline = "middle"; g.fillText(100 * v + "%", 38, y(v)); });
      g.textBaseline = "top"; [0, 100, 200, 300].forEach(function (v) { g.textAlign = v === 300 ? "right" : v ? "center" : "left"; g.fillText(v === 300 ? "time 300" : v, x(v), H - 20); });
      function line(f, c, lw, al) { g.beginPath(); var s = null; past.forEach(function (p, i) { s = s === null ? f(p) : s + (f(p) - s) * .3; g[i ? "lineTo" : "moveTo"](x(p.t), y(s)); }); g.strokeStyle = c; g.globalAlpha = al; g.lineWidth = lw; g.stroke(); g.globalAlpha = 1; }
      rooms.forEach(function (r, i) { line(function (p) { return p.a[i]; }, "#2dc8b2", 1.5, .75); }); line(function (p) { return p.b; }, "#ffc857", 2.5, 1);
    }
    function show() {
      paint(L, rooms, glowL); paint(R, [open], glowR); chart(); var n = rooms.length, d = dark();
      text("ln", n + " rooms of " + size); text("ls", lit() + " of " + n + " rooms lit"); text("rs", open.isLit ? "Lit" : "Dark"); text("clock", "Time " + Math.floor(t)); $("ls").style.color = lit() ? "" : "#a9b0bf";
      L.setAttribute("aria-label", "A dish with walls: " + n + " rooms of " + size + " cells, " + lit() + " of them lit."); R.setAttribute("aria-label", "A dish without walls: " + open.count() + " of 128 cells lit.");
      C.setAttribute("aria-label", "Share of cells lit over time, a line for each room and one for the dish without walls.");
      if (t >= END && !told) { told = true; var s = d + " of " + n + " rooms went dark at least once. The dish without walls " + (open.went === null ? "never did." : "did too, which is rare."); text("live", s); }
      if (t >= END) text("clock", d + " of " + n + " rooms went dark at least once. The dish without walls " + (open.went === null ? "never did." : "did too, which is rare."));
      $("pause").textContent = held ? "Go on" : "Pause"; $("pause").disabled = t >= END;
    }
    function frame(now) { raf = 0; var ms = Math.min(50, now - before); before = now; step(ms / 1000 * (fast ? 25 : t < 6 ? 2 : 7)); glow(1 - Math.exp(-ms / 260)); show(); go(); }
    function go() { if (!raf && seen && !held && t < END && !calm) { before = root.performance.now(); raf = root.requestAnimationFrame(frame); } }
    el.querySelectorAll("[data-n]").forEach(function (b) { b.onclick = function () { size = +b.dataset.n; seed = mix(seed + 1) >>> 0; held = false; begin(); }; });
    $("again").onclick = function () { seed = mix(seed + 1) >>> 0; held = false; begin(); };
    $("fast").onclick = function () { fast = !fast; this.setAttribute("aria-pressed", String(fast)); };
    $("pause").onclick = function () { held = !held; if (held && raf) { root.cancelAnimationFrame(raf); raf = 0; } show(); go(); };
    if (root.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; if (seen) go(); else if (raf) { root.cancelAnimationFrame(raf); raf = 0; } }, { threshold: .15 }).observe(el);
    if (root.ResizeObserver) new ResizeObserver(function () { if (!raf) show(); }).observe(el);
    begin();
    return { state: function () { return { t: t, size: size, rooms: rooms.map(function (r) { return { lit: r.count(), went: r.went, isLit: r.isLit }; }), open: open.count(), held: held, fast: fast }; } };
  }
  var api = { Room: Room, random: random, mount: mount, TIP: TIP };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Dish = api;
})(typeof window !== "undefined" ? window : globalThis);
