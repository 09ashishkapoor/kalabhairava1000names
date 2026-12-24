/* ==========================================================================
   The Pothi - night-reading and text-size controls
   One file, loaded by every template. Markup in the running head:

   <button class="theme" type="button" data-theme-toggle aria-pressed="false"
           aria-label="Switch to night reading">
     <svg class="ico moon" ...></svg><svg class="ico sun" ...></svg>
     <span class="lbl">Night</span>
   </button>

   The icon shows the mode the button switches to: moon by day, sun by night.
   CSS picks it from data-theme, so it is right before this file loads.

   The pre-paint script that applies the stored choice lives inline in <head>
   (see the templates); this file only handles the interaction.
   ========================================================================== */
(function () {
  var root = document.documentElement;
  var KEY = 'pothi-theme';
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function isNight() {
    return root.getAttribute('data-theme') === 'night';
  }

  function label() {
    var night = isNight();
    document.querySelectorAll('[data-theme-toggle]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(night));
      b.setAttribute('aria-label', night ? 'Switch to day reading' : 'Switch to night reading');
      var l = b.querySelector('.lbl');
      if (l) l.textContent = night ? 'Day' : 'Night';
    });
  }

  function apply(night, persist) {
    if (night) root.setAttribute('data-theme', 'night');
    else root.removeAttribute('data-theme');
    if (persist) {
      try { localStorage.setItem(KEY, night ? 'night' : 'day'); } catch (e) {}
    }
    label();
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-theme-toggle]');
    if (!btn) return;
    apply(!isNight(), true);
  });

  // Follow the system while the reader has not made an explicit choice.
  if (mq && mq.addEventListener) {
    mq.addEventListener('change', function (ev) {
      var stored = null;
      try { stored = localStorage.getItem(KEY); } catch (e) {}
      if (!stored) apply(ev.matches, false);
    });
  }

  label();

  /* ---------- text size: standard, large, larger ---------- */
  var SIZE_KEY = 'pothi-text';
  var SIZES = ['standard', 'large', 'larger'];

  function size() {
    return Math.max(0, SIZES.indexOf(root.getAttribute('data-text')));
  }

  function labelSize() {
    var last = size() === SIZES.length - 1;
    document.querySelectorAll('[data-text-size]').forEach(function (b) {
      b.setAttribute('aria-label', 'Text size: ' + SIZES[size()] + '. ' + (last ? 'Return to standard' : 'Make larger'));
    });
  }

  document.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('[data-text-size]')) return;
    var next = SIZES[(size() + 1) % SIZES.length];
    if (next === 'standard') root.removeAttribute('data-text');
    else root.setAttribute('data-text', next);
    try { localStorage.setItem(SIZE_KEY, next); } catch (err) {}
    labelSize();
    document.dispatchEvent(new CustomEvent('pothi:text-size'));
  });

  labelSize();
})();
