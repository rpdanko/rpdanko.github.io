/* The live cell of "How a bacterium finds its middle": the post's FIRST model (Fange and Elf 2006, simulate.py), one event at a time.
   The cell is the same rod of 0.1 um cubes as in simulate.py. Here cubes are lumped into compartments (a slice of the rod, `Z` cubes thick; `cuts` can split it
   into layers, which the page does not do), and each compartment is well mixed. Rates between compartments are the cube rates, counted over the faces they share:
   nothing is fitted. Every hop and every reaction is drawn singly (Gillespie's direct method).
   In a page: Cell.mount(element). In node: require("./cell.js") gives the same Sim, for test_cell.js. */
(function (root) {
  "use strict";
  var H = 0.1, NA = 6.02214076e23, PER = NA * H * H * H * 1e-15, DC = 2.5, DM = 0.01, KD = 0.0125, KDD = 9e6, KDE = 5.56e7, KE = 0.7, KEX = 0.5, CD = 1.636e-6, CE = 0.425e-6, RO = 0.55, RI = 0.5;
  function mix(h) { h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return h ^ (h >>> 16); }
  /* Random numbers from `seed` (sfc32), between 0 and 1, never 0 or 1. */
  function random(seed) {
    var a = mix(seed + 0x9e3779b9 | 0), b = mix(seed + 0x3c6ef372 | 0), c = mix(seed + 0xdaa66d2b | 0), n = 1;
    function f() { var r = (((a + b) | 0) + n) | 0; n = (n + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + r) | 0; return ((r >>> 0) + 0.5) / 4294967296; }
    for (var i = 0; i < 20; i++) f(); return f;
  }
  /* The rod of cubes for a whole length of `len` um, lumped: volumes and hop rates. `cuts` are the depths (in cubes from the membrane) where a new layer begins. */
  function shape(len, Z, cuts) {
    var m = Math.round(len / H), n = 11, st = len - 2 * RO, at = function (z, y, x) { return z * n * n + y * n + x; }, i, z, y, x, d, dep = new Int8Array(m * n * n).fill(-1);
    for (z = 0; z < m; z++) for (y = 0; y < n; y++) for (x = 0; x < n; x++) { var a = Math.max(Math.abs((z - (m - 1) / 2) * H) - st / 2, 0), b = (y - 5) * H, c = (x - 5) * H; if (Math.sqrt(a * a + b * b + c * c) <= RO + 1e-9) dep[at(z, y, x)] = 99; }
    for (d = 0; d < 7; d++) { var hit = []; for (z = 0; z < m; z++) for (y = 0; y < n; y++) for (x = 0; x < n; x++) if (dep[at(z, y, x)] === 99) {
      var out = false; for (var p = -1; p < 2; p++) for (var q = -1; q < 2; q++) for (var r = -1; r < 2; r++) { var u = z + p, v = y + q, w = x + r; if (u < 0 || v < 0 || w < 0 || u >= m || v >= n || w >= n) out = true; else { var e = dep[at(u, v, w)]; if (e !== 99) out = true; } }
      if (out) hit.push(at(z, y, x)); } hit.forEach(function (k) { dep[k] = d; }); }
    var S = Math.ceil(m / Z), Q = cuts.length + 1, lay = function (dd) { var l = 0; cuts.forEach(function (c) { if (dd >= c) l++; }); return l; }, id = function (z, dd) { return Math.floor(z / Z) * Q + lay(dd); };
    var C = S * Q, vol = new Float64Array(C), deep = new Float64Array(C), F = [], G = [];
    for (i = 0; i < C; i++) { F.push(new Map()); G.push(new Map()); }
    function add(A, a, b) { A[a].set(b, (A[a].get(b) || 0) + 1); }
    for (z = 0; z < m; z++) for (y = 0; y < n; y++) for (x = 0; x < n; x++) { d = dep[at(z, y, x)]; if (d < 0) continue; var me = id(z, d); vol[me]++; deep[me] += d;
      [[z + 1, y, x], [z, y + 1, x], [z, y, x + 1]].forEach(function (o) { if (o[0] >= m || o[1] >= n || o[2] >= n) return; var e = dep[at(o[0], o[1], o[2])]; if (e < 0) return; var to = id(o[0], e); if (to !== me) { add(F, me, to); add(F, to, me); if (!d && !e) { add(G, me, to); add(G, to, me); } } }); }
    /* Rate of a hop: D / h^2 for each shared face, over the cubes in the compartment, and over the distance between the two middles, in cubes. */
    function rates(A, D) { return A.map(function (f, a) { var o = []; f.forEach(function (k, b) { var far = Math.floor(a / Q) !== Math.floor(b / Q) ? Z : Math.abs(deep[a] / vol[a] - deep[b] / vol[b]); o.push([b, D / (H * H) * k / vol[a] / far]); }); return o; }); }
    var V = function (r) { return Math.PI * r * r * st + 4 / 3 * Math.PI * r * r * r; }, wall = 0; for (i = 0; i < C; i += Q) wall += vol[i];
    return { len: len, S: S, Q: Q, C: C, vol: vol, hop: rates(F, DC), slide: rates(G, DM), wall: wall, V: V(RO), area: (V(RO) - V(RI)) / (RO - RI) };
  }
  /* One cell. opt: Z, cuts, omega (copies multiplied, pair rates divided); for the test only: mine (a share of the MinE), leak (some spent MinD vanish). */
  function Sim(len, seed, opt) {
    opt = opt || {}; var me = this, g = shape(len, opt.Z || 2, opt.cuts || []), S = g.S, Q = g.Q, C = g.C, om = opt.omega || 1, i, k;
    var rnd = random(seed);
    var nD = Math.round(CD * g.V * 1e-15 * NA * om), nE = Math.round(CE * g.V * 1e-15 * NA * om * (opt.mine || 1)), N = nD + nE;
    /* Free proteins: a list, one entry each, holding compartment + C * kind (0 MinD ready, 1 MinD spent, 2 MinE). On the membrane: counts by slice. */
    var free = new Int32Array(N), nf = N, cnt = new Int32Array(3 * C), d = new Int32Array(S), de = new Int32Array(S), nd = 0, nde = 0, nsp = 0, w = new Float64Array(3 * C), R = 0, events = 0;
    var cum = []; k = 0; for (i = 0; i < C; i++) { k += g.vol[i]; cum.push(k); }
    for (i = 0; i < N; i++) { var u = rnd() * k, c = 0; while (cum[c] <= u) c++; c += i < nD ? (i % 2 ? C : 0) : 2 * C; free[i] = c; cnt[c]++; }
    for (i = 0; i < C; i++) nsp += cnt[C + i];
    /* Hops: every free protein tries at the same rate `top`; an alias table says where it goes (or that it stays). */
    var top = 0; g.hop.forEach(function (o) { var s = 0; o.forEach(function (p) { s += p[1]; }); top = Math.max(top, s); });
    var K = 8, cut = new Float64Array(3 * C * K), A = new Int32Array(3 * C * K), B = new Int32Array(3 * C * K);
    for (var kind = 0; kind < 3; kind++) for (i = 0; i < C; i++) { var o = g.hop[i].map(function (p) { return [p[0], p[1] / top * K]; }), s = 0; o.forEach(function (p) { s += p[1]; }); o.push([i, K - s]); while (o.length < K) o.push([i, 0]); if (o.length > K) throw new Error("table");
      var small = o.filter(function (p) { return p[1] < 1; }), big = o.filter(function (p) { return p[1] >= 1; }), j = (kind * C + i) * K, off = kind * C;
      while (small.length && big.length) { var a = small.pop(), b = big[big.length - 1]; cut[j] = a[1]; A[j] = a[0] + off; B[j] = b[0] + off; j++; b[1] -= 1 - a[1]; if (b[1] < 1) small.push(big.pop()); }
      small.concat(big).forEach(function (p) { cut[j] = 1; A[j] = B[j] = p[0] + off; j++; }); }
    /* Slides along the membrane, slow: by slice, to the left and to the right. */
    var left = new Float64Array(S), right = new Float64Array(S); for (i = 0; i < S; i++) g.slide[i * Q].forEach(function (p) { if (p[0] < i * Q) left[i] += p[1]; else right[i] += p[1]; });
    var on = KD * g.area / (g.wall * H * H * H), pair = KDD / PER / om, grab = KDE / PER / om;
    function reweigh(s) { var c = s * Q; R -= cnt[c] * w[c] + cnt[2 * C + c] * w[2 * C + c]; w[c] = on + pair * d[s] / g.vol[c]; w[2 * C + c] = grab * d[s] / g.vol[c]; R += cnt[c] * w[c] + cnt[2 * C + c] * w[2 * C + c]; }
    function setR() { R = 0; for (var i = 0; i < 3 * C; i++) R += cnt[i] * w[i]; }
    for (i = 0; i < S; i++) reweigh(i); setR();
    function drop(q) { cnt[free[q]]--; free[q] = free[--nf]; }
    function put(c) { free[nf++] = c; cnt[c]++; R += w[c]; }
    function pick(n, tot) { var u = Math.floor(rnd() * tot); for (var i = 0; i < S; i++) { u -= n[i]; if (u < 0) return i; } return S - 1; }
    /* Proteins of one kind in one slice are alike, so the next one found in the list will do. */
    var look = 0; function anyFree(c) { if (look >= nf) look = 0; while (free[look] !== c) if (++look >= nf) look = 0; return look; }
    me.t = 0; me.d = d; me.de = de; me.S = S; me.dz = len / S; me.nD = nD; me.nE = nE; me.len = len; me.shape = g;
    me.events = function () { return events; };
    me.count = function () { var i, D = 0, E = 0, q = [0, 0, 0]; for (i = 0; i < nf; i++) q[Math.floor(free[i] / C)]++; for (i = 0; i < S; i++) { D += d[i] + de[i]; E += de[i]; if (d[i] < 0 || de[i] < 0) return null; } for (i = 0; i < 3 * C; i++) if (cnt[i] < 0) return null; return { D: D + q[0] + q[1], E: E + q[2] }; };
    /* Runs to time `until`, or until `ms` milliseconds of work are used up (looked at every 4,096 events). Returns true when it got there. */
    me.run = function (until, ms) {
      var clock = ms ? root.performance : null, stop = ms ? clock.now() + ms : 0, t = me.t, next = 4096, ev = 0; setR();
      while (true) {
        var hop = top * nf, other = KEX * nsp + KE * nde, sl = 0, i; for (i = 0; i < S; i++) sl += (d[i] + de[i]) * (left[i] + right[i]); var rest = other + sl, u;
        while (true) {                                                      /* free hops, until something else happens */
          var all = hop + rest + R; t -= Math.log(rnd()) / all; if (t > until) { me.t = until; events += ev; return true; } /* no memory: the next wait may be drawn anew */
          ev++; u = rnd() * all; if (u >= hop) break;
          var q = (u / top) | 0; if (q >= nf) q = nf - 1; var c = free[q], x = rnd() * K, y = x | 0, j = c * K + y, to = x - y < cut[j] ? A[j] : B[j];
          if (to !== c) { free[q] = to; cnt[c]--; cnt[to]++; R += w[to] - w[c]; }
        }
        u -= hop; var s;
        if (u < R) {                                                        /* a meeting at the membrane */
          for (s = 0; s < S; s++) { c = s * Q; u -= cnt[c] * w[c]; if (u < 0) break; u -= cnt[2 * C + c] * w[2 * C + c]; if (u < 0) { c += 2 * C; break; } }
          if (s < S && cnt[c] > 0) { drop(anyFree(c)); R -= w[c]; if (c < C) { d[s]++; nd++; } else { d[s]--; de[s]++; nd--; nde++; } reweigh(s); }
        } else if ((u -= R) < KEX * nsp) { do q = (rnd() * nf) | 0; while (free[q] < C || free[q] >= 2 * C); c = free[q]; nsp--; if (opt.leak && rnd() < .001) drop(q); else { cnt[c]--; free[q] = c - C; cnt[c - C]++; R += w[c - C]; } }
        else if ((u -= KEX * nsp) < KE * nde) { s = pick(de, nde); de[s]--; nde--; nsp++; put(C + s * Q); put(2 * C + s * Q); }
        else { u -= KE * nde; for (s = 0; s < S; s++) { var v = (d[s] + de[s]) * (left[s] + right[s]); if (u < v) break; u -= v; }
          if (s < S) { var b = u < (d[s] + de[s]) * left[s] ? s - 1 : s + 1, l = rnd() * (d[s] + de[s]) < d[s] ? d : de; l[s]--; l[b]++; if (l === d) { reweigh(s); reweigh(b); } } }
        if (ms && ev > next) { next = ev + 4096; if (clock.now() > stop) { me.t = t; events += ev; return false; } }
      }
    };
  }
  /* ------------------------------------------------------------------------------------------------------------ the page */
  var FAST = 12, SKIP = 60, END = 660, STILL = 300, SHORT = 3, LONG = 10, NORMAL = 4.6, STEP = 0.5, PAST = 130, MANY = 700, TEAL = "#2dc8b2", CORAL = "#ff6b5e", GOLD = "#ffc857", TAU = Math.PI * 2;
  var HTML = '<p class="ce-ask">Pull the white handle to stretch the cell. Where will MinD spend the least time? Tap the cell to mark your guess.</p><canvas class="ce-stage" tabindex="0" role="application"></canvas>' +
    '<p class="ce-say"></p><label class="ce-len"><span>Length</span><input type="range" class="ce-range" min="' + SHORT + '" max="' + LONG + '" step="0.2" value="' + NORMAL + '"><output class="ce-um"></output></label>' +
    '<div class="ce-btns"><button type="button" class="ce-again">Start again</button><button type="button" class="ce-pause">Pause</button></div>' +
    '<p class="ce-small"><i class="ce-dot ce-t"></i>MinD on the membrane <i class="ce-dot ce-c"></i>MinD held by MinE <i class="ce-dot ce-g"></i>MinD, average over time<br>A coarser copy of the cell in our recorded runs: the swing and the quiet places agree, but the curve goes up and down too sharply. <span class="ce-speed"></span> <span class="ce-seed"></span></p><p class="ce-live" aria-live="polite"></p>';
  /* The quiet places: lowest points of the average (smoothed over three slices) with a rise of at least a quarter of the even level on both sides. */
  function quiet(p) {
    var n = p.length, s = 0, w = [], out = [], i, j; for (i = 0; i < n; i++) s += p[i] / n; if (!s) return out;
    for (i = 0; i < n; i++) { var a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), v = 0; for (j = a; j <= b; j++) v += p[j]; w.push(v / (b - a + 1) / s); }
    /* walk along: remember the highest point, then the lowest after it, and keep that one once the curve has climbed out again */
    var hi = w[1], lo = null, at = 0; for (i = 2; i < n - 1; i++) { if (lo === null) { hi = Math.max(hi, w[i]); if (w[i] < hi - .25) { lo = w[i]; at = i; } } else if (w[i] < lo) { lo = w[i]; at = i; } else if (w[i] > lo + .25) { out.push((at + .5) / n); hi = w[i]; lo = null; } }
    return out;
  }
  function mount(el, opt) {
    opt = opt || {}; el.classList.add("ce-root"); el.innerHTML = HTML;
    var $ = function (c) { return el.querySelector(".ce-" + c); }, C = $("stage"), range = $("range"), calm = root.matchMedia("(prefers-reduced-motion: reduce)").matches, end = calm ? STILL : END;
    var seed = opt.seed === undefined ? Math.random() * 4294967296 >>> 0 : opt.seed >>> 0, len = NORMAL, sim, sum, kept, next, spots, dips, flags = [], ghost = null, held = false, seen = !root.IntersectionObserver, raf = 0, before = 0, pull = null, wait = 0, told, pace = FAST, slow = 0;
    var tape = root.document.createElement("canvas"), tg = tape.getContext("2d"), ROWS = PAST / STEP + 2, box = {};
    var text = function (c, x) { var e = $(c); if (e.textContent !== x) e.textContent = x; }, um = function (v) { return v.toFixed(1) + " micrometers"; }, pct = function (a) { return a.map(function (v) { return Math.round(100 * v) + "%"; }).join(" and "); };

    function begin() {
      root.clearTimeout(wait); wait = 0; sim = new Sim(len, seed, { cuts: [] }); sum = new Float64Array(sim.S); kept = 0; next = STEP; told = false; dips = []; pace = FAST; slow = 0;
      tape.width = sim.S; tape.height = ROWS; tg.fillStyle = "#0d1626"; tg.fillRect(0, 0, sim.S, ROWS);
      /* The k-th protein of a slice is always drawn at the same spot, so a dot appears or goes only when the simulated number changes. */
      var u = random(seed + 1); spots = new Float32Array(sim.S * MANY * 4); for (var i = 0; i < sim.S * MANY * 2; i++) { var s = Math.floor(i / 2 / MANY), z = (s + u()) * sim.dz, c = Math.max(RO - z, z - (len - RO), 0), a = u() * TAU; spots[2 * i] = z; spots[2 * i + 1] = Math.sqrt(Math.max(0, RO * RO - c * c)) * Math.cos(a) * .95 + (Math.sin(a) > 0 ? 10 : 0); }
      text("seed", "Seed 0x" + seed.toString(16).padStart(8, "0") + "."); show(); go();
    }
    function row() {                                                         /* one more line of the record, and of the average */
      var S = sim.S, im = tg.createImageData(S, 1), i, v; tg.drawImage(tape, 0, 0, S, ROWS - 1, 0, 1, S, ROWS - 1);
      for (i = 0; i < S; i++) { v = (sim.d[i] + sim.de[i]) * S / sim.nD; var b = 1 - Math.exp(-v / 1.3), h = Math.max(0, b - .75) * 2.4; im.data[4 * i] = 13 + 32 * b + 150 * h; im.data[4 * i + 1] = 22 + 178 * b + 55 * h; im.data[4 * i + 2] = 38 + 140 * b + 60 * h; im.data[4 * i + 3] = 255; if (sim.t > SKIP) sum[i] += (sim.d[i] + sim.de[i]) / sim.nD; }
      tg.putImageData(im, 0, 0); if (sim.t > SKIP) kept += STEP;
    }
    /* Moves the cell on by `dt` seconds of its own time, or as far as `ms` milliseconds of work go. */
    function advance(dt, ms) {
      var from = sim.t, goal = Math.min(end, from + dt), stop = root.performance.now() + ms;
      while (sim.t < goal) { var left = stop - root.performance.now(); if (left <= 0) break; if (!sim.run(Math.min(goal, next), left)) break; if (sim.t >= next) { row(); next += STEP; } }
      if (kept >= 90) dips = quiet(sum); return sim.t - from;
    }

    function show() {
      var w = C.clientWidth; if (w < 100) return; var k = (w - 62) / LONG, half = RO * k, rec = w < 560 ? 170 : 210, avg = w < 560 ? 96 : 120, top = 34, cy = top + half, y1 = cy + half + 34, y2 = y1 + rec + 34 + avg, H = y2 + 8, r = Math.min(2, root.devicePixelRatio || 1);
      if (C.width !== Math.round(w * r) || C.height !== Math.round(H * r)) { C.width = Math.round(w * r); C.height = Math.round(H * r); C.style.height = H + "px"; }
      var g = C.getContext("2d"), L = pull === null ? len : pull, mid = 40 + LONG * k / 2, x0 = mid - L * k / 2, x1 = mid + L * k / 2, f = L / len, i, j, s; box = { k: k, mid: mid, x0: x0, x1: x1, cy: cy, half: half };
      g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, H); g.font = "13px sans-serif"; g.textBaseline = "alphabetic"; g.textAlign = "left";
      /* the cell */
      g.beginPath(); g.moveTo(x0 + half, cy - half); g.lineTo(x1 - half, cy - half); g.arc(x1 - half, cy, half, -TAU / 4, TAU / 4); g.lineTo(x0 + half, cy + half); g.arc(x0 + half, cy, half, TAU / 4, -TAU / 4); g.closePath();
      var sh = g.createLinearGradient(0, cy - half, 0, cy + half); sh.addColorStop(0, "#1b2740"); sh.addColorStop(.45, "#131d31"); sh.addColorStop(1, "#0c1322"); g.fillStyle = sh; g.fill();
      if (pull === null) { var a = Math.max(1, k * .021); [[sim.d, 0, TEAL], [sim.de, 1, CORAL]].forEach(function (q) { g.fillStyle = q[2]; for (var front = 0; front < 2; front++) { g.globalAlpha = front ? .95 : .38; for (i = 0; i < sim.S; i++) for (j = 0, s = (i * MANY * 2 + q[1] * MANY) * 2; j < q[0][i] && j < MANY; j++, s += 2) { var y = spots[s + 1], near = y > 5; if (near === !!front) g.fillRect(x0 + spots[s] * k - a / 2, cy + (near ? y - 10 : y) * k - a / 2, a, a); } } }); g.globalAlpha = 1; }
      g.strokeStyle = "#8d97ad"; g.lineWidth = 1.5; g.stroke();
      /* the handle on its right end */
      g.beginPath(); g.arc(x1, cy, 11, 0, TAU); g.fillStyle = "#f2f4f8"; g.fill(); g.strokeStyle = "#080c14"; g.lineWidth = 2; g.stroke(); g.beginPath(); [-1, 1].forEach(function (d) { g.moveTo(x1 + d * 2.5, cy - 3.5); g.lineTo(x1 + d * 6, cy); g.lineTo(x1 + d * 2.5, cy + 3.5); }); g.stroke();
      /* the record: the newest line is next to the cell */
      g.fillStyle = "#c3c9d6"; g.fillText("The last two minutes, newest on top", x0 < 100 || w < 560 ? 40 : x0, y1 - 10);
      g.save(); g.beginPath(); g.rect(x0, y1, x1 - x0, rec); g.clip(); g.globalAlpha = pull === null ? 1 : .35; var rh = rec * STEP / 120, part = sim.t >= end ? 0 : Math.min(1, (sim.t - next + STEP) / STEP) * rh; g.imageSmoothingEnabled = true; g.drawImage(tape, 0, 0, sim.S, 1, x0, y1 - 1, x1 - x0, rh + 2); g.drawImage(tape, x0, y1 + part, x1 - x0, rh * ROWS); g.restore();
      g.fillStyle = "#a9b0bf"; g.textAlign = "right"; [["now", 0], ["1 min", 60], ["2 min", 120]].forEach(function (q) { g.fillText(q[0], Math.max(37, x0 - 8), y1 + 4 + q[1] / 120 * rec + (q[1] ? 0 : 6)); });
      /* the average */
      g.textAlign = "left"; g.fillStyle = "#c3c9d6"; g.fillText("Average over time", x0 < 100 || w < 560 ? 40 : x0, y1 + rec + 24); g.strokeStyle = "#59627a"; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y2 - .5); g.lineTo(x1, y2 - .5); g.stroke();
      if (pull === null && kept) { var X = function (i) { return x0 + (i + .5) * (x1 - x0) / sim.S; }, Y = function (i) { return y2 - Math.min(1, sum[i] * STEP / kept * sim.S / 1.35) * (avg - 6); };   /* 0.577 of MinD is on the membrane, so even = 0.43 of the height */
        g.beginPath(); g.moveTo(X(0), y2); for (i = 0; i < sim.S; i++) g.lineTo(X(i), Y(i)); g.lineTo(X(sim.S - 1), y2); g.closePath(); g.globalAlpha = .2; g.fillStyle = GOLD; g.fill(); g.globalAlpha = 1; g.beginPath(); for (i = 0; i < sim.S; i++) g[i ? "lineTo" : "moveTo"](X(i), Y(i)); g.strokeStyle = GOLD; g.lineWidth = 2.5; g.lineJoin = "round"; g.stroke(); }
      if (pull === null && sim.t >= end) { g.strokeStyle = "#f2f4f8"; g.lineWidth = 1.5; g.setLineDash([5, 6]); dips.forEach(function (d) { [[cy - half, cy + half + 8], [y1, y1 + rec], [y1 + rec + 34, y2]].forEach(function (q) { g.beginPath(); g.moveTo(x0 + d * (x1 - x0), q[0]); g.lineTo(x0 + d * (x1 - x0), q[1]); g.stroke(); }); }); g.setLineDash([]); }
      /* the reader's flags */
      flags.concat(ghost === null ? [] : [ghost]).forEach(function (v, i) { var x = x0 + v * (x1 - x0); g.globalAlpha = i < flags.length ? 1 : .5; g.strokeStyle = g.fillStyle = "#f2f4f8"; g.lineWidth = 2; g.beginPath(); g.moveTo(x, cy - half + 5); g.lineTo(x, 6); g.stroke(); g.beginPath(); g.moveTo(x, 6); g.lineTo(x + 15, 11); g.lineTo(x, 17); g.fill(); g.globalAlpha = 1; });
      say(L);
    }
    function say(L) {
      var t = Math.floor(sim.t), n = dips.length, one = n === 1 ? "One quiet place, " : ["No clear quiet place", "", "Two quiet places, ", "Three quiet places, "][n] || n + " quiet places, ", s;
      if (pull !== null) s = "Let go to start a new cell."; else if (t < SKIP) s = calm ? "Working it out." : "The proteins start out spread evenly. The average starts after one minute, about " + Math.max(5, Math.round(SKIP / pace)) + " seconds here."; else if (t < end) s = calm ? "Working it out." : "Time in the cell: " + Math.floor(t / 60) + " min " + String(t % 60).padStart(2, "0") + " s.";
      else s = "After " + Math.floor(end / 60) + " minutes: " + one.toLowerCase() + (n ? pct(dips) + " of the way along." : ".").replace(/^\.$/, ".") + (flags.length ? " Your guess: " + pct(flags.slice().sort()) + "." : "");
      text("say", s); if (t >= end && !told) { told = true; text("live", s); }
      text("um", L.toFixed(1) + " µm"); range.setAttribute("aria-valuetext", um(L)); $("pause").textContent = held ? "Go on" : "Pause"; $("pause").disabled = t >= end || calm;
      text("speed", calm ? "" : "About " + Math.max(1, Math.round(pace)) + " times faster than life.");
      var lab = "A cell " + um(len) + " long, with " + sim.nD + " MinD and " + sim.nE + " MinE. " + (kept >= 90 ? (n ? one + pct(dips) + " of the way along." : one + " so far.") : "The average has only begun.") + (flags.length ? " Your guess: " + pct(flags) + "." : "") + " Left and right arrows move a flag, Enter places or removes it.";
      if (C.getAttribute("aria-label") !== lab) C.setAttribute("aria-label", lab);
    }

    function frame(now) {
      raf = 0; var gone = Math.max(1, now - before), ms = Math.min(50, gone); before = now; var did = advance(ms / 1000 * FAST, 9); slow += (did / gone * 1000 - (slow || FAST)) * (slow ? .03 : 1); if (Math.abs(slow - pace) > .75) pace = slow; show(); go();
    }
    function still() { raf = 0; advance(1e9, 30); if (sim.t >= end) show(); else { text("say", "Working it out: " + Math.round(100 * sim.t / end) + "%"); go(); } }
    function go() { if (raf || !seen || held || pull !== null || wait || sim.t >= end) return; if (calm) raf = root.setTimeout(still, 4); else { before = root.performance.now(); raf = root.requestAnimationFrame(frame); } }
    function halt() { if (raf) { if (calm) root.clearTimeout(raf); else root.cancelAnimationFrame(raf); } raf = 0; }
    function fresh(v) { halt(); seed = mix(seed + 1) >>> 0; if (v !== undefined && v !== len) { len = v; flags = []; } pull = null; held = false; ghost = null; range.value = len; begin(); }
    function mark(v) { var i = flags.findIndex(function (q) { return Math.abs(q - v) < 14 / (box.x1 - box.x0); }); if (i >= 0) flags.splice(i, 1); else { flags.push(v); if (flags.length > 3) flags.shift(); } text("live", i >= 0 ? "Guess removed." : "Guess marked at " + pct([v]) + " of the length."); show(); }

    var where = function (e) { var b = C.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }, onHandle = function (p) { return Math.abs(p[0] - box.x1) < 24 && Math.abs(p[1] - box.cy) < Math.max(26, box.half); }, onCell = function (p) { return p[0] > box.x0 && p[0] < box.x1 && p[1] < box.cy + box.half + 8; }, grip = 0;
    C.addEventListener("pointerdown", function (e) { var p = where(e); if (!onHandle(p)) return; e.preventDefault(); C.setPointerCapture(e.pointerId); grip = p[0] - box.x1; pull = len; halt(); show(); });
    C.addEventListener("pointermove", function (e) { var p = where(e); if (pull === null) { C.style.cursor = onHandle(p) ? "ew-resize" : onCell(p) ? "pointer" : ""; return; } var v = 2 * (p[0] - grip - box.mid) / box.k; pull = Math.min(LONG, Math.max(SHORT, Math.round(v * 5) / 5)); range.value = pull; show(); });
    var drop = function () { if (pull !== null) { var v = pull; if (v === len) { pull = null; show(); go(); } else fresh(v); grip = NaN; } };
    C.addEventListener("pointerup", drop); C.addEventListener("pointercancel", drop);
    C.addEventListener("click", function (e) { if (grip !== grip) { grip = 0; return; } var p = where(e); if (onCell(p) && !onHandle(p)) mark((p[0] - box.x0) / (box.x1 - box.x0)); });
    C.addEventListener("keydown", function (e) { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { ghost = Math.min(.98, Math.max(.02, (ghost === null ? .5 : ghost) + (ghost === null ? 0 : e.key === "ArrowLeft" ? -.02 : .02))); text("live", pct([ghost])); } else if (e.key === "Enter" || e.key === " ") mark(ghost === null ? .5 : ghost); else return; e.preventDefault(); show(); });
    C.addEventListener("blur", function () { if (ghost !== null) { ghost = null; show(); } });
    /* The slider: the cell stretches at once, and a new one starts when the slider has been still for a moment. */
    range.addEventListener("input", function () { halt(); pull = Math.round(+range.value * 5) / 5; show(); root.clearTimeout(wait); wait = root.setTimeout(function () { wait = 0; var v = pull; if (v === null) return; if (v === len) { pull = null; show(); go(); } else fresh(v); }, 350); });
    $("again").onclick = function () { fresh(); };
    $("pause").onclick = function () { held = !held; if (held) halt(); show(); go(); };
    if (root.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; if (seen) go(); else halt(); }, { threshold: .1 }).observe(el);
    if (root.ResizeObserver) new ResizeObserver(function () { if (!raf || calm) show(); }).observe(el);
    begin();
    return { state: function () { return { t: sim.t, len: len, S: sim.S, nD: sim.nD, nE: sim.nE, count: sim.count(), dips: dips, flags: flags, pull: pull, held: held, pace: slow, box: box, end: end }; }, set: fresh };
  }
  var api = { Sim: Sim, shape: shape, random: random, quiet: quiet, mount: mount };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Cell = api;
})(typeof window !== "undefined" ? window : globalThis);
