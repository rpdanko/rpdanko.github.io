/* The live swimmer of day 9 (chemotaxis): a few E. coli in a small pond, and food the reader puts where they like.
   The rules are those of chemo.py and model.py: each cell carries methyl tags Me on its receptors, its own CheR and CheB,
   a motor that runs or tumbles, a place and a heading. Its signal A is read off Me and the food c where it is now:
       A = 1 / (1 + exp(F)),  F = TEAM E1 (M0 - Me / RECEPTORS) + TEAM ln((1 + c / KI) / (1 + c / KA))
   and four rules: CheR adds a tag at kR CheR (1 - A); CheB removes one at kB CheB A; the motor switches run -> tumble at
   W (A / AK)^(HILL/2) and tumble -> run at W (AK / A)^(HILL/2), each at most MOTOR_MAX; a tumble ends in a new heading, uniform at random, and a running cell
   swims straight at SPEED.
   EXACT. A running cell sees the food change along its run, so its rates change in time. Over a short window of a straight run the cell
   stays on a known segment; the least and most food on it bound A and so every rate (each rate is monotone in A). Candidate events come
   at the bound's total rate and each is kept with probability rate(now) / bound (thinning, Lewis and Shedler 1979), as chemo.py does. A
   window ends early where the run meets the pond's edge (the cell turns back like a ball off a wall: a rule of the page only, model.py
   swims in open space), when the page stops the clock, or when the reader moves the food; stopping there and going on is exact, because
   the candidate process has no memory. No time step enters the law.
   In a page: Swim.mount(element). In node: require("./swim.js") gives the same engine for test_swim.js. */
