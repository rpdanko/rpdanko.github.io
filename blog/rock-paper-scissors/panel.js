(function () {
  "use strict";
  var $ = function (i) { return document.getElementById(i); }, box = $("panel"); if (!box) return;
  var NAME = ["rock", "scissors", "paper"], COL = ["var(--rock)", "var(--scissors)", "var(--paper)"], CODE = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)"), D, pal, w, t = 0, timer = 0, seen = false, begun = false, visible = false;
  var live = box.querySelector(".live"), wait = document.createElement("img");
  wait.src = "panel.png"; wait.width = 1200; wait.height = 1210; wait.alt = box.getAttribute("data-alt"); box.insertBefore(wait, live);
  function list(a) { return a.length === 3 ? "all three" : a.map(function (i) { return NAME[i]; }).join(" and "); }
  function draw() {
    var g = $("pw").getContext("2d"), im = g.createImageData(32, 32), s = w.f, o = t * 1024, i, c;
    for (i = 0; i < 1024; i++) { c = pal[s.charCodeAt(o + i)]; im.data[4 * i] = c[0]; im.data[4 * i + 1] = c[1]; im.data[4 * i + 2] = c[2]; im.data[4 * i + 3] = 255; }
    g.putImageData(im, 0, 0);
    var gen = t * D.step, n = w.n[t], sum = n[0] + n[1] + n[2];
    $("pt").value = t; $("ptv").textContent = "generation " + gen.toLocaleString("en"); $("pt").setAttribute("aria-valuetext", "generation " + gen);
    for (i = 0; i < 3; i++) {
      var li = $("pb").children[i], p = 100 * n[i] / sum; li.querySelector("b").style.width = p + "%";
      li.querySelector("em").textContent = n[i] === 0 ? "gone" : p < 1 ? "under 1%" : Math.round(p) + "%";
    }
  }
  function tell() {
    var a = w.all3, end = w.left, mine = end.length === 3 ? a : 96 - a, i, h = "";
    $("psv").textContent = w.speed; $("ps").setAttribute("aria-valuetext", "speed " + w.speed + ", all three survived in " + a + " of 96 worlds");
    $("pm").textContent = a === 96 ? "All three survived in all 96 worlds." : a === 0 ? "All three survived in none of 96 worlds." : "All three survived in " + a + " of 96 worlds.";
    for (i = 0; i < 96; i++) h += '<i class="d ' + (i < a ? "k3" : i < 96 - w.one ? "k2" : "k1") + '"></i>';
    $("pd").innerHTML = h;
    var s = end.length === 3 ? "In the world shown, all three are still there at the end" : "In the world shown, " + list(end) + (end.length === 1 ? " is alone from about generation " + w.alone : " are left at the end");
    s += mine === 96 ? ", as in every world counted." : mine > 60 ? ", the common result at this speed." : mine >= 36 ? ". At this speed that happens about as often as not." : ". That is unusual at this speed.";
    if (end.length === 1) s += " Who wins is luck: across the 96 repeats at this speed, rock ended alone " + w.wins[0] + " times, scissors " + w.wins[1] + " and paper " + w.wins[2] + ".";
    $("pf").textContent = s;
    $("pw").setAttribute("aria-label", "Recorded world at speed " + w.speed + ". " + s);
  }
  function stop() { clearInterval(timer); timer = 0; $("pp").textContent = t >= D.F - 1 ? "Play again" : "Play"; }
  function play() { if (timer) return; if (t >= D.F - 1) t = 0; $("pp").textContent = "Pause"; draw(); timer = setInterval(function () { if (t >= D.F - 1) return stop(); t++; draw(); }, 80); }
  function pick(j) { w = D.worlds[j]; if (timer) stop(); t = calm.matches ? D.F - 1 : 0; tell(); draw(); if (!calm.matches && visible && begun) play(); else stop(); }
  function start() {
    D = window.RPS; if (!D) return;
    pal = {}; D.pal.forEach(function (h, i) { pal[CODE.charCodeAt(i)] = [1, 3, 5].map(function (k) { return parseInt(h.substr(k, 2), 16); }); });
    $("pb").innerHTML = NAME.map(function (n, i) { return '<li><span>' + n + '</span><span class="bar"><b style="background:' + COL[i] + '"></b></span><em></em></li>'; }).join("");
    wait.remove(); live.hidden = false; begun = true; pick(0);
    $("ps").addEventListener("input", function () { pick(+this.value); });
    $("pt").addEventListener("input", function () { t = +this.value; if (timer) stop(); draw(); stop(); });
    $("pp").addEventListener("click", function () { if (timer) stop(); else play(); });
  }
  function load() { if (seen) return; seen = true; var s = document.createElement("script"); s.src = "panel_data.js"; s.onload = start; document.body.appendChild(s); }
  var held = false;
  new IntersectionObserver(function (e) { if (e[0].isIntersecting) load(); }, { rootMargin: "1200px" }).observe(box);
  new IntersectionObserver(function (e) {
    visible = e[0].isIntersecting; if (!begun) return;
    if (!visible && timer) { held = true; stop(); } else if (visible && !timer && !calm.matches && (held || t === 0)) { held = false; play(); }
  }, { threshold: 0.35 }).observe(box);
}());
