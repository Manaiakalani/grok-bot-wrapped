/* PNG, GIF, and video export.
   App code attaches a renderer: fn(ctx, width, height, timeSeconds, slideIndex).
   timeSeconds of Infinity paints the settled frame used for PNG cards.
   GIF and video scrub that same renderer through the slide's enter timeline. */
(function () {
  "use strict";

  var attached = null;
  var busy = false;

  function pad(n) { return String(n).padStart(2, "0"); }

  function downloadUrl(url, filename) {
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function offer(blob, filename, kind) {
    var box = document.getElementById("offer");
    var img = document.getElementById("offer-img");
    var video = document.getElementById("offer-video");
    var link = document.getElementById("offer-dl");
    var title = document.getElementById("offer-title");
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
      video.hidden = true;
      video.removeAttribute("src");
      img.hidden = false;
      img.src = url;
    }
    box.hidden = false;
    link.focus();
  }

  function canvas(w, h) {
    var c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  function paint(ctx, w, h, time, index) {
    attached.render(ctx, w, h, time, index);
  }

  function savePng(index) {
    if (!attached) return;
    var c = canvas(1080, 1920);
    paint(c.getContext("2d"), 1080, 1920, Infinity, index);
    var name = attached.filename(index, "png");
    try {
      downloadUrl(c.toDataURL("image/png"), name);
      attached.toast("Saved a 1080×1920 PNG");
    } catch (err) {
      attached.toast("Could not save the PNG");
    }
  }

  function saveGif(index) {
    if (!attached || busy) return;
    if (!window.WrappedGif) {
      attached.toast("GIF export is unavailable");
      return;
    }
    busy = true;
    attached.busy(true);
    var w = 540;
    var h = 960;
    var frames = 24;
    var fps = 12;
    var dur = 2.2;
    var c = canvas(w, h);
    var ctx = c.getContext("2d", { willReadFrequently: true });
    var images = [];
    var i = 0;
    attached.toast("Rendering GIF…");
    function step() {
      paint(ctx, w, h, (i / (frames - 1)) * dur, index);
      images.push(new Uint8ClampedArray(ctx.getImageData(0, 0, w, h).data));
      i += 1;
      if (i < frames) {
        if (i % 4 === 0) attached.toast("Rendering GIF… " + i + "/" + frames);
        setTimeout(step, 0);
        return;
      }
      try {
        var bytes = window.WrappedGif.encodeGif(images, w, h, Math.round(100 / fps));
        var blob = new Blob([bytes], { type: "image/gif" });
        offer(blob, attached.filename(index, "gif"), "gif");
        attached.toast("GIF ready");
      } catch (err) {
        attached.toast("Could not build the GIF");
      }
      busy = false;
      attached.busy(false);
    }
    setTimeout(step, 30);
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
    if (!attached || busy) return;
    var type = mime();
    if (!type) {
      attached.toast("This browser cannot record video. Save a GIF instead.");
      return;
    }
    busy = true;
    attached.busy(true);
    var w = 720;
    var h = 1280;
    var fps = 30;
    var dur = 3;
    var total = fps * dur;
    var c = canvas(w, h);
    var ctx = c.getContext("2d");
    var stream = c.captureStream(0);
    var track = stream.getVideoTracks()[0];
    var rec;
    try {
      rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 5000000 });
    } catch (err) {
      busy = false;
      attached.busy(false);
      attached.toast("Could not start the recorder");
      return;
    }
    var chunks = [];
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = function () {
      var ext = type.indexOf("mp4") >= 0 ? "mp4" : "webm";
      var blob = new Blob(chunks, { type: type.split(";")[0] });
      offer(blob, attached.filename(index, ext), "video");
      attached.toast("Video ready");
      busy = false;
      attached.busy(false);
    };
    rec.onerror = function () {
      attached.toast("Video recording failed");
      busy = false;
      attached.busy(false);
    };
    paint(ctx, w, h, 0, index);
    if (track.requestFrame) track.requestFrame();
    rec.start();
    var frame = 1;
    function step() {
      paint(ctx, w, h, (frame / (total - 1)) * dur, index);
      if (track.requestFrame) track.requestFrame();
      frame += 1;
      if (frame < total) requestAnimationFrame(step);
      else setTimeout(function () { rec.stop(); }, 120);
    }
    requestAnimationFrame(step);
  }

  window.WrappedExport = {
    attach: function (api) { attached = api; },
    savePng: savePng,
    saveGif: saveGif,
    saveVideo: saveVideo,
    videoSupported: function () { return !!mime(); },
    closeOffer: function () {
      var box = document.getElementById("offer");
      var video = document.getElementById("offer-video");
      if (video) { video.pause(); }
      if (box) box.hidden = true;
    }
  };
})();
