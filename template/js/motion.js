/* Per-slide motion timelines.
   Tune a slide by editing `timelines` or calling WrappedMotion.register(id, timeline).
   A timeline is { enter, hold, exit, beats, confetti, cues }.
   A cue is { target, at, dur, stagger, y, kinetic, pop }.
   Targets match [data-anim] on the slide: kicker, title, hero, lead, body. */
(function () {
  "use strict";

  var reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  var EASE = "cubic-bezier(.16,1,.3,1)";

  var fallbackCues = [
    { target: "kicker", at: 0, dur: 420, y: 14 },
    { target: "title", at: 70, dur: 680, kinetic: true, stagger: 64 },
    { target: "hero", at: 120, dur: 860, pop: true },
    { target: "lead", at: 280, dur: 480, y: 16 },
    { target: "body", at: 360, dur: 540, stagger: 55, y: 18 }
  ];

  var timelines = {
    intro: {
      enter: 1200,
      hold: 6200,
      exit: 420,
      beats: true,
      cues: [
        { target: "kicker", at: 40, dur: 460, y: 12 },
        { target: "title", at: 140, dur: 820, kinetic: true, stagger: 90 },
        { target: "lead", at: 620, dur: 520, y: 18 },
        { target: "body", at: 820, dur: 480, y: 10 }
      ]
    },
    crew: { enter: 900, hold: 6600 },
    topbots: { enter: 980, hold: 6800 },
    messages: { enter: 900, hold: 6800 },
    streak: { enter: 860, hold: 6400 },
    projects: { enter: 1000, hold: 7000, cues: [
      { target: "kicker", at: 0, dur: 400, y: 12 },
      { target: "title", at: 60, dur: 640, kinetic: true, stagger: 50 },
      { target: "body", at: 240, dur: 520, stagger: 70, y: 22 }
    ] },
    wins: { enter: 1000, hold: 7000, confetti: true },
    github: { enter: 900, hold: 6600 },
    rhythm: { enter: 900, hold: 6800 },
    busiest: { enter: 900, hold: 6400 },
    clock: { enter: 1000, hold: 6800, pulse: false },
    phrases: { enter: 900, hold: 6600 },
    moments: { enter: 960, hold: 6800 },
    persona: {
      enter: 1100,
      hold: 6800,
      confetti: true,
      cues: [
        { target: "kicker", at: 0, dur: 420, y: 12 },
        { target: "title", at: 120, dur: 900, kinetic: true, stagger: 80 },
        { target: "lead", at: 520, dur: 480, y: 16 },
        { target: "body", at: 680, dur: 500, stagger: 80, y: 14 }
      ]
    },
    summary: { enter: 1100, hold: 8000, confetti: true }
  };

  function resolve(id) {
    var custom = timelines[id] || {};
    return {
      enter: custom.enter || 860,
      hold: custom.hold == null ? 6600 : custom.hold,
      exit: custom.exit || 420,
      beats: custom.beats !== false,
      confetti: !!custom.confetti,
      pulse: custom.pulse !== false,
      cues: custom.cues || fallbackCues
    };
  }

  function collect(node, cue) {
    if (cue.kinetic) {
      var words = node.querySelectorAll(":scope > .line .w, :scope > .w, .w");
      if (words.length) return Array.prototype.slice.call(words);
    }
    var kids = node.querySelectorAll(".prow, .card, .rrow, .win, .trait, .chip, .pod");
    if (kids.length && cue.target === "body") return Array.prototype.slice.call(kids);
    return [node];
  }

  function play(slide, timeline) {
    if (slide._motion) slide._motion.cancel();
    if (!slide || reducedQuery.matches || document.body.classList.contains("still")) {
      slide._motion = null;
      return { cancel: function () {} };
    }
    var anims = [];
    (timeline.cues || []).forEach(function (cue) {
      var nodes = slide.querySelectorAll('[data-anim="' + cue.target + '"]');
      Array.prototype.forEach.call(nodes, function (node) {
        collect(node, cue).forEach(function (bit, i) {
          var delay = (cue.at || 0) + i * (cue.stagger || 0);
          var from = cue.pop
            ? { opacity: 0, transform: "scale(.86)", filter: "blur(8px)" }
            : {
                opacity: 0,
                transform: "translateY(" + (cue.kinetic ? "78%" : (cue.y || 18) + "px") + ")" + (cue.kinetic ? " rotate(4deg)" : ""),
                filter: "blur(7px)"
              };
          anims.push(bit.animate([from, { opacity: 1, transform: "none", filter: "blur(0px)" }], {
            duration: cue.dur || 620,
            delay: delay,
            easing: EASE,
            fill: "both"
          }));
        });
      });
    });
    Array.prototype.forEach.call(slide.querySelectorAll(".chart .bar i"), function (bar, i) {
      anims.push(bar.animate(
        [{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }],
        { duration: 860, delay: 320 + i * 28, easing: EASE, fill: "both" }
      ));
    });
    Array.prototype.forEach.call(slide.querySelectorAll(".fill"), function (fill, i) {
      var target = fill.style.getPropertyValue("--w") || "100%";
      anims.push(fill.animate(
        [{ width: "0%" }, { width: target }],
        { duration: 980, delay: 260 + i * 80, easing: EASE, fill: "forwards" }
      ));
    });
    Array.prototype.forEach.call(slide.querySelectorAll(".pod .col"), function (col, i) {
      anims.push(col.animate(
        [{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }],
        { duration: 860, delay: 180 + i * 120, easing: EASE, fill: "both" }
      ));
    });
    var handle = {
      cancel: function () { anims.forEach(function (anim) { try { anim.cancel(); } catch (e) {} }); }
    };
    slide._motion = handle;
    return handle;
  }

  function exit(slide, timeline) {
    if (!slide || reducedQuery.matches || document.body.classList.contains("still")) return Promise.resolve();
    if (slide._exit) slide._exit.cancel();
    var anim = slide.animate([
      { opacity: 1, transform: "none", filter: "blur(0px)" },
      { opacity: 0, transform: "translateY(-2.5%) scale(.988)", filter: "blur(4px)" }
    ], { duration: (timeline && timeline.exit) || 420, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" });
    slide._exit = anim;
    return anim.finished.catch(function () {});
  }

  function show(slide) {
    if (!slide) return;
    if (slide._exit) {
      slide._exit.cancel();
      slide._exit = null;
    }
  }

  /* Organic blob field. Centers drift, radii morph, pointer parallax, beat pulse. */
  function mountField(svg) {
    var paths = ["blob0", "blob1", "blob2"].map(function (id) { return document.getElementById(id); });
    var colors = ["#ff5f6d", "#7c4dff", "#00e0c6"];
    var bases = [
      { x: 24, y: 28, r: 26 },
      { x: 80, y: 124, r: 32 },
      { x: 48, y: 78, r: 16 }
    ];
    var pointer = { x: 0, y: 0 };
    var pulse = 0;
    var raf = 0;
    var running = true;

    function organic(cx, cy, r, t, seed) {
      var steps = 7;
      var pts = [];
      var i, a, wobble, rr;
      for (i = 0; i < steps; i++) {
        a = (i / steps) * Math.PI * 2;
        wobble = 0.78 + 0.22 * Math.sin(t * 0.65 + seed + i * 1.35);
        rr = r * wobble;
        pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.9]);
      }
      var d = "";
      for (i = 0; i < steps; i++) {
        var p = pts[i];
        var n = pts[(i + 1) % steps];
        var mx = (p[0] + n[0]) / 2;
        var my = (p[1] + n[1]) / 2;
        if (i === 0) d += "M " + mx.toFixed(2) + " " + my.toFixed(2);
        d += " Q " + n[0].toFixed(2) + " " + n[1].toFixed(2) + " " + ((n[0] + pts[(i + 2) % steps][0]) / 2).toFixed(2) + " " + ((n[1] + pts[(i + 2) % steps][1]) / 2).toFixed(2);
      }
      return d + " Z";
    }

    function draw(now) {
      if (!running) return;
      var t = (now || 0) / 1000;
      pulse *= 0.9;
      var px = (pointer.x - 0.5) * 6;
      var py = (pointer.y - 0.5) * 6;
      for (var i = 0; i < 3; i++) {
        var b = bases[i];
        var driftX = Math.sin(t * 0.25 + i) * 3;
        var driftY = Math.cos(t * 0.2 + i * 1.4) * 3;
        var r = b.r * (1 + pulse * 0.08);
        if (!paths[i]) continue;
        paths[i].setAttribute("d", organic(b.x + driftX + px * (i + 1) * 0.35, b.y + driftY + py, r, reducedQuery.matches ? 0 : t, i * 2.2));
        paths[i].setAttribute("fill", colors[i]);
      }
      if (!reducedQuery.matches && !document.body.classList.contains("still") && !document.body.classList.contains("shot")) raf = requestAnimationFrame(draw);
    }

    var stage = svg.parentElement;
    stage.addEventListener("pointermove", function (e) {
      var rect = stage.getBoundingClientRect();
      pointer.x = (e.clientX - rect.left) / rect.width;
      pointer.y = (e.clientY - rect.top) / rect.height;
    });
    draw(performance.now());
    return {
      setColors: function (next) { colors = next.slice(); if (reducedQuery.matches) draw(performance.now()); },
      pulse: function () { if (!reducedQuery.matches) pulse = 1; },
      stop: function () { running = false; cancelAnimationFrame(raf); }
    };
  }

  window.WrappedMotion = {
    get reduced() { return reducedQuery.matches || document.body.classList.contains("reduce"); },
    timelines: timelines,
    register: function (id, timeline) { timelines[id] = timeline; },
    resolve: resolve,
    duration: function (tl) { return (tl.enter || 0) + (tl.hold || 0); },
    play: play,
    exit: exit,
    show: show,
    mountField: mountField
  };
})();
