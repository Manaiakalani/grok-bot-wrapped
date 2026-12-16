/* Saved look and playback. Merges defaults, data.theme, an optional
   <link rel="wrapped-theme">, then localStorage.
   Query flags (?static=1, ?motion=reduce, ?as=, ?aspect=) apply for this visit only. */
(function () {
  "use strict";
  var KEY = "gbw-settings-v1";
  var SLIDES = ["intro", "crew", "topbots", "messages", "streak", "projects", "wins", "github", "rhythm", "busiest", "clock", "phrases", "moments", "persona", "summary"];
  var STATS = ["bots", "messages", "you", "streak", "words", "days", "prs", "updates"];
  var fileTheme = {};

  function defaults() {
    return {
      preset: "night",
      mode: "dark",
      accent: "",
      font: "unbounded",
      displayName: "",
      title: "",
      personality: "",
      slides: SLIDES.slice(),
      summaryStats: ["bots", "messages", "you", "streak", "prs", "updates"],
      aspect: "9:16",
      sound: true,
      tempo: 120,
      style: "full",
      reduced: false,
      view: "story"
    };
  }

  function readStore() {
    try {
      var raw = localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function dataTheme() {
    var data = window.__wrappedData;
    return (data && data.theme && typeof data.theme === "object") ? data.theme : {};
  }

  function clampTempo(n) {
    n = Number(n);
    if (!isFinite(n)) return 120;
    return Math.max(70, Math.min(160, Math.round(n)));
  }

  function normalize(partial) {
    var base = defaults();
    var src = partial || {};
    var out = Object.assign({}, base);
    if (["night", "tide", "ember", "dawn", "paper"].indexOf(src.preset) >= 0) out.preset = src.preset;
    if (src.mode === "light" || src.mode === "dark") out.mode = src.mode;
    if (out.preset === "paper" && src.mode !== "dark") out.mode = "light";
    if (typeof src.accent === "string" && /^#[0-9a-fA-F]{6}$/.test(src.accent)) out.accent = src.accent;
    if (["unbounded", "archivo", "albert"].indexOf(src.font) >= 0) out.font = src.font;
    ["displayName", "title", "personality"].forEach(function (key) {
      if (typeof src[key] === "string") out[key] = src[key].slice(0, 80);
    });
    if (Array.isArray(src.slides)) {
      var seen = {};
      out.slides = src.slides.filter(function (id) {
        if (SLIDES.indexOf(id) < 0 || seen[id]) return false;
        seen[id] = true;
        return true;
      });
      if (!out.slides.length) out.slides = ["intro", "summary"];
    }
    if (Array.isArray(src.summaryStats)) {
      out.summaryStats = src.summaryStats.filter(function (id) { return STATS.indexOf(id) >= 0; });
      if (!out.summaryStats.length) out.summaryStats = ["bots", "messages"];
    }
    if (["9:16", "1:1", "16:9"].indexOf(src.aspect) >= 0) out.aspect = src.aspect;
    if (typeof src.sound === "boolean") out.sound = src.sound;
    if (src.tempo != null) out.tempo = clampTempo(src.tempo);
    if (["full", "soft", "minimal"].indexOf(src.style) >= 0) out.style = src.style;
    if (typeof src.reduced === "boolean") out.reduced = src.reduced;
    if (src.view === "static" || src.view === "story") out.view = src.view;
    return out;
  }

  function merged() {
    return normalize(Object.assign({}, dataTheme(), fileTheme, readStore()));
  }

  function withQuery(settings) {
    var q = new URLSearchParams(location.search);
    var out = Object.assign({}, settings);
    if (q.has("static")) out.view = "static";
    if (q.get("motion") === "reduce") out.reduced = true;
    if (q.get("as")) out.displayName = q.get("as").slice(0, 80);
    if (["9:16", "1:1", "16:9"].indexOf(q.get("aspect")) >= 0) out.aspect = q.get("aspect");
    if (q.get("font") && ["unbounded", "archivo", "albert"].indexOf(q.get("font")) >= 0) out.font = q.get("font");
    return out;
  }

  function get() { return withQuery(merged()); }

  function save(partial) {
    var next = normalize(Object.assign({}, merged(), partial || {}));
    localStorage.setItem(KEY, JSON.stringify(next));
    return get();
  }

  function reset() {
    localStorage.removeItem(KEY);
    return get();
  }

  function applyDom(settings) {
    var s = settings || get();
    document.documentElement.dataset.font = s.font;
    document.documentElement.dataset.mode = s.mode;
    document.documentElement.classList.toggle("is-light", s.mode === "light");
    document.documentElement.classList.toggle("rm", !!s.reduced);
    if (s.accent) document.documentElement.style.setProperty("--accent", s.accent);
    else document.documentElement.style.removeProperty("--accent");
    if (window.WrappedRuntime) {
      WrappedRuntime.setTempo(s.tempo);
      WrappedRuntime.setReduced(s.reduced);
    }
  }

  function displayName(data) {
    var custom = get().displayName.trim();
    if (custom) return custom;
    return (data && data.owner && data.owner.name) || "You";
  }

  function productTitle() {
    var title = get().title.trim();
    return title || "Grok Bot Wrapped";
  }

  function orderSlides(list) {
    var wanted = get().slides;
    var byId = {};
    list.forEach(function (slide) { byId[slide.id] = slide; });
    var ordered = [];
    wanted.forEach(function (id) { if (byId[id]) ordered.push(byId[id]); });
    list.forEach(function (slide) {
      if (wanted.indexOf(slide.id) < 0 && ordered.indexOf(slide) < 0 && slide.summary) ordered.push(slide);
    });
    return ordered.length ? ordered : list;
  }

  function summaryPairs(data, fmt) {
    var t = data.totals || {};
    var g = data.github || {};
    var catalog = {
      bots: [fmt(t.botsOnBox), "bots on the team"],
      messages: [fmt(t.messages), "messages exchanged"],
      you: [fmt(t.userMessages), "messages from you"],
      streak: [fmt(t.longestStreakDays) + " days", "longest streak"],
      words: [fmt(t.userWords), "words typed"],
      days: [fmt(t.activeDays), "active days"],
      prs: g.authoredMerged ? [fmt(g.authoredMerged), "PRs merged on GitHub"] : null,
      updates: g.dependabotMergedInOwnedRepos ? [fmt(g.dependabotMergedInOwnedRepos), "Dependabot updates merged"] : null
    };
    var pairs = [];
    get().summaryStats.forEach(function (key) {
      if (key === "prs" && !catalog.prs) key = "words";
      if (key === "updates" && !catalog.updates) key = "days";
      if (catalog[key]) pairs.push(catalog[key]);
    });
    return pairs.slice(0, 6);
  }

  function aspectSize() {
    var aspect = get().aspect;
    if (aspect === "1:1") return { w: 1080, h: 1080, label: "1:1" };
    if (aspect === "16:9") return { w: 1920, h: 1080, label: "16:9" };
    return { w: 1080, h: 1920, label: "9:16" };
  }

  function downloadConfig() {
    var blob = new Blob([JSON.stringify(merged(), null, 2) + "\n"], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "theme.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  var ready = (async function () {
    var link = document.querySelector('link[rel="wrapped-theme"]');
    if (!link || !link.href) return;
    try {
      var res = await fetch(link.href, { cache: "no-store" });
      if (res.ok) {
        var json = await res.json();
        if (json && typeof json === "object") fileTheme = json;
      }
    } catch (e) {}
  })();

  window.WrappedSettings = {
    SLIDES: SLIDES,
    STATS: STATS,
    ready: ready,
    defaults: defaults,
    get: get,
    save: save,
    reset: reset,
    applyDom: applyDom,
    displayName: displayName,
    productTitle: productTitle,
    orderSlides: orderSlides,
    summaryPairs: summaryPairs,
    aspectSize: aspectSize,
    tempo: function () { return get().tempo; },
    style: function () { return get().style; },
    downloadConfig: downloadConfig,
    importObject: function (obj) { return save(obj); }
  };
})();
