/* Customize sheet. Apply writes localStorage and rebuilds the story. */
(function () {
  "use strict";
  function $(id) { return document.getElementById(id); }
  function form() { return $("customize"); }

  function fill() {
    var s = WrappedSettings.get();
    $("set-preset").value = s.preset;
    $("set-mode").value = s.mode;
    $("set-accent").value = s.accent || "#ffd23f";
    $("set-font").value = s.font;
    $("set-name").value = s.displayName;
    $("set-title").value = s.title;
    $("set-persona").value = s.personality;
    $("set-aspect").value = s.aspect;
    $("set-sound").checked = s.sound;
    $("set-tempo").value = String(s.tempo);
    $("set-style").value = s.style;
    $("set-reduced").checked = s.reduced;
    $("set-view").value = s.view;
    document.querySelectorAll("[data-slide]").forEach(function (box) {
      box.checked = s.slides.indexOf(box.dataset.slide) >= 0;
    });
    document.querySelectorAll("[data-stat]").forEach(function (box) {
      box.checked = s.summaryStats.indexOf(box.dataset.stat) >= 0;
    });
    var money = $("set-money");
    if (money) money.checked = s.showSavingsMoney !== false;
    var minutes = $("set-minutes");
    var savingsBox = $("set-savings");
    if (minutes && savingsBox) {
      minutes.innerHTML = "";
      var rows = ((((window.__wrappedData || {}).savings || {}).time || {}).breakdown) || [];
      savingsBox.hidden = !rows.length;
      rows.forEach(function (row) {
        if (!row || !row.label) return;
        var label = document.createElement("label");
        label.textContent = row.label + " (minutes each)";
        var input = document.createElement("input");
        input.type = "number";
        input.min = "1";
        input.max = "1440";
        input.step = "1";
        input.dataset.minutes = row.label;
        input.value = s.savingsMinutes && s.savingsMinutes[row.label] != null ? s.savingsMinutes[row.label] : row.minutesEach;
        label.appendChild(input);
        minutes.appendChild(label);
      });
    }
  }

  function read() {
    var slides = [];
    document.querySelectorAll("[data-slide]").forEach(function (box) {
      if (box.checked) slides.push(box.dataset.slide);
    });
    var summaryStats = [];
    document.querySelectorAll("[data-stat]").forEach(function (box) {
      if (box.checked) summaryStats.push(box.dataset.stat);
    });
    return {
      preset: $("set-preset").value,
      mode: $("set-mode").value,
      accent: $("set-accent").value,
      font: $("set-font").value,
      displayName: $("set-name").value,
      title: $("set-title").value,
      personality: $("set-persona").value,
      slides: slides,
      summaryStats: summaryStats,
      aspect: $("set-aspect").value,
      sound: $("set-sound").checked,
      tempo: Number($("set-tempo").value),
      style: $("set-style").value,
      reduced: $("set-reduced").checked,
      view: $("set-view").value,
      showSavingsMoney: $("set-money") ? $("set-money").checked : true,
      savingsMinutes: (function () {
        var out = {};
        var rows = ((((window.__wrappedData || {}).savings || {}).time || {}).breakdown) || [];
        document.querySelectorAll("[data-minutes]").forEach(function (input) {
          var original = rows.filter(function (row) { return row && row.label === input.dataset.minutes; })[0];
          var value = Number(input.value);
          if (!original || Number(original.minutesEach) !== value) out[input.dataset.minutes] = value;
        });
        return out;
      })()
    };
  }

  function apply() {
    var next = WrappedSettings.save(read());
    WrappedSettings.applyDom(next);
    form().hidden = true;
    if (next.view === "static" && window.WrappedGallery) {
      if (window.WrappedApp && window.__wrappedData) WrappedApp.load(window.__wrappedData);
      return;
    }
    if (window.WrappedApp && window.__wrappedData) WrappedApp.load(window.__wrappedData);
  }

  function bind() {
    var sheet = form();
    if (!sheet) return;
    var slidesBox = $("set-slides");
    WrappedSettings.SLIDES.forEach(function (id) {
      var label = document.createElement("label");
      label.innerHTML = "<input type=\"checkbox\" data-slide=\"" + id + "\"> " + id;
      slidesBox.appendChild(label);
    });
    var statsBox = $("set-stats");
    [["bots", "Bots"], ["messages", "Messages"], ["you", "From you"], ["streak", "Streak"], ["hours", "Hours saved"], ["words", "Words"], ["days", "Active days"], ["prs", "Pull requests"], ["updates", "Dependency updates"]].forEach(function (pair) {
      var label = document.createElement("label");
      label.innerHTML = "<input type=\"checkbox\" data-stat=\"" + pair[0] + "\"> " + pair[1];
      statsBox.appendChild(label);
    });
    $("tunebtn").addEventListener("click", function (e) {
      e.stopPropagation();
      fill();
      sheet.hidden = false;
    });
    $("set-close").addEventListener("click", function () { sheet.hidden = true; });
    $("set-apply").addEventListener("click", apply);
    $("set-reset").addEventListener("click", function () {
      WrappedSettings.reset();
      fill();
      apply();
    });
    $("set-export").addEventListener("click", function () { WrappedSettings.downloadConfig(); });
    $("set-import").addEventListener("change", function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      file.text().then(function (text) {
        WrappedSettings.importObject(JSON.parse(text));
        fill();
        apply();
      }).catch(function () { alert("That file is not a theme.json"); });
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})();
