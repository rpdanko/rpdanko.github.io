/* A small live colony, simulated exactly: Gillespie's direct method, one division at a time. It is simpler than the model in the post.
   The rule. The plate is a square grid. The drop is 49 cells, seven of each color, one cell to a site. A cell with an empty site beside it
   (up, down, left, right) divides into that site at rate 1, and the daughter has the same color. Every color has the same rate. Cells never
   move or die. The colony stops at 30,000 cells. So the next event is always one (cell, empty neighbor) pair, all pairs equally likely, after
   an exponential waiting time with mean 1 / (number of pairs). (Physicists call this growth rule the Eden model.)
   A color with no empty site beside any of its cells can never divide again: it is sealed in for good. That is what the page counts.
   In a page: LuckColony.mount(element, {auto: true}). In node: require("./colony.js") gives the same Sim, for test_colony.js. */
(function (root) {
  "use strict";
  var NAMES = ["coral", "teal", "amber", "violet", "sky", "white", "magenta"], N = NAMES.length;
  var RGB = [[255, 107, 94], [45, 200, 178], [255, 200, 87], [167, 139, 250], [96, 180, 255], [240, 240, 245], [226, 72, 160]];
  var SIDE = 257, STOP = 30000, NONE = 255;

  function mix(h) { h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return h ^ (h >>> 16); }
  /* Random numbers: stream k of `seed` (sfc32). Returns a function that gives numbers between 0 and 1, never 0 or 1. */
  function random(seed, k) {
    var a = mix(seed + 0x9e3779b9 | 0), b = mix(seed + 0x3c6ef372 | 0), c = mix(seed + 0xdaa66d2b | 0), n = k | 0;
    function u32() { var r = (((a + b) | 0) + n) | 0; n = (n + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + r) | 0; return r >>> 0; }
    for (var i = 0; i < 20; i++) u32();
    return function () { return ((u32() >>> 5) * 67108864 + (u32() >>> 6) + 0.5) / 9007199254740992; };
  }
  /* The drop that belongs to `seed`: the 49 sites within 4 steps of the middle, seven of each color, shuffled. */
  function drop(seed) {
    var uni = random(seed, 0), at = [], m = (SIDE - 1) / 2, x, y, i, j, h, color = [];
    for (y = -4; y <= 4; y++) for (x = -4; x <= 4; x++) if (x * x + y * y <= 16) at.push((m + y) * SIDE + m + x);
    for (i = 0; i < at.length; i++) color.push(i % N);
    for (i = at.length - 1; i > 0; i--) { j = Math.floor(uni() * (i + 1)); h = color[i]; color[i] = color[j]; color[j] = h; }
    return at.map(function (s, i) { return [s, color[i]]; });
  }

  /* Colony number k (1, 2, ...) from the drop of `seed`. The same (seed, k) is always the same colony.
     `test` is for test_colony.js only: another box or drop, or a planted fault. */
  function Sim(seed, k, test) {
    test = test || {};
    var w = test.w || SIDE, h = test.h || SIDE, stop = test.stop || STOP, uni = random(seed, k), me = this, fault = test.fault || "";
    var pairs = new Int32Array(4 * w * h), place = new Int32Array(4 * w * h), n = 0, step4 = [-w, 1, w, -1];         /* open pairs: 4 * cell + direction */
    me.color = new Uint8Array(w * h).fill(NONE); me.free = new Uint8Array(w * h);                               /* free: empty sites beside each cell */
    me.open = new Int32Array(N); me.lost = []; me.cells = 0; me.t = 0; me.w = w; me.h = h;
    function beside(s, d) { return d === 0 ? s >= w : d === 1 ? s % w < w - 1 : d === 2 ? s < w * (h - 1) : s % w > 0; }
    function fill(s, c) {
      me.color[s] = c; me.cells++;
      for (var d = 0; d < 4; d++) if (beside(s, d)) {
        var o = s + step4[d], b, q;
        if (me.color[o] === NONE) { b = 4 * s + d; pairs[n] = b; place[b] = n++; me.free[s]++; me.open[c]++; }
        else { b = 4 * o + (d ^ 2); q = me.color[o]; pairs[place[b]] = pairs[--n]; place[pairs[n]] = place[b]; me.free[o]--; me.open[q]--; }
      }
      if (me.ready) for (q = 0; q < N; q++) if (!me.open[q]) check(q);                                          /* only now: halfway through, a color can be at zero for a moment */
    }
    function check(q) { if (me.lost.indexOf(q) < 0) me.lost.push(q); }
    function wait() { me.next = n && me.cells < stop ? me.t - Math.log(uni()) / (n * (fault === "clock" || fault === "fast" ? 1.05 : 1)) : Infinity; }
    (test.start || drop(seed)).forEach(function (p) { fill(p[0], p[1]); });
    me.ready = true; for (var c = 0; c < N; c++) if (!me.open[c]) check(c);
    wait();
    me.step = function () {
      var b = pairs[Math.floor(uni() * n)], s = b >> 2, to = s + step4[b & 3], go = true;
      me.t = me.next;
      if (fault === "fast") go = me.color[s] === 0 || uni() < 1 / 1.05;                                             /* color 0 divides 5% faster */
      if (fault === "site") { for (var d = 0, near = 0; d < 4; d++) if (beside(to, d) && me.color[to + step4[d]] !== NONE) near++; go = uni() < 1 / near; }
      if (go) fill(to, me.color[s]);
      wait();
    };
    me.done = function () { return me.next === Infinity; };
    me.until = function (t) { while (me.next <= t) me.step(); return me.done(); };
    me.finish = function () { while (me.next < Infinity) me.step(); return me; };
    me.left = function () { return N - me.lost.length; };
    me.pairs = function () { return n; };
    me.leader = function () { for (var c = 1, best = 0; c < N; c++) if (me.open[c] > me.open[best]) best = c; return best; };
  }

  /* ------------------------------------------------------------------------------------------------------------ the page */
  var SECONDS = 9, HOLD = 2600, LOOK = 1100, AGAIN = 2, BATCH = 100, BATCH_MS = 2600, USUAL = 41;                       /* USUAL: 30,000 cells take about this many division times; sets the pace on screen */
  var HTML =
    '<div class="co-grid"><canvas class="co-plate" role="img"></canvas><div class="co-side">' +
    '<p class="co-status"></p><p class="co-sub"></p>' +
    '<div class="co-table" role="table" aria-label="The seven colors"><div class="co-row co-top" role="row"><span role="columnheader">Color</span><span role="columnheader">Share of the edge</span><span role="columnheader">Came out on top</span></div>' +
    NAMES.map(function (n, i) { return '<div class="co-row co-c' + i + '" role="row"><span role="cell"><i style="background:rgb(' + RGB[i] + ')"></i>' + n + '</span><span role="cell" class="co-share' + i + '"></span><span role="cell" class="co-win' + i + '">0</span></div>'; }).join("") + '</div>' +
    '<div class="co-btns"><button type="button" class="co-btn co-new">Grow another</button><button type="button" class="co-btn co-many">Grow 100 more</button><button type="button" class="co-btn co-pause">Pause</button></div>' +
    '</div></div>' +
    '<h3 class="co-title">How many colors were left at the edge?</h3><canvas class="co-chart" role="img"></canvas>' +
    '<p class="co-small">Every colony on this page starts from the same drop: 49 cells, seven of each color. A color with a good place in that drop wins more often; reload the page for a new drop. The rule: a cell with an empty spot beside it can divide into that spot, and every such chance is equally likely to come next. ' +
    'This is simpler than the model in the post. Every division is simulated one at a time, here in your browser. <span class="co-seed"></span></p>' +
    '<p class="co-live" aria-live="polite"></p>';
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function list(a) { a = a.map(function (c) { return NAMES[c]; }); return a.length < 2 ? a[0] : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }

  function mount(el, opt) {
    opt = opt || {};
    var seed = opt.seed === undefined ? (root.crypto && root.crypto.getRandomValues ? root.crypto.getRandomValues(new Uint32Array(1))[0] : Math.random() * 4294967296 >>> 0) : opt.seed >>> 0;
    el.classList.add("co-root"); el.innerHTML = HTML;
    var $ = function (c) { return el.querySelector(".co-" + c); }, plate = $("plate"), chart = $("chart"), g = plate.getContext("2d"), q = chart.getContext("2d");
    var motion = root.matchMedia("(prefers-reduced-motion: reduce)"), calm = motion.matches;
    var small = document.createElement("canvas"), sg, image, px; small.width = small.height = SIDE; sg = small.getContext("2d"); image = sg.createImageData(SIDE, SIDE); px = image.data;
    var sim = null, number = 0, lefts = [], bins = new Array(N + 1).fill(0), wins = new Array(N).fill(0), batchFrom = null;
    var mode = "idle", clock = 0, wait = 0, again = 0, togo = 0, owed = 0;                                       /* idle | look | run | hold | batch */
    var paused = false, seen = !root.IntersectionObserver, raf = 0, before = 0, dead = false, W = 0;

    function text(c, s) { var e = $(c); if (e.textContent !== s) e.textContent = s; }
    function say(a, b) { text("status", a); text("sub", b); }

    /* ---- the colonies */
    function begin() { number++; sim = new Sim(seed, number); text("seed", "Seed 0x" + seed.toString(16).padStart(8, "0") + ", colony " + number + "."); }
    function record() { var n = sim.left(); lefts.push(n); bins[n]++; wins[sim.leader()]++; }
    function verdict() {
      record(); var n = sim.left(), s = n === 1 ? "Only 1 color left at the edge" : n + " of 7 colors left at the edge";
      say(s, cap(NAMES[sim.leader()]) + " came out on top" + (sim.lost.length ? "; " + list(sim.lost) + (sim.lost.length > 1 ? " are" : " is") + " sealed in." : ". Nobody was sealed in."));
      text("live", s + ". " + $("sub").textContent);
    }
    /* A colony that has started always counts: finish it (same chances, no waiting) before anything else begins. */
    function settle() {
      if (mode === "look" || mode === "run") { sim.finish(); record(); }
      while (togo > 0) { begin(); sim.finish(); record(); togo--; }
      mode = "idle";
    }
    function one() {
      begin(); clock = 0;
      if (calm) { sim.finish(); mode = "idle"; verdict(); }
      else { mode = "look"; wait = LOOK; say(number === 1 ? "Seven equal colors" : "The same drop again", number === 1 ? "How many will still be at the edge?" : "Will the same colors make it?"); }
      show();
    }
    function press() { settle(); again = 0; paused = false; one(); }
    function many() {
      settle(); again = 0; paused = false; togo = BATCH; owed = 0; batchFrom = bins.slice(); mode = "batch";
      if (calm) batch(BATCH); show();
      chart.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
    }
    function batch(n) {
      while (n-- > 0 && togo > 0) { begin(); sim.finish(); record(); togo--; }
      if (togo) say("Growing " + BATCH + " colonies", (BATCH - togo) + " done");
      else {
        var all = bins[N] - batchFrom[N], s = all === 0 ? "All " + BATCH + " lost a color" : (BATCH - all) + " of " + BATCH + " lost a color";
        mode = "idle"; say(s, "The plate shows the last of these " + BATCH + "."); text("live", s + ".");
      }
    }
    function advance(ms) {
      if (mode === "look") { wait -= ms; if (wait <= 0) mode = "run"; }
      else if (mode === "run") {
        clock += ms / 1000 * USUAL / SECONDS;
        if (sim.until(clock)) { verdict(); if (again > 0) { again--; mode = "hold"; wait = HOLD; } else mode = "idle"; }
        else { var l = sim.lost; say(sim.left() + " of 7 colors at the edge", l.length ? cap(NAMES[l[l.length - 1]]) + " is sealed in. No empty spot is left beside it." : "The colony grows only at its edge."); }
      } else if (mode === "hold") { wait -= ms; if (wait <= 0) one(); }
      else if (mode === "batch") { owed += ms * BATCH / BATCH_MS; var n = Math.floor(owed); owed -= n; batch(n); }
    }

    /* ---- the pictures */
    function size() {
      var r = Math.min(3, root.devicePixelRatio || 1), k; W = plate.clientWidth; if (W < 50) return;
      k = Math.max(1, Math.ceil(W * r / SIDE)); plate.width = plate.height = k * SIDE;                                /* whole pixels for each site, so none looks wider */
      chart.width = Math.round(chart.clientWidth * r); chart.height = Math.round(150 * r); q.setTransform(r, 0, 0, r, 0, 0);
      drawPlate(); drawChart();
    }
    function drawPlate() {
      if (!W || mode === "batch") return;                                /* a batch leaves the last picture, dimmed by the style sheet */
      for (var s = 0, o = 0; s < SIDE * SIDE; s++, o += 4) {
        var c = sim.color[s]; if (c === NONE) { px[o + 3] = 0; continue; }
        var a = sim.free[s] ? 0.45 : 0, p = RGB[c]; px[o] = p[0] + (255 - p[0]) * a; px[o + 1] = p[1] + (255 - p[1]) * a; px[o + 2] = p[2] + (255 - p[2]) * a; px[o + 3] = 255;   /* paler: beside empty ground */
      }
      sg.putImageData(image, 0, 0); g.imageSmoothingEnabled = false; g.clearRect(0, 0, plate.width, plate.height); g.drawImage(small, 0, 0, plate.width, plate.height);
    }
    function drawChart() {
      var w = chart.clientWidth, base = 104, top = 22, i, x, n = lefts.length, most = Math.max.apply(null, bins), u = Math.min(9, (base - top) / Math.max(1, most)), bw = Math.min(110, w / N - 8), font = getComputedStyle(el).fontFamily;
      if (w < 50) return;
      q.clearRect(0, 0, w, 150); q.textAlign = "center";
      for (i = 1; i <= N; i++) {
        x = (i - 0.5) * w / N; q.fillStyle = "#c3c9d6";
        if (u >= 3) for (var j = 0; j < bins[i]; j++) q.fillRect(x - bw / 2, base - (j + 1) * u + 1, bw, u - 1); else q.fillRect(x - bw / 2, base - bins[i] * u, bw, bins[i] * u);
        if (n && mode !== "batch" && i === lefts[n - 1]) { q.strokeStyle = "#ffc857"; q.lineWidth = 2; q.strokeRect(x - bw / 2, base - bins[i] * u + (u >= 3 ? 1 : 0), bw, Math.max(3, u - 1)); }
        q.fillStyle = "#f2f4f8"; q.font = "600 14px " + font; if (bins[i]) q.fillText(bins[i].toLocaleString("en-US"), x, base - bins[i] * u - 5);
        q.fillStyle = "#a9b0bf"; q.font = "14px " + font; q.fillText(i, x, base + 18);
      }
      q.strokeStyle = "#59627a"; q.lineWidth = 1; q.beginPath(); q.moveTo(0, base + 0.5); q.lineTo(w, base + 0.5); q.stroke();
      q.fillText("colors left at the edge" + (n ? " (" + n.toLocaleString("en-US") + (n === 1 ? " colony" : " colonies") + " so far)" : ""), w / 2, base + 38);
    }
    var drawn = -1, drawnMode = "";
    function show() {
      var blank = mode === "batch", c, out, total = sim.pairs();
      for (c = 0; c < N; c++) {
        out = sim.lost.indexOf(c) >= 0; text("share" + c, blank ? "–" : out ? "sealed in" : sim.open[c] < total / 100 ? "under 1%" : Math.round(100 * sim.open[c] / total) + "%");
        text("win" + c, wins[c].toLocaleString("en-US")); $("c" + c).classList.toggle("co-out", out && !blank);
      }
      plate.classList.toggle("co-dim", blank); text("pause", paused ? "Resume" : "Pause"); $("pause").setAttribute("aria-disabled", String(mode === "idle"));
      if (drawn !== lefts.length || drawnMode !== mode) {
        drawn = lefts.length; drawnMode = mode; drawChart();
        if (mode === "idle" || mode === "hold") {
          plate.setAttribute("aria-label", "Colony " + number + ", seen from above, split into colored sectors. Left at the edge: " + sim.left() + " of 7 colors.");
          chart.setAttribute("aria-label", drawn ? "Colonies by number of colors left: " + bins.map(function (b, i) { return i && b ? i + " left in " + b : ""; }).filter(Boolean).join(", ") + "." : "No colony has finished yet.");
        }
      }
      drawPlate(); wake();
    }

    /* ---- the clock: runs only while there is something to move and somebody can see it */
    function wake() { if (!raf && !dead && seen && !document.hidden && !paused && mode !== "idle") { before = 0; raf = requestAnimationFrame(frame); } }
    function frame(now) {
      raf = 0; if (dead || !seen || document.hidden || paused || mode === "idle") return;
      var ms = before ? Math.min(50, now - before) : 16; advance(ms); show(); if (raf) cancelAnimationFrame(raf); raf = 0; before = now;
      if (mode !== "idle") raf = requestAnimationFrame(frame);
    }
    function onHide() { wake(); }
    function onMotion() { calm = motion.matches; if (calm && mode !== "idle") { again = 0; paused = false; if (mode === "batch") batch(togo); else if (mode === "hold") mode = "idle"; else { sim.finish(); mode = "idle"; verdict(); } show(); } }
    $("new").onclick = press; $("many").onclick = many; $("pause").onclick = function () { if (mode === "idle") return; paused = !paused; show(); };
    document.addEventListener("visibilitychange", onHide); if (motion.addEventListener) motion.addEventListener("change", onMotion);
    var io = root.IntersectionObserver && new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; wake(); }); if (io) io.observe(el);
    var wide = el.clientWidth, ro = root.ResizeObserver && new ResizeObserver(function () { if (el.clientWidth !== wide) { wide = el.clientWidth; size(); } }); if (ro) ro.observe(el);
    if (opt.auto) { again = calm ? 0 : AGAIN; one(); } else { sim = new Sim(seed, 1); say("Seven equal colors", "Press Grow another to start."); show(); }
    size();
    return { grow: press, growMany: many, state: function () { return { mode: mode, paused: paused, running: !!raf, clock: clock, cells: sim.cells, seed: seed, number: number, lefts: lefts.slice(), wins: wins.slice() }; },
      destroy: function () { dead = true; cancelAnimationFrame(raf); if (io) io.disconnect(); if (ro) ro.disconnect(); document.removeEventListener("visibilitychange", onHide); if (motion.removeEventListener) motion.removeEventListener("change", onMotion); el.innerHTML = ""; el.classList.remove("co-root"); } };
  }

  var api = { mount: mount, Sim: Sim, drop: drop, random: random, NAMES: NAMES, SIDE: SIDE, STOP: STOP, NONE: NONE };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.LuckColony = api;
})(typeof window !== "undefined" ? window : globalThis);
