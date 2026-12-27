/* Movement for the joining page. Everything works without this file: join.js owns the words and the form.
   html.mo switches on the "rise into place" styles, so nothing stays hidden if this script never runs. */
(function () {
  "use strict";
  if (!("IntersectionObserver" in window)) return;
  var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (id) { return document.getElementById(id); };
  var all = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var tt = $("tt"), ttIn = $("ttIn");

  // ---------- the round table: swipe it, or tap the home, the shop or the rider ----------
  var ROLES = ["customer", "shop", "rider"], x0 = null;
  function pick(role) {
    if (document.body.classList.contains("joined")) return;
    var i = document.querySelector('input[name="role"][value="' + role + '"]');
    if (i && !i.checked) i.click();
  }
  tt.addEventListener("dragstart", function (e) { e.preventDefault(); });  // a mouse drag turns the table, it does not pick up the picture
  tt.addEventListener("pointerdown", function (e) { x0 = e.clientX; });
  tt.addEventListener("pointerup", function (e) {
    if (x0 === null) return;
    var dx = e.clientX - x0, now = ROLES.indexOf(document.body.dataset.role); x0 = null;
    if (Math.abs(dx) > 34) { pick(ROLES[(now + (dx < 0 ? 1 : 2)) % 3]); return; }
    // tapped: the nearest standing figure to the finger
    var best = null, far = 1e9;
    all(".stand .fig .main").forEach(function (el) {
      var b = el.getBoundingClientRect(), d = Math.hypot(e.clientX - (b.left + b.width / 2), (e.clientY - (b.top + b.height / 2)) * .6);
      if (d < far && e.clientX > b.left - 12 && e.clientX < b.right + 12) { far = d; best = el.closest(".stand").dataset.for; }
    });
    if (best) pick(best);
  });
  tt.addEventListener("pointercancel", function () { x0 = null; });

  // ---------- the floating button on phones: whenever the boxes are off the screen ----------
  var stick = $("stick"), formSeen = true, lastSeen = false;
  function bar() { stick.classList.toggle("on", !formSeen && !lastSeen && window.scrollY > 160); }
  new IntersectionObserver(function (es) {
    formSeen = es[0].isIntersecting || $("form").hidden; bar();
  }, { rootMargin: "0px 0px -90px 0px" }).observe($("fields"));
  new IntersectionObserver(function (es) { lastSeen = es[0].isIntersecting; bar(); }, { threshold: .2 }).observe($("last"));
  window.addEventListener("scroll", bar, { passive: true });

  // ---------- little demos play while they are on the screen ----------
  var plays = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.classList.toggle("on", !still && e.isIntersecting); }); }, { threshold: .25 });
  all("[data-play]").forEach(function (el) { plays.observe(el); });
  if (still) return;

  // ---------- tiles rise into place ----------
  document.documentElement.classList.add("mo");
  var seen = new IntersectionObserver(function (es) {
    var n = 0;
    es.forEach(function (e) {
      if (!e.isIntersecting) return;
      var el = e.target; seen.unobserve(el);
      el.style.transitionDelay = (n++ * 80) + "ms"; el.classList.add("seen");
      setTimeout(function () { el.style.transitionDelay = ""; }, 1200);
      if (el.classList.contains("race")) setTimeout(function () { $("raceList").classList.add("go-on"); }, 250);
    });
  }, { threshold: .12, rootMargin: "0px 0px -6% 0px" });
  all(".rise, .b-how > .tile, .race").forEach(function (el) { seen.observe(el); });

  // ---------- scrolling turns the map, sends the rider home and tips the table ----------
  var map3 = $("map3"), last = $("last"), ride = $("lastRide"), raf = 0;
  function frame() {
    raf = 0;
    var H = window.innerHeight, y = window.scrollY, m = map3.getBoundingClientRect(), l = last.getBoundingClientRect();
    if (m.top < H && m.bottom > 0) map3.style.setProperty("--mz", (-12 + 28 * clamp((H - m.top) / (H + m.height), 0, 1)).toFixed(2) + "deg");
    if (l.top < H && l.bottom > 0) ride.style.transform = "translate3d(" + (-clamp((H - l.top) / (l.height * 1.1), 0, 1) * window.innerWidth * .62).toFixed(1) + "px,0,0)";
    if (window.innerWidth < 1000 && y < 700) ttIn.style.setProperty("--rx", (-clamp(y / 420, 0, 1) * 13).toFixed(2) + "deg");
  }
  // a mouse over the top leans the table a little
  if (window.matchMedia("(hover:hover)").matches) document.querySelector(".hero").addEventListener("pointermove", function (e) {
    var b = this.getBoundingClientRect(), mx = (e.clientX - b.left) / b.width * 2 - 1, my = (e.clientY - b.top) / b.height * 2 - 1;
    tt.style.perspectiveOrigin = (50 - mx * 16).toFixed(1) + "% 10%"; if (window.innerWidth >= 1000) ttIn.style.setProperty("--rx", (-my * 4).toFixed(2) + "deg");
  });
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }
  window.addEventListener("scroll", kick, { passive: true });
  window.addEventListener("resize", kick);
  frame();
})();
