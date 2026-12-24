/* ==========================================================================
   The Pothi - chanting view
   One name at a time through all 1,000. The place is kept apart from the
   reader's, so chanting and study do not disturb each other.
   ========================================================================== */
(function () {
  "use strict";

  var root = document.getElementById("chant");
  if (!root) return;

  var KEY = "pothi-chant";
  var TOTAL = Number(root.dataset.total);
  var stage = document.getElementById("stage");
  var dev = document.getElementById("chantDev");
  var iast = document.getElementById("chantIast");
  var bar = document.getElementById("chantBar");
  var input = document.getElementById("chantNo");
  var prev = document.getElementById("chantPrev");
  var next = document.getElementById("chantNext");
  var restart = document.getElementById("chantRestart");
  var statusEl = document.getElementById("chantStatus");
  var awake = document.getElementById("chantAwake");
  var names = null;
  var current = 1;

  function valid(value) {
    var n = Number(value);
    return Number.isInteger(n) && n >= 1 && n <= TOTAL ? n : 0;
  }

  // Shrink the name only as far as its longest word needs.
  function fit() {
    dev.style.fontSize = "";
    dev.style.width = "min-content";
    var needed = dev.scrollWidth;
    dev.style.width = "";
    var room = dev.parentElement.clientWidth;
    if (needed > room) {
      dev.style.fontSize = Math.floor((parseFloat(getComputedStyle(dev).fontSize) * room) / needed) + "px";
    }
  }

  function render() {
    var row = names[current - 1];
    dev.textContent = row[1];
    iast.textContent = row[2];
    input.value = String(current);
    bar.style.width = (current / TOTAL) * 100 + "%";
    prev.disabled = current === 1;
    next.disabled = current === TOTAL;
    restart.hidden = current === 1;
    statusEl.textContent = current === TOTAL ? "This is the last of the thousand names." : "";
    fit();
    try { localStorage.setItem(KEY, String(current)); } catch (error) {}
  }

  function go(target) {
    if (!names || !valid(target) || target === current) return;
    current = target;
    render();
  }

  prev.addEventListener("click", function () { go(current - 1); });
  next.addEventListener("click", function () { go(current + 1); });
  restart.addEventListener("click", function () {
    go(1);
    next.focus();
  });

  input.addEventListener("focus", function () { input.select(); });
  input.addEventListener("change", function () {
    if (valid(input.value)) go(Number(input.value));
    input.value = String(current);
  });

  // Tap for the next name; swipe either way.
  var startX = null;
  var startY = 0;
  var swiped = false;
  stage.addEventListener("touchstart", function (event) {
    swiped = false;
    startX = event.touches.length === 1 ? event.touches[0].clientX : null;
    startY = event.touches[0].clientY;
  }, { passive: true });
  stage.addEventListener("touchend", function (event) {
    if (startX === null) return;
    var dx = event.changedTouches[0].clientX - startX;
    var dy = event.changedTouches[0].clientY - startY;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    swiped = true;
    go(current + (dx < 0 ? 1 : -1));
  }, { passive: true });
  stage.addEventListener("click", function () {
    if (swiped) {
      swiped = false;
      return;
    }
    go(current + 1);
  });

  document.addEventListener("keydown", function (event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target === input) return;
    var onControl = event.target.closest && event.target.closest("a, button");
    if (event.key === "ArrowRight" || event.key === "PageDown") go(current + 1);
    else if (event.key === "ArrowLeft" || event.key === "PageUp") go(current - 1);
    else if (event.key === " " && !onControl) go(current + 1);
    else return;
    event.preventDefault();
  });

  /* Keep the screen on. The browser drops the lock whenever the page is hidden. */
  function stayAwake() {
    if (!navigator.wakeLock || document.visibilityState !== "visible") return;
    navigator.wakeLock.request("screen").then(
      function (lock) {
        awake.hidden = false;
        lock.addEventListener("release", function () { awake.hidden = true; });
      },
      function () { awake.hidden = true; }
    );
  }
  document.addEventListener("visibilitychange", stayAwake);
  stayAwake();

  window.addEventListener("resize", fit);
  document.addEventListener("pothi:text-size", fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  fit();

  function load() {
    statusEl.textContent = "";
    fetch(root.dataset.index)
      .then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      })
      .then(function (rows) {
        names = rows;
        var asked = valid(new URLSearchParams(window.location.search).get("name"));
        var saved = 0;
        try { saved = valid(localStorage.getItem(KEY)); } catch (error) {}
        current = asked || saved || 1;
        // A reload should return to the place reached, not to the name asked for.
        if (asked) window.history.replaceState(null, "", window.location.pathname);
        render();
      })
      .catch(function () {
        statusEl.textContent = "Could not load the names. ";
        var retry = document.createElement("button");
        retry.type = "button";
        retry.textContent = "Try again";
        retry.addEventListener("click", load);
        statusEl.appendChild(retry);
      });
  }
  load();
})();
