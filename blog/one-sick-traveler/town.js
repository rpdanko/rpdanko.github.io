/* The post's toy town (../../model.py), simulated exactly: Gillespie's direct method, one infection or one recovery at a time.
   1,000 people, one infected at the start. While I are infected and S susceptible: an infection at rate (2/7) S I / 1000 a day,
   a recovery at rate I / 7 a day. Everyone meets everyone, so who catches it, and who recovers, is picked evenly at random.
   In a page: OutbreakTown.mount(element, {auto: true}). In node: require("./town.js") gives the same Sim, for test_town.js. */
(function (root) {
  "use strict";
  var TOWN = 1000, PASSED_ON = 2, DAYS_ILL = 7, CUT = 200;               /* "fizzled" is fewer than CUT people, as in model.py */

  function mix(h) { h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return h ^ (h >>> 16); }

  /* One outbreak: number k of the sequence that belongs to `seed`. The same (seed, k) is always the same outbreak.
     `infect` and `recover` are the two daily rates; only the test passes them, to plant a fault. */
  function Sim(seed, k, infect, recover) {
    var a = mix(seed + 0x9e3779b9 | 0), b = mix(seed + 0x3c6ef372 | 0), c = mix(seed + 0xdaa66d2b | 0), n = k | 0;
    function u32() { var r = (((a + b) | 0) + n) | 0; n = (n + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + r) | 0; return r >>> 0; }  /* sfc32 */
    for (var i = 0; i < 20; i++) u32();
    function uni() { return ((u32() >>> 5) * 67108864 + (u32() >>> 6) + 0.5) / 9007199254740992; }      /* 53 bits, never 0 or 1 */
    if (infect === undefined) infect = PASSED_ON / DAYS_ILL;
    if (recover === undefined) recover = 1 / DAYS_ILL;
    var who = new Uint16Array(TOWN), me = this;                          /* the people, sorted: susceptible | infected | recovered */
    for (i = 0; i < TOWN; i++) who[i] = i;
    me.is = new Uint8Array(TOWN);                                        /* each person: 0 never infected, 1 infected now, 2 recovered */
    me.S = TOWN; me.I = 0; me.R = 0; me.t = 0; me.events = 0;
    function swap(x, y) { var h = who[x]; who[x] = who[y]; who[y] = h; return who[y]; }
    function catches() { var p = swap(Math.floor(uni() * me.S), me.S - 1); me.S--; me.I++; me.is[p] = 1; return p; }
    function recovers() { var p = swap(me.S + Math.floor(uni() * me.I), me.S + me.I - 1); me.I--; me.R++; me.is[p] = 2; }
    function wait() { me.next = me.I ? me.t - Math.log(uni()) / (infect * me.S * me.I / TOWN + recover * me.I) : Infinity; }
    me.first = catches(); wait();
    me.step = function () {                                              /* the next event, whatever it is */
      var up = infect * me.S * me.I / TOWN;
      me.t = me.next; me.events++;
      if (uni() * (up + recover * me.I) < up) catches(); else recovers();
      wait();
    };
    me.until = function (day) { while (me.next <= day) me.step(); return me.I === 0; };                  /* true when it is over */
    me.finish = function () { while (me.I) me.step(); return me; };
    me.size = function () { return me.I + me.R; };                       /* everyone infected so far, the first patient included */
  }

  /* ------------------------------------------------------------------------------------------------------------ the page */
  var DOT = [[62, 71, 90, 0.17], [255, 179, 71, 0.42], [92, 142, 230, 0.31]];                            /* color, radius in cells */
  var BINS = 40, ENOUGH = 20, AGAIN = 4, HOLD = 2000, LOOK = 700, BATCH = 100, BATCH_MS = 2600;
  var HTML =
    '<div class="tw-head"><div class="tw-say"><p class="tw-status"></p><p class="tw-sub"></p></div>' +
    '<dl class="tw-now"><div><dt>Day</dt><dd class="tw-day">0</dd></div><div><dt>Infected so far</dt><dd class="tw-ever">1</dd></div></dl></div>' +
    '<canvas class="tw-town" role="img"></canvas>' +
    '<ul class="tw-key"><li><i class="tw-i1"></i>infected now <b class="tw-n1"></b></li><li><i class="tw-i2"></i>recovered <b class="tw-n2"></b></li>' +
    '<li><i class="tw-i0"></i>never infected <b class="tw-n0"></b></li><li><i class="tw-ring"></i>first patient</li></ul>' +
    '<p class="tw-note">Each dot is one person. Everyone meets everyone, so a dot’s place means nothing.</p>' +
    '<div class="tw-btns"><button type="button" class="tw-btn tw-new">New outbreak</button><button type="button" class="tw-btn tw-many">Run 100 more</button>' +
    '<button type="button" class="tw-btn tw-pause">Pause</button></div>' +
    '<div class="tw-tally"><h3 class="tw-title">How many people did each outbreak reach?</h3>' +
    '<p class="tw-counts"><span><i class="tw-c0"></i>fizzled <b class="tw-fizz">0</b></span><span><i class="tw-c1"></i>swept through <b class="tw-swept">0</b></span></p></div>' +
    '<canvas class="tw-chart" role="img"></canvas>' +
    '<p class="tw-gap"></p>' +
    '<p class="tw-small">Fizzled: fewer than 200 people. Every infection and recovery is simulated one at a time, here in your browser. <span class="tw-seed"></span></p>' +
    '<p class="tw-live" aria-live="polite"></p>';

  function people(n) { return n.toLocaleString("en-US") + (n === 1 ? " person" : " people"); }

  function mount(el, opt) {
    opt = opt || {};
    var seed = opt.seed === undefined ? (root.crypto && root.crypto.getRandomValues ? root.crypto.getRandomValues(new Uint32Array(1))[0] : Math.random() * 4294967296 >>> 0) : opt.seed >>> 0;
    el.classList.add("tw-root"); el.innerHTML = HTML;
    var $ = function (c) { return el.querySelector(".tw-" + c); }, town = $("town"), chart = $("chart"), g = town.getContext("2d"), q = chart.getContext("2d");
    var motion = root.matchMedia("(prefers-reduced-motion: reduce)"), calm = motion.matches;
    var sim = null, number = 0, sizes = [], bins = new Array(BINS).fill(0), sum = 0, fizz = 0;
    var mode = "idle", clock = 0, wait = 0, again = 0, left = 0, owed = 0, batchFizz = 0;                 /* idle | look | run | hold | batch */
    var paused = false, seen = !root.IntersectionObserver, raf = 0, before = 0, dead = false;
    var look = new Float32Array(TOWN * 5), W = 0, H = 0, cols = 50, cell = 10, halo = null, jit = new Float32Array(TOWN * 2);
    for (var i = 0; i < TOWN; i++) { jit[2 * i] = (mix(i + 77) >>> 0) / 4294967296 - 0.5; jit[2 * i + 1] = (mix(i + 7777) >>> 0) / 4294967296 - 0.5; for (var j = 0; j < 4; j++) look[5 * i + j] = DOT[0][j]; }

    function text(c, s) { var e = $(c); if (e.textContent !== s) e.textContent = s; }
    function say(status, sub) { text("status", status); text("sub", sub); }

    /* ---- the outbreaks */
    function begin() { number++; sim = new Sim(seed, number); text("seed", "Seed 0x" + seed.toString(16).padStart(8, "0") + ", outbreak " + number + "."); }
    function record() { var n = sim.size(); sizes.push(n); sum += n; bins[Math.min(BINS - 1, Math.floor((n - 1) * BINS / TOWN))]++; if (n < CUT) fizz++; return n; }
    function verdict(more) {
      var n = record(), d = "Day " + Math.ceil(sim.t) + ". ", s = n < CUT ? "Over after " + people(n) : "It swept through: " + people(n);
      say(s, d + (n === 1 ? "The first patient infected nobody." : n < CUT ? "It fizzled out." : (TOWN - n) + " never caught it.") + (more ? " Next one coming up." : ""));
      text("live", s + ".");
    }
    /* An outbreak that has started always counts: finish it (same chances, no waiting) before anything else begins. */
    function settle() {
      if (mode === "look" || mode === "run") { sim.finish(); record(); }
      while (left > 0) { begin(); sim.finish(); record(); left--; }
      mode = "idle";
    }
    function one() {
      begin();
      if (calm) { sim.finish(); mode = "idle"; verdict(false); }
      else { mode = "look"; wait = LOOK; clock = 0; say("One person is sick", "Will it spread?"); }
      show();
    }
    function press() { settle(); again = 0; paused = false; one(); }
    function many() {
      settle(); again = 0; paused = false; left = BATCH; owed = 0; batchFizz = fizz; mode = "batch";
      $("gap").scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });                    /* the chart is what this button is for */
      if (calm) batch(BATCH); show();
    }
    function batch(n) {
      while (n-- > 0 && left > 0) { begin(); sim.finish(); record(); left--; }
      if (left) say("Running " + BATCH + " outbreaks", (BATCH - left) + " done");
      else {
        var f = fizz - batchFizz, s = f + " fizzled, " + (BATCH - f) + " swept through";
        mode = "idle"; say(s, "The town shows the last of these " + BATCH + " outbreaks."); text("live", s + ".");
      }
    }
    function advance(ms) {
      if (mode === "look") { wait -= ms; if (wait <= 0) mode = "run"; }
      else if (mode === "run") {
        clock += ms / 1000 * (5 + 13 * Math.min(1, sim.size() / 40));     /* days a second on screen: slower while few are sick */
        if (sim.until(clock)) {
          if (again > 0 && sim.size() < CUT) { again--; mode = "hold"; wait = HOLD; verdict(true); } else { mode = "idle"; verdict(false); }
        } else if (sim.size() > 1) say(sim.S * PASSED_ON > TOWN ? "It is spreading" : "Fewer left to infect", sim.I === 1 ? "1 person is sick right now." : sim.I + " people are sick right now.");
      } else if (mode === "hold") { wait -= ms; if (wait <= 0) one(); }
      else if (mode === "batch") { owed += ms * BATCH / BATCH_MS; var n = Math.floor(owed); owed -= n; batch(n); }
    }

    /* ---- the pictures */
    function size() {
      var w = Math.floor(el.clientWidth - parseFloat(getComputedStyle(el).paddingLeft) - parseFloat(getComputedStyle(el).paddingRight)); if (w < 50) return;
      var r = Math.min(3, root.devicePixelRatio || 1); W = w; cols = w < 560 ? 40 : 50; cell = W / (cols + 1.6); H = Math.round(cell * (TOWN / cols + 1.6));   /* a margin, so that no glow is cut */
      [[town, H, g], [chart, 190, q]].forEach(function (c) { c[0].width = Math.round(W * r); c[0].height = Math.round(c[1] * r); c[0].style.height = c[1] + "px"; c[2].setTransform(r, 0, 0, r, 0, 0); });
      halo = document.createElement("canvas"); var s = Math.ceil(cell * 3 * r); halo.width = halo.height = s; var h = halo.getContext("2d"), f = h.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      f.addColorStop(0, "rgba(255,150,60,.5)"); f.addColorStop(1, "rgba(255,150,60,0)"); h.fillStyle = f; h.fillRect(0, 0, s, s);
      drawTown(1); drawChart();
    }
    function at(p, o) { return ((o ? Math.floor(p / cols) : p % cols) + 1.3 + jit[2 * p + o] * 0.34) * cell; }
    /* Dots ease to their new color; `k` = 1 puts them there at once. Returns true while any is still on its way. */
    function drawTown(k) {
      var p, j, o, moving = false, blank = mode === "batch", d;
      if (!W) return false;
      g.clearRect(0, 0, W, H);
      for (p = 0; p < TOWN; p++) {
        o = 5 * p; var s = blank || !sim ? 0 : sim.is[p];
        for (j = 0; j < 5; j++) { d = (j < 4 ? DOT[s][j] : +(s === 1)) - look[o + j]; look[o + j] += d * k; if (Math.abs(d) * (j < 3 ? 1 : 200) > 2) moving = true; }
        if (look[o + 4] > 0.02) { g.globalAlpha = look[o + 4]; g.drawImage(halo, at(p, 0) - cell * 1.5, at(p, 1) - cell * 1.5, cell * 3, cell * 3); }
      }
      g.globalAlpha = 1;
      for (p = 0; p < TOWN; p++) {
        o = 5 * p; g.fillStyle = "rgb(" + (look[o] | 0) + "," + (look[o + 1] | 0) + "," + (look[o + 2] | 0) + ")";
        g.beginPath(); g.arc(at(p, 0), at(p, 1), look[o + 3] * cell, 0, 6.2832); g.fill();
      }
      if (sim && !blank) { g.strokeStyle = "#f2f4f8"; g.lineWidth = 1.5; g.beginPath(); g.arc(at(sim.first, 0), at(sim.first, 1), Math.max(6, cell * 0.62), 0, 6.2832); g.stroke(); }
      return moving;
    }
    function drawChart() {
      if (!W) return;
      var n = sizes.length, top = 42, base = 150, font = getComputedStyle(el).fontFamily, b, i, x, y, w = W / BINS, most = Math.max.apply(null, bins), h = Math.min(9, (base - top) / Math.max(1, most));
      q.clearRect(0, 0, W, 190); q.font = "13px " + font; q.textBaseline = "alphabetic";
      for (b = 0; b < BINS; b++) {
        q.fillStyle = b < BINS * CUT / TOWN ? "#c3c9d6" : "#5c8ee6";
        if (h >= 3) for (i = 0; i < bins[b]; i++) q.fillRect(b * w + 0.5, base - (i + 1) * h + 1, w - 1, h - 1);
        else q.fillRect(b * w + 0.5, base - bins[b] * h, w - 1, bins[b] * h);
      }
      if (n && mode !== "batch") {                                       /* the newest mark, outlined */
        b = Math.min(BINS - 1, Math.floor((sizes[n - 1] - 1) * BINS / TOWN)); y = Math.max(3, h - 1);
        q.strokeStyle = "#ffb347"; q.lineWidth = 2; q.strokeRect(b * w + 0.5, base - bins[b] * h + (h >= 3 ? 1 : 0), w - 1, y);
      }
      q.strokeStyle = "#59627a"; q.lineWidth = 1; q.beginPath(); q.moveTo(0, base + 0.5); q.lineTo(W, base + 0.5); q.stroke();
      q.fillStyle = "#a9b0bf";
      [1, 200, 400, 600, 800, 1000].forEach(function (v) {
        x = (v - 0.5) / TOWN * W; q.textAlign = v === 1 ? "left" : v === 1000 ? "right" : "center"; if (v === 1) x = 0; if (v === 1000) x = W;
        q.fillText(v.toLocaleString("en-US"), x, base + 17);
      });
      q.textAlign = "center"; q.fillText("people infected in one outbreak", W / 2, base + 35);
      if (n >= ENOUGH) {
        var mean = sum / n, s = "average so far: " + Math.round(mean), half = q.measureText(s).width / 2; x = (mean - 0.5) / TOWN * W;
        q.strokeStyle = "#f2f4f8"; q.lineWidth = 1.5; q.setLineDash([5, 4]); q.beginPath(); q.moveTo(x, 20); q.lineTo(x, base); q.stroke(); q.setLineDash([]);
        q.fillStyle = "#f2f4f8"; q.fillText(s, Math.min(W - half, Math.max(half, x)), 13);
      }
    }
    var drawn = -1, drawnMode = "";
    function show() {                                                    /* the words and numbers, and the chart when it changed */
      var blank = mode === "batch";
      text("day", blank ? "–" : String(Math.ceil(mode === "run" ? clock : sim.t))); text("ever", blank ? "–" : sim.size().toLocaleString("en-US"));
      text("n0", blank ? "–" : String(sim.S)); text("n1", blank ? "–" : String(sim.I)); text("n2", blank ? "–" : String(sim.R));
      text("pause", paused ? "Resume" : "Pause"); $("pause").setAttribute("aria-disabled", String(mode === "idle"));
      if (drawn !== sizes.length || drawnMode !== mode) {
        drawn = sizes.length; drawnMode = mode;
        text("fizz", fizz.toLocaleString("en-US")); text("swept", (drawn - fizz).toLocaleString("en-US"));
        var mean = sum / drawn, near = sizes.filter(function (n) { return Math.abs(n - mean) <= 100; }).length, all = drawn + (drawn === 1 ? " outbreak" : " outbreaks");
        text("gap", drawn < ENOUGH ? "Each outbreak adds one mark. The average appears after " + ENOUGH + " outbreaks." :
          "Outbreaks that ended within 100 people of the average: " + near + " of " + drawn.toLocaleString("en-US") + ".");
        if (mode === "idle" || mode === "hold") {
          town.setAttribute("aria-label", "The town after outbreak " + number + ": " + people(sim.size()) + " infected, " + sim.S + " never infected.");
          chart.setAttribute("aria-label", "Sizes of " + all + ": " + fizz + " fizzled, " + (drawn - fizz) + " swept through" + (drawn >= ENOUGH ? ", average " + Math.round(mean) + " people" : "") + ".");
        }
        drawChart();
      }
      if (calm) drawTown(1); wake();
    }

    /* ---- the clock: runs only while there is something to move and somebody can see it */
    function wake() { if (!raf && !dead && seen && !document.hidden && !paused) { before = 0; raf = requestAnimationFrame(frame); } }
    function frame(now) {
      raf = 0; if (dead || !seen || document.hidden || paused) return;
      var ms = before ? Math.min(50, now - before) : 16; before = now;
      if (mode !== "idle") { advance(ms); var keep = before; show(); before = keep; if (raf) { cancelAnimationFrame(raf); raf = 0; } }
      var moving = drawTown(calm ? 1 : 1 - Math.exp(-ms / 110));
      if (mode !== "idle" || moving) raf = requestAnimationFrame(frame);
    }
    function onHide() { wake(); }
    function onMotion() { calm = motion.matches; if (calm && mode !== "idle") { var b = mode === "batch"; again = 0; if (b) batch(left); else if (mode === "hold") mode = "idle"; else { sim.finish(); mode = "idle"; verdict(false); } show(); } }
    $("new").onclick = press; $("many").onclick = many;
    $("pause").onclick = function () { if (mode === "idle") return; paused = !paused; show(); };
    document.addEventListener("visibilitychange", onHide); if (motion.addEventListener) motion.addEventListener("change", onMotion);
    var io = root.IntersectionObserver && new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; wake(); }); if (io) io.observe(el);
    var ro = root.ResizeObserver && new ResizeObserver(function () { if (Math.abs(el.clientWidth - wide) > 0) { wide = el.clientWidth; size(); } }), wide = el.clientWidth; if (ro) ro.observe(el);
    town.setAttribute("aria-label", "A town of 1,000 people, drawn as dots."); chart.setAttribute("aria-label", "No outbreak has ended yet.");
    size();
    if (opt.auto) { again = calm ? 0 : AGAIN; one(); }
    else { sim = new Sim(seed, 1); say("One person is sick", "Press New outbreak to see what happens."); show(); drawTown(1); }
    return { newOutbreak: press, runMany: many, state: function () { return { mode: mode, paused: paused, running: !!raf, day: mode === "run" ? clock : sim.t, seed: seed, number: number, sizes: sizes.slice() }; },
      destroy: function () { dead = true; cancelAnimationFrame(raf); if (io) io.disconnect(); if (ro) ro.disconnect(); document.removeEventListener("visibilitychange", onHide); if (motion.removeEventListener) motion.removeEventListener("change", onMotion); el.innerHTML = ""; el.classList.remove("tw-root"); } };
  }

  var api = { mount: mount, Sim: Sim, TOWN: TOWN, PASSED_ON: PASSED_ON, DAYS_ILL: DAYS_ILL, CUT: CUT };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.OutbreakTown = api;
})(typeof window !== "undefined" ? window : globalThis);
