/* The page's header: draws what sim.js (a web worker) simulates. It rests while it is off screen, in a hidden tab, or paused. */
(function () {
  "use strict";
  var $ = function (i) { return document.getElementById(i); }, hero = $("hero"), c = $("live"), g = c.getContext("2d"), phone = innerWidth < 700;
  var calm = matchMedia("(prefers-reduced-motion: reduce)").matches, paused = calm, seen = true, w, was = null, box = c.getBoundingClientRect();
  var cols = phone ? 112 : 200, rows = Math.min(256, Math.max(40, Math.round(cols * box.height / box.width))), S0 = Math.random() * 4294967296 >>> 0;
  c.width = cols; c.height = rows;
  function go() {
    var on = !paused && seen && !document.hidden; hero.classList.toggle("paused", paused); $("h-pause").textContent = paused ? "Play" : "Pause";
    if (w && on !== was) { was = on; w.postMessage({ going: on }); }
  }
  function seed() { S0 = (S0 + 2654435769) >>> 0; $("h-seed").textContent = "0x" + S0.toString(16).padStart(8, "0"); w.postMessage({ seed: S0 }); }
  fetch("live/pattern.bin").then(function (r) { if (!r.ok) throw r.status; return r.arrayBuffer(); }).then(function (P) {
    w = new Worker("live/sim.js");
    w.onmessage = function (e) {
      g.putImageData(new ImageData(new Uint8ClampedArray(e.data.px), cols, rows), 0, 0);
      $("h-ev").textContent = e.data.events.toLocaleString("en"); $("h-t").textContent = e.data.t.toFixed(1); hero.classList.add("on");
    };
    w.onerror = function () { hero.classList.remove("on"); $("h-bar").hidden = true; };
    w.postMessage({ pattern: P, side: 256, cols: cols, rows: rows }); seed(); go();
    $("h-new").onclick = seed; $("h-mix").onclick = function () { w.postMessage({ scramble: true }); };
    $("h-pause").onclick = function () { paused = !paused; go(); };
    document.addEventListener("visibilitychange", go);
    new IntersectionObserver(function (e) { seen = e[0].isIntersecting; go(); }).observe(c);
  }).catch(function () { $("h-bar").hidden = true; });                     /* the still picture stays */
})();
