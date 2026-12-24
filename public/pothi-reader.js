/* ==========================================================================
   The Pothi — reader behaviour
   The first set is in the HTML. This file only handles what happens after:
   set paging, the set index, the in-set search, and loading later sets from
   the existing runtime chunks. Devanagari and IAST come from the build-time
   index, because the runtime chunks are ASCII-only.
   ========================================================================== */
(function () {
  "use strict";

  var bootEl = document.getElementById("pothi-boot");
  var indexEl = document.getElementById("pothi-index");
  var tocEl = document.getElementById("toc");
  var mlistEl = document.getElementById("mlist");
  var pageEl = document.getElementById("page");
  if (!bootEl || !indexEl || !tocEl || !mlistEl || !pageEl) return;

  var boot;
  var index;
  try {
    boot = JSON.parse(bootEl.textContent);
    index = JSON.parse(indexEl.textContent);
  } catch (error) {
    return;
  }

  var TOTAL = Number(boot.total) || index.length;
  var TOTAL_SETS = Number(boot.totalSets) || Math.ceil(TOTAL / 11);
  var SET_SIZE = 11;
  var CHUNK_SIZE = Number(boot.chunkSize) || 200;
  var CHUNK_COUNT = Number(boot.chunkCount) || Math.ceil(TOTAL / CHUNK_SIZE);

  var qInput = document.getElementById("q");
  var mqInput = document.getElementById("mq");
  var findCount = document.getElementById("findCount");
  var listCount = document.getElementById("listCount");
  var mcount = document.getElementById("mcount");
  var footPage = document.getElementById("footPage");
  var headSet = document.getElementById("headSet");
  var headRange = document.getElementById("headRange");
  var setNo = document.getElementById("setNo");
  var statusEl = document.getElementById("readerStatus");
  var prevBtn = document.getElementById("prev");
  var nextBtn = document.getElementById("next");
  var prevNameBtn = document.getElementById("prevName");
  var nextNameBtn = document.getElementById("nextName");
  var resumeEl = document.getElementById("resume");
  var actionsEl = document.querySelector("[data-name-actions]");
  var PLACE_KEY = "pothi-place";
  var fore = document.getElementById("fore") || document.querySelector(".fore");

  var setCache = new Map();
  setCache.set(0, boot.entries);

  var setIndex = 0;
  var current = 0;
  var searchMode = false;
  var loading = false;
  var fullSearchRows = null;
  var fullSearchPromise = null;
  var fullSearchFailed = false;
  var reduceMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function $(id) {
    return document.getElementById(id);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function norm(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  var MAX_RESULTS = 100;
  var STOP_WORDS = {
    a: 1,
    an: 1,
    and: 1,
    are: 1,
    as: 1,
    at: 1,
    by: 1,
    for: 1,
    from: 1,
    his: 1,
    in: 1,
    is: 1,
    it: 1,
    of: 1,
    on: 1,
    one: 1,
    or: 1,
    that: 1,
    the: 1,
    this: 1,
    to: 1,
    who: 1,
    with: 1,
  };

  // Light suffix stripping so "destroyer", "destroys", "destroying" all match.
  function stemToken(token) {
    var t = token;
    for (var pass = 0; pass < 2; pass++) {
      var before = t;
      if (t.length > 5 && t.slice(-3) === "ies") {
        t = t.slice(0, -3) + "y";
      } else if (t.length > 5 && t.slice(-3) === "ing") {
        var ing = t.slice(0, -3);
        if (ing.length >= 4) t = ing;
      } else if (t.length > 4 && t.slice(-2) === "ed") {
        var ed = t.slice(0, -2);
        if (ed.length >= 4) t = ed;
      } else if (t.length > 3 && t.slice(-1) === "s" && !/(ss|us|is)$/.test(t)) {
        t = t.slice(0, -1);
      }
      if (t.length > 5 && t.slice(-4) === "ness") {
        var ness = t.slice(0, -4);
        if (ness.length >= 4) t = ness;
      } else if (t.length > 5 && t.slice(-4) === "ment") {
        var ment = t.slice(0, -4);
        if (ment.length >= 4) t = ment;
      } else if (t.length > 5 && t.slice(-3) === "ion") {
        var ion = t.slice(0, -3);
        if (ion.length >= 4) t = ion;
      } else if (t.length > 5 && t.slice(-2) === "er") {
        var er = t.slice(0, -2);
        if (er.length >= 4) t = er;
      } else if (t.length > 5 && t.slice(-2) === "or") {
        var or = t.slice(0, -2);
        if (or.length >= 4) t = or;
      } else if (t.length > 5 && t.slice(-2) === "ly") {
        var ly = t.slice(0, -2);
        if (ly.length >= 4) t = ly;
      }
      if (t === before) break;
    }
    return t;
  }

  function cleanLine(line) {
    return line.replace(/\r/g, "").replace(/^\s*>\s?/, "").trim();
  }

  function isHeading(line) {
    if (!line || line.length > 90) return false;
    if (/^[-–—•>#*]/.test(line)) return false;
    if (/[.!?;…]$/.test(line)) return false;
    if (/^[a-z]/.test(line)) return false;
    if (/^\d+[.)]\s/.test(line)) return false;
    if (line.endsWith(":")) return line.length <= 60;
    return line.split(/\s+/).length >= 2 || /[A-Za-zĀ-ž]{3,}/.test(line);
  }

  // Mirrors parseElaboration() in src/lib/pothi.js.
  function parseElaboration(value) {
    if (typeof value !== "string" || !value.trim()) return [];
    var blocks = value
      .replace(/\r\n/g, "\n")
      .split(/\n\s*\n+/)
      .map(function (block) {
        return block.trim();
      })
      .filter(Boolean);
    var out = [];
    for (var b = 0; b < blocks.length; b++) {
      var block = blocks[b];
      if (/^[-–—•]+$/.test(block)) continue;
      var lines = block
        .split("\n")
        .map(cleanLine)
        .filter(Boolean);
      if (!lines.length) continue;
      if (isHeading(lines[0])) {
        out.push({ type: "h3", text: lines[0] });
        if (lines.length > 1) {
          out.push({ type: "p", text: lines.slice(1).join(" ") });
        }
      } else {
        out.push({ type: "p", text: lines.join(" ") });
      }
    }
    return out;
  }

  function entrySearch(entry) {
    return norm(entry.d + " " + entry.i + " " + entry.c + " " + entry.src + " " + entry.m);
  }

  function chunkUrl(number) {
    return "/data_chunk_" + number + ".json";
  }

  function loadSet(target) {
    if (setCache.has(target)) return Promise.resolve(setCache.get(target));

    var start = target * SET_SIZE + 1;
    var end = Math.min(start + SET_SIZE - 1, TOTAL);
    var firstChunk = Math.ceil(start / CHUNK_SIZE);
    var lastChunk = Math.ceil(end / CHUNK_SIZE);
    var requests = [];

    for (var c = firstChunk; c <= lastChunk; c++) {
      if (c < 1 || c > CHUNK_COUNT) continue;
      requests.push(
        fetch(chunkUrl(c), { credentials: "same-origin" }).then(function (response) {
          if (!response.ok) throw new Error("HTTP " + response.status);
          return response.json();
        })
      );
    }

    return Promise.all(requests)
      .then(function (chunks) {
        var byNumber = new Map();
        chunks.forEach(function (list) {
          list.forEach(function (row) {
            byNumber.set(Number(row.index), row);
          });
        });

        var entries = [];
        for (var position = start; position <= end; position++) {
          var compact = index[position - 1];
          var row = byNumber.get(position);
          if (!compact || !row) throw new Error("Name " + position + " is missing");
          entries.push({
            n: position,
            d: compact[1],
            i: compact[2],
            c: compact[3],
            src: compact[4],
            m: row.english_one_line || compact[5],
            slug: compact[6],
            e: row.english_elaboration || "",
          });
        }

        setCache.set(target, entries);
        return entries;
      });
  }

  function buildFore() {
    if (!fore) return;
    var bars = fore.children;
    for (var i = 0; i < bars.length; i++) {
      bars[i].className = i === setIndex ? "now" : i < setIndex ? "done" : "";
    }
  }

  function updateAriaCurrent() {
    var buttons = document.querySelectorAll(
      "#toc button[data-i], #mlist button[data-i]"
    );
    for (var i = 0; i < buttons.length; i++) {
      if (Number(buttons[i].getAttribute("data-i")) === current) {
        buttons[i].setAttribute("aria-current", "true");
      } else {
        buttons[i].removeAttribute("aria-current");
      }
    }
    var resultButtons = document.querySelectorAll(
      "#toc button[data-pos], #mlist button[data-pos]"
    );
    var globalCurrent = setIndex * SET_SIZE + current;
    for (var j = 0; j < resultButtons.length; j++) {
      if (Number(resultButtons[j].getAttribute("data-pos")) === globalCurrent) {
        resultButtons[j].setAttribute("aria-current", "true");
      } else {
        resultButtons[j].removeAttribute("aria-current");
      }
    }
  }

  function updateTurn() {
    if (!prevBtn || !nextBtn) return;
    prevBtn.disabled = loading || setIndex <= 0;
    nextBtn.disabled = loading || setIndex >= TOTAL_SETS - 1;
    updateNameTurn();
  }

  function updateNameTurn() {
    if (!prevNameBtn || !nextNameBtn) return;
    var position = setIndex * SET_SIZE + current;
    // Not disabled while a set loads: that would drop keyboard focus.
    prevNameBtn.disabled = position <= 0;
    nextNameBtn.disabled = position >= TOTAL - 1;
  }

  // Save and share (pothi-actions.js) follow the open name.
  function updateActions(entry) {
    if (!actionsEl) return;
    actionsEl.dataset.number = String(entry.n);
    actionsEl.dataset.devanagari = entry.d;
    actionsEl.dataset.iast = entry.i;
    actionsEl.dataset.meaning = entry.m;
    actionsEl.dataset.slug = entry.slug;
    actionsEl.dispatchEvent(new CustomEvent("pothi:name"));
  }

  // The reader's place is a zero-based position, kept in this browser only.
  function savePlace() {
    try {
      localStorage.setItem(PLACE_KEY, String(setIndex * SET_SIZE + current));
    } catch (error) {}
  }

  function readPlace() {
    try {
      var place = parseInt(localStorage.getItem(PLACE_KEY), 10);
      return place > 0 && place < TOTAL ? place : 0;
    } catch (error) {
      return 0;
    }
  }

  function setStatus(message, onRetry) {
    if (!statusEl) return;
    statusEl.textContent = "";
    if (!message) return;
    statusEl.appendChild(document.createTextNode(message));
    if (onRetry) {
      var button = el("button", null, "Try again");
      button.type = "button";
      button.addEventListener("click", onRetry);
      statusEl.appendChild(button);
    }
  }

  function renderPage() {
    var entries = setCache.get(setIndex) || [];
    var entry = entries[current] || entries[0];
    if (!entry) return;

    pageEl.textContent = "";

    var eyebrow = el("div", "page-eyebrow");
    eyebrow.appendChild(el("span", null, "Name " + pad(entry.n) + " of " + TOTAL.toLocaleString("en-US")));
    eyebrow.appendChild(el("span", null, "अर्थ · meaning"));
    pageEl.appendChild(eyebrow);

    var heading = el("h2", "page-name", entry.d);
    heading.setAttribute("lang", "sa");
    pageEl.appendChild(heading);

    pageEl.appendChild(el("p", "page-iast", entry.i));
    pageEl.appendChild(el("p", "page-one", entry.m));
    pageEl.appendChild(el("div", "page-rule"));

    var elaboration = el("div", "page-elab");
    parseElaboration(entry.e).forEach(function (block) {
      elaboration.appendChild(el(block.type === "h3" ? "h3" : "p", null, block.text));
    });
    pageEl.appendChild(elaboration);

    var foot = el("div", "page-foot");
    var source = el("a", "u src", "Read the full note on the site");
    source.href = "/names/" + entry.slug + "/";
    foot.appendChild(source);
    foot.appendChild(el("span", "folio", pad(entry.n)));
    pageEl.appendChild(foot);

    if (footPage) footPage.textContent = String(current + 1);
    updateAriaCurrent();
    updateNameTurn();
    updateActions(entry);
    savePlace();
  }

  function renderLists(entries) {
    tocEl.textContent = "";
    mlistEl.textContent = "";

    var fragmentToc = document.createDocumentFragment();
    var fragmentMobile = document.createDocumentFragment();

    entries.forEach(function (entry, i) {
      var search = entrySearch(entry);

      var li = document.createElement("li");
      li.setAttribute("data-search", search);
      var button = document.createElement("button");
      button.type = "button";
      button.setAttribute("data-i", String(i));
      button.appendChild(el("span", "n", pad(entry.n)));
      var names = el("span");
      var word = el("span", "w", entry.d);
      word.setAttribute("lang", "sa");
      names.appendChild(word);
      names.appendChild(el("span", "i", entry.i));
      button.appendChild(names);
      li.appendChild(button);
      fragmentToc.appendChild(li);

      var mli = document.createElement("li");
      mli.setAttribute("data-search", search);
      var mbutton = document.createElement("button");
      mbutton.type = "button";
      mbutton.setAttribute("data-i", String(i));
      mbutton.setAttribute(
        "aria-label",
        "Name " + entry.n + ": " + entry.c
      );
      mbutton.appendChild(el("span", "n", pad(entry.n)));
      var mnames = el("span");
      var mword = el("span", "w", entry.d);
      mword.setAttribute("lang", "sa");
      mnames.appendChild(mword);
      mnames.appendChild(el("span", "i", entry.i));
      mbutton.appendChild(mnames);
      mli.appendChild(mbutton);
      fragmentMobile.appendChild(mli);
    });

    tocEl.appendChild(fragmentToc);
    mlistEl.appendChild(fragmentMobile);

    if (listCount) listCount.textContent = entries.length + " names";
    if (mcount) mcount.textContent = entries.length + " names";
    if (findCount) findCount.textContent = "";
    if (qInput) qInput.value = "";
    if (mqInput) mqInput.value = "";
    searchMode = false;

    updateAriaCurrent();
  }

  function renderChrome() {
    if (headSet) headSet.textContent = pad(setIndex + 1);
    if (setNo) setNo.textContent = pad(setIndex + 1);
    if (headRange) {
      var entries = setCache.get(setIndex) || [];
      if (entries.length) {
        headRange.textContent = entries[0].n + "–" + entries[entries.length - 1].n;
      }
    }
    if (footPage) footPage.textContent = String(current + 1);
    updateTurn();
    buildFore();
  }

  function selectName(target, scroll) {
    var entries = setCache.get(setIndex) || [];
    if (target < 0 || target >= entries.length) return;
    current = target;
    renderPage();
    if (scroll && window.matchMedia("(max-width:1080px)").matches) {
      pageEl.scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth",
        block: "start",
      });
    }
  }

  // The embedded index covers every name and its one-line meaning immediately;
  // the elaboration chunks are fetched lazily so search can span the full notes
  // without slowing the initial page load.
  function indexEntry(row) {
    return {
      n: Number(row[0]),
      d: row[1],
      i: row[2],
      c: row[3],
      src: row[4],
      m: row[5],
      slug: row[6],
      e: "",
    };
  }

  function buildSearchRow(row, elab, position) {
    return {
      position: position,
      row: row,
      nameText: norm(row[1] + " " + row[2] + " " + row[3] + " " + row[4]),
      lineText: norm(row[5]),
      elabText: norm(elab || ""),
      elabRaw: elab || "",
    };
  }

  var compactSearchRows = index.map(function (row, position) {
    return buildSearchRow(row, "", position);
  });

  function parseQuery(query) {
    var trimmed = String(query || "").trim();
    var numericMatch = /^#?(\d{1,4})$/.exec(trimmed);
    var normalized = norm(trimmed);
    var rawTokens = normalized
      .split(/[^a-z0-9\u0900-\u097f]+/)
      .filter(Boolean);
    var contentTokens = rawTokens.filter(function (token) {
      return !STOP_WORDS[token];
    });
    var sourceTokens = contentTokens.length ? contentTokens : rawTokens;
    var seen = {};
    var tokens = [];
    sourceTokens.forEach(function (token) {
      if (seen[token]) return;
      seen[token] = true;
      var stem = stemToken(token);
      tokens.push({
        raw: token,
        stem: stem.length >= 3 && stem !== token ? stem : null,
      });
    });
    return {
      normalized: normalized.replace(/\s+/g, " "),
      numeric: numericMatch ? Number(numericMatch[1]) : null,
      tokens: tokens,
    };
  }

  function boundaryMatches(text, token) {
    var start = 0;
    var len = token.length;
    while (true) {
      var idx = text.indexOf(token, start);
      if (idx === -1) return false;
      var before = idx === 0 ? "" : text.charAt(idx - 1);
      var after = idx + len >= text.length ? "" : text.charAt(idx + len);
      if (!/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after)) return true;
      start = idx + 1;
    }
  }

  function tokenMatches(text, token) {
    if (!text) return false;
    if (/^[a-z0-9]+$/.test(token.raw) && token.raw.length <= 3) {
      return boundaryMatches(text, token.raw);
    }
    if (text.indexOf(token.raw) !== -1) return true;
    return token.stem !== null && text.indexOf(token.stem) !== -1;
  }

  function countTokenMatches(text, parsed) {
    var count = 0;
    for (var i = 0; i < parsed.tokens.length; i++) {
      if (tokenMatches(text, parsed.tokens[i])) count++;
    }
    return count;
  }

  function findMatches(rows, parsed) {
    var matches = [];
    if (parsed.numeric !== null) {
      for (var n = 0; n < rows.length; n++) {
        if (Number(rows[n].row[0]) === parsed.numeric) {
          matches.push({ position: rows[n].position, score: 100, searchRow: rows[n] });
        }
      }
      return matches;
    }
    if (!parsed.tokens.length) return matches;

    for (var i = 0; i < rows.length; i++) {
      var item = rows[i];
      var score = 0;
      var all = true;
      for (var j = 0; j < parsed.tokens.length; j++) {
        var token = parsed.tokens[j];
        var inName = tokenMatches(item.nameText, token);
        var inLine = !inName && tokenMatches(item.lineText, token);
        var inElab = !inName && !inLine && tokenMatches(item.elabText, token);
        if (!inName && !inLine && !inElab) {
          all = false;
          break;
        }
        if (inName) score += 6;
        else if (inLine) score += 2;
        else score += 1;
      }
      if (!all) continue;
      if (
        parsed.normalized &&
        (norm(item.row[1]) === parsed.normalized ||
          norm(item.row[2]) === parsed.normalized ||
          norm(item.row[3]) === parsed.normalized ||
          norm(item.row[4]) === parsed.normalized)
      ) {
        score += 20;
      }
      matches.push({ position: item.position, score: score, searchRow: item });
    }

    matches.sort(function (a, b) {
      return b.score - a.score || a.position - b.position;
    });
    return matches;
  }

  function loadFullSearch() {
    if (fullSearchRows) return Promise.resolve(fullSearchRows);
    if (fullSearchFailed) return Promise.reject(new Error("Search unavailable"));
    if (fullSearchPromise) return fullSearchPromise;

    var requests = [];
    for (var c = 1; c <= CHUNK_COUNT; c++) {
      requests.push(
        fetch(chunkUrl(c), { credentials: "same-origin" }).then(function (response) {
          if (!response.ok) throw new Error("HTTP " + response.status);
          return response.json();
        }),
      );
    }

    fullSearchPromise = Promise.all(requests)
      .then(function (chunks) {
        var byIndex = new Map();
        chunks.forEach(function (list) {
          list.forEach(function (entry) {
            byIndex.set(Number(entry.index), entry);
          });
        });
        fullSearchRows = index.map(function (row, position) {
          var full = byIndex.get(Number(row[0]));
          var elab =
            full && typeof full.english_elaboration === "string"
              ? full.english_elaboration
              : "";
          return buildSearchRow(row, elab, position);
        });
        return fullSearchRows;
      })
      .catch(function (error) {
        fullSearchFailed = true;
        fullSearchPromise = null;
        throw error;
      });
    return fullSearchPromise;
  }

  function sentenceSnippet(sentence, parsed, maxLength) {
    var words = sentence.replace(/\s+/g, " ").trim().split(" ");
    if (!words.length) return "";
    var hit = -1;
    for (var i = 0; i < words.length && hit === -1; i++) {
      var word = norm(words[i]);
      for (var j = 0; j < parsed.tokens.length; j++) {
        if (tokenMatches(word, parsed.tokens[j])) {
          hit = i;
          break;
        }
      }
    }
    if (hit === -1) hit = 0;
    var start = Math.max(0, hit - 5);
    var end = Math.min(words.length, hit + 10);
    var text = words.slice(start, end).join(" ");
    while (text.length > maxLength && end - start > 1) {
      if (hit - start >= end - hit - 1) start += 1;
      else end -= 1;
      text = words.slice(start, end).join(" ");
    }
    if (text.length > maxLength) text = text.slice(0, maxLength - 1) + "…";
    if (start > 0) text = "…" + text;
    if (end < words.length) text = text + "…";
    return text;
  }

  function pickSnippet(match, parsed) {
    var row = match.searchRow.row;
    var line = row[5] || "";
    if (parsed.numeric !== null) return line;
    var lineScore = countTokenMatches(match.searchRow.lineText, parsed);
    if (lineScore === parsed.tokens.length) return line;
    var bestSnippet = "";
    var bestScore = lineScore;
    var elab = match.searchRow.elabRaw;
    if (elab) {
      var paragraphs = elab.split(/\n+/);
      for (var p = 0; p < paragraphs.length; p++) {
        var sentences = paragraphs[p].match(/[^.!?]+[.!?]?/g) || [paragraphs[p]];
        for (var s = 0; s < sentences.length; s++) {
          var sentence = sentences[s].trim();
          if (!sentence) continue;
          var score = countTokenMatches(norm(sentence), parsed);
          if (score > bestScore) {
            bestScore = score;
            bestSnippet = sentenceSnippet(sentence, parsed, 150);
            if (bestScore === parsed.tokens.length) return bestSnippet;
          }
        }
      }
    }
    return bestSnippet || line;
  }

  function resultItem(match, parsed, mobile) {
    var entry = indexEntry(match.searchRow.row);
    var li = document.createElement("li");
    var button = document.createElement("button");
    button.type = "button";
    button.setAttribute("data-pos", String(match.position));
    if (mobile) button.setAttribute("aria-label", "Name " + entry.n + ": " + entry.c);
    button.appendChild(el("span", "n", pad(entry.n)));
    var names = el("span");
    var word = el("span", "w", entry.d);
    word.setAttribute("lang", "sa");
    names.appendChild(word);
    names.appendChild(el("span", "i", entry.i));
    var snippet = pickSnippet(match, parsed);
    if (snippet) names.appendChild(el("span", "m", snippet));
    button.appendChild(names);
    li.appendChild(button);
    return li;
  }

  function renderResults(matches, query, parsed, pending) {
    searchMode = true;
    tocEl.textContent = "";
    mlistEl.textContent = "";

    var visible = matches.slice(0, MAX_RESULTS);
    var fragmentToc = document.createDocumentFragment();
    var fragmentMobile = document.createDocumentFragment();
    visible.forEach(function (match) {
      fragmentToc.appendChild(resultItem(match, parsed, false));
      fragmentMobile.appendChild(resultItem(match, parsed, true));
    });

    var message = "";
    if (pending && matches.length === 0) {
      message = "Searching all meanings…";
    } else if (matches.length === 0) {
      message = "No name in the book matches that search.";
    } else if (matches.length > MAX_RESULTS) {
      message =
        "Showing the first " +
        MAX_RESULTS +
        " of " +
        matches.length.toLocaleString("en-US") +
        " matches. Keep typing to narrow.";
    }
    if (message) {
      var tocNote = document.createElement("li");
      tocNote.className = "none on";
      tocNote.textContent = message;
      var mobileNote = document.createElement("li");
      mobileNote.className = "none on";
      mobileNote.id = "mNone";
      mobileNote.textContent = message;
      fragmentToc.appendChild(tocNote);
      fragmentMobile.appendChild(mobileNote);
    }

    tocEl.appendChild(fragmentToc);
    mlistEl.appendChild(fragmentMobile);

    var count = query ? matches.length + "/" + TOTAL : matches.length + " names";
    if (findCount) findCount.textContent = count;
    if (mcount) mcount.textContent = count;
    if (listCount) {
      listCount.textContent = query
        ? matches.length + " of " + TOTAL.toLocaleString("en-US") + " names"
        : matches.length + " names";
    }
    updateAriaCurrent();
  }

  function currentQueryValue() {
    if (qInput) return qInput.value;
    if (mqInput) return mqInput.value;
    return "";
  }

  function applySearch(source) {
    var input = source === "mobile" ? mqInput : qInput;
    var other = source === "mobile" ? qInput : mqInput;
    if (!input) return;
    var query = input.value;
    if (other) other.value = query;
    if (!norm(query.trim())) {
      if (searchMode) renderLists(setCache.get(setIndex) || []);
      return;
    }
    var parsed = parseQuery(query);
    var rows = fullSearchRows || compactSearchRows;
    var matches = findMatches(rows, parsed);
    var pending = parsed.numeric === null && !fullSearchRows && !fullSearchFailed;
    renderResults(matches, query, parsed, pending);
    if (!pending) return;
    loadFullSearch()
      .then(function () {
        if (norm(currentQueryValue().trim()) === norm(query.trim())) {
          applySearch(qInput ? "desktop" : "mobile");
        }
      })
      .catch(function () {
        if (norm(currentQueryValue().trim()) === norm(query.trim())) {
          applySearch(qInput ? "desktop" : "mobile");
        }
      });
  }

  function openPosition(position, scroll) {
    var targetSet = Math.floor(position / SET_SIZE);
    var local = position % SET_SIZE;
    if (qInput) qInput.value = "";
    if (mqInput) mqInput.value = "";
    var after =
      targetSet === setIndex
        ? Promise.resolve(renderLists(setCache.get(setIndex) || []))
        : goSet(targetSet);
    return after.then(function (moved) {
      // goSet resolves false when the set did not load; stay on the open name.
      if (moved === false) return false;
      selectName(local, scroll);
      return true;
    });
  }

  function writeUrl() {
    try {
      var url = new URL(window.location.href);
      if (setIndex === 0) url.searchParams.delete("set");
      else url.searchParams.set("set", String(setIndex + 1));
      url.searchParams.delete("q");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch (error) {}
  }

  function goSet(target, options) {
    options = options || {};
    if (loading || target < 0 || target >= TOTAL_SETS || target === setIndex) {
      return Promise.resolve(false);
    }

    if (setCache.has(target)) {
      setIndex = target;
      current = 0;
      renderLists(setCache.get(target));
      renderPage();
      renderChrome();
      setStatus("");
      if (options.updateUrl !== false) writeUrl();
      return Promise.resolve(true);
    }

    loading = true;
    updateTurn();
    pageEl.setAttribute("aria-busy", "true");
    setStatus("Loading set " + (target + 1) + "…");

    return loadSet(target)
      .then(function (entries) {
        setIndex = target;
        current = 0;
        renderLists(entries);
        renderPage();
        renderChrome();
        pageEl.setAttribute("aria-busy", "false");
        setStatus("");
        if (options.updateUrl !== false) writeUrl();
        return true;
      })
      .catch(function () {
        pageEl.setAttribute("aria-busy", "false");
        setStatus(
          "Could not load set " + (target + 1) + ". Check your connection and try again.",
          function () {
            goSet(target, options);
          }
        );
        return false;
      })
      .finally(function () {
        loading = false;
        updateTurn();
      });
  }

  if (prevBtn) {
    prevBtn.addEventListener("click", function () {
      goSet(setIndex - 1);
    });
  }
  if (nextBtn) {
    nextBtn.addEventListener("click", function () {
      goSet(setIndex + 1);
    });
  }

  // Name by name, across set boundaries, for reading or chanting in order.
  function turnName(step) {
    var target = setIndex * SET_SIZE + current + step;
    if (loading || target < 0 || target >= TOTAL) return;
    openPosition(target, false).then(function (moved) {
      if (!moved) return;
      if (pageEl.getBoundingClientRect().top < 0) {
        pageEl.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      }
    });
  }
  if (prevNameBtn) prevNameBtn.addEventListener("click", function () { turnName(-1); });
  if (nextNameBtn) nextNameBtn.addEventListener("click", function () { turnName(1); });

  // Read before anything below renders a page and overwrites it.
  var savedPlace = readPlace();
  if (resumeEl && savedPlace) {
    document.getElementById("resumeNo").textContent = pad(savedPlace + 1);
    document.getElementById("resumeName").textContent = index[savedPlace][2];
    resumeEl.hidden = false;
    resumeEl.addEventListener("click", function () {
      openPosition(savedPlace, false);
    });
  }

  tocEl.addEventListener("click", function (event) {
    var button =
      event.target.closest && event.target.closest("button[data-i], button[data-pos]");
    if (!button) return;
    var position = button.getAttribute("data-pos");
    if (position !== null) {
      openPosition(Number(position), false);
      return;
    }
    selectName(Number(button.getAttribute("data-i")), false);
  });

  mlistEl.addEventListener("click", function (event) {
    var button =
      event.target.closest && event.target.closest("button[data-i], button[data-pos]");
    if (!button) return;
    var position = button.getAttribute("data-pos");
    if (position !== null) {
      openPosition(Number(position), true);
      return;
    }
    selectName(Number(button.getAttribute("data-i")), true);
  });

  if (qInput) qInput.addEventListener("input", function () { applySearch("desktop"); });
  if (mqInput) mqInput.addEventListener("input", function () { applySearch("mobile"); });

  renderChrome();

  // ?set=N restores the set; ?q= comes from the site's SearchAction.
  var params = new URLSearchParams(window.location.search);
  var requestedSet = parseInt(params.get("set"), 10);
  var requestedQuery = params.get("q");

  if (requestedQuery) {
    var parsedRequested = parseQuery(requestedQuery);
    var openRequested = function () {
      var matches = findMatches(fullSearchRows || compactSearchRows, parsedRequested);
      if (!matches.length && !fullSearchRows && !fullSearchFailed) {
        loadFullSearch().then(openRequested).catch(openRequested);
        return;
      }
      if (!matches.length) {
        setStatus("No name in the book matches “" + requestedQuery.trim() + "”.");
        return;
      }
      var position = matches[0].position;
      var targetSet = Math.floor(position / SET_SIZE);
      var local = position % SET_SIZE;
      var after =
        targetSet === 0
          ? Promise.resolve(true)
          : goSet(targetSet, { updateUrl: false });
      after.then(function (moved) {
        if (moved === false) return;
        selectName(local, false);
        if (qInput) qInput.value = requestedQuery;
        if (mqInput) mqInput.value = requestedQuery;
        applySearch("desktop");
      });
    };
    openRequested();
  } else if (requestedSet >= 2 && requestedSet <= TOTAL_SETS) {
    goSet(requestedSet - 1, { updateUrl: false });
  }
})();