(function (root) {
  "use strict";
  /* The model: copied from chemo.py (test_swim.js reads it and fails if they differ). Units: um, s, uM. */
  var MODEL = /*MODEL*/{"RECEPTORS": 14000, "CHER": 140, "CHEB": 240, "TEAM": 6, "E1": 2.0, "M0": 0.5, "KI": 18.2, "KA": 2935.483870967742,
    "ASTAR": 0.3333333333333333, "HILL": 10.0, "RUN": 1.0, "TUMBLE": 0.1, "SPEED": 20.0, "MEMORY": 10.0, "WINDOW": 0.2, "MOTOR_MAX": 100}/*END*/;
  /* The page's pond and food (chosen for the page, not measured): a square pond POND um wide; food is a spot, c = base + peak exp(-r^2 / 2 width^2). */
  var PAGE = { POND: 1000, base: 1, peak: 1000, width: 250, pace: 10, cells: 6 };

  function derived(m) {
    var g = m.TEAM * m.E1 / m.RECEPTORS, a = m.ASTAR, v = 1 / (m.MEMORY * a * (1 - a) * g);
    var krt = 1 / m.RUN, ktr = 1 / m.TUMBLE, w = Math.sqrt(krt * ktr);
    return { kR: a * v / m.CHER, kB: (1 - a) * v / m.CHEB, w: w, ak: a * Math.pow(w / krt, 2 / m.HILL) };
  }
  function phi(m, c) { return m.TEAM * Math.log((1 + c / m.KI) / (1 + c / m.KA)); }
  function activity(m, me, c) { var f = m.TEAM * m.E1 * (m.M0 - me / m.RECEPTORS) + phi(m, c); return f > 700 ? 0 : 1 / (1 + Math.exp(f)); }
  function setPoint(m, d, R, B) { return d.kR * R / (d.kR * R + d.kB * B); }
  /* Tags at which the signal is a in food c, rounded to a count (chemo.py adapted_me; Python rounds halves to even, which never matters here). */
  function adaptedMe(m, c, a) { return Math.round(m.RECEPTORS * (m.M0 + (phi(m, c) - Math.log((1 - a) / a)) / (m.TEAM * m.E1))); }

  function mix(h) { h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return h ^ (h >>> 16); }
  /* Random numbers from `seed` (sfc32), 53 bits, strictly between 0 and 1. */
  function random(seed) {
    var a = mix(seed + 0x9e3779b9 | 0), b = mix(seed + 0x3c6ef372 | 0), c = mix(seed + 0xdaa66d2b | 0), n = 1;
    function u32() { var r = (((a + b) | 0) + n) | 0; n = (n + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + r) | 0; return r >>> 0; }
    for (var i = 0; i < 20; i++) u32();
    return function () { return ((u32() >>> 5) * 67108864 + (u32() >>> 6) + 0.5) / 9007199254740992; };
  }
  /* A Poisson count by inversion (exact for the means used here, 140 and 240). */
  function poisson(uni, mean) { var k = 0, p = Math.exp(-mean), s = p, u = uni(); while (u > s && k < 10 * mean + 50) { k++; p *= mean / k; s += p; } return k; }

  /* The food. kind 0: c = p0 everywhere; 1: slope c = p0 exp(x / p1); 2: spot c = p0 + p1 exp(-((x-p2)^2 + (y-p3)^2) / (2 p4^2)) (chemo.py's fields). */
  function food(F, x, y) {
    var p = F.p; if (F.kind === 1) return p[0] * Math.exp(x / p[1]);
    if (F.kind === 2) { var dx = x - p[2], dy = y - p[3]; return p[0] + p[1] * Math.exp(-(dx * dx + dy * dy) / (2 * p[4] * p[4])); }
    return p[0];
  }
  /* Least and most food on the straight segment (x0, y0) -> (x1, y1): at its ends, or (spot) at the point nearest the middle of the spot. */
  function foodRange(F, x0, y0, x1, y1) {
    var a = food(F, x0, y0), b = food(F, x1, y1), lo = Math.min(a, b), hi = Math.max(a, b);
    if (F.kind === 2) { var ux = x1 - x0, uy = y1 - y0, L2 = ux * ux + uy * uy; if (L2 > 0) { var s = ((F.p[2] - x0) * ux + (F.p[3] - y0) * uy) / L2; if (s > 0 && s < 1) hi = Math.max(hi, food(F, x0 + s * ux, y0 + s * uy)); } }
    return [lo, hi];
  }

  /* A school of cells. opt: n cells, seed, food {kind, p}, pond (width in um, or 0 for open space as in model.py), enzymes "poisson" (each cell
     draws its own CheR and CheB, chemo.py's chance setting) or "mean"; start [x, y] (default the pond's middle), heading (fixed first heading,
     for tests), model (a changed copy of MODEL, for tests), fault (planted errors for test_swim.js only: "stale" = the food is read where each
     run began, as a method that does not follow the cell would; "tumble" = tumbles end at half the rate; "bound" = the
     bound is taken at the window's start only, not over its segment; "hill" = the motor half as steep). */
  function School(opt) {
    var m = {}, k; for (k in MODEL) m[k] = MODEL[k]; if (opt.model) for (k in opt.model) m[k] = opt.model[k];
    var d = derived(m), uni = random(opt.seed >>> 0), me = this, fault = opt.fault || "", hh = m.HILL / 2 * (fault === "hill" ? 0.5 : 1);
    me.m = m; me.d = d; me.t = 0; me.F = opt.food || { kind: 0, p: [PAGE.base] }; me.pond = opt.pond === undefined ? PAGE.POND : opt.pond; me.on = null;
    me.cells = [];
    var n = opt.n || 1, st = opt.start || [me.pond / 2, me.pond / 2];
    for (var i = 0; i < n; i++) {
      var R = opt.enzymes === "poisson" ? poisson(uni, m.CHER) : m.CHER, B = opt.enzymes === "poisson" ? poisson(uni, m.CHEB) : m.CHEB;
      var x = typeof st[0] === "number" ? st[0] : st[0][i], y = typeof st[1] === "number" ? st[1] : st[1][i];
      var c = { id: i, R: R, B: B, x: x, y: y, th: opt.heading === undefined ? 2 * Math.PI * uni() : opt.heading, tum: false, rx: x, ry: y, rc: 0,
        ntum: 0, tumT: 0, cand: 0, kept: 0, firstRun: null, tags: 0 };
      c.me = adaptedMe(m, food(me.F, x, y), setPoint(m, d, R, B)); c.rc = food(me.F, x, y);
      me.cells.push(c);
    }
    function rates(c, a) {
      var r1 = d.kR * c.R * (1 - a), r2 = c.me > 0 ? d.kB * c.B * a : 0;
      return [r1, r2, c.tum ? 0 : Math.min(d.w * Math.pow(a / d.ak, hh), m.MOTOR_MAX), c.tum ? Math.min(a > 0 ? d.w * Math.pow(d.ak / a, hh) : Infinity, m.MOTOR_MAX) * (fault === "tumble" ? 0.5 : 1) : 0];
    }
    me.signal = function (c) { return activity(m, c.me, fault === "stale" ? c.rc : food(me.F, c.x, c.y)); };
    /* How eager the cell is to tumble now, per second (the run -> tumble rate at its present signal). */
    me.urge = function (c) { return Math.min(d.w * Math.pow(me.signal(c) / d.ak, hh), m.MOTOR_MAX); };
    me.rest = d.w * Math.pow(m.ASTAR / d.ak, hh);          /* the same at the set point: 1 / RUN */
    /* Time until the running cell meets the pond's edge (Infinity in open space). */
    function toWall(c) {
      if (!me.pond) return Infinity; var v = m.SPEED, cx = Math.cos(c.th) * v, cy = Math.sin(c.th) * v, t = Infinity, P = me.pond;
      if (cx > 0) t = Math.min(t, (P - c.x) / cx); else if (cx < 0) t = Math.min(t, -c.x / cx);
      if (cy > 0) t = Math.min(t, (P - c.y) / cy); else if (cy < 0) t = Math.min(t, -c.y / cy);
      return Math.max(0, t);
    }
    function move(c, dt) { c.x += m.SPEED * dt * Math.cos(c.th); c.y += m.SPEED * dt * Math.sin(c.th); }
    /* Play cell c forward to `end` (s). */
    function play(c, end) {
      var t = me.t;
      while (true) {
        var cf, a, r, tot, tn;
        if (c.tum) {                                       /* a tumbling cell does not move: constant rates, the direct method */
          a = activity(m, c.me, food(me.F, c.x, c.y)); r = rates(c, a); tot = r[0] + r[1] + r[3]; tn = t - Math.log(uni()) / tot;
          if (tn >= end) { c.tumT += end - t; return; }
          c.tumT += tn - t; t = tn; var u = uni() * tot;
          if (u < r[0]) { c.me++; c.tags++; } else if (u < r[0] + r[1]) { c.me--; c.tags++; }
          else { c.tum = false; c.th = 2 * Math.PI * uni(); c.rx = c.x; c.ry = c.y; c.rc = food(me.F, c.x, c.y); if (me.on) me.on("run", c, t); }
          continue;
        }
        var tw = toWall(c), te = Math.min(t + m.WINDOW, end, t + tw), L = m.SPEED * (te - t);
        var x1 = c.x + L * Math.cos(c.th), y1 = c.y + L * Math.sin(c.th), rg;
        if (fault === "stale") rg = [c.rc, c.rc]; else if (fault === "bound") { cf = food(me.F, c.x, c.y); rg = [cf, cf]; } else rg = foodRange(me.F, c.x, c.y, x1, y1);
        var ahi = activity(m, c.me, rg[0]), alo = activity(m, c.me, rg[1]);
        var bnd = d.kR * c.R * (1 - alo) + (c.me > 0 ? d.kB * c.B * ahi : 0) + Math.min(d.w * Math.pow(ahi / d.ak, hh), m.MOTOR_MAX);
        tn = t - Math.log(uni()) / bnd;
        if (tn >= te) {                                    /* no candidate in the window: move to its end and start a new one */
          var atWall = t + tw <= te;
          move(c, te - t); t = te;
          if (atWall) bounce(c);
          if (te >= end) return;
          continue;
        }
        move(c, tn - t); t = tn; c.cand++;
        a = activity(m, c.me, fault === "stale" ? c.rc : food(me.F, c.x, c.y)); r = rates(c, a);
        var v2 = uni() * bnd;
        if (v2 < r[0]) { c.me++; c.kept++; c.tags++; }
        else if (v2 < r[0] + r[1]) { c.me--; c.kept++; c.tags++; }
        else if (v2 < r[0] + r[1] + r[2]) {
          c.kept++; c.tum = true; c.ntum++;
          if (c.firstRun === null) c.firstRun = t;
          if (me.on) me.on("tumble", c, t);
        }
      }
    }
    /* At the pond's edge the heading is mirrored in the wall it meets (both, in a corner). */
    function bounce(c) {
      var P = me.pond, e = 1e-9, cx = Math.cos(c.th), cy = Math.sin(c.th);
      if ((c.x >= P - e && cx > 0) || (c.x <= e && cx < 0)) cx = -cx;
      if ((c.y >= P - e && cy > 0) || (c.y <= e && cy < 0)) cy = -cy;
      c.th = Math.atan2(cy, cx); c.x = Math.min(P, Math.max(0, c.x)); c.y = Math.min(P, Math.max(0, c.y));
    }
    me.advance = function (end) { if (!(end > me.t)) return; for (var i = 0; i < me.cells.length; i++) play(me.cells[i], end); me.t = end; };
    /* The reader moves the food: a new spot from now on (the rates change at this moment, which is exact between windows). */
    me.setFood = function (F) { me.F = F; };
  }
  /* ------------------------------------------------------------------------------------------------------------ the page */
  var TEAL = "#2dc8b2", GOLD = "#ffc857", CORAL = "#ff6b5e", BLUE = "#60b4ff", GRAY = "#c3c9d6", INK = "#f2f4f8", DIM = "#a9b0bf", TAU = Math.PI * 2;
  var TRAIL = 30, SPAN = 60, NEAR = 150;     /* seconds of trail; seconds of the chart; "near the food" = within NEAR um of its middle */
  var HTML = '<div class="sw-grid"><div class="sw-left"><canvas class="sw-pond" role="img" tabindex="0" aria-label="The pond"></canvas>' +
    '<p class="sw-hint">Click or tap the pond to put the food there. Keyboard: arrow keys move the food.</p></div><div class="sw-side">' +
    '<div class="sw-say"><p class="sw-status"></p><p class="sw-sub"></p></div>' +
    '<div class="sw-btns"><button type="button" class="sw-btn sw-play">Pause</button><button type="button" class="sw-btn sw-new">New cells</button><button type="button" class="sw-btn sw-kind" aria-pressed="false">Make them alike</button>' +
    '<button type="button" class="sw-btn sw-jump">Move the food</button></div>' +
    '<p class="sw-title">How ready each cell is to tumble, per second</p><canvas class="sw-chart" role="img"></canvas>' +
    '<p class="sw-key"><span><i style="background:' + BLUE + '"></i>the cell ringed in blue</span><span><i style="background:' + TEAL + ';opacity:.5"></i>the others</span><span><i class="sw-dash"></i>a cell that has got used to its food</span></p>' +
    '<p class="sw-small"><span class="sw-note"></span> <span class="sw-seed"></span></p></div></div><p class="sw-live" aria-live="polite"></p>';

  function mount(el, opt) {
    opt = opt || {};
    el.classList.add("sw-root"); el.innerHTML = HTML;
    var $ = function (c) { return el.querySelector(".sw-" + c); }, P = $("pond"), C = $("chart");
    var calm = !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches), seen = !root.IntersectionObserver, raf = 0, before = 0, paused = false;
    var seed, sc, trails, hist, spot, told = "", jumps = 0, side = PAGE.POND, alike = false, movedAt = 0;
    function clock() { return root.performance ? root.performance.now() : Date.now(); }
    function F() { return { kind: 2, p: [PAGE.base, PAGE.peak, spot[0], spot[1], PAGE.width] }; }
    function dist(c) { return Math.hypot(c.x - spot[0], c.y - spot[1]); }
    function fresh(s) {
      seed = s >>> 0; var u = random(seed ^ 0x51ed27), ang = TAU * u();
      spot = opt.spot ? opt.spot.slice() : [side / 2 + 0.32 * side * Math.cos(ang), side / 2 + 0.32 * side * Math.sin(ang)];
      sc = new School({ n: PAGE.cells, seed: seed, food: F(), enzymes: alike ? "mean" : "poisson", start: [side / 2, side / 2] });
      trails = sc.cells.map(function (c) { return [{ t: 0, x: c.x, y: c.y, k: 0 }]; }); hist = [];
      sc.on = function (kind, c, t) { trails[c.id].push({ t: t, x: c.x, y: c.y, k: kind === "tumble" ? 1 : 0 }); };
      note(); $("seed").textContent = "Cells " + seed + "."; show();
    }
    function note() { hist.push({ t: sc.t, u: sc.cells.map(sc.urge) }); while (hist.length > 2 && hist[1].t < sc.t - SPAN - 2) hist.shift(); }
    function near() { return sc.cells.filter(function (c) { return dist(c) < NEAR; }).length; }
    function state() {
      return { t: sc.t, near: near(), alike: alike, enzymes: sc.cells.map(function (c) { return [c.R, c.B]; }), spot: spot.slice(), paused: paused, seed: seed, jumps: jumps, drawn: sc.cells.length,
        mean: sc.cells.reduce(function (s, c) { return s + dist(c); }, 0) / sc.cells.length, urge: sc.cells.map(sc.urge), rest: sc.rest };
    }
    function step(h) {
      var t1 = sc.t + h, dt = 0.1;                     /* the chart and trails are read every 0.1 s; the cells are exact between */
      while (sc.t < t1 - 1e-12) { sc.advance(Math.min(t1, sc.t + dt)); note(); }
      trails.forEach(function (tr) { while (tr.length > 2 && tr[1].t < sc.t - TRAIL) tr.shift(); });
    }
    function place(x, y) { spot = [Math.min(side, Math.max(0, x)), Math.min(side, Math.max(0, y))]; sc.setFood(F()); jumps++; movedAt = sc.t; if (calm) step(120); show(); go(); }
    /* Drawing. */
    function size(K, w, h) { var r = Math.min(2, root.devicePixelRatio || 1); if (K.width !== Math.round(w * r) || K.height !== Math.round(h * r)) { K.width = Math.round(w * r); K.height = Math.round(h * r); } var x = K.getContext("2d"); x.setTransform(r, 0, 0, r, 0, 0); return x; }
    function drawPond() {
      var w = P.clientWidth; if (w < 60) return; var x = size(P, w, w), k = w / side, i;
      x.clearRect(0, 0, w, w); x.fillStyle = "#0b1220"; x.fillRect(0, 0, w, w);
      var g = x.createRadialGradient(spot[0] * k, spot[1] * k, 0, spot[0] * k, spot[1] * k, PAGE.width * 2.6 * k);   /* the food: gold, brightest at the middle */
      g.addColorStop(0, "rgba(255,200,87,0.55)"); g.addColorStop(0.38, "rgba(255,200,87,0.22)"); g.addColorStop(1, "rgba(255,200,87,0)");
      x.fillStyle = g; x.fillRect(0, 0, w, w); x.fillStyle = GOLD; x.beginPath(); x.arc(spot[0] * k, spot[1] * k, 5, 0, TAU); x.fill();
      x.lineWidth = 1.5; x.strokeStyle = "rgba(195,201,214,0.35)"; x.strokeRect(0.75, 0.75, w - 1.5, w - 1.5);
      sc.cells.forEach(function (c, j) {                  /* trails: teal, fading with age; each tumble a small coral dot */
        var tr = trails[j], pts = tr.concat([{ t: sc.t, x: c.x, y: c.y, k: 0 }]);
        for (i = 1; i < pts.length; i++) { var age = (sc.t - pts[i].t) / TRAIL; x.strokeStyle = "rgba(45,200,178," + (0.75 * Math.max(0, 1 - age)).toFixed(3) + ")"; x.lineWidth = 1.6; x.beginPath(); x.moveTo(pts[i - 1].x * k, pts[i - 1].y * k); x.lineTo(pts[i].x * k, pts[i].y * k); x.stroke(); }
        for (i = 0; i < tr.length; i++) if (tr[i].k) { var a2 = 1 - (sc.t - tr[i].t) / TRAIL; x.fillStyle = "rgba(255,107,94," + (0.9 * Math.max(0, a2)).toFixed(3) + ")"; x.beginPath(); x.arc(tr[i].x * k, tr[i].y * k, 2.2, 0, TAU); x.fill(); }
      });
      var L = Math.max(9, 3 * k * 4), wob = clock() / 90;          /* the cells: drawn bigger than life (a cell is about 2 um), each a rod with a wavy tail */
      sc.cells.forEach(function (c) {
        var th = c.th + (c.tum && !calm ? 0.6 * Math.sin(wob + c.id) : 0), cx = c.x * k, cy = c.y * k, ux = Math.cos(th), uy = Math.sin(th);
        x.strokeStyle = "rgba(45,200,178,0.8)"; x.lineWidth = 1.3; x.beginPath();
        for (i = 0; i <= 10; i++) { var s = L * 0.5 + i * L * 0.11, q = Math.sin(i * 1.3 + (calm ? 0 : wob * 2)) * L * 0.12; var px = cx - ux * s - uy * q, py = cy - uy * s + ux * q; if (i) x.lineTo(px, py); else x.moveTo(px, py); }
        x.stroke(); x.lineCap = "round"; x.lineWidth = L * 0.5; x.strokeStyle = c.tum ? CORAL : TEAL; x.beginPath(); x.moveTo(cx - ux * L * 0.25, cy - uy * L * 0.25); x.lineTo(cx + ux * L * 0.25, cy + uy * L * 0.25); x.stroke();
      });
      var f0 = sc.cells[0]; x.strokeStyle = BLUE; x.lineWidth = 2.2; x.beginPath(); x.arc(f0.x * k, f0.y * k, L * 0.95, 0, TAU); x.stroke();
      x.fillStyle = INK; x.fillRect(w - 14 - 100 * k, w - 16, 100 * k, 3); x.font = "13px " + '"Segoe UI",system-ui,sans-serif'; x.textAlign = "right"; x.textBaseline = "bottom"; x.fillText("0.1 mm", w - 14, w - 20);
      P.setAttribute("aria-label", "A pond " + side / 1000 + " mm wide with " + sc.cells.length + " cells; " + near() + " of them near the food.");
    }
    function drawChart() {
      var w = C.clientWidth; if (w < 60) return; var h = Math.round(Math.min(230, Math.max(160, w * 0.48))), x = size(C, w, h), L = 40, B = h - 24, T = 8, Rr = w - 8;
      var lo = 0.01, hi = 100, t1 = Math.max(SPAN, sc.t), t0 = t1 - SPAN;
      var X = function (t) { return L + (Rr - L) * (t - t0) / SPAN; }, Y = function (v) { return B - (B - T) * (Math.log10(Math.min(hi, Math.max(lo, v))) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)); };
      x.clearRect(0, 0, w, h); x.font = "13px " + '"Segoe UI",system-ui,sans-serif'; x.textAlign = "right"; x.textBaseline = "middle";
      [0.01, 0.1, 1, 10, 100].forEach(function (v) { x.strokeStyle = "rgba(195,201,214,0.15)"; x.lineWidth = 1; x.beginPath(); x.moveTo(L, Y(v)); x.lineTo(Rr, Y(v)); x.stroke(); x.fillStyle = DIM; x.fillText(String(v), L - 6, Y(v)); });
      x.textBaseline = "top"; for (var s = Math.ceil(t0 / 20) * 20; s <= t1 + 1e-9; s += 20) { x.fillStyle = DIM; x.textAlign = X(s) < L + 16 ? "left" : X(s) > Rr - 16 ? "right" : "center"; x.fillText(Math.round(s) + " s", X(s), B + 6); }
      x.setLineDash([6, 5]); x.strokeStyle = GRAY; x.lineWidth = 1.5; x.beginPath(); x.moveTo(L, Y(sc.rest)); x.lineTo(Rr, Y(sc.rest)); x.stroke(); x.setLineDash([]);
      for (var jj = sc.cells.length - 1; jj >= 0; jj--) {          /* the followed cell (0) last, on top */
        var j = jj; x.strokeStyle = j ? "rgba(45,200,178,0.4)" : BLUE; x.lineWidth = j ? 1.3 : 2.6; x.lineJoin = "round"; x.beginPath(); var on = false;
        for (var i = 0; i < hist.length; i++) { if (hist[i].t < t0) continue; if (on) x.lineTo(X(hist[i].t), Y(hist[i].u[j])); else { x.moveTo(X(hist[i].t), Y(hist[i].u[j])); on = true; } }
        x.stroke();
      }
      var u = sc.cells.map(sc.urge).sort(function (a, b) { return a - b; });
      C.setAttribute("aria-label", "How ready each cell is to tumble over the last minute; now from " + u[0].toFixed(2) + " to " + u[u.length - 1].toFixed(2) + " per second; a used-to-it cell " + sc.rest.toFixed(2) + ".");
    }
    function words() {
      var n = near(), all = sc.cells.length, t = Math.round(sc.t - movedAt);
      var head = n === all ? "All " + all + " cells are at the food" : n === 0 ? "Looking for the food" : n + " of " + all + " cells are at the food";
      return [head, t + " s since " + (jumps ? "you moved the food" : "they set out") + (calm ? "" : ", shown " + PAGE.pace + " times faster") + "."];
    }
    function show() {
      drawPond(); drawChart(); var s = words(); $("status").textContent = s[0]; $("sub").textContent = s[1];
      $("play").textContent = paused ? "Play" : "Pause"; $("play").setAttribute("aria-pressed", paused ? "true" : "false"); $("play").disabled = calm;
      $("note").textContent = (calm ? "Still pictures: each move of the food shows the next two minutes at once. " : "") + (alike ? "All six cells have the same amounts of the two enzymes that write and erase the memory." : "Each cell has its own amounts of the two enzymes that write and erase the memory, drawn at random, so no two swim alike.") + " The pond's edge turns cells back.";
      var say = s[0] + "."; if (say !== told) { $("live").textContent = say; told = say; }
    }
    /* The clock: it runs while the pond is on screen and not paused. */
    function frame(now) {
      raf = 0; if (!seen || calm || paused) return; var dt = Math.min(0.1, (now - (before || now)) / 1000); before = now;
      step(dt * PACE()); show(); raf = requestAnimationFrame(frame);
    }
    function PACE() { return PAGE.pace; }
    function go() { if (calm) { show(); return; } if (!raf && seen && !paused) { before = 0; raf = requestAnimationFrame(frame); } }
    function halt() { if (raf) cancelAnimationFrame(raf); raf = 0; before = 0; }
    function begin(s) { halt(); jumps = 0; movedAt = 0; fresh(s); if (calm) { step(60); show(); } else go(); }
    function pondXY(ev) { var r = P.getBoundingClientRect(); return [(ev.clientX - r.left) / r.width * side, (ev.clientY - r.top) / r.height * side]; }
    P.addEventListener("click", function (ev) { var q = pondXY(ev); place(q[0], q[1]); });
    P.addEventListener("keydown", function (ev) {
      var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key]; if (!d) return;
      ev.preventDefault(); place(spot[0] + d[0] * 50, spot[1] + d[1] * 50);
    });
    $("jump").addEventListener("click", function () { var u = random(seed + jumps * 7919 + 1); var tries = 0, q; do { q = [side * (0.12 + 0.76 * u()), side * (0.12 + 0.76 * u())]; tries++; } while (Math.hypot(q[0] - spot[0], q[1] - spot[1]) < side * 0.4 && tries < 50); place(q[0], q[1]); });
    $("kind").addEventListener("click", function () { alike = !alike; $("kind").textContent = alike ? "Make them differ" : "Make them alike"; $("kind").setAttribute("aria-pressed", alike ? "true" : "false"); begin(seed); });
    $("play").addEventListener("click", function () { paused = !paused; if (paused) halt(); else go(); show(); });
    $("new").addEventListener("click", function () { begin(Math.random() * 4294967296 >>> 0); });
    if (root.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; if (seen) go(); else halt(); }, { threshold: 0.1 }).observe(el);
    document.addEventListener("visibilitychange", function () { if (document.hidden) halt(); else go(); });
    if (root.ResizeObserver) new ResizeObserver(function () { if (!raf) show(); }).observe(el);
    begin(opt.seed === undefined ? Math.random() * 4294967296 >>> 0 : opt.seed);
    return { state: state, place: place, fresh: begin, school: function () { return sc; } };
  }

  var api = { School: School, MODEL: MODEL, PAGE: PAGE, derived: derived, activity: activity, phi: phi, setPoint: setPoint, adaptedMe: adaptedMe, food: food, random: random, poisson: poisson, mount: mount };
  if (typeof module === "object" && module.exports) module.exports = api; else root.Swim = api;
})(typeof window !== "undefined" ? window : globalThis);
