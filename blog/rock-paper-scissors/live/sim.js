/* Rock, paper, scissors on a grid, simulated exactly: Gillespie's algorithm in its rejection form (pick a site, keep it with probability
   rate / bound, advance the clock by an exponential step either way). Species 0 rock, 1 scissors, 2 paper, 3 an empty place. Rates per generation:
   each beats the next at its site, leaving an empty place (k per pair); each breeds into empty places (k per pair); everything hops to each of
   the four neighboring sites (D). Runs as a web worker, or in node for the tests. */
"use strict";
function Sim(cols, rows, X, k, D, seed) {
  var V = cols * rows, bound = 0, R = new Float64Array(V), s0 = 0x9e3779b9, s1 = 0x243f6a88, s2 = 0xb7e15162, s3 = seed | 0, me = this;
  me.X = X; me.t = 0; me.events = 0;
  function u32() { var r = (((s0 + s1) | 0) + s3) | 0; s3 = (s3 + 1) | 0; s0 = s1 ^ (s1 >>> 9); s1 = (s2 + (s2 << 3)) | 0; s2 = ((s2 << 21) | (s2 >>> 11)); s2 = (s2 + r) | 0; return r >>> 0; }  /* sfc32 */
  for (var i = 0; i < 20; i++) u32();
  function uni() { return (u32() * 1048576 + (u32() >>> 12) + 0.5) / 4503599627370496; }
  function rate(o) { var a = X[o], b = X[o + 1], c = X[o + 2], e = X[o + 3]; return k * (a * b + b * c + c * a + e * (a + b + c)) + 4 * D * (a + b + c + e); }
  function fit(o) { var r = rate(o); R[o >> 2] = r; if (r > bound) bound = r; }
  me.refit = function () { bound = 1e-9; for (var o = 0; o < 4 * V; o += 4) fit(o); bound *= 1.25; };
  me.refit();
  /* Run until time T, or until `trials` picks are used up. Returns true when T is reached. */
  me.run = function (T, trials) {
    var t = me.t;
    while (trials-- > 0) {
      t -= Math.log((u32() + 0.5) / 4294967296) / (V * bound);
      if (t > T) { me.t = T; return true; }                     /* the clock has no memory: the next call draws a fresh step */
      var site = Math.floor(u32() / 4294967296 * V), o = 4 * site, x = uni() * bound;
      if (x >= R[site]) continue;
      me.events++;
      var n = X[o] + X[o + 1] + X[o + 2] + X[o + 3], h = 4 * D * n, s, j, w;
      if (x < h) {                                              /* a hop: which species, then which way */
        w = x / (4 * D); s = 0; while (s < 3 && w >= X[o + s]) { w -= X[o + s]; s++; }
        var q = u32() >>> 30, cx = site % cols, cy = (site - cx) / cols;
        if (q === 0) cx = cx + 1 === cols ? 0 : cx + 1; else if (q === 1) cx = cx ? cx - 1 : cols - 1; else if (q === 2) cy = cy + 1 === rows ? 0 : cy + 1; else cy = cy ? cy - 1 : rows - 1;
        j = 4 * (cy * cols + cx); X[o + s]--; X[j + s]++; fit(j); fit(o);
      } else {
        x = (x - h) / k;
        for (s = 0; s < 3; s++) { j = (s + 1) % 3; w = X[o + s] * X[o + j]; if (x < w) { X[o + j]--; X[o + 3]++; break; } x -= w; w = X[o + s] * X[o + 3]; if (x < w) { X[o + 3]--; X[o + s]++; break; } x -= w; }
        fit(o);
      }
    }
    me.t = t; return false;
  };
  me.scramble = function () { for (var i = V - 1; i > 0; i--) { var j = Math.floor(uni() * (i + 1)); for (var s = 0; s < 4; s++) { var h = X[4 * i + s]; X[4 * i + s] = X[4 * j + s]; X[4 * j + s] = h; } } me.refit(); };
}
/* A saved pattern, one byte a site (commonest species * 16 + how many), cut to cols x rows and filled up to 8 places with empties. */
function start(P, side, cols, rows) {
  var X = new Uint16Array(4 * cols * rows);
  for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) { var p = P[(y % side) * side + x % side], o = 4 * (y * cols + x), n = p & 15; X[o + (p >> 4)] = n; X[o + 3] = Math.max(0, 8 - n); }
  return X;
}
var PAL = [[255, 107, 94], [45, 200, 178], [255, 200, 87]], BG = [11, 12, 14];
function paint(X, out) {
  for (var o = 0; o < X.length; o += 4) {
    var a = X[o], b = X[o + 1], c = X[o + 2], n = a + b + c, z = a * a + b * b + c * c || 1, g = Math.pow(Math.min(1, n / 6), 0.8);
    a = a * a / z; b = b * b / z; c = c * c / z;
    for (var i = 0; i < 3; i++) out[o + i] = BG[i] + (a * PAL[0][i] + b * PAL[1][i] + c * PAL[2][i] - BG[i]) * (n ? g : 0);
    out[o + 3] = 255;
  }
}
if (typeof module !== "undefined") module.exports = { Sim: Sim, start: start, paint: paint };
else if (typeof WorkerGlobalScope !== "undefined") {
  var sim, set, going = false, timer = 0, goal = 0, SPEED = 10, FRAME = 40;                  /* generations a second, at most; ms between pictures */
  var show = function () { var px = new Uint8ClampedArray(sim.X.length); paint(sim.X, px); postMessage({ px: px.buffer, t: sim.t, events: sim.events }, [px.buffer]); };
  var tick = function () {
    timer = 0; if (!going) return;
    var t0 = performance.now(); goal = sim.t + SPEED * FRAME / 1000;
    while (!sim.run(goal, 20000) && performance.now() - t0 < FRAME * 0.7);
    show(); timer = setTimeout(tick, Math.max(4, FRAME - (performance.now() - t0)));
  };
  onmessage = function (e) {
    var m = e.data;
    if (m.pattern) set = m;
    if (m.seed !== undefined) { sim = new Sim(set.cols, set.rows, start(new Uint8Array(set.pattern), set.side, set.cols, set.rows), 1 / 8, 0.5, m.seed); show(); }
    if (m.scramble) { sim.scramble(); show(); }
    if (m.going !== undefined) { going = m.going; if (going && !timer) tick(); }
  };
}
