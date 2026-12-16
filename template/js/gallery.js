/* Static gallery: every slide as a still card, no motion and no audio. */
(function () {
  "use strict";
  var gen = 0;

  function $(id) { return document.getElementById(id); }

  function hideStoryChrome() {
    ["gate", "ticker", "controls", "progress", "topbar"].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      if (id === "gate") el.classList.add("gone");
      else el.classList.add("is-dim");
    });
    document.documentElement.classList.add("is-static", "still", "rm");
    var slides = $("slides");
    if (slides) slides.setAttribute("hidden", "");
  }

  async function open() {
    const mine = ++gen;
    try { await openInner(mine); }
    catch (err) { window.__galleryError = String(err && err.stack || err); }
  }
  async function openInner(mine) {
    if (window.WrappedSettings) WrappedSettings.applyDom();
    hideStoryChrome();
    var gallery = $("gallery");
    var grid = $("gallery-grid");
    if (!gallery || !grid || !window.WrappedApp) return;
    gallery.hidden = false;
    grid.innerHTML = "<p class=\"gallery-wait\">Drawing cards…</p>";
    var count = WrappedApp.slideCount();
    var ids = WrappedApp.slideIds();
    var cards = [];
    grid.innerHTML = "";
    for (var i = 0; i < count; i++) {
      if (mine !== gen) return;
      var canvas = await WrappedApp.drawCard(i);
      var blob = await new Promise(function (resolve) { canvas.toBlob(resolve, "image/png"); });
      var url = URL.createObjectURL(blob);
      var bytes = new Uint8Array(await blob.arrayBuffer());
      var file = String(i + 1).padStart(2, "0") + "-" + ids[i] + ".png";
      cards.push({ id: ids[i], file: file, url: url, bytes: bytes, summary: ids[i] === "summary" });
      var fig = document.createElement("figure");
      fig.className = "gcard" + (ids[i] === "summary" ? " is-summary" : "");
      fig.innerHTML = "<img alt=\"" + ids[i] + " card\" src=\"" + url + "\"><figcaption><span>" + ids[i] + "</span><a class=\"btn\" download=\"" + file + "\" href=\"" + url + "\">Download PNG</a></figcaption>";
      grid.appendChild(fig);
    }
    window.__exportCards = cards.map(function (card) {
      return { id: card.id, file: card.file, summary: card.summary };
    });
    window.__exportBlobs = cards;
    window.__exportReady = true;
    var zipBtn = $("gallery-zip");
    if (zipBtn) {
      zipBtn.onclick = function () {
        var packed = WrappedZip.zipStore(cards.map(function (card) {
          return { name: card.file, data: card.bytes };
        }));
        var blob = new Blob([packed], { type: "application/zip" });
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "grok-bot-wrapped-cards.zip";
        document.body.appendChild(a);
        a.click();
        a.remove();
      };
    }
  }

  function bind() {
    var openBtn = $("gatestatic");
    if (openBtn) openBtn.addEventListener("click", function (e) { e.stopPropagation(); open(); });
    var top = $("staticbtn");
    if (top) top.addEventListener("click", function (e) { e.stopPropagation(); open(); });
    var back = $("gallery-back");
    if (back) back.addEventListener("click", function () { location.search = ""; location.reload(); });
  }

  window.WrappedGallery = { open: open };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})();
