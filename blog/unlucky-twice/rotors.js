/* The live rotors of "Unlucky twice": the model of the post, one casting at a time, simulated exactly.
   The rule. The factory made six types of motor; each casting is of type k with chance proportional to the castings made of it. It gets a
   Poisson(L_k) number of flaws. A flaw covers 1 + Poisson(m_k) neighboring bars, starting at a bar picked evenly from the ring. A rotor
   with a flaw is bad. Its width is the shortest stretch of the ring that holds every bad bar; good bars in between count.
   L_k comes from the share of castings that were bad, m_k is fitted to the widths (lab.py, numbers.json), the bars are from a winding table.
   In a page: Rotors.mount(element, {auto: true}). In node: require("./rotors.js") gives the same Factory, for test_rotors.js. */
(function (root) {
  "use strict";
  var TYPES = /*TYPES*/[{"name": "A2", "castings": 1409, "bars": 20, "L": 0.099934, "m": 1.082157}, {"name": "A4", "castings": 1683, "bars": 28, "L": 0.12786, "m": 1.775825}, {"name": "A6", "castings": 1345, "bars": 28, "L": 0.117411, "m": 1.253066}, {"name": "B2", "castings": 1460, "bars": 20, "L": 0.109173, "m": 0.776403}, {"name": "B4", "castings": 1477, "bars": 28, "L": 0.162877, "m": 2.351289}, {"name": "B6", "castings": 1386, "bars": 28, "L": 0.141603, "m": 2.171382}]/*END*/;
  var SEEN = [215, 293, 250, 130, 72, 33, 15, 10, 23], BAD = 1041;                      /* the factory's own count; the last box is "9 or more" */

  function mix(h) { h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return h ^ (h >>> 16); }
  /* Random numbers from `seed` (sfc32), between 0 and 1, never 0 or 1. */
  function random(seed) {
    var a = mix(seed + 0x9e3779b9 | 0), b = mix(seed + 0x3c6ef372 | 0), c = mix(seed + 0xdaa66d2b | 0), n = 1;
    function u32() { var r = (((a + b) | 0) + n) | 0; n = (n + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + r) | 0; return r >>> 0; }
    for (var i = 0; i < 20; i++) u32();
    return function () { return ((u32() >>> 5) * 67108864 + (u32() >>> 6) + 0.5) / 9007199254740992; };
  }
  function poisson(uni, m) { var k = 0, p = Math.exp(-m), u = uni(); while (u > p && k < 200) { u -= p; k++; p *= m / k; } return k; }
  /* The shortest stretch of the ring that holds every bad bar: where it starts and how many bars it spans. */
  function stretch(bad) {
    var n = bad.length, best = -1, start = 0, i, g;
    for (i = 0; i < n; i++) if (bad[i]) { for (g = 0; g < n - 1 && !bad[(i + 1 + g) % n]; g++); if (g > best) { best = g; start = (i + 1 + g) % n; } }
    return { start: start, width: n - best };
  }
  /* `fault` is for test_rotors.js only: "ends" forgets that the bars form a ring, "place" always starts the second flaw beside the first. */
  function Factory(seed, fault) {
    var uni = random(seed), me = this, total = 0; TYPES.forEach(function (t) { total += t.castings; });
    me.castings = 0;
    me.cast = function () {                                                              /* one casting, good or bad */
      var u = uni() * total, k = 0; while (k < TYPES.length - 1 && u >= TYPES[k].castings) u -= TYPES[k++].castings;
      var t = TYPES[k], n = poisson(uni, t.L), r = { type: k, bars: t.bars, flaws: [], bad: new Array(t.bars).fill(0) }, i, j, s, w, at = 0;
      me.castings++;
      for (i = 0; i < n; i++) {
        w = Math.min(t.bars, 1 + poisson(uni, t.m)); s = Math.floor(uni() * t.bars); if (fault === "place" && i) s = at; at = (s + w) % t.bars;
        r.flaws.push({ start: s, size: w }); for (j = 0; j < w; j++) r.bad[(s + j) % t.bars] = 1;
      }
      if (n) { var q = stretch(r.bad); r.start = q.start; r.width = q.width; if (fault === "ends") r.width = r.bad.lastIndexOf(1) - r.bad.indexOf(1) + 1; }
      return r;
    };
    me.nextBad = function () { var r, good = 0; while (!(r = me.cast()).flaws.length) good++; r.good = good; return r; };
  }

  /* ------------------------------------------------------------------------------------------------------------ the page */
  /* What is drawn: the rotor (canvas .ro-rotor, 400 units wide), the chart, and .ro-air, a canvas behind the text on which finished rotors fly to
     their column. The counts are made at once by the model; the columns only show a rotor once it has landed. The pour is an illustration. */
  var FLAW = ["#ff6b5e", "#60b4ff", "#e248a0"], ONE = "#c3c9d6", TWO = "#2dc8b2", GOLD = "#ffc857", INK = "#f2f4f8", DIM = "#a9b0bf", BG = "#080c14";
  var POUR = 850, EACH = 380, HOLD = 1700, AGAIN = 5, TORRENT = 3500, GOLDS = 900, BELT = 26, FACE = 149, RING = 118, HOLE = 47, ARC = 174, TAU = Math.PI * 2;
  var WORDS = ["", "One flaw", "Two flaws", "Three flaws", "Four flaws", "Five flaws"];
  var HTML = '<canvas class="ro-air" aria-hidden="true"></canvas>' +
    '<div class="ro-grid"><canvas class="ro-rotor" role="img"></canvas><div class="ro-side"><div class="ro-say"><p class="ro-status"></p><p class="ro-sub"></p></div>' +
    '<div class="ro-btns"><button type="button" class="ro-btn ro-new">Cast another bad rotor</button><button type="button" class="ro-btn ro-wide">Find a very wide one</button><button type="button" class="ro-btn ro-all">Run the whole factory</button></div>' +
    '<p class="ro-count"></p></div></div>' +
    '<h3 class="ro-title">How wide was the damage?</h3>' +
    '<p class="ro-key"><span><i style="background:' + ONE + '"></i>one flaw</span><span><i style="background:' + TWO + '"></i>two flaws or more</span><span><i class="ro-dot" style="background:' + GOLD + '"></i>the real table, 1989</span></p>' +
    '<canvas class="ro-chart" role="img"></canvas>' +
    '<p class="ro-small">Every casting is simulated one at a time, here in your browser, by the model in the post: flaws land at random places, and only chance decides which rotors get two. Good rotors are counted but not drawn. “Run the whole factory” starts a new count and casts until 1,041 rotors are bad, as many as in the real table. <span class="ro-seed"></span></p>' +
    '<p class="ro-live" aria-live="polite"></p>';
  var num = function (n) { return n.toLocaleString("en-US"); }, bars = function (n) { return n + (n === 1 ? " bar" : " bars"); };
  var unit = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; }, smooth = function (x) { x = unit(x); return x * x * (3 - 2 * x); }, out = function (x) { x = 1 - unit(x); return 1 - x * x * x; };
  var pop = function (x) { x = unit(x) - 1; return 1 + 2.7 * x * x * x + 1.7 * x * x; };      /* arrives a little too far and comes back */
  var sum = function (a) { return a.reduce(function (x, y) { return x + y; }, 0); };

  function mount(el, opt) {
    opt = opt || {};
    var seed = opt.seed === undefined ? (root.crypto && root.crypto.getRandomValues ? root.crypto.getRandomValues(new Uint32Array(1))[0] : Math.random() * 4294967296 >>> 0) : opt.seed >>> 0;
    el.classList.add("ro-root"); el.innerHTML = HTML;
    var $ = function (c) { return el.querySelector(".ro-" + c); }, cv = $("rotor"), ch = $("chart"), air = $("air"), g = cv.getContext("2d"), q = ch.getContext("2d"), s = air.getContext("2d");
    var motion = root.matchMedia("(prefers-reduced-motion: reduce)"), calm = motion.matches, F = new Factory(seed), rotor = null;
    var one = new Array(9).fill(0), more = new Array(9).fill(0), nbad = 0, from = 0;                       /* the truth, ahead of the picture */
    var mode = "idle", clock = 0, again = 0, togo = 0, owed = 0, seen = !root.IntersectionObserver, raf = 0, before = 0, dead = false, W = 0;      /* idle | show | hold | find | batch */
    var text = function (c, x) { var e = $(c); if (e.textContent !== x) e.textContent = x; };
    text("seed", "Seed 0x" + seed.toString(16).padStart(8, "0") + ".");
    /* the picture: landed counts and the columns that grow toward them, rotors in the air, sparks, the belt, tilt and spin of the rotor in front */
    var lone = one.slice(), lmore = one.slice(), vone = one.slice(), vmore = one.slice(), bump = one.slice(), flights = [], sparks = [], belt = null, gold = 0, tellBad = 0, tellCast = 0;
    var REST = [15, 19], tilt = REST.slice(), aim = REST.slice(), vt = [0, 0], spin = 0, vspin = 0, grip = null, font = "sans-serif", geo = null, K = 1, art = {}, minis = null;

    function next() { rotor = F.nextBad(); var b = Math.min(9, rotor.width) - 1; (rotor.flaws.length > 1 ? more : one)[b]++; nbad++; return rotor; }
    function story() {
      var f = rotor.flaws, z = f.map(function (x) { return x.size; }), n = f.length, good = rotor.width - sum(rotor.bad);
      if (n === 1) return "One flaw. The width is just its size.";
      var t = (WORDS[n] || n + " flaws") + ", " + z.slice(0, -1).join(", ") + " and " + bars(z[n - 1]) + " wide. ";
      return t + (good ? "The width also counts " + good + " good " + (good === 1 ? "bar" : "bars") + " in between." : "They landed side by side, or on top of each other.");
    }
    function ruler(r) { return POUR + 140 + r.flaws.length * EACH; }                                       /* when the measuring starts */
    function sweep(r) { return 520 + 55 * Math.min(r.width, 14); }
    function told() { text("status", "Width: " + bars(rotor.width)); text("sub", story()); text("live", $("status").textContent + ". " + $("sub").textContent); }
    function tell() { tellBad = nbad; tellCast = F.castings - from; }
    function flush() { lone = one.slice(); lmore = more.slice(); flights.length = 0; if (rotor) rotor.gone = true; tell(); }      /* everything still in the air has landed */
    function settle() { if (mode === "batch") batch(togo, true); if (mode === "find") { belt = null; flush(); } mode = "idle"; }
    function depart(wait) { if (!rotor || rotor.gone) return; if (calm || flights.length > 40 || !launch(rotor, "big", wait)) flush(); else rotor.gone = true; }
    function start(at) {
      clock = at || 0; mode = "show"; tell(); if (!grip) spin = vspin = 0;
      if (calm) { mode = "idle"; flush(); told(); } else if (!at) { text("status", "A bad one"); text("sub", rotor.good ? "After " + num(rotor.good) + " good " + (rotor.good === 1 ? "rotor." : "rotors.") : "Right after the last one."); }
      show();
    }
    function press() { settle(); again = 0; depart(); next(); start(); }
    function wide() {
      settle(); again = 0; depart(); var list = [rotor], n = 0; tell(); do { list.push(next()); n++; } while (rotor.width < 9);
      var first = "The first in " + num(n) + " bad " + (n === 1 ? "rotor" : "rotors") + " to reach 9 bars.";
      if (calm) { start(); text("sub", first); return; }
      var skip = Math.max(0, list.length - BELT); belt = { rush: list.splice(1, skip), list: list, at: 0, sent: 0, n: 0, first: first }; belt.last = belt.rush.length; belt.ms = 700 + 100 * list.length;
      clock = 0; mode = "find"; text("status", "Casting"); show();
    }
    function all() {
      settle(); again = 0; one.fill(0); more.fill(0); lone.fill(0); lmore.fill(0); flights.length = 0; sparks.length = 0; nbad = 0; gold = 0; from = F.castings; togo = BAD; clock = 0; mode = "batch"; look(); if (calm) batch(BAD, true); show();
      ch.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
    }
    function batch(n, now) {
      while (n-- > 0 && togo > 0) { next(); togo--; if (!now && !launch(rotor, "rain")) land(rotor); }
      if (now) { flush(); gold = GOLDS; }
      if (togo || flights.length || gold < GOLDS) { text("status", "Casting"); text("sub", num(nbad) + " bad rotors so far"); return; }
      mode = "idle"; clock = 1e9; flush(); rotor.mute = true; var w = one[8] + more[8];
      text("status", w + (w === 1 ? " rotor" : " rotors") + " in the widest group"); text("sub", (more[8] === w ? "All" : more[8]) + " of them had two flaws or more. The real table has 23."); text("live", $("status").textContent + ". " + $("sub").textContent);
    }
    function advance(ms) {
      clock += ms;
      if (mode === "show") {
        if (clock < POUR + 60) for (var i = 0; i < rotor.bars; i++) { var a = fills(i); if (!rotor.bad[i] && clock >= a && clock - ms < a) spray(-Math.PI / 2 + spin + i * TAU / rotor.bars, 2.6, 0); }
        if (!rotor.found) rotor.flaws.forEach(function (f, k) { var t = POUR + 60 + k * EACH; if (clock >= t && clock - ms < t) for (var j = 0; j < f.size; j++) spray(-Math.PI / 2 + spin + (f.start + j) * TAU / rotor.bars, 3, k + 1); });
        if (clock >= ruler(rotor) + sweep(rotor)) { told(); mode = again > 0 ? "hold" : "idle"; owed = HOLD; depart(500); }
      } else if (mode === "hold") { owed -= ms; if (owed <= 0) { again--; depart(); next(); start(); } }
      else if (mode === "find") {
        var x = unit(clock / belt.ms), end = belt.list.length - 1; var was = belt.at; belt.at = end * (1 - Math.pow(1 - Math.pow(x, 1.6), 2.8)); belt.pace = (belt.at - was) / ms * 1000;
        for (var m = Math.floor(unit(x / 0.6) * belt.last); belt.sent < m; belt.sent++) pass(belt.rush[belt.sent]);
        while (belt.n < end - 1 && belt.at > belt.n + 1.5) pass(belt.list[++belt.n]);
        text("sub", num(belt.sent + belt.n) + " bad " + (belt.sent + belt.n === 1 ? "rotor" : "rotors") + " so far");
        if (x === 1) { var f = belt.first; belt = null; rotor.found = true; text("status", "A bad one"); text("sub", f); start(ruler(rotor) - 520); rotor.flaws.forEach(function (v, k) { for (var j = 0; j < v.size; j++) spray(-Math.PI / 2 + (v.start + j) * TAU / rotor.bars, 4, k + 1); }); }
      } else if (mode === "batch") {
        if (togo) { var x = clock / TORRENT; batch(Math.min(240 - flights.length, Math.round(BAD * (unit(x) + smooth(x)) / 2) - nbad)); spray(Math.random() * TAU, ms * 0.1, 0); }
        else if (!flights.length) { gold = Math.min(GOLDS, gold + ms); batch(0); }
      }
    }
    function pass(r) { tellBad++; tellCast += r.good + 1; if (!launch(r, "drop")) land(r); }
    function fills(i) { return 30 + (i * 0.618034 + 0.27) % 1 * POUR * 0.86; }                              /* when slot i fills: one after the other, all over the ring, as seen from the end */

    /* ---- things that move by themselves */
    function look() {                                                                                      /* where the canvases stand inside the box */
      var a = el.getBoundingClientRect(), b = cv.getBoundingClientRect(), c = ch.getBoundingClientRect(), r = Math.min(2, root.devicePixelRatio || 1), w = Math.round(a.width * r), h = Math.round(a.height * r);
      if (air.width !== w || air.height !== h) { air.width = w; air.height = h; } s.setTransform(r, 0, 0, r, 0, 0);
      geo = { x: b.left - a.left, y: b.top - a.top, k: b.width / 400, cx: c.left - a.left, cy: c.top - a.top, cw: c.width, w: a.width, h: a.height, at: 0 };
    }
    function launch(r, how, wait) {
      if (W < 50) return false; if (how !== "rain" || !geo || ++geo.at > 400) look();
      var b = Math.min(9, r.width) - 1, big = how === "big", rain = how === "rain", a = Math.random() * TAU, cell = geo.cw / 9, wide = Math.min(64, cell - 6), k = geo.k, x = geo.x + 200 * k, y = geo.y + 200 * k;
      var f = { r: r, b: b, big: big, t: -(wait || 0), ms: big ? 760 : 520 + Math.random() * 240, x0: x, y0: y, x1: geo.cx + (b + 0.5) * cell + (big ? 0 : (Math.random() - 0.5) * wide * 0.6), y1: geo.cy + 156, s0: big ? 120 * k : 11, s1: 19, turn: (Math.random() - 0.5) * 8, img: big ? snap() : null, cell: cell0(r) };
      if (rain) { f.x0 += Math.cos(a) * RING * k; f.y0 += Math.sin(a) * RING * k; if (b === 8) { f.s1 = 28; f.ms += 240; } }
      if (big) { a = Math.atan2(f.y1 - y, f.x1 - x); f.x0 += Math.cos(a) * 178 * k; f.y0 += Math.sin(a) * 178 * k; }      /* from the edge, so that the number stays in sight */
      f.mx = rain ? f.x0 + Math.cos(a) * 150 * k + (f.x1 - f.x0) * 0.3 : (f.x0 + f.x1) / 2 + (f.x1 - f.x0) * 0.2; f.my = rain ? f.y0 + Math.sin(a) * 90 * k - 40 : f.y0 + (big ? 30 : 60);
      flights.push(f); return true;
    }
    function land(r) { var b = Math.min(9, r.width) - 1; (r.flaws.length > 1 ? lmore : lone)[b]++; bump[b] = 1; }
    function spray(a, n, color) {                                                                          /* sparks from the ring at angle a; color 0 is hot metal, 1 to 3 a flaw */
      for (n = Math.floor(n + Math.random()); n > 0 && sparks.length < 90; n--) {
        var v = 40 + Math.random() * 190, w = a + (color ? 0 : 0.9) + (Math.random() - 0.5) * 1.5;
        sparks.push({ x: 200 + RING * Math.cos(a), y: 200 + RING * Math.sin(a), u: v * Math.cos(w), v: v * Math.sin(w) - 40, t: 0, ms: 260 + Math.random() * 420, c: color });
      }
    }
    function drift(ms) {
      var d = ms / 1000, i, k = 1 - Math.exp(-ms / 70);
      flights = flights.filter(function (f) { f.t += ms; if (f.t < f.ms) return true; land(f.r); return false; });
      sparks = sparks.filter(function (p) { p.t += ms; p.v += 420 * d; p.x += p.u * d; p.y += p.v * d; return p.t < p.ms; });
      for (i = 0; i < 9; i++) {
        vone[i] = Math.abs(lone[i] - vone[i]) < 0.02 ? lone[i] : vone[i] + (lone[i] - vone[i]) * k; vmore[i] = Math.abs(lmore[i] - vmore[i]) < 0.02 ? lmore[i] : vmore[i] + (lmore[i] - vmore[i]) * k;
        bump[i] = Math.max(0, bump[i] - ms / 260);
      }
      for (i = 0; i < 2; i++) { vt[i] += ((aim[i] - tilt[i]) * 190 - vt[i] * 17) * d; tilt[i] += vt[i] * d; if (Math.abs(aim[i] - tilt[i]) < 0.05 && Math.abs(vt[i]) < 0.5) { tilt[i] = aim[i]; vt[i] = 0; } }
      if (!grip && vspin) { spin += vspin * d; vspin *= Math.exp(-ms / 600); if (Math.abs(vspin) < 0.03) vspin = 0; }
    }
    function moving() {
      if (flights.length || sparks.length || vspin || vt[0] || vt[1] || tilt[0] !== aim[0] || tilt[1] !== aim[1]) return true;
      for (var i = 0; i < 9; i++) if (vone[i] !== lone[i] || vmore[i] !== lmore[i] || bump[i]) return true; return false;
    }
    function still() { flush(); vone = one.slice(); vmore = more.slice(); bump.fill(0); sparks.length = 0; belt = null; tilt = REST.slice(); aim = REST.slice(); vt = [0, 0]; spin = vspin = 0; grip = null; }

    /* ---- pictures made once for each size: the steel, and one bar in each state */
    function sheet(w, k, draw) { var c = document.createElement("canvas"), x = c.getContext("2d"); c.width = c.height = Math.ceil(w * k); x.setTransform(k, 0, 0, k, c.width / 2, c.width / 2); draw(x); return c; }
    function around(x, light) {                                                                            /* metal light: bright where it faces the lamp, dark across; light(angle) gives a color */
      var i, c; if (!x.createConicGradient) return light(-2.3); c = x.createConicGradient(0, 0, 0); for (i = 0; i <= 48; i++) c.addColorStop(i / 48, light(i / 48 * TAU)); return c;
    }
    var gray = function (b, cool) { return "rgb(" + Math.round(b * 0.86) + "," + Math.round(b * 0.95) + "," + Math.round(Math.min(255, b * (cool || 1.18))) + ")"; }, near = function (a, b, p) { return Math.pow(Math.max(0, Math.cos(a - b)), p); };
    function disc(x, r, fill) { x.beginPath(); x.arc(0, 0, r, 0, 7); x.fillStyle = fill; x.fill(); }
    function circle(x, r, w, color) { x.beginPath(); x.arc(0, 0, r, 0, 7); x.lineWidth = w; x.strokeStyle = color; x.stroke(); }
    function steel(x) {
      var i, h; disc(x, FACE, around(x, function (a) { return gray(54 + 72 * near(a, -2.3, 5) + 38 * near(a, 0.75, 7) + 14 * near(a, -0.7, 9) + 9 * near(a, 2.5, 9)); }));
      for (i = HOLE + 4; i < FACE - 3; i += 2.6) circle(x, i, 0.8, i * 7 % 3 < 1.2 ? "rgba(255,255,255,.045)" : "rgba(0,0,0,.10)");       /* turned on a lathe */
      circle(x, FACE - 1.6, 3.2, around(x, function (a) { return gray(52 + 175 * near(a, -2.3, 3) + 45 * near(a, 0.7, 6)); }));
      circle(x, RING, 45, "rgba(5,8,15,.42)"); circle(x, RING + 22.5, 1.2, "rgba(255,255,255,.10)"); circle(x, RING - 22.5, 1.2, "rgba(0,0,0,.5)");
      disc(x, HOLE + 5, around(x, function (a) { return gray(48 + 150 * near(a, 0.85, 3) + 40 * near(a, -2.3, 6)); })); h = x.createRadialGradient(-8, -10, 4, 0, 0, HOLE); h.addColorStop(0, "#05080e"); h.addColorStop(0.8, BG); h.addColorStop(1, "#10172a"); disc(x, HOLE, h);
    }
    function bar(x, w, grow) {                                                                             /* as in the films: round at the bottom, a narrow neck out to the rim */
      var h = w + (grow || 0), l = h * 0.6, o = RING - FACE + 1 - (grow || 0); x.beginPath(); x.moveTo(-l, o); x.lineTo(-l, -17); x.quadraticCurveTo(-h, -15, -h, -9); x.arc(0, 7, h, Math.PI, 0, true); x.lineTo(h, -9); x.quadraticCurveTo(h, -15, l, -17); x.lineTo(l, o); x.closePath();
    }
    function kit(n) {                                                                                      /* the bars of a ring of n */
      if (art[n]) return art[n]; var w = RING * TAU / n * 0.345, a = {}, k = K * 1.15;
      var cap = function (glow, reach, a0, a1, rim) { return sheet(110, k, function (x) {
        if (glow) { x.save(); x.shadowColor = glow; x.shadowBlur = reach * k; bar(x, w); x.fillStyle = glow; x.fill(); x.fill(); x.restore(); }
        var f = x.createLinearGradient(-w, -14, w, 14); f.addColorStop(0, a0); f.addColorStop(1, a1); bar(x, w); x.fillStyle = f; x.fill(); if (rim) { bar(x, w, -0.7); x.lineWidth = 1.4; x.strokeStyle = rim; x.stroke(); }
      }); };
      a.slot = cap("", 0, "#02040a", "#0a0f1a", "rgba(140,155,185,.45)"); a.metal = cap("", 0, "#a2abbd", "#5b657a", "rgba(255,255,255,.30)"); a.warm = cap("#ff5a10", 8, "#ff9a3a", "#c93a0c", ""); a.hot = cap("#ff7a1c", 13, "#fffbe6", "#ffc04d", "");
      a.bad = FLAW.map(function (c, i) { return cap(c, 9, c, c, "rgba(255,255,255,.18)"); }); return art[n] = a;
    }
    var cell0 = function (r) { return [Math.min(r.width, 28) * 40 - 40, ((r.flaws.length > 1 ? 1 : 0) + (r.bars === 20 ? 0 : 2)) * 40]; };
    function small() {                                                                                     /* one sheet with every small rotor: gray or teal by its flaws, with the arc of its own width */
      var c = document.createElement("canvas"), x = c.getContext("2d"), i, j, body = sheet(40, 1, function (x) { x.scale(0.93, 0.93); disc(x, 13, around(x, function (a) { return gray(70 + 110 * near(a, -2.3, 3) + 40 * near(a, 0.8, 5)); })); disc(x, 6, BG); });
      c.width = 28 * 40; c.height = 160; for (j = 0; j < 4; j++) for (i = 0; i < 28; i++) {
        x.setTransform(0.93, 0, 0, 0.93, i * 40 + 20, j * 40 + 20); x.drawImage(body, -21.5, -21.5, 43, 43); circle(x, 15.5, 8, j % 2 ? "#17695f" : "#8e95a6");
        x.beginPath(); x.arc(0, 0, 15.5, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, (i + 1) / (j < 2 ? 20 : 28))); x.lineWidth = 8; x.strokeStyle = j % 2 ? TWO : ONE; x.stroke();
      }
      return c;
    }
    function snap() { var c = document.createElement("canvas"), x = c.getContext("2d"); c.width = c.height = 300; x.drawImage(cv, 0, 0, 300, 300); return c; }
    function dress() {
      minis = minis || small(); art = {}; font = getComputedStyle(el).fontFamily; art.steel = sheet(FACE * 2 + 4, K, steel); art.side = around(g, function (a) { return gray(20 + 66 * near(a, -2.3, 2) + 52 * near(a, 0.35, 8) + 20 * near(a, 1.7, 6)); });
      art.glow = sheet(180, K / 2, function (x) { var c = x.createRadialGradient(0, 0, 0, 0, 0, 90); c.addColorStop(0, "rgba(255,244,205,.95)"); c.addColorStop(0.12, "rgba(255,196,92,.75)"); c.addColorStop(0.35, "rgba(255,116,28,.26)"); c.addColorStop(1, "rgba(255,80,10,0)"); disc(x, 90, c); }); kit(20); kit(28);
    }
    function size() {
      var r = Math.min(3, root.devicePixelRatio || 1); W = cv.clientWidth; if (W < 50) return;
      cv.width = cv.height = Math.round(W * Math.min(2.5, r)); K = cv.width / 400; ch.width = Math.round(ch.clientWidth * r); ch.height = Math.round(230 * r); q.setTransform(r, 0, 0, r, 0, 0);
      if (flights.length) flush(); look(); dress(); s.drawImage(minis, 0, 0, 1, 1); s.clearRect(0, 0, 2, 2); drawRotor(); drawChart();
    }

    /* ---- the rotor in front */
    /* One rotor at (x, y), z times its full size. `t` is its own clock (1e9: finished). `run`: slot after slot keeps filling. `quiet`: 1, no ruler yet; 2, no number (it goes by too fast to be read). */
    function paint(r, x, y, z, t, run, quiet) {
      var n = r ? r.bars : 28, step = TAU / n, up = -Math.PI / 2 + spin, kitn = kit(n), dx = tilt[0], dy = tilt[1], far = Math.hypot(dx, dy) || 1, k = K * z, i, j, a, c, d, e, hue = new Array(n).fill(0);
      var put = function (angle, img, alpha) { var co = Math.cos(angle), si = Math.sin(angle); g.globalAlpha = alpha; g.setTransform(-k * si, k * co, -k * co, -k * si, K * x + k * RING * co, K * y + k * RING * si); g.drawImage(img, -55, -55, 110, 110); };
      if (r) r.flaws.forEach(function (f, m) { for (j = 0; j < f.size; j++) { i = (f.start + j) % n; hue[i] = hue[i] || Math.min(m, 2) + 1; } });
      var flare = function (m) { return r.found ? 1 : smooth((t - POUR - 60 - (m - 1) * EACH) / 170); }, base = g.globalAlpha, heat = function (i) {
        var d; if (run) { d = clock / 1150 - i * 0.618034; d -= Math.floor(d); return Math.min(unit(d / 0.08) * 0.9 + 0.1, Math.exp(-2.4 * d)); }
        if (r.found) return 0; d = t - fills(i); return d < 0 ? -1 : unit(d / 70) * Math.exp(-Math.max(0, d - 70) / 270); };
      /* the drum behind the face, and the bars along it */
      g.setTransform(k, 0, 0, k, K * x, K * y); g.lineCap = "round"; g.lineWidth = FACE * 2; g.strokeStyle = art.side;
      g.beginPath(); g.moveTo(dx, dy); g.lineTo(0, 0); g.stroke(); g.lineCap = "butt";
      for (i = 0; i < n; i++) {
        a = up + i * step; c = Math.cos(a) * FACE; d = Math.sin(a) * FACE; if ((c * dx + d * dy) / far < 14) continue;
        e = heat(i); g.lineWidth = hue[i] && (run ? 0 : flare(hue[i])) > 0.5 ? 6 : 4; g.strokeStyle = run ? "#e8822c" : hue[i] ? (flare(hue[i]) > 0.5 ? FLAW[hue[i] - 1] : "#05080e") : e < 0 ? "#05080e" : e > 0.35 ? "#ff9a3c" : "#8791a6";
        j = 0.05 * far / FACE * 2; g.beginPath(); g.moveTo(c, d); g.lineTo(Math.cos(a + j) * FACE + dx, Math.sin(a + j) * FACE + dy); g.stroke();
      }
      j = (tilt[0] - tilt[1]) * 0.012; g.rotate(j); g.drawImage(art.steel, -FACE - 2, -FACE - 2, FACE * 2 + 4, FACE * 2 + 4);
      for (i = 0; i < n; i++) {
        a = up + i * step; e = heat(i); if (hue[i] && !run || e < 0) put(a, kitn.slot, base); else put(a, kitn.metal, base);
        if (hue[i] && !run) { e = flare(hue[i]); if (e) put(a, kitn.bad[hue[i] - 1], base * e); } else if (e > 0.03) { put(a, kitn.warm, base * Math.min(1, Math.pow(e * 2.4, 1.6))); if (e > 0.3) put(a, kitn.hot, base * Math.min(1, (e - 0.3) * 1.7)); }
      }
      g.globalAlpha = base; g.setTransform(k, 0, 0, k, K * x, K * y);
      if (run || t < POUR + 900 && !r.found) {                                                             /* the light of the metal on the steel around it */
        g.globalCompositeOperation = "lighter";
        for (i = 0; i < n; i++) { e = heat(i); if (e < 0.12 || hue[i] && !run) continue; a = up + i * step; g.globalAlpha = base * e * e * 0.62; g.drawImage(art.glow, RING * Math.cos(a) - 62, RING * Math.sin(a) - 62, 124, 124); }
        g.globalCompositeOperation = "source-over"; g.globalAlpha = base;
      }
      if (run || !r) return;
      /* the ruler: from the first bad bar to the last, good bars in between included */
      var p = unit((t - ruler(r)) / sweep(r)); if (!p || quiet === 1) return;
      a = up + (r.start - 0.4) * step; c = a + (r.width - 0.2) * step; e = a + (c - a) * p;
      g.fillStyle = "rgba(242,244,248,.10)"; g.beginPath(); g.arc(0, 0, ARC, a, e); g.arc(0, 0, FACE + 1, e, a, true); g.fill();
      g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, ARC, a, e); g.stroke();
      [a, e].forEach(function (v, m) { var r0 = m && p < 1 ? HOLE + 6 : ARC - 12, co = Math.cos(v), si = Math.sin(v); g.lineWidth = m && p < 1 ? 3 : 5; g.beginPath(); g.moveTo(r0 * co, r0 * si); g.lineTo((ARC + 11) * co, (ARC + 11) * si); g.stroke(); });
      if (quiet) return; j = p < 1 ? 1 : 1 + 0.28 * (1 - out((t - ruler(r) - sweep(r)) / 260)); g.fillStyle = INK; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "700 " + Math.round(48 * j) + "px " + font; g.fillText(Math.max(1, Math.ceil(p * r.width - 1e-9)), 0, 3);
    }
    function drawRotor() {
      if (!W || !art.steel) return; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, cv.width, cv.height);
      if (mode === "find") {
        var i, d, z = 1 - 0.42 * smooth(clock / 260), v = belt.at, lo = Math.max(0, Math.floor(v - 1)), hi = Math.min(belt.list.length - 1, Math.ceil(v + 1)), order = [];
        for (i = lo; i <= hi; i++) order.push(i); order.sort(function (a, b) { return Math.abs(b - v) - Math.abs(a - v); });
        order.forEach(function (i) { d = i - v; var e = 1 - unit((Math.abs(d) - 0.35) / 0.65); if (e <= 0) return; g.globalAlpha = e * e; paint(belt.list[i], 200 + d * 185, 200, z * (1 - 0.3 * Math.abs(d)), 1e9, false, i === belt.list.length - 1 ? 1 : belt.pace > 5 ? 2 : 0); });
        g.globalAlpha = 1;
      } else if (mode === "batch") paint(null, 200, 200, 1, 0, true);
      else if (rotor) paint(rotor, 200, 200, calm || mode !== "show" ? 1 : rotor.found ? 0.58 + 0.42 * pop((clock - ruler(rotor) + 520) / 380) : 0.88 + 0.12 * out(clock / 200), calm ? 1e9 : clock, false, rotor.mute ? 2 : 0);      /* after a full run the last one cast stays, without a number: the numbers to read are in the chart */
      if (sparks.length) {
        g.setTransform(K, 0, 0, K, 0, 0); g.lineCap = "round"; g.lineWidth = 2.2;
        sparks.forEach(function (p) { var a = 1 - p.t / p.ms; g.globalAlpha = Math.min(1, a * 1.6); g.strokeStyle = p.c ? FLAW[Math.min(p.c, 3) - 1] : a > 0.65 ? "#fff3cf" : a > 0.3 ? "#ffb13d" : "#ff6a1c"; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.u * 0.03, p.y - p.v * 0.03); g.stroke(); }); g.globalAlpha = 1; g.lineCap = "butt";
      }
    }
    var dirty = false;
    function drawAir() {
      if (!dirty && !flights.length) return; s.clearRect(0, 0, geo.w + 1, geo.h + 1); dirty = flights.length > 0;
      flights.forEach(function (f) {
        if (f.t < 0) return; var x = f.t / f.ms, k = f.big ? smooth(x) : Math.pow(x, 1.35), j = 1 - k, z = f.s0 + (f.s1 - f.s0) * (f.big ? out(x * 0.9) : k), px = j * j * f.x0 + 2 * j * k * f.mx + k * k * f.x1, py = j * j * f.y0 + 2 * j * k * f.my + k * k * f.y1;
        var c = Math.cos(f.turn * k) , e = Math.sin(f.turn * k), r = air.width / geo.w; s.globalAlpha = (x > 0.9 ? (1 - x) * 10 : 1) * unit((f.t + 1) / 90) * (1 - 0.55 * smooth((py - geo.y - 390 * geo.k) / 30) * smooth((geo.cy + 14 - py) / 20)); s.setTransform(r * c, r * e, -r * e, r * c, r * px, r * py); if (f.img) s.drawImage(f.img, -z / 2, -z / 2, z, z); else s.drawImage(minis, f.cell[0], f.cell[1], 40, 40, -z / 2, -z / 2, z, z);
      });
      var r = air.width / geo.w; s.globalAlpha = 1; s.setTransform(r, 0, 0, r, 0, 0);
    }
    function drawChart() {
      var w = ch.clientWidth, base = 160, top = 30, i, x, y, h1, h2, tall, n, most = 1, shine; if (w < 50) return; if (calm) { vone = one.slice(); vmore = more.slice(); gold = 0; } if (nbad >= BAD && mode !== "batch") gold = GOLDS;
      var compare = nbad >= BAD && gold > 0, share = nbad / BAD, arrive = smooth(gold / 300); for (i = 0; i < 9; i++) most = Math.max(most, vone[i] + vmore[i], compare ? SEEN[i] * share * arrive : 0);
      var plain = w < 280 ? "600 12px " : "600 14px ", large = w < 280 ? "700 19px " : "700 24px ", u = Math.min(14, (base - top) / most), bw = Math.min(64, w / 9 - 6);
      q.clearRect(0, 0, w, 230); q.textAlign = "center"; q.textBaseline = "alphabetic";
      for (i = 0; i < 9; i++) {
        x = (i + 0.5) * w / 9; h1 = vone[i] * u; h2 = vmore[i] * u; tall = h1 + h2; n = lone[i] + lmore[i];
        q.fillStyle = ONE; q.fillRect(x - bw / 2, base - h1, bw, h1); if (h2) { q.fillStyle = TWO; q.fillRect(x - bw / 2, base - tall, bw, h1 && h2 > 3 ? h2 - 1.5 : h2); }
        if (tall > 0.5) { shine = q.createLinearGradient(x - bw / 2, 0, x + bw / 2, 0); shine.addColorStop(0, "rgba(255,255,255,.20)"); shine.addColorStop(0.3, "rgba(255,255,255,0)"); shine.addColorStop(1, "rgba(0,0,0,.28)"); q.fillStyle = shine; q.fillRect(x - bw / 2, base - tall, bw, tall); }
        if (bump[i] && mode !== "batch") { q.globalAlpha = bump[i]; q.fillStyle = INK; q.fillRect(x - bw / 2, base - tall, bw, 3); q.globalAlpha = 1; }
        if (compare) { var p = unit((gold - 60 * i) / 380); y = base - SEEN[i] * share * u; if (p) { q.globalAlpha = Math.min(1, p * 2); p = out(p); y = base - SEEN[i] * share * u * p; q.fillStyle = GOLD; q.strokeStyle = BG; q.lineWidth = 2; q.beginPath(); q.arc(x, y, 6, 0, 7); q.fill(); q.stroke(); q.font = (i === 8 ? large : plain) + font; q.fillText(num(SEEN[i]), x, base + 60); q.globalAlpha = 1; tall = Math.max(tall, p * (SEEN[i] * share * u + 6)); } }
        q.fillStyle = INK; q.font = (compare && i === 8 ? large : plain) + font; if (n) q.fillText(num(n), x, base - tall - 6);
        q.fillStyle = DIM; q.font = "14px " + font; q.fillText(i === 8 ? "9+" : i + 1, x, base + 18);
      }
      q.strokeStyle = "#59627a"; q.lineWidth = 1; q.beginPath(); q.moveTo(0, base + 0.5); q.lineTo(w, base + 0.5); q.stroke();
      q.fillStyle = DIM; q.font = "14px " + font; q.fillText("width of the damaged patch, in bars", w / 2, base + 38);
    }
    var labeled = "", odd = false;
    function show() {
      text("count", tellBad ? num(mode === "batch" ? F.castings - from : tellCast) + " rotors cast, " + num(mode === "batch" ? nbad : tellBad) + " of them bad." : "");
      if (mode !== "batch" && mode !== "find") {
        if (labeled !== nbad + "/" + from) { labeled = nbad + "/" + from; ch.setAttribute("aria-label", "Bad rotors by width: " + one.map(function (a, i) { return (i === 8 ? "9 or more" : i + 1) + ": " + (a + more[i]) + " (" + more[i] + " with two flaws or more" + (nbad >= BAD ? "; real table " + SEEN[i] : "") + ")"; }).join(", ") + "."); }
        if (rotor && rotor !== show.rotor) { show.rotor = rotor; cv.setAttribute("aria-label", "A rotor seen end on, a ring of " + rotor.bars + " bars. The damaged patch is " + bars(rotor.width) + " wide. " + story()); }
      }
      drawChart(); if (mode !== "batch" || (odd = !odd)) drawRotor(); drawAir(); wake();      /* in the run the ring pulses slowly: every second frame is enough for it */
    }

    /* ---- the clock: runs only while there is something to move and somebody can see it */
    function busy() { return mode !== "idle" || !calm && moving(); }
    function wake() { if (!raf && !dead && seen && !document.hidden && busy()) { before = 0; raf = requestAnimationFrame(frame); } }
    function frame(now) {
      raf = 0; if (dead || !seen || document.hidden || !busy()) return;
      var ms = before ? Math.min(50, now - before) : 16; drift(ms); if (mode !== "idle") advance(ms); else clock += ms; show(); if (raf) cancelAnimationFrame(raf); raf = 0; before = now;
      if (busy()) raf = requestAnimationFrame(frame);
    }
    function onMotion() { calm = motion.matches; if (calm) { again = 0; var m = mode; settle(); clock = 1e9; still(); if (m !== "idle" && m !== "batch") told(); show(); } }
    /* a mouse tilts the rotor, a finger or a drag spins it; an up or down swipe still scrolls the page */
    function where(e) { var b = cv.getBoundingClientRect(); return { x: (e.clientX - b.left) / b.width * 2 - 1, y: (e.clientY - b.top) / b.height * 2 - 1, t: e.timeStamp }; }
    function letGo() { grip = null; aim = REST.slice(); wake(); }
    cv.onpointerdown = function (e) { if (calm || mode === "batch" || mode === "find" || e.button) return; grip = where(e); vspin = 0; try { cv.setPointerCapture(e.pointerId); } catch (x) { } };
    cv.onpointermove = function (e) {
      if (calm) return; var p = where(e); aim = [REST[0] - 20 * p.x, REST[1] - 20 * p.y]; var l = Math.hypot(aim[0], aim[1]); if (l > 32) aim = [aim[0] * 32 / l, aim[1] * 32 / l];
      if (grip) { var a = Math.atan2(p.y, p.x) - Math.atan2(grip.y, grip.x); a -= TAU * Math.round(a / TAU); spin += a; var d = Math.max(4, p.t - grip.t) / 1000; vspin = Math.max(-14, Math.min(14, vspin * 0.5 + a / d * 0.5)); grip = p; } wake();
    };
    cv.onpointerup = cv.onpointercancel = function (e) { if (grip && e.timeStamp - grip.t > 90) vspin = 0; grip = null; if (e.pointerType !== "mouse") letGo(); else wake(); }; cv.onpointerleave = function () { if (!grip) letGo(); };
    $("new").onclick = press; $("wide").onclick = wide; $("all").onclick = all;
    document.addEventListener("visibilitychange", wake); if (motion.addEventListener) motion.addEventListener("change", onMotion);
    var io = root.IntersectionObserver && new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; wake(); }); if (io) io.observe(el);
    var wideNow = el.clientWidth, ro = root.ResizeObserver && new ResizeObserver(function () { if (el.clientWidth !== wideNow) { wideNow = el.clientWidth; size(); } }); if (ro) ro.observe(el);
    size(); next(); if (opt.auto && !calm) again = AGAIN; start();
    return { state: function () { return { mode: mode, castings: F.castings - from, bad: nbad, one: one.slice(), more: more.slice(), running: !!raf, seed: seed }; },
      destroy: function () { dead = true; cancelAnimationFrame(raf); if (io) io.disconnect(); if (ro) ro.disconnect(); document.removeEventListener("visibilitychange", wake); if (motion.removeEventListener) motion.removeEventListener("change", onMotion); el.innerHTML = ""; el.classList.remove("ro-root"); } };
  }
  var api = { mount: mount, Factory: Factory, stretch: stretch, TYPES: TYPES, SEEN: SEEN, BAD: BAD };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Rotors = api;
})(typeof window !== "undefined" ? window : globalThis);
