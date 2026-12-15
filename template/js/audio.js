/* Original soundtrack generated in the browser with the Web Audio API.
   No samples and no recorded music. Starts muted. Call unlock() from a tap.
   Per-slide motifs live in `cues` and can be replaced with WrappedAudio.register. */
(function () {
  "use strict";

  var BPM = 96;
  var SPB = 60 / BPM;
  var ctx = null;
  var master = null;
  var comp = null;
  var noiseBuffer = null;
  var muted = true;
  var started = false;
  var audible = false;
  var timer = 0;
  var origin = 0;
  var nextNoteTime = 0;
  var beatIndex = 0;
  var root = 220;
  var listeners = [];
  var changeListeners = [];

  var cues = {
    intro: { root: 220, semis: [0, 7, 12, 7] },
    crew: { root: 196, semis: [0, 5, 10] },
    topbots: { root: 246.94, semis: [0, 3, 7] },
    messages: { root: 174.61, semis: [0, 7, 12] },
    streak: { root: 220, semis: [0, 5, 12] },
    projects: { root: 196, semis: [0, 3, 10, 15] },
    wins: { root: 261.63, semis: [0, 7, 12, 19] },
    github: { root: 164.81, semis: [0, 7, 10] },
    rhythm: { root: 220, semis: [0, 5, 7] },
    busiest: { root: 246.94, semis: [0, 3, 12] },
    clock: { root: 174.61, semis: [0, 7, 3, 10] },
    phrases: { root: 196, semis: [0, 12, 7] },
    moments: { root: 220, semis: [0, 3, 7, 12] },
    persona: { root: 261.63, semis: [0, 7, 12, 15] },
    summary: { root: 220, semis: [0, 5, 7, 12] }
  };

  function emitChange() {
    var state = { muted: muted, started: started, playing: audible, bpm: BPM };
    changeListeners.forEach(function (fn) { fn(state); });
  }

  function ensure() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0;
    var tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 9000;
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 18;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.005;
    comp.release.value = 0.22;
    master.connect(tone);
    tone.connect(comp);
    comp.connect(ctx.destination);
    var len = ctx.sampleRate;
    noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = noiseBuffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return ctx;
  }

  function envGain(time, peak, dur) {
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    g.connect(master);
    return g;
  }

  function tone(time, type, freq, peak, dur) {
    var o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, time);
    o.connect(envGain(time, peak, dur));
    o.start(time);
    o.stop(time + dur + 0.03);
  }

  function kick(time) {
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(128, time);
    o.frequency.exponentialRampToValueAtTime(46, time + 0.12);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.42, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.2);
    o.connect(g);
    g.connect(master);
    o.start(time);
    o.stop(time + 0.22);
  }

  function hat(time, peak) {
    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    var filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 6500;
    var g = ctx.createGain();
    g.gain.setValueAtTime(peak, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(time);
    src.stop(time + 0.05);
  }

  function chord(time, fundamental) {
    [0, 7, 12].forEach(function (semi, i) {
      tone(time, "sine", fundamental * Math.pow(2, semi / 12), 0.035 - i * 0.006, 1.4);
    });
  }

  function pluck(time, freq) {
    tone(time, "triangle", freq, 0.07, 0.32);
    tone(time, "sine", freq * 2, 0.02, 0.18);
  }

  function whoosh(time) {
    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    var filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(280, time);
    filter.frequency.exponentialRampToValueAtTime(1800, time + 0.28);
    filter.Q.value = 0.7;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.08, time + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.36);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(time);
    src.stop(time + 0.38);
  }

  function scheduleBeat(index, time) {
    if (index % 2 === 0) kick(time);
    hat(time, index % 2 === 0 ? 0.045 : 0.03);
    if (index % 4 === 0) chord(time, root / 2);
    var delay = Math.max(0, (time - ctx.currentTime) * 1000);
    window.setTimeout(function () {
      if (!audible) return;
      listeners.forEach(function (fn) { fn(index); });
    }, delay);
  }

  function scheduler() {
    if (!audible || !ctx) return;
    var horizon = ctx.currentTime + 0.25;
    while (nextNoteTime < horizon) {
      scheduleBeat(beatIndex, nextNoteTime);
      nextNoteTime += SPB;
      beatIndex++;
    }
    timer = window.setTimeout(scheduler, 60);
  }

  function setAudible(on) {
    if (!ctx) return;
    audible = on && !muted && started;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.linearRampToValueAtTime(audible ? 0.16 : 0, ctx.currentTime + 0.05);
    window.clearTimeout(timer);
    if (audible) {
      origin = ctx.currentTime + 0.06;
      nextNoteTime = origin;
      beatIndex = 0;
      scheduler();
    }
    emitChange();
  }

  function unlock() {
    var audio = ensure();
    if (!audio) return Promise.resolve(false);
    muted = false;
    started = true;
    var resume = audio.state === "suspended" ? audio.resume() : Promise.resolve();
    return resume.then(function () {
      setAudible(true);
      return true;
    }).catch(function () {
      muted = true;
      setAudible(false);
      return false;
    });
  }

  function toggle() {
    if (!started) return unlock();
    muted = !muted;
    setAudible(!muted);
    return Promise.resolve(audible);
  }

  function cue(id) {
    var spec = cues[id] || { root: 220, semis: [0, 7, 12] };
    root = spec.root || 220;
    if (!audible || !ctx) return;
    var now = ctx.currentTime + 0.03;
    whoosh(now);
    (spec.semis || []).forEach(function (semi, i) {
      pluck(now + i * 0.12, root * Math.pow(2, semi / 12));
    });
  }

  function msUntilNextBeat() {
    if (!audible || !ctx) return 9999;
    var into = (ctx.currentTime - origin) % SPB;
    if (into < 0) into += SPB;
    var remain = into < 0.012 ? 0 : SPB - into;
    return remain * 1000;
  }

  window.WrappedAudio = {
    bpm: BPM,
    cues: cues,
    register: function (id, cue) { cues[id] = cue; },
    unlock: unlock,
    toggle: toggle,
    cue: cue,
    isAudible: function () { return audible; },
    msUntilNextBeat: msUntilNextBeat,
    onBeat: function (fn) { listeners.push(fn); },
    onChange: function (fn) { changeListeners.push(fn); fn({ muted: true, started: false, playing: false, bpm: BPM }); }
  };
})();
