/* Story shell: navigation, soundtrack hookup, data loading, and export wiring. */
(function () {
  "use strict";

  var early = new URLSearchParams(location.search);
  if (early.has("still") || early.has("card")) document.body.classList.add("still");

  var stage = document.getElementById("stage");
  var slidesEl = document.getElementById("slides");
  var progress = document.getElementById("progress");
  var statusEl = document.getElementById("status");
  var loader = document.getElementById("loader");
  var toastEl = document.getElementById("toast");
  var bg = document.getElementById("bg");
  var fx = document.getElementById("fx");
  var fxc = fx.getContext("2d");
  var field = window.WrappedMotion.mountField(document.getElementById("field"));

  var D = null;
  var slides = [];
  var idx = 0;
  var playing = true;
  var elapsed = 0;
  var lastTick = performance.now();
  var parts = [];
  var toastTimer = 0;
  var pointer = null;
  var holdTimer = 0;
  var held = false;
  var wasPlaying = true;
  var reduce = window.WrappedMotion.reduced;

  if (reduce) document.body.classList.add("reduce");
  if (reduce) playing = false;

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 2400);
  }

  function fmt(n) { return window.WrappedCards.fmt(n); }

  function setPalette(i) {
    var p = window.WrappedCards.palettes[i % window.WrappedCards.palettes.length];
    var blobs = window.WrappedCards.blobs[i % window.WrappedCards.blobs.length];
    bg.style.background = "radial-gradient(120% 80% at 18% 0%, " + p[1] + " 0%, " + p[0] + " 52%, #07061a 100%)";
    field.setColors(blobs);
  }

  function updatePlay() {
    var btn = document.getElementById("playpause");
    btn.setAttribute("aria-pressed", playing ? "true" : "false");
    btn.setAttribute("aria-label", playing ? "Pause autoplay" : "Play autoplay");
    btn.classList.toggle("is-paused", !playing);
  }

  function announce() {
    var slide = slides[idx];
    var el = slidesEl.querySelector(".slide.active");
    if (!slide || !el) return;
    var heading = el.querySelector("h1, h2, .hero");
    var kicker = el.querySelector(".kicker");
    var hero = el.querySelector("[data-count]");
    var bits = ["Slide " + (idx + 1) + " of " + slides.length + "."];
    if (kicker) bits.push(kicker.textContent);
    if (hero) bits.push(fmt(hero.dataset.count));
    if (heading && heading !== hero) bits.push(heading.textContent);
    statusEl.textContent = bits.join(" ");
    progress.setAttribute("aria-valuemax", String(slides.length));
    progress.setAttribute("aria-valuenow", String(idx + 1));
    progress.setAttribute("aria-valuetext", "Slide " + (idx + 1) + " of " + slides.length);
  }

  function runCounts(root, slide) {
    var tl = window.WrappedMotion.resolve(slide.id);
    var cue = (tl.cues || []).filter(function (c) { return c.target === "hero"; })[0] || { at: 80, dur: 900 };
    root.querySelectorAll("[data-count]").forEach(function (el) {
      var target = Number(el.dataset.count);
      el.style.setProperty("--len", String(fmt(target).length));
      if (reduce || document.body.classList.contains("still")) {
        el.textContent = fmt(target);
        return;
      }
      var start = performance.now() + (cue.at || 0);
      var dur = cue.dur || 900;
      el.textContent = "0";
      function step(now) {
        if (!el.isConnected) return;
        var p = (now - start) / dur;
        if (p < 0) { requestAnimationFrame(step); return; }
        var e = 1 - Math.pow(1 - Math.min(1, p), 3);
        el.textContent = fmt(Math.round(target * e));
        if (p < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
  }

  function drawClock(canvas, hours, peak) {
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var W = canvas.width;
    var cx = W / 2;
    var cy = W / 2;
    var max = 1;
    hours.forEach(function (h) { if (h.userMessages > max) max = h.userMessages; });
    var t0 = performance.now();
    var still = reduce || document.body.classList.contains("still");
    function frame(now) {
      var p = still ? 1 : Math.min(1, (now - t0) / 1100);
      var e = 1 - Math.pow(1 - p, 3);
      ctx.clearRect(0, 0, W, W);
      ctx.strokeStyle = "rgba(255,255,255,.2)";
      ctx.lineWidth = 2;
      [0.42, 0.96].forEach(function (r) {
        ctx.beginPath();
        ctx.arc(cx, cy, r * W / 2, 0, Math.PI * 2);
        ctx.stroke();
      });
      hours.forEach(function (h) {
        var a0 = (h.hour / 24) * Math.PI * 2 - Math.PI / 2;
        var a1 = ((h.hour + 0.78) / 24) * Math.PI * 2 - Math.PI / 2;
        var r0 = W * 0.2;
        var r1 = r0 + W * 0.26 * (h.userMessages / max) * e;
        ctx.beginPath();
        ctx.arc(cx, cy, r1, a0, a1);
        ctx.arc(cx, cy, r0, a1, a0, true);
        ctx.closePath();
        ctx.fillStyle = h.hour === peak ? "#ffc857" : "rgba(0,224,198,.9)";
        ctx.fill();
      });
      ctx.fillStyle = "rgba(255,255,255,.9)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = '700 22px "Albert Sans", sans-serif';
      ctx.fillText("12 AM", cx, cy - W * 0.08);
      ctx.fillText("12 PM", cx, cy + W * 0.1);
      if (p < 1 && canvas.isConnected) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function burst() {
    if (reduce || document.body.classList.contains("still")) return;
    var rect = stage.getBoundingClientRect();
    var colors = ["#ffc857", "#ff5f6d", "#ff3fa4", "#00e0c6", "#7c4dff", "#ffffff"];
    for (var i = 0; i < 90; i++) {
      parts.push({
        x: rect.width * (0.25 + Math.random() * 0.5),
        y: rect.height * 0.42,
        vx: (Math.random() - 0.5) * 9,
        vy: -Math.random() * 11 - 3,
        g: 0.22 + Math.random() * 0.08,
        s: 5 + Math.random() * 6,
        rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 0.3,
        c: colors[i % colors.length],
        life: 1
      });
    }
    if (!fx._on) { fx._on = true; fxTick(); }
  }

  function sizeFx() {
    var rect = stage.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    fx.width = Math.max(1, rect.width * dpr);
    fx.height = Math.max(1, rect.height * dpr);
    fx.style.width = rect.width + "px";
    fx.style.height = rect.height + "px";
    fxc.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function fxTick() {
    var rect = stage.getBoundingClientRect();
    fxc.clearRect(0, 0, rect.width, rect.height);
    parts = parts.filter(function (p) { return p.life > 0 && p.y < rect.height + 30; });
    parts.forEach(function (p) {
      p.vy += p.g;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      p.life -= 0.008;
      fxc.save();
      fxc.translate(p.x, p.y);
      fxc.rotate(p.rot);
      fxc.globalAlpha = Math.max(0, p.life);
      fxc.fillStyle = p.c;
      fxc.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      fxc.restore();
    });
    if (parts.length) requestAnimationFrame(fxTick);
    else fx._on = false;
  }

  function onEnter(el, slide) {
    window.WrappedMotion.show(el);
    runCounts(el, slide);
    if (slide.clock) drawClock(el.querySelector("canvas.clockcv"), slide.clock, slide.peakHour);
    window.WrappedMotion.play(el, window.WrappedMotion.resolve(slide.id));
    if (window.WrappedMotion.resolve(slide.id).confetti) burst();
    window.WrappedAudio.cue(slide.id);
  }

  function render() {
    slidesEl.innerHTML = slides.map(function (slide, i) {
      return '<section class="slide" data-id="' + slide.id + '" aria-hidden="true">' + slide.html + "</section>";
    }).join("");
    progress.innerHTML = slides.map(function () { return "<span><i></i></span>"; }).join("");
    document.getElementById("brandtxt").textContent = "Grok Bot Wrapped " + D.year;
    document.title = ((D.owner && D.owner.name) ? D.owner.name + "’s " : "") + "Grok Bot Wrapped " + D.year;
  }

  function go(n) {
    if (!slides.length) return;
    n = Math.max(0, Math.min(slides.length - 1, n));
    var prev = idx;
    var els = slidesEl.querySelectorAll(".slide");
    if (prev !== n && els[prev]) {
      els[prev].classList.add("leaving");
      els[prev].classList.remove("active");
      window.WrappedMotion.exit(els[prev], window.WrappedMotion.resolve(slides[prev].id));
      var leaving = els[prev];
      setTimeout(function () { leaving.classList.remove("leaving"); }, 460);
    }
    idx = n;
    els.forEach(function (el, k) {
      var on = k === idx;
      el.classList.toggle("active", on);
      el.setAttribute("aria-hidden", on ? "false" : "true");
      if (on) el.removeAttribute("inert");
      else el.setAttribute("inert", "");
    });
    progress.querySelectorAll("span").forEach(function (bar, k) {
      bar.classList.toggle("done", k < idx);
      var inner = bar.querySelector("i");
      if (k < idx) inner.style.width = "100%";
      else if (k > idx) inner.style.width = "0";
    });
    setPalette(idx);
    onEnter(els[idx], slides[idx]);
    announce();
    elapsed = 0;
    lastTick = performance.now();
  }

  function next() {
    if (idx < slides.length - 1) go(idx + 1);
    else { playing = false; updatePlay(); }
  }
  function prev() { go(idx - 1); }

  function tick(now) {
    var dt = now - lastTick;
    lastTick = now;
    if (playing && slides.length && !document.body.classList.contains("still")) {
      elapsed += dt;
      var dur = window.WrappedMotion.duration(window.WrappedMotion.resolve(slides[idx].id));
      var bar = progress.children[idx] && progress.children[idx].querySelector("i");
      if (bar) bar.style.width = Math.min(100, 100 * elapsed / dur) + "%";
      if (elapsed >= dur) {
        if (idx >= slides.length - 1) {
          playing = false;
          updatePlay();
          if (bar) bar.style.width = "100%";
        } else {
          var tl = window.WrappedMotion.resolve(slides[idx].id);
          var wait = window.WrappedAudio.msUntilNextBeat();
          var snap = tl.beats && window.WrappedAudio.isAudible() && !reduce && wait > 30 && wait < 380;
          if (!snap) next();
        }
      }
    }
    if (!document.body.classList.contains("still")) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  function load(data) {
    if (!data || !data.totals || (data.schema && data.schema !== "grok-bot-wrapped/v1")) {
      toast("That file is not grok-bot-wrapped/v1 data");
      return;
    }
    D = data;
    slides = window.WrappedCards.build(data);
    render();
    loader.hidden = true;
    sizeFx();
    var q = new URLSearchParams(location.search);
    if (q.has("still")) document.body.classList.add("still");
    updatePlay();
    var start = 0;
    if (q.has("slide")) start = Math.max(0, Math.min(slides.length - 1, Number(q.get("slide")) - 1));
    go(start);
    if (q.has("card")) {
      playing = false;
      updatePlay();
      var which = q.get("card") === "summary"
        ? Math.max(0, slides.findIndex(function (s) { return s.summary; }))
        : Math.max(0, Math.min(slides.length - 1, Number(q.get("card")) - 1));
      document.fonts.ready.then(function () {
        var canvas = document.createElement("canvas");
        canvas.width = 1080;
        canvas.height = 1920;
        window.WrappedCards.paint(canvas.getContext("2d"), 1080, 1920, Infinity, slides[which], which, slides.length, D);
        canvas.toBlob(function (blob) {
          document.body.replaceChildren();
          document.body.style.cssText = "margin:0;background:#000";
          var img = new Image();
          img.id = "cardimg";
          img.alt = "Share card " + (which + 1);
          img.width = 1080;
          img.height = 1920;
          img.src = URL.createObjectURL(blob);
          document.body.appendChild(img);
          document.title = "card-ready";
        }, "image/png");
      });
    }
  }

  window.WrappedExport.attach({
    render: function (ctx, w, h, time, index) {
      window.WrappedCards.paint(ctx, w, h, time, slides[index], index, slides.length, D);
    },
    filename: function (index, ext) {
      return "grok-bot-wrapped-" + D.year + "-" + String(index + 1).padStart(2, "0") + "-" + slides[index].id + "." + ext;
    },
    toast: toast,
    busy: function (on) { if (on) { wasPlaying = playing; playing = false; updatePlay(); } }
  });

  function summaryIndex() {
    var i = slides.findIndex(function (s) { return s.summary; });
    return i < 0 ? idx : i;
  }

  document.getElementById("next").addEventListener("click", function (e) { e.stopPropagation(); next(); });
  document.getElementById("prev").addEventListener("click", function (e) { e.stopPropagation(); prev(); });
  document.getElementById("playpause").addEventListener("click", function (e) {
    e.stopPropagation();
    playing = !playing;
    updatePlay();
  });
  document.getElementById("sound").addEventListener("click", function (e) {
    e.stopPropagation();
    window.WrappedAudio.toggle();
  });
  document.getElementById("savecard").addEventListener("click", function (e) {
    e.stopPropagation();
    document.fonts.ready.then(function () { window.WrappedExport.savePng(idx); });
  });
  document.getElementById("savesummary").addEventListener("click", function (e) {
    e.stopPropagation();
    document.fonts.ready.then(function () { window.WrappedExport.savePng(summaryIndex()); });
  });
  var clipMenu = document.getElementById("clipmenu");
  document.getElementById("clipbtn").addEventListener("click", function (e) {
    e.stopPropagation();
    var open = clipMenu.hidden;
    clipMenu.hidden = !open;
    this.setAttribute("aria-expanded", open ? "true" : "false");
  });
  document.getElementById("savegif").addEventListener("click", function (e) {
    e.stopPropagation();
    clipMenu.hidden = true;
    document.getElementById("clipbtn").setAttribute("aria-expanded", "false");
    document.fonts.ready.then(function () { window.WrappedExport.saveGif(idx); });
  });
  document.getElementById("savevideo").addEventListener("click", function (e) {
    e.stopPropagation();
    clipMenu.hidden = true;
    document.getElementById("clipbtn").setAttribute("aria-expanded", "false");
    document.fonts.ready.then(function () { window.WrappedExport.saveVideo(idx); });
  });
  document.getElementById("offer-close").addEventListener("click", function () { window.WrappedExport.closeOffer(); });
  if (!window.WrappedExport.videoSupported()) {
    document.getElementById("savevideo").disabled = true;
    document.getElementById("savevideo").title = "This browser can save a GIF instead";
  }

  slidesEl.addEventListener("click", function (e) {
    if (e.target.closest(".sound-cta")) {
      e.stopPropagation();
      window.WrappedAudio.unlock();
    }
  });

  stage.addEventListener("click", function (e) {
    if (e.target.closest("button, a, input, #offer, #clipmenu")) return;
    if (held) return;
    var rect = stage.getBoundingClientRect();
    var x = e.clientX - rect.left;
    if (x < rect.width * 0.28) prev();
    else next();
  });

  stage.addEventListener("pointerdown", function (e) {
    if (e.target.closest("button, a, input")) return;
    pointer = { x: e.clientX, y: e.clientY };
    held = false;
    clearTimeout(holdTimer);
    holdTimer = setTimeout(function () {
      held = true;
      wasPlaying = playing;
      playing = false;
      updatePlay();
    }, 320);
  });
  function release() {
    clearTimeout(holdTimer);
    if (held) {
      playing = wasPlaying;
      updatePlay();
      setTimeout(function () { held = false; }, 80);
    }
  }
  stage.addEventListener("pointerup", function (e) {
    if (pointer) {
      var dx = e.clientX - pointer.x;
      var dy = e.clientY - pointer.y;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        held = true;
        if (dx < 0) next(); else prev();
        setTimeout(function () { held = false; }, 80);
      }
    }
    pointer = null;
    release();
  });
  stage.addEventListener("pointercancel", function () { pointer = null; release(); });

  window.addEventListener("keydown", function (e) {
    var typing = e.target.closest && e.target.closest("input, textarea, button, a");
    if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === "PageDown") { e.preventDefault(); next(); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp" || e.key === "PageUp") { e.preventDefault(); prev(); }
    else if (e.key === "Home") { e.preventDefault(); go(0); }
    else if (e.key === "End") { e.preventDefault(); go(slides.length - 1); }
    else if (e.key === " " && !typing) { e.preventDefault(); next(); }
    else if (e.key === "Escape") {
      var offer = document.getElementById("offer");
      if (!clipMenu.hidden || (offer && !offer.hidden)) {
        clipMenu.hidden = true;
        document.getElementById("clipbtn").setAttribute("aria-expanded", "false");
        window.WrappedExport.closeOffer();
      } else { playing = false; updatePlay(); }
    }
    else if (e.key === "p" || e.key === "P") { playing = false; updatePlay(); }
    else if (e.key === "Enter" && e.target === document.getElementById("playpause")) return;
    else if ((e.key === "m" || e.key === "M") && !typing) window.WrappedAudio.toggle();
    else if ((e.key === "s" || e.key === "S") && !typing) window.WrappedExport.savePng(idx);
    else if ((e.key === "g" || e.key === "G") && !typing) window.WrappedExport.saveGif(idx);
    else if ((e.key === "v" || e.key === "V") && !typing) window.WrappedExport.saveVideo(idx);
  });

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      stage._vis = playing;
      playing = false;
    } else if (stage._vis) {
      playing = true;
    }
    updatePlay();
  });

  window.WrappedAudio.onChange(function (state) {
    var btn = document.getElementById("sound");
    btn.classList.toggle("is-on", !!state.playing);
    btn.setAttribute("aria-pressed", state.playing ? "true" : "false");
    btn.setAttribute("aria-label", state.playing ? "Mute soundtrack" : "Play soundtrack");
    document.querySelectorAll(".sound-cta").forEach(function (el) {
      el.textContent = state.playing ? "Sound is on" : "Tap for sound";
    });
  });
  window.WrappedAudio.onBeat(function () {
    var tl = slides[idx] && window.WrappedMotion.resolve(slides[idx].id);
    if (tl && tl.pulse) field.pulse();
  });

  document.getElementById("loadbtn").addEventListener("click", function () { document.getElementById("file").click(); });
  document.getElementById("file").addEventListener("change", function (e) {
    var file = e.target.files && e.target.files[0];
    if (file) readFile(file);
  });
  function readFile(file) {
    file.text().then(function (text) {
      try { load(JSON.parse(text)); }
      catch (err) { toast("That file is not valid JSON"); }
    });
  }
  ["dragenter", "dragover"].forEach(function (name) {
    window.addEventListener(name, function (e) {
      e.preventDefault();
      document.getElementById("drop").hidden = false;
    });
  });
  ["dragleave", "drop"].forEach(function (name) {
    window.addEventListener(name, function (e) {
      e.preventDefault();
      if (name === "drop" && e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]);
      document.getElementById("drop").hidden = true;
    });
  });
  window.addEventListener("resize", sizeFx);

  function showEmpty() {
    loader.hidden = false;
    loader.innerHTML = '<div class="empty"><p class="kicker">Grok Bot Wrapped</p><h2>Load your year</h2><p class="sub">Choose a data.json. It stays in this browser.</p><button type="button" class="btn" id="empty-load">Load data</button><p class="sub">Or open examples/sample.html for the demo story.</p></div>';
    document.getElementById("empty-load").addEventListener("click", function () { document.getElementById("file").click(); });
  }

  function boot() {
    var embedded = document.getElementById("wrapped-data");
    if (embedded) {
      try {
        var parsed = JSON.parse(embedded.textContent.trim());
        if (parsed && parsed.totals) { load(parsed); return; }
      } catch (e) {}
    }
    if (location.protocol !== "file:") {
      fetch("data.json", { cache: "no-store" }).then(function (res) {
        if (!res.ok) throw new Error("missing");
        return res.json();
      }).then(load).catch(function () {
        if (window.WRAPPED_SAMPLE) load(window.WRAPPED_SAMPLE);
        else showEmpty();
      });
      return;
    }
    if (window.WRAPPED_SAMPLE) load(window.WRAPPED_SAMPLE);
    else showEmpty();
  }

  window.WrappedApp = {
    load: load,
    go: function (i) { playing = false; updatePlay(); go(i); },
    slideCount: function () { return slides.length; },
    slideIds: function () { return slides.map(function (s) { return s.id; }); }
  };

  updatePlay();
  boot();
})();
