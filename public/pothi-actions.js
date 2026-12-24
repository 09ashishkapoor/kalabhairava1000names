/* ==========================================================================
   The Pothi - save, share and the saved-names page
   Saved names are position numbers in localStorage, on this device only.
   The reader changes the open name by updating the data attributes on
   [data-name-actions] and dispatching "pothi:name" on it.
   ========================================================================== */
(function () {
  "use strict";

  var KEY = "pothi-saved";

  function readSaved() {
    try {
      var list = JSON.parse(localStorage.getItem(KEY));
      if (!Array.isArray(list)) return [];
      return list.filter(function (n, i) {
        return Number.isInteger(n) && n > 0 && list.indexOf(n) === i;
      });
    } catch (error) {
      return [];
    }
  }

  function writeSaved(list) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
      return true;
    } catch (error) {
      return false;
    }
  }

  function removeSaved(number) {
    return writeSaved(readSaved().filter(function (n) { return n !== number; }));
  }

  function setup(root) {
    var save = root.querySelector("[data-save]");
    var share = root.querySelector("[data-share]");
    var chant = root.querySelector("[data-chant]");
    var savedLink = root.querySelector("[data-saved-link]");
    var savedCount = root.querySelector("[data-saved-count]");
    var status = root.querySelector(".act-status");

    function number() {
      return Number(root.dataset.number);
    }

    function render() {
      var saved = readSaved();
      var isSaved = saved.indexOf(number()) !== -1;
      save.textContent = isSaved ? "Saved" : "Save";
      save.classList.toggle("on", isSaved);
      save.setAttribute(
        "aria-label",
        isSaved ? "Saved: remove " + root.dataset.iast : "Save " + root.dataset.iast
      );
      share.setAttribute("aria-label", "Share " + root.dataset.iast);
      chant.href = "/chant/?name=" + number();
      savedCount.textContent = String(saved.length);
      savedLink.hidden = saved.length === 0;
    }

    save.addEventListener("click", function () {
      var saved = readSaved();
      var ok =
        saved.indexOf(number()) === -1
          ? writeSaved(saved.concat(number()))
          : removeSaved(number());
      status.textContent = ok ? "" : "This browser is not allowing names to be saved.";
      render();
    });

    share.addEventListener("click", function () {
      var url = new URL("/names/" + root.dataset.slug + "/", window.location.origin).href;
      var text =
        root.dataset.devanagari + " · " + root.dataset.iast + "\n" + root.dataset.meaning;
      status.textContent = "";
      if (navigator.share) {
        navigator.share({ title: root.dataset.iast, text: text, url: url }).catch(function (error) {
          // Closing the share sheet is not a failure.
          if (error && error.name === "AbortError") return;
          copy(text + "\n" + url);
        });
        return;
      }
      copy(text + "\n" + url);
    });

    function copy(text) {
      var done = navigator.clipboard
        ? navigator.clipboard.writeText(text)
        : Promise.reject(new Error("No clipboard"));
      done.then(
        function () { status.textContent = "Copied, ready to paste."; },
        function () { status.textContent = "Could not copy. The link is in the address bar of the name's page."; }
      );
    }

    root.addEventListener("pothi:name", function () {
      status.textContent = "";
      render();
    });
    // Another tab, or the back button, may have changed the list.
    window.addEventListener("storage", render);
    window.addEventListener("pageshow", render);
    render();
  }

  document.querySelectorAll("[data-name-actions]").forEach(setup);

  /* ---------- /saved/ ---------- */
  var listEl = document.getElementById("savedList");
  if (!listEl) return;
  var emptyEl = document.getElementById("savedEmpty");
  var statusEl = document.getElementById("savedStatus");
  var names = null;

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function renderList() {
    var saved = readSaved().sort(function (a, b) { return a - b; });
    emptyEl.hidden = saved.length > 0;
    listEl.textContent = "";
    if (!names) return;
    saved.forEach(function (n) {
      var row = names[n - 1];
      if (!row) return;
      var li = el("li");
      var link = el("a", "nrow");
      link.href = "/names/" + row[4] + "/";
      link.appendChild(el("span", "no", String(n)));
      var body = el("span");
      var dev = el("span", "dev", row[1]);
      dev.lang = "sa";
      body.appendChild(dev);
      body.appendChild(el("span", "iast", row[2]));
      body.appendChild(el("span", "one", row[3]));
      link.appendChild(body);
      li.appendChild(link);
      var remove = el("button", null, "Remove");
      remove.type = "button";
      remove.setAttribute("aria-label", "Remove " + row[2]);
      remove.addEventListener("click", function () {
        var at = Array.prototype.indexOf.call(listEl.children, li);
        if (!removeSaved(n)) {
          statusEl.textContent = "This browser is not allowing changes to saved names.";
          return;
        }
        renderList();
        statusEl.textContent = row[2] + " removed.";
        // Keep keyboard focus near the row that went away.
        var next = listEl.children[Math.min(at, listEl.children.length - 1)];
        (next ? next.querySelector("button") : emptyEl.querySelector("a")).focus();
      });
      li.appendChild(remove);
      listEl.appendChild(li);
    });
  }

  function load() {
    statusEl.textContent = "";
    renderList();
    if (!readSaved().length) return;
    fetch(listEl.dataset.index)
      .then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      })
      .then(function (rows) {
        names = rows;
        renderList();
      })
      .catch(function () {
        statusEl.textContent = "Could not load the names. Check your connection and reload the page.";
      });
  }

  window.addEventListener("storage", function () {
    if (names) renderList();
    else load();
  });
  load();
})();
