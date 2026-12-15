/* GIF and video clips of the share card. The card painter is WrappedApp.drawCard.
   window.__cardTime lets successive frames drift the contour field. */
(function () {
  "use strict";
  var busy = false;

  function $(id) { return document.getElementById(id); }
  function toast(msg) {
    var t = $("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove("show"); }, 2400);
  }
  function nameFor(index, ext) {
    var app = window.WrappedApp;
    var id = app.slideIds()[index] || "slide";
    return "grok-bot-wrapped-" + String(index + 1).padStart(2, "0") + "-" + id + "." + ext;
  }
  function offer(blob, filename, kind) {
    var box = $("offer");
    var img = $("offer-img");
    var video = $("offer-video");
    var link = $("offer-dl");
    var title = $("offer-title");
    if (!box) return;
    if (box._url) URL.revokeObjectURL(box._url);
    var url = URL.createObjectURL(blob);
    box._url = url;
    title.textContent = kind === "video" ? "Your video is ready" : "Your GIF is ready";
    link.href = url;
    link.download = filename;
    if (kind === "video") {
      img.hidden = true;
      video.hidden = false;
      video.src = url;
      video.play().catch(function () {});
    } else {
      video.pause();
      video.hidden = true;
      img.hidden = false;
      img.src = url;
    }
    box.hidden = false;
    link.focus();
  }
  function closeOffer() {
    var box = $("offer");
    var video = $("offer-video");
    if (video) video.pause();
    if (box) box.hidden = true;
  }
  function scaleFrame(source, w, h) {
    var c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d").drawImage(source, 0, 0, w, h);
    return c.getContext("2d").getImageData(0, 0, w, h).data;
  }
  function paintAt(index, time) {
    window.__cardTime = time;
    return window.WrappedApp.drawCard(index).then(function (canvas) {
      window.__cardTime = undefined;
      return canvas;
    });
  }
  function saveGif(index) {
    if (busy || !window.WrappedGif || !window.WrappedApp) return;
    busy = true;
    var frames = 16;
    var dur = 2;
    var w = 540;
    var h = 960;
    var images = [];
    var i = 0;
    toast("Rendering GIF…");
    function step() {
      paintAt(index, (i / (frames - 1)) * dur * 1.4).then(function (canvas) {
        images.push(new Uint8ClampedArray(scaleFrame(canvas, w, h)));
        i += 1;
        if (i < frames) {
          if (i % 4 === 0) toast("Rendering GIF… " + i + "/" + frames);
          setTimeout(step, 0);
          return;
        }
        try {
          var bytes = window.WrappedGif.encodeGif(images, w, h, 8);
          offer(new Blob([bytes], { type: "image/gif" }), nameFor(index, "gif"), "gif");
          toast("GIF ready");
        } catch (err) {
          toast("Could not build the GIF");
        }
        busy = false;
      }).catch(function () { busy = false; toast("Could not draw the card"); });
    }
    step();
  }
  function mime() {
    if (typeof MediaRecorder === "undefined") return "";
    var types = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];
    for (var i = 0; i < types.length; i++) {
      if (MediaRecorder.isTypeSupported(types[i])) return types[i];
    }
    return "";
  }
  function saveVideo(index) {
    if (busy || !window.WrappedApp) return;
    var type = mime();
    if (!type) { toast("This browser cannot record video. Save a GIF instead."); return; }
    busy = true;
    var w = 720;
    var h = 1280;
    var fps = 30;
    var total = fps * 3;
    var c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    var ctx = c.getContext("2d");
    var stream = c.captureStream(0);
    var track = stream.getVideoTracks()[0];
    var audio = window.WrappedAudio;
    if (audio && audio.recDest && audio.ready && !audio.muted) {
      try {
        audio.recDest.stream.getAudioTracks().forEach(function (t) { stream.addTrack(t); });
      } catch (e) {}
    }
    var rec;
    try { rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 5000000 }); }
    catch (err) { busy = false; toast("Could not start the recorder"); return; }
    var chunks = [];
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = function () {
      var ext = type.indexOf("mp4") >= 0 ? "mp4" : "webm";
      offer(new Blob(chunks, { type: type.split(";")[0] }), nameFor(index, ext), "video");
      toast("Video ready");
      busy = false;
    };
    rec.onerror = function () { busy = false; toast("Video recording failed"); };
    var frame = 0;
    function step() {
      paintAt(index, (frame / (total - 1)) * 3).then(function (canvas) {
        ctx.drawImage(canvas, 0, 0, w, h);
        if (track.requestFrame) track.requestFrame();
        frame += 1;
        if (frame === 1) rec.start();
        if (frame < total) requestAnimationFrame(step);
        else setTimeout(function () { rec.stop(); }, 160);
      });
    }
    toast("Recording video…");
    step();
  }

  var menu = $("clipmenu");
  var clipbtn = $("clipbtn");
  if (clipbtn && menu) {
    clipbtn.addEventListener("click", function (e) {
      e.stopPropagation();
      var open = menu.hidden;
      menu.hidden = !open;
      clipbtn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }
  function current() {
    return window.WrappedApp && typeof window.WrappedApp.current === "function" ? window.WrappedApp.current() : 0;
  }
  var gif = $("savegif");
  var video = $("savevideo");
  if (gif) gif.addEventListener("click", function (e) { e.stopPropagation(); if (menu) menu.hidden = true; saveGif(current()); });
  if (video) {
    if (!mime()) { video.disabled = true; video.title = "This browser can save a GIF instead"; }
    video.addEventListener("click", function (e) { e.stopPropagation(); if (menu) menu.hidden = true; saveVideo(current()); });
  }
  var close = $("offer-close");
  if (close) close.addEventListener("click", closeOffer);
  window.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && menu && !menu.hidden) {
      menu.hidden = true;
      if (clipbtn) clipbtn.setAttribute("aria-expanded", "false");
    }
    if (e.key === "g" || e.key === "G") { if (!$("gate") || $("gate").classList.contains("gone")) saveGif(current()); }
    if (e.key === "v" || e.key === "V") { if (!$("gate") || $("gate").classList.contains("gone")) saveVideo(current()); }
  });
})();
