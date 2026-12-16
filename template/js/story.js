(function(){
'use strict';
const $ = (s, r=document) => r.querySelector(s);
const stage = $('#stage'), slidesEl = $('#slides'), prog = $('#progress');
const fmt = n => (n==null ? '' : Number(n).toLocaleString('en-US'));
const esc = s => String(s==null?'':s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const Q = new URLSearchParams(location.search);
const motionQuery = (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || Q.get('motion') === 'reduce';
let RM = motionQuery || !!(window.WrappedSettings && WrappedSettings.get().reduced);
if (RM) document.documentElement.classList.add('rm');
const STILL = Q.has('still');

/* per-slide palette + shape motif (design-spec.md section 4) */
const THEMES = {
  intro:    { base:'#0A0818', field:'#3B1E8F', accent:'#FFD23F', motif:'globe' },
  crew:     { base:'#06122B', field:'#1F4FD1', accent:'#B8F23A', motif:'rings' },
  topbots:  { base:'#1B0626', field:'#C2185B', accent:'#FFD23F', motif:'rings' },
  messages: { base:'#041C22', field:'#0E8C8C', accent:'#FF7A59', motif:'waves' },
  streak:   { base:'#1A0B2E', field:'#6A2BC2', accent:'#FFB347', motif:'chain' },
  projects: { base:'#071A12', field:'#1E7A4A', accent:'#F2E94E', motif:'tiles' },
  wins:     { base:'#220A0A', field:'#D1491E', accent:'#FFE66D', motif:'burst' },
  github:   { base:'#050B14', field:'#234E70', accent:'#7CF29A', motif:'grid' },
  rhythm:   { base:'#0B1030', field:'#3A4FD1', accent:'#FF6FB5', motif:'eq' },
  busiest:  { base:'#1F0A1A', field:'#B5179E', accent:'#FFD166', motif:'pulse' },
  clock:    { base:'#06121F', field:'#155E75', accent:'#FDE047', motif:'clock' },
  phrases:  { base:'#160B2B', field:'#7B2CBF', accent:'#5EEAD4', motif:'blobs' },
  moments:  { base:'#1A0F05', field:'#B5651D', accent:'#FDE68A', motif:'film' },
  persona:  { base:'#12061F', field:'#8B1FA9', accent:'#FFD23F', motif:'blobs' },
  savings:  { base:'#12160A', field:'#3F6212', accent:'#FDE047', motif:'tiles' },
  summary:  { base:'#0A0818', field:'#3B1E8F', accent:'#FF3FA4', motif:'globe' },
};
const FALLBACK = Object.values(THEMES);
function themeFor(id, i){
  const base = Object.assign({}, THEMES[id] || FALLBACK[i % FALLBACK.length]);
  const s = window.WrappedSettings && WrappedSettings.get();
  if (!s) return base;
  const fields = { tide:'#0E6E6A', ember:'#C2410C', dawn:'#5B3DF5', paper:'#C8B8A4' };
  if (fields[s.preset]) base.field = fields[s.preset];
  if (s.accent) base.accent = s.accent;
  return base;
}
let SLIDE_MS = 8000, BPM = 120, BEAT = 60 / BPM, STEP = BEAT / 4;
function applyTempo(bpm){
  BPM = bpm; BEAT = 60 / bpm; STEP = BEAT / 4; SLIDE_MS = Math.round(8000 * (120 / bpm));
}
if (window.WrappedSettings) applyTempo(WrappedSettings.tempo());

let D = null, slides = [], idx = 0, playing = false, elapsed = 0, lastTick = performance.now();
let started = false, gateOpen = true;

function dateLabel(iso){ if(!iso) return ''; const [y,m,d] = iso.split('-').map(Number); return MONTHS[m-1] + ' ' + d; }
function dateLong(iso){ if(!iso) return ''; const dt = new Date(iso + 'T12:00:00'); return dt.toLocaleDateString('en-US',{weekday:'long', month:'long', day:'numeric'}); }
function hourLabel(h){ const ap = h < 12 ? 'AM' : 'PM'; const hh = h % 12 === 0 ? 12 : h % 12; return hh + ' ' + ap; }
function monthName(m){ return {Jan:'January',Feb:'February',Mar:'March',Apr:'April',May:'May',Jun:'June',Jul:'July',Aug:'August',Sep:'September',Oct:'October',Nov:'November',Dec:'December'}[m] || m; }

/* ---------------- audio engine: original Web Audio soundtrack ---------------- */
const midi = n => 440 * Math.pow(2, (n - 69) / 12);
const VOWELS = { oo:[300, 870, 2240], oh:[570, 840, 2410], ah:[730, 1090, 2440], eh:[530, 1840, 2480], ee:[270, 2290, 3010] };
const CHORDS = [ [57,60,64], [53,57,60], [48,52,55], [55,59,62] ];   // Am F C G
const BASS   = [45, 41, 36, 43];
/* arrangement per slide: drums 0-3, bass, chords (pad|stab|off), arp, vocal, energy */
const ARR = {
  intro:    { drums:0, bass:0, chords:'pad',  arp:0, vocal:1, vowel:'oo' },
  crew:     { drums:1, bass:1, chords:'pad',  arp:0, vocal:1, vowel:'oh' },
  topbots:  { drums:2, bass:1, chords:'stab', arp:0, vocal:1, vowel:'oh' },
  messages: { drums:2, bass:1, chords:'stab', arp:1, vocal:1, vowel:'ah' },
  streak:   { drums:2, bass:1, chords:'stab', arp:1, vocal:1, vowel:'eh' },
  projects: { drums:2, bass:1, chords:'pad',  arp:1, vocal:1, vowel:'ah' },
  wins:     { drums:3, bass:1, chords:'stab', arp:1, vocal:1, vowel:'ah' },
  github:   { drums:3, bass:1, chords:'stab', arp:1, vocal:0, vowel:'oh' },
  rhythm:   { drums:3, bass:1, chords:'stab', arp:1, vocal:1, vowel:'eh' },
  busiest:  { drums:3, bass:1, chords:'stab', arp:1, vocal:1, vowel:'ah' },
  clock:    { drums:2, bass:1, chords:'pad',  arp:1, vocal:1, vowel:'oo' },
  phrases:  { drums:1, bass:1, chords:'pad',  arp:0, vocal:1, vowel:'eh' },
  moments:  { drums:1, bass:0, chords:'pad',  arp:0, vocal:1, vowel:'oh' },
  persona:  { drums:2, bass:1, chords:'pad',  arp:1, vocal:1, vowel:'ah' },
  savings:  { drums:2, bass:1, chords:'pad',  arp:1, vocal:1, vowel:'oh' },
  summary:  { drums:3, bass:1, chords:'stab', arp:1, vocal:1, vowel:'ah' },
};
const MEL = { // vocal melody in scale degrees of A minor pentatonic, one per eighth note (8 per bar), null = rest
  a:[69,null,72,74,null,76,74,72], b:[76,null,74,72,69,null,67,69], c:[72,74,76,null,79,76,74,72], d:[69,72,76,79,76,74,72,null] };
const MEL_SEQ = ['a','b','a','c','a','d','b','c'];

const Audio = {
  ctx:null, ready:false, muted:true, enabled:false, t0:0, step:0, nextTime:0, timer:null,
  music:null, sfx:null, master:null, analyser:null, noiseBuf:null, recDest:null, slideId:'intro', slideStartStep:0, level:0, beatCbs:[], lastBeat:-1,
  virt0: performance.now(), paused:false,
  init(){
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = 0.0;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 4; comp.attack.value = .004; comp.release.value = .18;
    this.master.connect(comp); comp.connect(c.destination);
    this.recDest = c.createMediaStreamDestination(); comp.connect(this.recDest);
    this.analyser = c.createAnalyser(); this.analyser.fftSize = 1024; comp.connect(this.analyser);
    this.music = c.createGain(); this.music.gain.value = .9;
    this.sfx = c.createGain(); this.sfx.gain.value = .9;
    // gentle space: short feedback delay
    const delay = c.createDelay(1); delay.delayTime.value = BEAT * .75; const fb = c.createGain(); fb.gain.value = .28; const wet = c.createGain(); wet.gain.value = .22;
    const dlp = c.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 3200;
    this.delayIn = c.createGain(); this.delayIn.connect(delay); delay.connect(dlp); dlp.connect(fb); fb.connect(delay); dlp.connect(wet); wet.connect(this.music);
    this.music.connect(this.master); this.sfx.connect(this.master);
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noiseBuf = nb;
    // vocal lead: glottal-style source into three formant bandpasses
    const v = this.voice = {};
    v.out = c.createGain(); v.out.gain.value = 0; v.out.connect(this.music); v.out.connect(this.delayIn);
    v.vib = c.createOscillator(); v.vib.frequency.value = 5.5; v.vibGain = c.createGain(); v.vibGain.value = 0; v.vib.connect(v.vibGain);
    v.osc = c.createOscillator(); v.osc.type = 'sawtooth'; v.osc.frequency.value = midi(69);
    v.pulse = c.createOscillator(); v.pulse.type = 'square'; v.pulse.frequency.value = midi(69); const pg = c.createGain(); pg.gain.value = .35;
    v.vibGain.connect(v.osc.frequency); v.vibGain.connect(v.pulse.frequency);
    v.tilt = c.createBiquadFilter(); v.tilt.type = 'lowpass'; v.tilt.frequency.value = 4200; v.tilt.Q.value = .7;
    v.osc.connect(v.tilt); v.pulse.connect(pg); pg.connect(v.tilt);
    v.f = [[700, 9, 1], [1220, 11, .7], [2600, 13, .35]].map(([fr, q, g]) => { const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fr; bp.Q.value = q; const gg = c.createGain(); gg.gain.value = g; v.tilt.connect(bp); bp.connect(gg); gg.connect(v.out); return bp; });
    v.osc.start(); v.pulse.start(); v.vib.start(); v.vowel = 'oo';
    this.ready = true;
    this._buf = new Uint8Array(this.analyser.fftSize);
    return true;
  },
  env(param, t, a, peak, d, sus, rel, end){ param.cancelScheduledValues(t); param.setValueAtTime(0.0001, t); param.linearRampToValueAtTime(peak, t + a); param.exponentialRampToValueAtTime(Math.max(.0001, sus), t + a + d); if (end != null) { param.setValueAtTime(Math.max(.0001, sus), end); param.exponentialRampToValueAtTime(0.0001, end + rel); } },
  noise(t, dur, type, freq, q, peak, dest){ const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 1; const g = c.createGain();
    g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(dest || this.music); s.start(t); s.stop(t + dur + .05); return f; },
  kick(t, v=1){ const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + .12);
    g.gain.setValueAtTime(.95 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + .28); o.connect(g); g.connect(this.music); o.start(t); o.stop(t + .3); },
  clap(t){ this.noise(t, .16, 'bandpass', 1800, .9, .5); this.noise(t + .012, .1, 'bandpass', 1200, 1.2, .3); },
  hat(t, open, v=1){ this.noise(t, open ? .22 : .045, 'highpass', 7200, .7, (open ? .16 : .2) * v); },
  bass(t, n, dur){ const c = this.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = midi(n);
    f.type = 'lowpass'; f.Q.value = 6; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(220, t + .18);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(.34, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(this.music); o.start(t); o.stop(t + dur + .05); },
  chord(t, notes, dur, mode){ const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.frequency.value = mode === 'pad' ? 1400 : 2600; f.Q.value = 1;
    f.connect(g); g.connect(this.music); g.connect(this.delayIn);
    if (mode === 'pad') { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(.075, t + .35); g.gain.setValueAtTime(.075, t + dur - .2); g.gain.linearRampToValueAtTime(0.0001, t + dur + .1); }
    else { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(.085, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur); }
    notes.forEach(n => [-7, 6].forEach(det => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n + 12); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + .2); })); },
  pluck(t, n){ const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = midi(n); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.11, t + .005); g.gain.exponentialRampToValueAtTime(.0001, t + .22);
    o.connect(g); g.connect(this.music); g.connect(this.delayIn); o.start(t); o.stop(t + .3); },
  setVowel(vw, t, glide=.12){ const v = this.voice, f = VOWELS[vw] || VOWELS.ah; v.f.forEach((bp, i) => { bp.frequency.cancelScheduledValues(t); bp.frequency.setTargetAtTime(f[i], t, glide); }); v.vowel = vw; },
  sing(t, n, dur, vel=1, vw){ const v = this.voice, c = this.ctx; const f = midi(n);
    v.osc.frequency.cancelScheduledValues(t); v.osc.frequency.setTargetAtTime(f, t, .035); v.pulse.frequency.cancelScheduledValues(t); v.pulse.frequency.setTargetAtTime(f, t, .035);
    if (vw) this.setVowel(vw, t, .08);
    const g = v.out.gain; g.cancelScheduledValues(t); g.setTargetAtTime(.26 * vel, t + .02, .05); g.setTargetAtTime(.0001, t + dur * .82, .06);
    v.vibGain.gain.cancelScheduledValues(t); v.vibGain.gain.setValueAtTime(0, t); v.vibGain.gain.linearRampToValueAtTime(f * .012, t + Math.min(dur, .5)); },
  duck(t, amt=.63, dur=.18){ const g = this.music.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(amt, t + .02); g.linearRampToValueAtTime(.9, t + dur); },
  whoosh(t){ const f = this.noise(t, .38, 'bandpass', 400, 1.4, .32, this.sfx); f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(3800, t + .3); },
  impact(t){ const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(32, t + .5);
    g.gain.setValueAtTime(.7, t); g.gain.exponentialRampToValueAtTime(.0001, t + .6); o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + .65); this.duck(t, .55, .3); },
  riser(t, dur){ const c = this.ctx, f = this.noise(t, dur, 'bandpass', 600, 2, .0001, this.sfx); const s = f; s.frequency.setValueAtTime(500, t); s.frequency.exponentialRampToValueAtTime(5000, t + dur);
    const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(880, t + dur);
    const lp = c.createBiquadFilter(); lp.frequency.value = 1800; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.07, t + dur); g.gain.linearRampToValueAtTime(.0001, t + dur + .03);
    o.connect(lp); lp.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + dur + .05);
    // noise swell envelope
    const ng = s; },
  stab(t, notes){ this.chord(t, notes, .9, 'stab'); this.sing(t, 76, .7, 1, 'ah'); },
  /* scheduler */
  scheduleStep(s, t){
    const a = Object.assign({}, ARR[this.slideId] || ARR.messages);
    const style = window.WrappedSettings && WrappedSettings.style();
    if (style === 'minimal') { a.drums = 0; a.arp = 0; a.bass = 0; a.chords = 'pad'; }
    else if (style === 'soft') { a.drums = Math.min(a.drums || 0, 1); a.arp = 0; }
    const st = s % 16, bar = Math.floor(s / 16), chord = bar % 4;
    const beat = st % 4 === 0;
    if (a.drums >= 1 && (st === 0 || st === 8 || (a.drums >= 3 && st === 10))) this.kick(t, st === 10 ? .7 : 1);
    if (a.drums >= 1 && (st === 4 || st === 12)) this.clap(t);
    if (a.drums >= 1 && st % 2 === 0) this.hat(t, false, st % 4 === 2 ? 1 : .7);
    if (a.drums >= 2 && st % 2 === 1) this.hat(t, false, .4);
    if (a.drums >= 3 && st === 14) this.hat(t, true, .8);
    if (a.bass && st % 2 === 0) { const n = BASS[chord] + (st === 6 || st === 14 ? 12 : 0) + (st === 10 ? 7 : 0); this.bass(t, n, STEP * 1.8); }
    if (a.chords === 'pad' && st === 0) this.chord(t, CHORDS[chord], BEAT * 4, 'pad');
    if (a.chords === 'stab' && (st === 0 || st === 6 || st === 10)) this.chord(t, CHORDS[chord], st === 0 ? BEAT * 1.2 : BEAT * .6, 'stab');
    if (a.arp) { const seq = [0,1,2,1, 0,2,1,2]; const n = CHORDS[chord][seq[st % 8] % 3] + 24 + (st >= 8 ? 12 : 0); this.pluck(t, n); }
    if (a.vocal && st % 2 === 0) { const mel = MEL[MEL_SEQ[bar % MEL_SEQ.length]]; const n = mel[(st / 2) % 8];
      if (n != null) { const vw = (st === 0) ? a.vowel : ['oh','ah','eh','oo'][(bar + st) % 4]; this.sing(t, n, STEP * 1.9, st === 0 ? 1 : .8, vw); } }
    if (st % 4 === 0) { const b = Math.floor(s / 4); this.beatCbs.forEach(cb => { try { cb(b, t); } catch(e){} }); }
  },
  startClock(){
    if (!this.ready) return;
    this.t0 = this.ctx.currentTime + .08; this.step = 0; this.nextTime = this.t0;
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => this.pump(), 25); this.pump();
  },
  pump(){ if (!this.ready) return; const horizon = this.ctx.currentTime + .12; if (this.nextTime < this.ctx.currentTime - .5) this.nextTime = this.ctx.currentTime + .02;
    while (this.nextTime < horizon) { try { this.scheduleStep(this.step, this.nextTime); } catch(e) { this.errors = (this.errors || 0) + 1; this.lastError = String(e); } this.step++; this.nextTime += STEP; } },
  getBeat(){ if (this.ready && this.t0) return Math.max(0, (this.ctx.currentTime - this.t0) / BEAT); return (performance.now() - this.virt0) / 1000 / BEAT; },
  nextBeatTime(){ if (!this.ready) return 0; const b = this.getBeat(); return this.t0 + Math.ceil(b + .02) * BEAT; },
  setSlide(id, isChange){ this.slideId = id; },
  transition(kind){ if (!this.ready || this.muted) return; const now = this.ctx.currentTime; const t = Math.max(now, this.nextSixteenth());
    this.whoosh(t); if (kind !== 'soft') this.impact(t); },
  nextSixteenth(){ const b = this.getBeat() * 4; return this.t0 + Math.ceil(b) * STEP; },
  reveal(big){ if (!this.ready || this.muted) return; const t = Math.max(this.ctx.currentTime, this.nextSixteenth()); if (big) { this.stab(t, [57,60,64,69]); } else { this.sing(t, 81, .35, .7, 'ee'); } },
  setMuted(m){ this.muted = m; if (!this.ready) return; const g = this.master.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(m ? 0 : .85, t, .08); updateMuteBtn(); },
  levelNow(){ if (!this.ready || this.muted) return 0; this.analyser.getByteTimeDomainData(this._buf); let s = 0; for (let i = 0; i < this._buf.length; i++) { const v = (this._buf[i] - 128) / 128; s += v * v; } return Math.min(1, Math.sqrt(s / this._buf.length) * 3.2); },
};
window.WrappedAudio = Audio;

/* ---------------- background: contours, blobs, motifs, beat pulses ---------------- */
const bgcv = $('#bgcv'), bgx = bgcv.getContext('2d');
const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgba = (c, a) => 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
const BG = { W: 0, H: 0, cur: { base: hex('#0A0818'), field: hex('#3B1E8F'), accent: hex('#FFD23F') }, from: null, to: null, mixT: 1, motif: 'globe', seed: 0, pulse: 0, drive: 0, level: 0, rings: [], lastFrame: performance.now(), beatSeen: -1, t: 0 };
function sizeBg(){ const r = stage.getBoundingClientRect(); const dpr = Math.min(2, devicePixelRatio || 1); BG.W = r.width; BG.H = r.height; if (!BG.W || !BG.H) return false; const bw = Math.round(r.width * dpr), bh = Math.round(r.height * dpr); if (bgcv.width === bw && bgcv.height === bh) return false; bgcv.width = bw; bgcv.height = bh; bgx.setTransform(dpr, 0, 0, dpr, 0, 0); return true; }
window.addEventListener('resize', () => { sizeBg(); if (BG.W) drawBg(performance.now()); });
function setTheme(id, i, animate){
  const th = themeFor(id, i);
  BG.from = { base: BG.cur.base.slice(), field: BG.cur.field.slice(), accent: BG.cur.accent.slice() };
  BG.to = { base: hex(th.base), field: hex(th.field), accent: hex(th.accent) };
  BG.mixT = animate && !RM ? 0 : 1;
  if (BG.mixT === 1) BG.cur = { base: BG.to.base.slice(), field: BG.to.field.slice(), accent: BG.to.accent.slice() };
  BG.motif = th.motif; BG.seed = i * 1.7 + 1;
  const root = document.documentElement.style;
  root.setProperty('--accent', th.accent); root.setProperty('--field', th.field); root.setProperty('--base', th.base);
}
function blobPath(ctx, cx, cy, R, t, seed, drive){
  ctx.beginPath(); const N = 64;
  for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2;
    const r = R * (1 + .10 * Math.sin(3 * a + t * .7 + seed) + .06 * Math.sin(5 * a - t * .5 + seed * 2) + .035 * Math.sin(7 * a + t * .9) + .05 * drive);
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 1.05; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
  ctx.closePath();
}
const field = (x, y, t, s) => Math.sin(x * 3.1 + t * .25 + s) + Math.sin(y * 2.6 - t * .2 + s * 1.3) + .7 * Math.sin((x + y) * 2.2 + t * .15) + .5 * Math.sin(Math.hypot(x - .5, y - .35) * 9 - t * .3);
function contours(ctx, W, H, t, s, color){
  const cols = 24, rows = Math.round(cols * H / W), cw = W / cols, ch = H / rows;
  const vals = []; for (let j = 0; j <= rows; j++) { vals[j] = []; for (let i = 0; i <= cols; i++) vals[j][i] = field(i / cols, j / rows * 1.6, t, s); }
  ctx.lineWidth = 1.4; ctx.strokeStyle = color; ctx.beginPath();
  const levels = []; for (let l = -2.6; l <= 2.6; l += .48) levels.push(l);
  for (const L of levels) for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const v = [vals[j][i], vals[j][i+1], vals[j+1][i+1], vals[j+1][i]];
    const p = [[i*cw, j*ch], [(i+1)*cw, j*ch], [(i+1)*cw, (j+1)*ch], [i*cw, (j+1)*ch]];
    const pts = [];
    for (let e = 0; e < 4; e++) { const a = v[e], b = v[(e+1)%4]; if ((a < L) !== (b < L)) { const f = (L - a) / (b - a); pts.push([p[e][0] + (p[(e+1)%4][0] - p[e][0]) * f, p[e][1] + (p[(e+1)%4][1] - p[e][1]) * f]); } }
    for (let k = 0; k + 1 < pts.length; k += 2) { ctx.moveTo(pts[k][0], pts[k][1]); ctx.lineTo(pts[k+1][0], pts[k+1][1]); }
  }
  ctx.stroke();
}
function motif(ctx, W, H, t, drive, pulse){
  const acc = BG.cur.accent, m = BG.motif, cx = W * .5, cy = H * .42;
  ctx.save();
  if (m === 'globe' || m === 'pulse') {
    const R = W * .36 * (1 + .04 * drive);
    ctx.strokeStyle = rgba(acc, .28); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    if (m === 'globe') { for (let k = 1; k < 5; k++) { ctx.beginPath(); ctx.ellipse(cx, cy, R * Math.abs(Math.cos(k * .5 + t * .12)), R, 0, 0, Math.PI * 2); ctx.stroke(); }
      for (let k = -2; k <= 2; k++) { const yy = cy + k * R / 3; const rx = Math.sqrt(Math.max(0, R * R - (yy - cy) * (yy - cy))); ctx.beginPath(); ctx.ellipse(cx, yy, rx, rx * .22, 0, 0, Math.PI * 2); ctx.stroke(); } }
  }
  if (m === 'rings') { ctx.strokeStyle = rgba(acc, .22); ctx.lineWidth = 2;
    for (let k = 0; k < 9; k++) { const ph = (t * .18 + k / 9) % 1; const y = H * (1.05 - ph * 1.1); const x = W * (.25 + .5 * ((k * .37) % 1)); const r = W * (.06 + .05 * ((k * .61) % 1)) * (1 + .08 * pulse);
      ctx.globalAlpha = Math.sin(ph * Math.PI); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); } ctx.globalAlpha = 1; }
  if (m === 'waves' || m === 'eq') { ctx.strokeStyle = rgba(acc, .25); ctx.lineWidth = 2;
    for (let k = 0; k < 5; k++) { ctx.beginPath(); for (let x = 0; x <= W; x += 6) { const y = H * (.78 + k * .035) + Math.sin(x / W * 9 + t * 1.4 + k) * H * .018 * (1 + drive * 1.5); x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); } }
  if (m === 'chain') { for (let k = 0; k < 14; k++) { const x = W * (.08 + k * .065), y = H * .84 + Math.sin(k * .8 + t) * H * .015; ctx.fillStyle = rgba(acc, .18 + .25 * (k % 2 ? pulse : 0)); ctx.beginPath(); ctx.arc(x, y, W * .018, 0, Math.PI * 2); ctx.fill(); } }
  if (m === 'grid' || m === 'tiles') { const n = 12, s = W / n; for (let j = 0; j < 5; j++) for (let i = 0; i < n; i++) { const on = Math.sin(i * 12.9898 + j * 78.233 + BG.seed) * 43758.5453 % 1; if (Math.abs(on) > .55) continue;
      ctx.fillStyle = rgba(acc, .06 + .12 * Math.abs(Math.sin(t * .8 + i + j)) ); ctx.fillRect(i * s + 3, H - (j + 1) * s + 3 - H * .06, s - 6, s - 6); } }
  if (m === 'burst') { ctx.strokeStyle = rgba(acc, .16); ctx.lineWidth = 2; const n = 28; for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 + t * .05; const r0 = W * .42, r1 = W * (.62 + .05 * pulse); ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, H * .5 + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * r1, H * .5 + Math.sin(a) * r1); ctx.stroke(); } }
  if (m === 'clock') { ctx.strokeStyle = rgba(acc, .25); ctx.lineWidth = 2; for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2 - Math.PI / 2; const r0 = W * .44, r1 = r0 + (k % 6 === 0 ? W * .05 : W * .025); ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.stroke(); } }
  if (m === 'film') { ctx.fillStyle = 'rgba(255,255,255,.10)'; for (let y = H * .1; y < H * .92; y += H * .045) { ctx.fillRect(W * .015, y, W * .03, H * .022); ctx.fillRect(W * .955, y, W * .03, H * .022); } }
  ctx.restore();
}
function drawBg(now){
  try { drawBgInner(now); }
  catch (err) { console.error(err); }
}
function drawBgInner(now){
  const dt = Math.min(.1, (now - BG.lastFrame) / 1000); BG.lastFrame = now;
  if (!RM) BG.t += dt;
  const W = BG.W, H = BG.H; if (!W) return;
  if (BG.mixT < 1) { BG.mixT = Math.min(1, BG.mixT + dt / .9); const e = BG.mixT < .5 ? 2 * BG.mixT * BG.mixT : 1 - Math.pow(-2 * BG.mixT + 2, 2) / 2;
    BG.cur.base = mix(BG.from.base, BG.to.base, e); BG.cur.field = mix(BG.from.field, BG.to.field, e); BG.cur.accent = mix(BG.from.accent, BG.to.accent, e); }
  // beat detection from the shared clock
  const beat = Audio.getBeat(); const bi = Math.floor(beat);
  if (bi !== BG.beatSeen) { if (BG.beatSeen >= 0 && !RM) { const down = bi % 4 === 0; BG.pulse = down ? 1.4 : 1; BG.rings.push({ r: W * .12, a: down ? .5 : .28, w: down ? 3 : 1.5 }); } BG.beatSeen = bi; }
  BG.pulse *= Math.exp(-dt / .14);
  BG.level += (Audio.levelNow() - BG.level) * .25;
  const drive = RM ? 0 : Math.max(BG.pulse * .6, BG.level * 1.2);
  BG.drive = drive;
  document.documentElement.style.setProperty('--pulse', (RM ? 0 : BG.pulse).toFixed(3));
  const t = STILL ? 2.0 : BG.t;
  // base + field
  bgx.globalCompositeOperation = 'source-over';
  bgx.fillStyle = rgba(BG.cur.base, 1); bgx.fillRect(0, 0, W, H);
  const g = bgx.createRadialGradient(W * .3, H * .18, 10, W * .5, H * .5, H * .85);
  g.addColorStop(0, rgba(BG.cur.field, .98)); g.addColorStop(.6, rgba(mix(BG.cur.field, BG.cur.base, .55), .95)); g.addColorStop(1, rgba(BG.cur.base, 1));
  bgx.fillStyle = g; bgx.fillRect(0, 0, W, H);
  // organic blobs (screen blend)
  bgx.save(); bgx.globalCompositeOperation = 'screen';
  const blobs = [ [W * .12, H * .12, W * .42, BG.cur.accent, .22], [W * .95, H * .92, W * .5, BG.cur.field, .55], [W * .8, H * .2, W * .26, mix(BG.cur.accent, [255,255,255], .2), .14] ];
  blobs.forEach((b, k) => { const grd = bgx.createRadialGradient(b[0], b[1], 0, b[0], b[1], b[2] * 1.25); grd.addColorStop(0, rgba(b[3], b[4])); grd.addColorStop(1, rgba(b[3], 0));
    blobPath(bgx, b[0] + Math.sin(t * .3 + k) * W * .03, b[1] + Math.cos(t * .25 + k) * H * .02, b[2] * (1 + .05 * drive), t + k, BG.seed + k, drive); bgx.fillStyle = grd; bgx.fill(); });
  bgx.restore();
  // topographic contours
  contours(bgx, W, H, t, BG.seed, 'rgba(255,255,255,' + (.11 + .05 * Math.min(1, drive)).toFixed(3) + ')');
  motif(bgx, W, H, t, drive, RM ? 0 : BG.pulse);
  // downbeat rings
  bgx.save(); BG.rings = BG.rings.filter(r => r.a > .01);
  for (const r of BG.rings) { r.r += dt * W * .55; r.a *= Math.exp(-dt / .55); bgx.strokeStyle = rgba(BG.cur.accent, r.a); bgx.lineWidth = r.w; bgx.beginPath(); bgx.arc(W * .5, H * .42, r.r, 0, Math.PI * 2); bgx.stroke(); }
  bgx.restore();
  // equalizer button bars
  const eq = $('#mutebtn'); if (eq) { const bars = eq.querySelectorAll('i'); bars.forEach((b, k) => { const v = Audio.muted || !Audio.ready ? 0 : Math.max(.1, Math.min(1, BG.level * (1 + .5 * Math.sin(now / 90 + k * 1.7)))); b.style.setProperty('--lv', v.toFixed(2)); }); }
  // wave type bob
  if (!RM && !STILL) { const cs = slidesEl.querySelectorAll('.slide.active.settled .kw.wave .kc'); const bp = beat;
    cs.forEach(c => { const i = Number(c.dataset.c || 0); c.style.setProperty('--wy', (3.5 * Math.sin(2 * Math.PI * (bp * .5 - i * .08))).toFixed(2)); c.style.setProperty('--wr', (1.6 * Math.sin(2 * Math.PI * (bp * .5 - i * .08) + 1)).toFixed(2)); }); }
}
function bgLoop(now){ sizeBg(); if (BG.W && BG.H) drawBg(now); if (!STILL || !BG.W) requestAnimationFrame(bgLoop); }

/* ---------------- shape-wipe transition ---------------- */
const wipe = $('#wipe'), wx = wipe.getContext('2d'); let wiping = null;
function sizeWipe(){ const r = stage.getBoundingClientRect(); const dpr = Math.min(2, devicePixelRatio || 1); wipe.width = Math.round(r.width * dpr); wipe.height = Math.round(r.height * dpr); wx.setTransform(dpr, 0, 0, dpr, 0, 0); }
window.addEventListener('resize', sizeWipe);
function startWipe(x, y, color){ if (RM || STILL) return; sizeWipe(); wiping = { t0: performance.now(), x, y, color, swapped: false }; }
function drawWipe(now, swap){
  if (!wiping) return; const r = stage.getBoundingClientRect(); const W = r.width, H = r.height;
  const e = (now - wiping.t0) / 640; const maxR = Math.hypot(Math.max(wiping.x, W - wiping.x), Math.max(wiping.y, H - wiping.y)) * 1.15;
  wx.clearRect(0, 0, W, H);
  if (e >= 1) { wiping = null; return; }
  if (e < .4) { const p = e / .4, k = p * p * p; blobPath(wx, wiping.x, wiping.y, Math.max(1, maxR * k), now / 300, 2, 0); wx.fillStyle = wiping.color; wx.fill(); }
  else { if (!wiping.swapped) { wiping.swapped = true; swap && swap(); }
    const p = (e - .4) / .6, k = 1 - Math.pow(1 - p, 4);
    wx.fillStyle = wiping.color; wx.fillRect(0, 0, W, H);
    wx.globalCompositeOperation = 'destination-out'; blobPath(wx, wiping.x, wiping.y, Math.max(1, maxR * k), now / 300, 2, 0); wx.fill(); wx.globalCompositeOperation = 'source-over';
    // accent rim
    wx.strokeStyle = 'rgba(255,255,255,.35)'; wx.lineWidth = 3 * (1 - p); blobPath(wx, wiping.x, wiping.y, Math.max(1, maxR * k), now / 300, 2, 0); wx.stroke(); }
}

/* ---------------- kinetic type ---------------- */
let charCounter = 0;
function splitKinetic(root){
  charCounter = 0;
  root.querySelectorAll('h1,h2,.persona').forEach(h => { h.classList.add('kin'); splitNode(h); });
}
function splitNode(node){
  Array.from(node.childNodes).forEach(ch => {
    if (ch.nodeType === 3) {
      const frag = document.createDocumentFragment();
      ch.textContent.split(/(\s+)/).forEach(tok => { if (!tok) return; if (/^\s+$/.test(tok)) { frag.appendChild(document.createTextNode(' ')); return; }
        const w = document.createElement('span'); w.className = 'kw';
        Array.from(tok).forEach(ltr => { const m = document.createElement('span'); m.className = 'kl'; const c = document.createElement('span'); c.className = 'kc'; c.dataset.c = charCounter++; c.textContent = ltr; m.appendChild(c); w.appendChild(m); });
        frag.appendChild(w); });
      node.replaceChild(frag, ch);
    } else if (ch.nodeType === 1 && !ch.classList.contains('kw')) splitNode(ch);
  });
}
function markWave(root){ root.querySelectorAll('.grad .kw, .persona .kw').forEach(w => w.classList.add('wave')); }
function relaxWords(root){
  root.querySelectorAll('h1, h2, .persona').forEach(h => {
    h.querySelectorAll('.kw').forEach(w => {
      w.classList.remove('break');
      if (w.scrollWidth > h.clientWidth + 1) w.classList.add('break');
    });
  });
}


/* personality engine: every trait is computed from the data */
function personality(d){
  const t = d.totals, b = d.busiest, traits = [];
  const peak = b.peakHour;
  let name, tag;
  if (t.botsOnBox >= 25) { name = 'The Fleet Admiral'; tag = 'Why use one bot when you can run a whole crew?'; }
  else if (peak >= 22 || peak < 5) { name = 'The Midnight Builder'; tag = 'Your best ideas clock in after dark.'; }
  else if (peak < 9) { name = 'The Early Shipper'; tag = 'You start the day before most people start coffee.'; }
  else if (t.longestStreakDays >= 30) { name = 'The Streak Keeper'; tag = 'Showing up every day is your superpower.'; }
  else { name = 'The Copilot'; tag = 'Steady hands on the wheel, every week.'; }

  if (t.botsOnBox >= 10) traits.push('You kept <b>' + fmt(t.botsOnBox) + ' bots</b> on the team, about ' + t.avgBotsPerActiveDay + ' of them on a typical active day.');
  if (t.longestStreakDays >= 7) traits.push('Your longest streak ran <b>' + t.longestStreakDays + ' days</b> in a row, ' + dateLabel(t.longestStreakFrom) + ' to ' + dateLabel(t.longestStreakTo) + '.');
  const top = d.bots && d.bots[0];
  if (top) { const share = Math.round(100 * top.messages / Math.max(1, t.messages)); traits.push('<b>' + esc(top.name) + '</b> was your home base, with ' + share + '% of all messages.'); }
  const phrase = (d.phrases || [])[0];
  if (phrase && phrase.count >= 5) traits.push('Your refrain was <b>\u201c' + esc(phrase.text) + '\u201d</b>, sent ' + fmt(phrase.count) + ' times.');
  if (t.lateNightUserMessages >= 20) traits.push('<b>' + fmt(t.lateNightUserMessages) + '</b> of your messages landed between midnight and 5 AM.');
  if (t.weekendSharePct <= 25) traits.push('Weekends stayed mostly yours: only <b>' + t.weekendSharePct + '%</b> of your messages came on Saturday or Sunday.');
  traits.push('<b>' + esc(b.weekday) + 's</b> were your busiest day, and you peaked around <b>' + hourLabel(peak) + '</b>.');
  const customPersona = window.WrappedSettings && WrappedSettings.get().personality.trim();
  if (customPersona) name = customPersona;
  return { name, tag, traits: traits.slice(0, 5) };
}

function countUp(el){
  const paint = n => (el.dataset.hours && window.WrappedSettings) ? WrappedSettings.formatHours(n) : fmt(Math.round(n));
  if (STILL) { el.textContent = paint(Number(el.dataset.count)); return; }
  const target = Number(el.dataset.count); if (!isFinite(target)) return;
  const dur = RM ? 1 : 1300, t0 = performance.now();
  const step = now => { const p = Math.min(1, (now - t0) / dur); const e = 1 - Math.pow(1 - p, 3); el.textContent = paint(target * e); if (p < 1 && el.isConnected) requestAnimationFrame(step); };
  el.textContent = '0'; requestAnimationFrame(step);
}
function rankRow(n, name, val, max){ return '<div style="--k:' + n + '" class="rrow ' + (n===1 ? 'top' : '') + '"><div class="n">' + n + '</div><div class="name">' + esc(name) + '<div class="track"><i class="fill" style="--w:' + Math.max(4, Math.round(100*val/Math.max(1,max))) + '%"></i></div></div><div class="val">' + fmt(val) + '</div></div>'; }
function bars(el, items, hl){
  if (!el) return;
  const max = Math.max(1, ...items.map(i => i.value));
  el.innerHTML = items.map((i, k) => '<div class="bar ' + ((hl && i.label === hl) ? 'hl' : '') + '"><b>' + (i.value ? fmt(i.value) : '') + '</b><i style="--h:' + Math.max(2, Math.round(82 * i.value / max)) + '%;--k:' + k + ';--bh:' + (i.value / max).toFixed(2) + '"></i><span>' + esc(i.label) + '</span></div>').join('');
}
function drawClock(cv, hours, peak){
  if (!cv) return; const ctx = cv.getContext('2d'); const W = cv.width;
  const cx = W/2, cy = W/2;
  const max = Math.max(1, ...hours.map(h => h.userMessages));
  const t0 = performance.now();
  const frame = now => {
    const p = Math.min(1, (now - t0)/1100), e = 1 - Math.pow(1-p, 3);
    ctx.clearRect(0,0,W,W);
    ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 2;
    [0.42, 0.97].forEach(r => { ctx.beginPath(); ctx.arc(cx, cy, r*W/2, 0, Math.PI*2); ctx.stroke(); });
    hours.forEach(h => {
      const a0 = (h.hour / 24) * Math.PI * 2 - Math.PI/2, a1 = ((h.hour + 0.78) / 24) * Math.PI * 2 - Math.PI/2;
      const r0 = W*0.21, r1 = r0 + (W*0.27) * (h.userMessages / max) * e;
      ctx.beginPath(); ctx.arc(cx, cy, r1, a0, a1); ctx.arc(cx, cy, r0, a1, a0, true); ctx.closePath();
      ctx.fillStyle = h.hour === peak ? '#ffc857' : 'rgba(0,224,198,.85)'; ctx.fill();
    });
    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 24px "Albert Sans", sans-serif';
    ctx.fillText('12 AM', cx, cy - W*0.1); ctx.fillText('12 PM', cx, cy + W*0.1);
    if (p < 1 && cv.isConnected) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
/* slide builders: slides whose data is missing are skipped */
function buildSlides(d){
  const t = d.totals, b = d.busiest, out = [];
  const yr = d.year;
  const rawName = (window.WrappedSettings && WrappedSettings.displayName(d)) || (d.owner && d.owner.name) || 'Your';
  const who = esc(rawName);
  const customTitle = window.WrappedSettings && WrappedSettings.get().title.trim();
  const headline = customTitle ? esc(customTitle) : (who + '\'s<br><span class="grad">Grok Bot</span><br>Wrapped');
  const cov = d.coverage || {};
  out.push({ id:'intro', html:
    '<div class="kicker rise" style="--i:0">' + esc(cov.from ? dateLabel(cov.from) + ' – ' + dateLabel(cov.to) + ', ' + yr : yr) + '</div>' +
    '<h1 class="rise" style="--i:1">' + headline + '</h1>' +
    '<p class="lead rise" style="--i:2">A year of bots, builds and wins, told in numbers.</p>' +
    '<p class="sub rise" style="--i:3">Tap the right side to continue &rarr;</p>' });

  out.push({ id:'crew', html:
    '<div class="kicker rise">Your crew</div>' +
    '<div class="hero pop" data-count="' + t.botsOnBox + '">0</div>' +
    '<p class="lead rise" style="--i:2">bots on your team this year</p>' +
    '<div class="chart" id="newbots"></div>' +
    '<p class="sub rise" style="--i:3">' + fmt(t.botsWithHistory) + ' of them have chat history. Bars: new teammates by month.</p>',
    after(){ bars($('#newbots', slidesEl), (d.newBotsByMonth||[]).map(m => ({label:m.month, value:m.count}))); } });

  const top = (d.bots || []).slice(0, 5);
  if (top.length >= 3) out.push({ id:'topbots', html:
    '<div class="kicker rise">Top bots</div>' +
    '<h2 class="rise" style="--i:1">Your most-used teammates</h2>' +
    '<div class="podium">' +
      [1,0,2].map(k => '<div class="pod p' + (k+1) + '"><div class="nm">' + esc(top[k].name) + '</div><div class="ct">' + fmt(top[k].messages) + ' msgs</div><div class="col" style="height:' + (k===0?'150px':k===1?'110px':'84px') + ';--i:' + k + '">' + (k+1) + '</div></div>').join('') +
    '</div>' +
    '<div class="rank">' + top.slice(3).map((x,i) => rankRow(i+4, x.name, x.messages, top[0].messages)).join('') + '</div>' +
    '<p class="sub rise" style="--i:4">Ranked by messages exchanged, yours and theirs.</p>' });

  out.push({ id:'messages', html:
    '<div class="kicker rise">The conversation</div>' +
    '<div class="hero pop" data-count="' + t.messages + '">0</div>' +
    '<p class="lead rise" style="--i:2">messages went back and forth</p>' +
    '<div class="cards rise" style="--i:3">' +
      '<div class="card"><div class="v">' + fmt(t.userMessages) + '</div><div class="l">messages from you</div></div>' +
      '<div class="card"><div class="v">' + fmt(t.botMessages) + '</div><div class="l">replies from your bots</div></div>' +
      '<div class="card"><div class="v">' + fmt(t.userWords) + '</div><div class="l">words you typed</div></div>' +
      '<div class="card"><div class="v">' + fmt(t.userActiveDays) + '</div><div class="l">days you checked in</div></div>' +
    '</div>' });

  if (t.longestStreakDays) out.push({ id:'streak', html:
    '<div class="kicker rise">Consistency</div>' +
    '<div class="hero pop" data-count="' + t.longestStreakDays + '">0</div>' +
    '<p class="lead rise" style="--i:2">days in a row with your bots</p>' +
    '<p class="sub rise" style="--i:3">' + dateLabel(t.longestStreakFrom) + ' to ' + dateLabel(t.longestStreakTo) + (t.longestStreakTo === cov.to ? ', and still going' : '') + '.</p>' +
    '<div class="chips rise" style="--i:4"><span class="chip"><b>' + fmt(t.activeDays) + '</b> active days total</span><span class="chip"><b>' + fmt(t.lateNightUserMessages) + '</b> messages after midnight</span></div>' });

  if (d.projects && d.projects.length) out.push({ id:'projects', html:
    '<div class="kicker rise">Top projects</div>' +
    '<h2 class="rise" style="--i:1">What you built together</h2>' +
    '<div class="plist">' + d.projects.slice(0,6).map((p,i) =>
      '<div class="prow rise" style="--i:' + (i+2) + '"><div class="st grad">' + esc(p.stat || '') + '</div><div><div class="pn">' + esc(p.name) + '</div><div class="pd">' + esc(p.statLabel ? p.statLabel + ' · ' : '') + (p.bots||[]).slice(0,3).map(esc).join(', ') + '</div></div></div>').join('') + '</div>' });

  if (d.wins && d.wins.length) out.push({ id:'wins', html:
    '<div class="kicker rise">Biggest wins</div>' +
    '<h2 class="rise" style="--i:1">Receipts from the year</h2>' +
    '<div class="wins">' + d.wins.slice(0,6).map((w,i) =>
      '<div class="win rise" style="--i:' + (i+2) + '"><div class="v grad">' + esc(w.value) + '</div><div><div class="l">' + esc(w.label) + '</div><div class="d">' + esc(w.detail || '') + '</div></div></div>').join('') + '</div>' });

  if (d.github && d.github.authoredMerged) { const g = d.github; out.push({ id:'github', html:
    '<div class="kicker rise">On GitHub</div>' +
    '<div class="hero small pop" data-count="' + g.authoredMerged + '">0</div>' +
    '<p class="lead rise" style="--i:2">pull requests you authored were merged in ' + yr + '</p>' +
    '<div class="chart" id="ghmonths"></div>' +
    '<div class="chips rise" style="--i:3">' + (g.dependabotMergedInOwnedRepos ? '<span class="chip"><b>' + fmt(g.dependabotMergedInOwnedRepos) + '</b> Dependabot updates merged</span>' : '') + (g.topRepo ? '<span class="chip">Top repo: <b>' + esc(g.topRepo.name) + '</b> (' + fmt(g.topRepo.merged) + (g.topRepo.note && /^at least/.test(g.topRepo.note) ? '+' : '') + ')</span>' : '') + '</div>',
    after(){ bars($('#ghmonths', slidesEl), (g.authoredMergedByMonth||[]).map(m => ({label:m.month, value:m.count}))); } }); }

  out.push({ id:'rhythm', html:
    '<div class="kicker rise">Your rhythm</div>' +
    '<h2 class="rise" style="--i:1">' + esc(monthName(b.monthByUserMessages)) + ' was your biggest month</h2>' +
    '<div class="chart" id="months"></div>' +
    '<div class="kicker rise" style="--i:2;margin-top:2%">Your messages by weekday</div>' +
    '<div class="chart" id="weekdays" style="height:16%;min-height:80px"></div>',
    after(){
      bars($('#months', slidesEl), d.months.map(m => ({label:m.month, value:m.userMessages})), b.monthByUserMessages);
      bars($('#weekdays', slidesEl), d.weekdays.map(w => ({label:w.day, value:w.userMessages})), b.weekday);
    } });

  out.push({ id:'busiest', html:
    '<div class="kicker rise">Busiest day</div>' +
    '<h2 class="rise" style="--i:1">' + esc(dateLong(b.dayByUserMessages.date)) + '</h2>' +
    '<div class="hero small pop" data-count="' + b.dayByUserMessages.userMessages + '">0</div>' +
    '<p class="lead rise" style="--i:2">messages from you in one day</p>' +
    '<div class="chips rise" style="--i:3">' + (b.dayByUserMessages.topBots||[]).map(x => '<span class="chip">' + esc(x) + '</span>').join('') + '</div>' +
    '<div class="cards rise" style="--i:4">' +
      '<div class="card"><div class="v">' + hourLabel(b.peakHour) + '</div><div class="l">your peak hour</div></div>' +
      '<div class="card"><div class="v">' + fmt(b.mostBotsInOneDay.bots) + '</div><div class="l">different bots in one day (' + dateLabel(b.mostBotsInOneDay.date) + ')</div></div>' +
    '</div>' });

  out.push({ id:'clock', html:
    '<div class="kicker rise">Around the clock</div>' +
    '<h2 class="rise" style="--i:1">When you show up</h2>' +
    '<div class="clock rise" style="--i:2"><canvas id="clockcv" width="520" height="520" style="width:100%;height:100%"></canvas></div>' +
    '<div class="cards rise" style="--i:3">' +
      '<div class="card"><div class="v">' + hourLabel(b.peakHour) + '</div><div class="l">peak hour</div></div>' +
      '<div class="card"><div class="v">' + fmt(t.lateNightUserMessages) + '</div><div class="l">messages from midnight to 5 AM</div></div>' +
    '</div>', after(){ drawClock($('#clockcv', slidesEl), d.hours || [], b.peakHour); } });

  if (d.phrases && d.phrases.length) out.push({ id:'phrases', html:
    '<div class="kicker rise">Your catchphrases</div>' +
    '<h2 class="rise" style="--i:1">Short, and to the point</h2>' +
    '<div class="rank">' + d.phrases.slice(0,6).map((p,i) => rankRow(i+1, '\u201c' + p.text + '\u201d', p.count, d.phrases[0].count)).join('') + '</div>' +
    '<p class="sub rise" style="--i:3">Your most repeated short messages.</p>' });

  if (d.moments && d.moments.length) out.push({ id:'moments', html:
    '<div class="kicker rise">Memorable moments</div>' +
    '<h2 class="rise" style="--i:1">Remember when&hellip;</h2>' +
    '<div class="plist">' + d.moments.slice(0,4).map((m,i) =>
      '<div class="prow rise" style="--i:' + (i+2) + '"><div class="st" style="font-size:clamp(12px,3vw,15px);min-width:56px">' + esc(m.date || '') + '</div><div><div class="pn">' + esc(m.title) + '</div><div class="pd">' + esc(m.text) + '</div></div></div>').join('') + '</div>' });

  const P = personality(d);
  out.push({ id:'persona', html:
    '<div class="kicker rise">Your Grok Bot personality</div>' +
    '<div class="persona pop grad">' + esc(P.name) + '</div>' +
    '<p class="lead rise" style="--i:2">' + esc(P.tag) + '</p>' +
    '<div class="traits">' + P.traits.map((x,i) => '<div class="trait rise" style="--i:' + (i+3) + '"><i></i><span>' + x + '</span></div>').join('') + '</div>' });

  const saved = window.WrappedSettings && WrappedSettings.savingsView(d);
  if (saved) {
    const maxH = Math.max(1, ...saved.rows.map(r => r.hours));
    const bars = saved.rows.map((r, i) =>
      '<div class="sbar rise" style="--i:' + (i + 3) + '"><div class="sbar-top"><span>' + esc(r.label) + '</span><b>' + WrappedSettings.formatHours(r.hours) + ' h</b></div><i style="--w:' + Math.max(4, Math.round(100 * r.hours / maxH)) + '%"></i><span class="sbar-meta">' + fmt(r.count) + ' × ' + r.minutesEach + ' min</span></div>'
    ).join('');
    const money = saved.money
      ? '<div class="cards rise" style="--i:6"><div class="card"><div class="v">' + esc(WrappedSettings.formatMoney(saved.money.amount, saved.money.currency)) + '</div><div class="l">estimated value</div></div>' +
        saved.money.breakdown.slice(0, 3).map(row => '<div class="card"><div class="v">' + esc(WrappedSettings.formatMoney(row.amount, saved.money.currency)) + '</div><div class="l">' + esc(row.label) + '</div></div>').join('') + '</div>'
      : '';
    const assumptions = saved.assumptions.length ? saved.assumptions.map(esc).join(' ') : 'Counted items times the minutes you assign to each one.';
    out.push({ id:'savings', html:
      '<div class="kicker rise">Estimate</div>' +
      '<h2 class="rise" style="--i:1">' + (saved.money ? 'Time and money saved' : 'Time saved') + '</h2>' +
      (saved.hours > 0 ? '<div class="hero small pop" data-count="' + saved.hours + '" data-hours="1">0</div><p class="lead rise" style="--i:2">hours saved, an estimate</p>' : '') +
      (bars ? '<div class="sbars">' + bars + '</div>' : '') +
      money +
      '<p class="estimate rise" style="--i:8"><b>How we estimated</b>' + assumptions + '</p>' });
  }

  out.push({ id:'summary', summary:true, html: summaryHTML(d, P) });
  return out;
}
function summaryHTML(d, P){
  const t = d.totals, g = d.github || {};
  const cells = (window.WrappedSettings && WrappedSettings.summaryPairs(d, fmt)) || [
    [fmt(t.botsOnBox), 'bots on the team'],
    [fmt(t.messages), 'messages exchanged'],
    [fmt(t.userMessages), 'messages from you'],
    [fmt(t.longestStreakDays) + ' days', 'longest streak'],
    g.authoredMerged ? [fmt(g.authoredMerged), 'PRs merged on GitHub'] : [fmt(t.userWords), 'words typed'],
    g.dependabotMergedInOwnedRepos ? [fmt(g.dependabotMergedInOwnedRepos), 'Dependabot updates merged'] : [fmt(t.activeDays), 'active days'],
  ];
  const shown = (window.WrappedSettings && WrappedSettings.displayName(d)) || d.owner.name;
  const product = (window.WrappedSettings && WrappedSettings.productTitle()) || 'Grok Bot Wrapped';
  return '<div class="kicker rise">' + esc(shown) + '\'s ' + d.year + ' · ' + esc(dateLabel(d.coverage.from)) + ' – ' + esc(dateLabel(d.coverage.to)) + '</div>' +
    '<h2 class="rise" style="--i:1">' + esc(product) + '</h2>' +
    '<div class="persona pop grad" style="font-size:clamp(32px,9cqw,64px)">' + esc(P.name) + '</div>' +
    '<div class="summary">' + cells.map((c,i) => '<div class="card rise" style="--i:' + (i+2) + '"><div class="v">' + c[0] + '</div><div class="l">' + c[1] + '</div></div>').join('') + '</div>' +
    '<div class="chips rise" style="--i:8">' + (d.bots||[]).slice(0,3).map((b,i) => '<span class="chip">#' + (i+1) + ' ' + esc(b.name) + '</span>').join('') + '</div>' +
    '<p class="foot rise" style="--i:9">' + esc(d.coverage.note || '') + '</p>';
}
/* ---------------- rendering & navigation (beat-synced) ---------------- */
let pendingSwap = null, autoQueued = false, riserPlayed = false, lastTap = { x: null, y: null };
function render(){
  slidesEl.innerHTML = slides.map((s,i) => '<section class="slide" data-id="' + s.id + '" data-i="' + i + '"><div class="echo" aria-hidden="true">' + String(i+1).padStart(2,'0') + '</div>' + s.html + '</section>').join('');
  prog.innerHTML = slides.map(() => '<span><i></i></span>').join('');
  const shown = (window.WrappedSettings && WrappedSettings.displayName(D)) || (D.owner && D.owner.name) || '';
  const product = (window.WrappedSettings && WrappedSettings.productTitle()) || 'Grok Bot Wrapped';
  $('#brandtxt').textContent = product + ' ' + D.year;
  $('#gatekick').textContent = (shown ? shown + "'s " : '') + product + ' ' + D.year;
  document.title = (shown ? shown + "'s " : '') + product + ' ' + D.year;
  const tk = 'Grok Bot Wrapped ' + D.year + '  &#10022;  ' + fmt(D.totals.messages) + ' messages  &#10022;  ' + fmt(D.totals.botsOnBox) + ' bots  &#10022;  soundtrack generated live in your browser  &#10022;  ';
  $('#tickertxt').innerHTML = tk + tk + tk + tk;
  go(0, { instant: true });
}
function activate(i, from){
  idx = i;
  const els = slidesEl.querySelectorAll('.slide');
  els.forEach((el, k) => {
    if (k === idx) { el.classList.remove('leaving', 'settled'); el.innerHTML = '<div class="echo" aria-hidden="true">' + String(k+1).padStart(2,'0') + '</div>' + slides[k].html; el.classList.add('active'); }
    else if (k === from && from !== idx && !RM && !STILL) { el.classList.remove('active'); el.classList.add('leaving'); setTimeout(() => el.classList.remove('leaving'), 260); }
    else { el.classList.remove('active', 'leaving'); }
  });
  prog.querySelectorAll('span').forEach((s,k) => { s.classList.toggle('done', k < idx); s.classList.toggle('cur', k === idx); s.querySelector('i').style.width = k < idx ? '100%' : '0'; });
  setTheme(slides[idx].id, idx, from !== idx);
  const cur = els[idx];
  cur.querySelectorAll('.prow,.win,.card,.chip,.trait').forEach((el, k) => { if (!el.style.getPropertyValue('--k')) el.style.setProperty('--k', String(k % 8)); });
  splitKinetic(cur); markWave(cur); relaxWords(cur);
  cur.querySelectorAll('[data-count]').forEach(el => { el.style.setProperty('--len', String(fmt(Number(el.dataset.count)).length)); countUp(el); });
  if (slides[idx].after) slides[idx].after();
  if (STILL || RM) cur.classList.add('settled'); else setTimeout(() => cur.classList.add('settled'), 1500);
  const id = slides[idx].id;
  if (['persona','summary','wins'].includes(id) && !STILL && !RM) burst();
  const status = $('#status');
  if (status) {
    const kick = cur.querySelector('.kicker');
    const heading = cur.querySelector('h1, h2, .hero, .persona');
    status.textContent = 'Slide ' + (idx + 1) + ' of ' + slides.length + '. ' + (kick ? kick.textContent + '. ' : '') + (heading ? heading.textContent : '');
  }
  if (prog) { prog.setAttribute('aria-valuemax', String(slides.length)); prog.setAttribute('aria-valuenow', String(idx + 1)); }
  Audio.setSlide(id);
  if (from !== idx && started) { Audio.transition('cut'); if (['persona','summary','wins'].includes(id)) setTimeout(() => Audio.reveal(true), 700); else if (cur.querySelector('.hero')) setTimeout(() => Audio.reveal(false), 1300); }
  elapsed = 0; lastTick = performance.now(); autoQueued = false; riserPlayed = false;
}
function go(i, opts={}){
  i = Math.max(0, Math.min(slides.length - 1, i));
  const from = idx;
  if (opts.instant || RM || STILL || !slidesEl.querySelector('.slide.active') || i === from) { activate(i, opts.instant ? i : from); return; }
  const r = stage.getBoundingClientRect();
  const x = lastTap.x != null ? lastTap.x : r.width / 2, y = lastTap.y != null ? lastTap.y : r.height / 2; lastTap = { x: null, y: null };
  const th = themeFor(slides[i].id, i);
  if (pendingSwap) { pendingSwap(); pendingSwap = null; }
  startWipe(x, y, th.accent);
  if (!wiping) { activate(i, from); return; }
  // Keep the current slide solid until the wipe is opaque, then reveal the next one.
  pendingSwap = () => { pendingSwap = null; activate(i, from); };
  setTimeout(() => { if (pendingSwap) { pendingSwap(); } }, 300);
}
const next = () => { if (idx < slides.length - 1) go(idx + 1); else { playing = false; updatePlayBtn(); } };
const prev = () => go(idx - 1);
let riserArmed = false;
function tick(now){
  const dt = now - lastTick; lastTick = now;
  if (playing && slides.length && !gateOpen) {
    elapsed += dt;
    const bar = prog.children[idx] && prog.children[idx].querySelector('i');
    if (bar) bar.style.width = Math.min(100, 100 * elapsed / SLIDE_MS) + '%';
    if (elapsed >= SLIDE_MS - 480 && !riserPlayed && idx < slides.length - 1) { riserPlayed = true; if (Audio.ready && !Audio.muted) Audio.riser(Audio.ctx.currentTime + .02, .45); }
    if (elapsed >= SLIDE_MS) {
      if (idx < slides.length - 1) {
        // quantize the cut to the next beat of the shared clock
        if (!autoQueued) { autoQueued = true; autoAtBeat = Math.ceil(Audio.getBeat() - 0.001); }
        if (Audio.getBeat() >= autoAtBeat) next();
      } else { playing = false; updatePlayBtn(); if (bar) bar.style.width = '100%'; }
    }
  }
  drawWipe(now, () => { if (pendingSwap) pendingSwap(); });
  if (!STILL) requestAnimationFrame(tick);
}
let autoAtBeat = 0;
function updatePlayBtn(){ $('#playpause').innerHTML = playing ? '&#10074;&#10074;' : '&#9654;'; $('#playpause').setAttribute('aria-label', playing ? 'Pause' : 'Play'); }
function updateMuteBtn(){ const b = $('#mutebtn'); const on = Audio.ready && !Audio.muted; b.classList.toggle('off', !on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on'); }
requestAnimationFrame(tick);

/* gate: audio may only start from a user gesture */
function startShow(withSound){
  if (started) return; started = true;
  if (window.WrappedSettings && WrappedSettings.get().sound === false) withSound = false;
  if (Audio.init()) { try { Audio.ctx.resume(); } catch(e){} Audio.startClock(); Audio.setSlide(slides[idx] ? slides[idx].id : 'intro'); Audio.setMuted(!withSound); }
  if (!withSound) Audio.muted = true;
  updateMuteBtn();
  $('#gate').classList.add('gone'); gateOpen = false;
  playing = true; updatePlayBtn();
  go(0, { instant: true });
  if (withSound) setTimeout(() => Audio.reveal(true), 250);
}
$('#gateplay').addEventListener('click', e => { e.stopPropagation(); startShow(true); });
$('#gatemute').addEventListener('click', e => { e.stopPropagation(); startShow(false); });
$('#gate').addEventListener('click', () => startShow(true));
$('#mutebtn').addEventListener('click', () => {
  if (!Audio.ready && Audio.init()) { Audio.ctx.resume(); Audio.startClock(); Audio.setSlide(slides[idx].id); }
  if (!started) { started = true; gateOpen = false; $('#gate').classList.add('gone'); playing = true; updatePlayBtn(); }
  Audio.setMuted(!Audio.muted);
});

/* confetti */
const fx = $('#fx'); const fxc = fx.getContext('2d'); let parts = [];
function sizeFx(){ const r = stage.getBoundingClientRect(); fx.width = r.width * devicePixelRatio; fx.height = r.height * devicePixelRatio; fx.style.width = r.width + 'px'; fx.style.height = r.height + 'px'; fxc.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0); sizeBg(); sizeWipe(); if (BG.W) drawBg(performance.now()); }
window.addEventListener('resize', () => { sizeFx(); const cur = slidesEl.querySelector('.slide.active'); if (cur) relaxWords(cur); });
function burst(){
  sizeFx(); const r = stage.getBoundingClientRect();
  const acc = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#ffd23f';
  const cols = [acc, '#ffffff', '#ffd23f', '#5eead4', '#ff3fa4', acc];
  for (let i = 0; i < 150; i++) parts.push({ x: r.width/2 + (Math.random()-.5)*r.width*.5, y: r.height*.4, vx: (Math.random()-.5)*10, vy: -Math.random()*12 - 3, g: .28 + Math.random()*.1, s: 5 + Math.random()*7, rot: Math.random()*6, vr: (Math.random()-.5)*.3, c: cols[i % cols.length], life: 1, round: i % 3 === 0 });
}
function fxTick(){
  const r = stage.getBoundingClientRect(); fxc.clearRect(0, 0, r.width, r.height);
  parts = parts.filter(p => p.life > 0 && p.y < r.height + 20);
  for (const p of parts) { p.vy += p.g; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life -= .006;
    fxc.save(); fxc.translate(p.x, p.y); fxc.rotate(p.rot); fxc.globalAlpha = Math.max(0, p.life); fxc.fillStyle = p.c; if (p.round) { fxc.beginPath(); fxc.arc(0, 0, p.s/3, 0, Math.PI*2); fxc.fill(); } else fxc.fillRect(-p.s/2, -p.s/4, p.s, p.s/2); fxc.restore(); }
  if (!STILL || parts.length) requestAnimationFrame(fxTick);
}
if (!STILL) requestAnimationFrame(fxTick);

/* input */
const tapAt = e => { const r = stage.getBoundingClientRect(); lastTap = { x: e.clientX - r.left, y: e.clientY - r.top }; };
$('#tzr').addEventListener('click', e => { if (gateOpen) return; if (!held) { tapAt(e); next(); } });
$('#tzl').addEventListener('click', e => { if (gateOpen) return; if (!held) { tapAt(e); prev(); } });
$('#next').addEventListener('click', () => { if (!gateOpen) next(); });
$('#prev').addEventListener('click', () => { if (!gateOpen) prev(); });
$('#playpause').addEventListener('click', () => { if (gateOpen) return; playing = !playing; updatePlayBtn(); });
const moreBtn = $('#morebtn'), actionMenu = $('#actionmenu');
if (moreBtn && actionMenu) {
  moreBtn.addEventListener('click', e => {
    e.stopPropagation();
    const open = actionMenu.classList.toggle('open');
    moreBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  document.addEventListener('click', e => {
    if (e.target.closest && e.target.closest('#actionmenu')) return;
    actionMenu.classList.remove('open');
    moreBtn.setAttribute('aria-expanded', 'false');
  });
}
let holdT = null, held = false, wasPlaying = true;
stage.addEventListener('pointerdown', e => { if (e.target.closest('button') || gateOpen) return; held = false; holdT = setTimeout(() => { held = true; wasPlaying = playing; playing = false; updatePlayBtn(); if (Audio.ready) Audio.music.gain.setTargetAtTime(.4, Audio.ctx.currentTime, .1); }, 300); });
const release = () => { clearTimeout(holdT); if (held) { playing = wasPlaying; updatePlayBtn(); if (Audio.ready) Audio.music.gain.setTargetAtTime(.9, Audio.ctx.currentTime, .15); setTimeout(() => { held = false; }, 60); } };
stage.addEventListener('pointerup', release);
stage.addEventListener('pointercancel', release);
let sx = null;
stage.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, {passive:true});
stage.addEventListener('touchend', e => { if (sx == null || gateOpen) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 50) { held = true; dx < 0 ? next() : prev(); setTimeout(() => { held = false; }, 60); } }, {passive:true});
window.addEventListener('keydown', e => {
  if (gateOpen && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); startShow(true); return; }
  if (gateOpen) return;
  if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); next(); }
  else if (e.key === 'ArrowLeft') prev();
  else if (e.key === 'p') { playing = !playing; updatePlayBtn(); }
  else if (e.key === 'm') $('#mutebtn').click();
  else if (e.key === 's') saveSlide(idx);
});
/* share cards: draw any slide to a 1080x1920 PNG, fully client-side */
function rr(ctx, x, y, w, h, r){ r = Math.min(r, w/2, h/2); ctx.beginPath(); ctx.moveTo(x+r, y); ctx.arcTo(x+w, y, x+w, y+h, r); ctx.arcTo(x+w, y+h, x, y+h, r); ctx.arcTo(x, y+h, x, y, r); ctx.arcTo(x, y, x+w, y, r); ctx.closePath(); }
function wrap(ctx, text, maxW){
  const pieces = [];
  String(text).split(/\s+/).forEach(word => {
    if (!word) return;
    if (ctx.measureText(word).width <= maxW) { pieces.push(word); return; }
    let buf = '';
    for (const ch of word) {
      const next = buf + ch;
      if (buf && ctx.measureText(next).width > maxW) { pieces.push(buf); buf = ch; }
      else buf = next;
    }
    if (buf) pieces.push(buf);
  });
  const lines = []; let line = '';
  pieces.forEach(word => { const t = line ? line + ' ' + word : word; if (line && ctx.measureText(t).width > maxW) { lines.push(line); line = word; } else line = t; });
  if (line) lines.push(line);
  return lines;
}
function fitText(ctx, text, maxW, startPx, family){ let px = startPx; do { ctx.font = '800 ' + px + 'px ' + family; if (ctx.measureText(text).width <= maxW) break; px -= 4; } while (px > 22); return px; }
const DISP = '"Unbounded","Archivo Black","Arial Black",sans-serif', BODY = '"Albert Sans",system-ui,sans-serif';

function m0summary(s){ return !!s.summary; }
function cardModel(d, s){
  const t = d.totals, b = d.busiest, g = d.github || {}, P = personality(d);
  switch (s.id) {
    case 'intro': return { kicker: dateLabel(d.coverage.from) + ' – ' + dateLabel(d.coverage.to) + ', ' + d.year, title: [(d.owner.name || 'Your') + "'s", 'Grok Bot', 'Wrapped'], lead: 'A year of bots, builds and wins, told in numbers.' };
    case 'crew': return { kicker: 'Your crew', hero: fmt(t.botsOnBox), lead: 'bots on your team this year', bars: (d.newBotsByMonth||[]).map(m => ({label:m.month, value:m.count})), note: 'New teammates by month' };
    case 'topbots': return { kicker: 'Top bots', title: ['Your most-used', 'teammates'], ranks: d.bots.slice(0,5).map(x => ({name:x.name, value:x.messages})) };
    case 'messages': return { kicker: 'The conversation', hero: fmt(t.messages), lead: 'messages went back and forth', grid: [[fmt(t.userMessages),'messages from you'],[fmt(t.botMessages),'replies from your bots'],[fmt(t.userWords),'words you typed'],[fmt(t.userActiveDays),'days you checked in']] };
    case 'streak': return { kicker: 'Consistency', hero: fmt(t.longestStreakDays), lead: 'days in a row with your bots', note: dateLabel(t.longestStreakFrom) + ' to ' + dateLabel(t.longestStreakTo) };
    case 'projects': return { kicker: 'Top projects', title: ['What you built', 'together'], rows: d.projects.slice(0,6).map(p => ({stat:p.stat, name:p.name, detail:[p.statLabel, (p.bots||[]).slice(0,3).join(', ')].filter(Boolean).join(' · ')})) };
    case 'wins': return { kicker: 'Biggest wins', title: ['Receipts from', 'the year'], wins: d.wins.slice(0,6) };
    case 'github': return { kicker: 'On GitHub', hero: fmt(g.authoredMerged), lead: 'pull requests you authored were merged in ' + d.year, bars: (g.authoredMergedByMonth||[]).map(m => ({label:m.month, value:m.count})), note: g.dependabotMergedInOwnedRepos ? fmt(g.dependabotMergedInOwnedRepos) + ' Dependabot updates merged across your repos' : '' };
    case 'rhythm': return { kicker: 'Your rhythm', title: [monthName(b.monthByUserMessages) + ' was your', 'biggest month'], bars: d.months.map(m => ({label:m.month, value:m.userMessages})), bars2: d.weekdays.map(w => ({label:w.day, value:w.userMessages})), note: 'Your messages by month' };
    case 'busiest': return { kicker: 'Busiest day', title: [dateLong(b.dayByUserMessages.date)], hero: fmt(b.dayByUserMessages.userMessages), lead: 'messages from you in one day', chips: b.dayByUserMessages.topBots };
    case 'clock': return { kicker: 'Around the clock', title: ['When you show up'], clock: d.hours, grid: [[hourLabel(b.peakHour),'peak hour'],[fmt(t.lateNightUserMessages),'messages from midnight to 5 AM']] };
    case 'phrases': return { kicker: 'Your catchphrases', title: ['Short, and to', 'the point'], ranks: d.phrases.slice(0,6).map(p => ({name:'\u201c' + p.text + '\u201d', value:p.count})) };
    case 'moments': return { kicker: 'Memorable moments', title: ['Remember when\u2026'], rows: d.moments.slice(0,4).map(m => ({stat:m.date, name:m.title, detail:m.text})) };
    case 'persona': return { kicker: 'Your Grok Bot personality', persona: P.name, lead: P.tag, traits: P.traits.map(x => x.replace(/<[^>]+>/g, '')) };
    case 'savings': {
      const v = window.WrappedSettings && WrappedSettings.savingsView(d);
      if (!v) return { kicker: 'Estimate', title: ['Time saved'] };
      const footnote = 'How we estimated. ' + (v.assumptions.join(' ') || 'Counted items times the minutes assigned to each one.');
      return {
        kicker: 'Estimate',
        compact: true,
        title: v.money ? ['Time and money', 'saved'] : ['Time saved'],
        hero: v.hours > 0 ? WrappedSettings.formatHours(v.hours) : '',
        lead: v.hours > 0 ? 'hours saved, an estimate' : '',
        rows: v.rows.map(r => ({ stat: WrappedSettings.formatHours(r.hours) + 'h', name: r.label, detail: fmt(r.count) + ' × ' + r.minutesEach + ' min' })),
        chips: v.money ? [WrappedSettings.formatMoney(v.money.amount, v.money.currency) + ' estimated'].concat(v.money.breakdown.slice(0, 3).map(r => WrappedSettings.formatMoney(r.amount, v.money.currency) + ' ' + r.label)) : null,
        footnote: footnote
      };
    }
    default: return { summary: true };
  }
}

async function drawCard(i){
  try { await document.fonts.ready; } catch(e){}
  const s = slides[i], d = D, m = cardModel(d, s);
  const box = (window.WrappedSettings && WrappedSettings.aspectSize()) || { w: 1080, h: 1920 };
  if (box.w !== 1080 || box.h !== 1920) return toneCard(paintShaped(i, s, d, m, box));
  const drift = Number.isFinite(window.__cardTime) ? window.__cardTime : 2;
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1920; const ctx = cv.getContext('2d');
  const th = themeFor(s.id, i); const base = hex(th.base), fld = hex(th.field), acc = hex(th.accent);
  const grd = ctx.createRadialGradient(320, 340, 40, 540, 960, 1500); grd.addColorStop(0, rgba(fld, 1)); grd.addColorStop(.6, rgba(mix(fld, base, .55), 1)); grd.addColorStop(1, rgba(base, 1));
  ctx.fillStyle = rgba(base, 1); ctx.fillRect(0, 0, 1080, 1920);
  ctx.fillStyle = grd; ctx.fillRect(0, 0, 1080, 1920);
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  [[130, 230, 460, acc, .22], [1030, 1760, 540, fld, .55], [860, 380, 280, mix(acc, [255,255,255], .2), .14]].forEach((b, k) => {
    const rg = ctx.createRadialGradient(b[0], b[1], 0, b[0], b[1], b[2] * 1.25); rg.addColorStop(0, rgba(b[3], b[4])); rg.addColorStop(1, rgba(b[3], 0));
    blobPath(ctx, b[0], b[1], b[2], drift + k, i * 1.7 + 1 + k, 0); ctx.fillStyle = rg; ctx.fill(); });
  ctx.restore();
  contours(ctx, 1080, 1920, drift, i * 1.7 + 1, 'rgba(255,255,255,.12)');
  // echo number + accent ring
  ctx.save(); ctx.font = '900 520px ' + DISP; ctx.textAlign = 'right'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.10)';
  ctx.strokeText(String(i+1).padStart(2,'0'), 1040, 560); ctx.restore();
  if (m0summary(s)) { ctx.strokeStyle = rgba(acc, .8); ctx.lineWidth = 4; rr(ctx, 40, 40, 1000, 1840, 56); ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 2; rr(ctx, 58, 58, 964, 1804, 44); ctx.stroke(); }
  ctx.textBaseline = 'alphabetic';
  ctx.font = '800 30px ' + BODY; ctx.textAlign = 'left';
  ctx.fillStyle = th.accent; ctx.beginPath(); ctx.arc(92, 104, 12, 0, Math.PI*2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillText('GROK BOT WRAPPED ' + d.year, 120, 115);
  ctx.textAlign = 'right'; ctx.fillText((i+1) + ' / ' + slides.length, 990, 115); ctx.textAlign = 'left';
  const X = 90, MAXW = 900;
  let y = 300;
  const kicker = txt => { ctx.fillStyle = 'rgba(255,255,255,.78)'; ctx.font = '800 34px ' + BODY; ctx.fillText(String(txt).toUpperCase(), X, y); y += 70; };
  const title = lines => { let px = 104; lines.forEach(l => { px = Math.min(px, fitText(ctx, l, MAXW, 104, DISP)); }); lines.forEach(l => { ctx.font = '800 ' + px + 'px ' + DISP; ctx.fillStyle = '#fff'; ctx.fillText(l, X, y + px*.8); y += px * 1.02; }); y += 30; };
  const hero = txt => { const px = fitText(ctx, txt, MAXW, m.compact ? 168 : 380, DISP); const g2 = ctx.createLinearGradient(0, y, 0, y + px); g2.addColorStop(0, '#fff'); g2.addColorStop(1, 'rgba(255,255,255,.75)'); ctx.font = '800 ' + px + 'px ' + DISP; ctx.fillStyle = g2; ctx.fillText(txt, X, y + px*.82); y += px * .95 + 18; };
  const lead = txt => { ctx.fillStyle = '#fff'; ctx.font = '700 52px ' + BODY; wrap(ctx, txt, MAXW).forEach(l => { ctx.fillText(l, X, y + 40); y += 66; }); y += 20; };
  const note = txt => { if (!txt) return; ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '600 34px ' + BODY; wrap(ctx, txt, MAXW).forEach(l => { ctx.fillText(l, X, y + 30); y += 46; }); y += 10; };
  const grid = cells => { const cw = (MAXW - 28) / 2, ch = 230; cells.forEach((c, k) => { const x = X + (k % 2) * (cw + 28), yy = y + Math.floor(k / 2) * (ch + 28);
      ctx.fillStyle = 'rgba(255,255,255,.12)'; rr(ctx, x, yy, cw, ch, 36); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#fff'; const px = fitText(ctx, c[0], cw - 60, 96, DISP); ctx.font = '800 ' + px + 'px ' + DISP; ctx.fillText(c[0], x + 34, yy + 120);
      ctx.fillStyle = 'rgba(255,255,255,.78)'; ctx.font = '700 32px ' + BODY; ctx.fillText(c[1], x + 34, yy + 180); }); y += Math.ceil(cells.length / 2) * (ch + 28); };
  const bars = (items, h) => { const max = Math.max(1, ...items.map(v => v.value)); const bw = MAXW / items.length; const base = y + h;
    items.forEach((v, k) => { const bh = Math.max(6, (h - 70) * v.value / max); const x = X + k * bw + bw*.15, w = bw*.7;
      const g3 = ctx.createLinearGradient(0, base - bh, 0, base); g3.addColorStop(0, 'rgba(255,255,255,.92)'); g3.addColorStop(1, rgba(fld, 1)); ctx.fillStyle = g3; rr(ctx, x, base - bh, w, bh, 12); ctx.fill();
      ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = '800 28px ' + BODY; if (v.value) ctx.fillText(fmt(v.value), x + w/2, base - bh - 14);
      ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '700 28px ' + BODY; ctx.fillText(v.label, x + w/2, base + 42); ctx.textAlign = 'left'; });
    y = base + 80; };
  const ranks = items => { const max = Math.max(1, ...items.map(v => v.value)); items.forEach((v, k) => { const yy = y + k * 150;
      ctx.fillStyle = '#fff'; ctx.font = '64px ' + DISP; ctx.fillText(String(k+1), X, yy + 60);
      ctx.font = '800 48px ' + BODY; ctx.fillText(v.name, X + 90, yy + 56);
      ctx.fillStyle = 'rgba(255,255,255,.16)'; rr(ctx, X + 90, yy + 80, 640, 22, 11); ctx.fill();
      const g4 = ctx.createLinearGradient(X+90, 0, X+730, 0); if (k===0) { g4.addColorStop(0, th.accent); g4.addColorStop(1, '#ffffff'); } else { g4.addColorStop(0, 'rgba(255,255,255,.85)'); g4.addColorStop(1, rgba(fld, 1)); }
      ctx.fillStyle = g4; rr(ctx, X + 90, yy + 80, Math.max(24, 640 * v.value / max), 22, 11); ctx.fill();
      ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = '800 40px ' + BODY; ctx.fillText(fmt(v.value), X + MAXW, yy + 100); ctx.textAlign = 'left'; }); y += items.length * 150; };
  const chips = list => { const size = m.compact ? 26 : 36, h = m.compact ? 52 : 76, step = m.compact ? 66 : 90; let cxp = X; (list||[]).forEach(c => { ctx.font = '800 ' + size + 'px ' + BODY; const w = ctx.measureText(c).width + (m.compact ? 36 : 56); if (cxp + w > X + MAXW) { cxp = X; y += step; }
      ctx.fillStyle = 'rgba(255,255,255,.14)'; rr(ctx, cxp, y, w, h, h / 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(c, cxp + 18, y + h * .68); cxp += w + 12; }); y += step + 8; };
  const personaText = (txt, start) => { const px = fitText(ctx, txt, MAXW, start, DISP); const gp = ctx.createLinearGradient(X, 0, X + MAXW, 0); gp.addColorStop(0, th.accent); gp.addColorStop(.5, '#ffffff'); gp.addColorStop(1, th.accent);
      ctx.font = '800 ' + px + 'px ' + DISP; ctx.fillStyle = gp; wrap(ctx, txt, MAXW).forEach(l => { ctx.fillText(l, X, y + px*.8); y += px * 1.02; }); y += 40; };

  if (m.summary) {
    const t = d.totals, g = d.github || {}, P = personality(d);
    const shown = (window.WrappedSettings && WrappedSettings.displayName(d)) || d.owner.name || '';
    const product = (window.WrappedSettings && WrappedSettings.productTitle()) || 'Grok Bot Wrapped';
    const pairs = (window.WrappedSettings && WrappedSettings.summaryPairs(d, fmt)) || [
      [fmt(t.botsOnBox),'bots on the team'],[fmt(t.messages),'messages exchanged'],[fmt(t.userMessages),'messages from you'],[fmt(t.longestStreakDays) + ' days','longest streak'],
      g.authoredMerged ? [fmt(g.authoredMerged),'PRs merged on GitHub'] : [fmt(t.userWords),'words typed'], g.dependabotMergedInOwnedRepos ? [fmt(g.dependabotMergedInOwnedRepos),'Dependabot updates merged'] : [fmt(t.activeDays),'active days']
    ];
    kicker(shown + "'s " + d.year + ' · ' + dateLabel(d.coverage.from) + ' – ' + dateLabel(d.coverage.to));
    title([product]);
    personaText(P.name, 130);
    grid(pairs);
    y += 30; chips((d.bots||[]).slice(0,3).map((bb, k) => '#' + (k+1) + ' ' + bb.name));
  } else {
    kicker(m.kicker);
    if (m.title) title(m.title);
    if (m.persona) personaText(m.persona, 150);
    if (m.hero) hero(m.hero);
    if (m.lead) lead(m.lead);
    if (m.grid) { y += 20; grid(m.grid); }
    if (m.bars) { y += 50; note(m.note); y += 30; bars(m.bars, 420); }
    if (m.bars2) { y += 30; note('Your messages by weekday'); y += 30; bars(m.bars2, 260); }
    if (m.ranks) { y += 20; ranks(m.ranks); }
    if (m.rows) { y += 10; m.rows.forEach(r => { ctx.font = '600 30px ' + BODY; const lines = wrap(ctx, r.detail || '', m.compact ? 640 : 610); const h = m.compact ? 96 : Math.max(130, 100 + lines.length * 38);
        ctx.fillStyle = 'rgba(255,255,255,.11)'; rr(ctx, X, y, MAXW, h, m.compact ? 22 : 30); ctx.fill();
        ctx.fillStyle = th.accent; const sp = fitText(ctx, r.stat || '', 190, m.compact ? 40 : 64, DISP); ctx.font = '800 ' + sp + 'px ' + DISP; ctx.textAlign = 'center'; ctx.fillText(r.stat || '', X + (m.compact ? 100 : 120), y + h/2 + sp*.3); ctx.textAlign = 'left';
        ctx.fillStyle = '#fff'; ctx.font = '800 ' + (m.compact ? 32 : 42) + 'px ' + BODY; ctx.fillText(r.name, X + (m.compact ? 190 : 240), y + (m.compact ? 40 : 58));
        ctx.fillStyle = 'rgba(255,255,255,.76)'; ctx.font = '600 ' + (m.compact ? 24 : 30) + 'px ' + BODY; lines.forEach((l, k) => ctx.fillText(l, X + (m.compact ? 190 : 240), y + (m.compact ? 72 : 104) + k*38));
        y += h + (m.compact ? 12 : 18); }); }
    if (m.wins) { y += 10; m.wins.forEach(w => { ctx.fillStyle = th.accent; const sp = fitText(ctx, w.value, 330, 110, DISP); ctx.font = '800 ' + sp + 'px ' + DISP; ctx.textAlign = 'right'; ctx.fillText(w.value, X + 340, y + 90); ctx.textAlign = 'left';
        ctx.fillStyle = '#fff'; ctx.font = '800 42px ' + BODY; const ll = wrap(ctx, w.label, 530); ll.forEach((l, k) => ctx.fillText(l, X + 380, y + 56 + k*50));
        ctx.fillStyle = 'rgba(255,255,255,.74)'; ctx.font = '600 30px ' + BODY; wrap(ctx, w.detail || '', 530).slice(0,2).forEach((l, k) => ctx.fillText(l, X + 380, y + 60 + ll.length*50 + k*38)); y += 200; }); }
    if (m.chips) { y += 10; chips(m.chips); }
    if (m.clock) { const cx = 540, cy = y + 330, R = 320; const max = Math.max(1, ...m.clock.map(h => h.userMessages));
      m.clock.forEach(h => { const a0 = h.hour/24*Math.PI*2 - Math.PI/2, a1 = (h.hour+.78)/24*Math.PI*2 - Math.PI/2; const r0 = R*.42, r1 = r0 + R*.56*h.userMessages/max;
        ctx.beginPath(); ctx.arc(cx, cy, r1, a0, a1); ctx.arc(cx, cy, r0, a1, a0, true); ctx.closePath(); ctx.fillStyle = h.userMessages === max ? th.accent : 'rgba(0,224,198,.88)'; ctx.fill(); });
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '700 30px ' + BODY; ctx.fillText('12 AM', cx, cy - R*.18); ctx.fillText('12 PM', cx, cy + R*.24); ctx.textAlign = 'left'; y = cy + R + 50; }
    if (m.traits) { y += 10; m.traits.forEach(tx => { ctx.fillStyle = th.accent; ctx.beginPath(); ctx.arc(X + 14, y + 22, 12, 0, Math.PI*2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '600 40px ' + BODY;
        const ls = wrap(ctx, tx, MAXW - 60); ls.forEach((l, k) => ctx.fillText(l, X + 50, y + 36 + k*52)); y += ls.length * 52 + 26; }); }
    if (m.note && !m.bars) note(m.note);
    if (m.footnote) { ctx.fillStyle = 'rgba(255,255,255,.72)'; ctx.font = '600 26px ' + BODY; wrap(ctx, m.footnote, MAXW).slice(0, 6).forEach(l => { if (y > 1760) return; ctx.fillText(l, X, y + 28); y += 34; }); }
  }
  ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.font = '600 28px ' + BODY; ctx.textAlign = 'center';
  ctx.fillText((d.coverage && d.coverage.note) || '', 540, 1850); ctx.textAlign = 'left';
  return toneCard(cv);
}
function toneCard(src){
  if (!(window.WrappedSettings && WrappedSettings.get().mode === 'light')) return src;
  const lit = document.createElement('canvas');
  lit.width = src.width; lit.height = src.height;
  const c = lit.getContext('2d');
  c.filter = 'invert(1) hue-rotate(180deg)';
  c.drawImage(src, 0, 0);
  return lit;
}
function paintShaped(i, s, d, m, box){
  const W = box.w, H = box.h, land = W > H;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d');
  const th = themeFor(s.id, i); const base = hex(th.base), fld = hex(th.field), acc = hex(th.accent);
  const drift = Number.isFinite(window.__cardTime) ? window.__cardTime : 2;
  ctx.fillStyle = rgba(base, 1); ctx.fillRect(0, 0, W, H);
  const grd = ctx.createRadialGradient(W * .28, H * .2, 20, W * .5, H * .5, Math.max(W, H) * .9);
  grd.addColorStop(0, rgba(fld, 1)); grd.addColorStop(.55, rgba(mix(fld, base, .5), 1)); grd.addColorStop(1, rgba(base, 1));
  ctx.fillStyle = grd; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  [[.14, .2, .32, acc, .22], [.9, .78, .36, fld, .5], [.72, .18, .2, mix(acc, [255,255,255], .2), .16]].forEach((b, k) => {
    const cx = b[0] * W, cy = b[1] * H, rad = b[2] * Math.min(W, H);
    const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad * 1.2);
    rg.addColorStop(0, rgba(b[3], b[4])); rg.addColorStop(1, rgba(b[3], 0));
    blobPath(ctx, cx, cy, rad, drift + k, i * 1.7 + 1 + k, 0); ctx.fillStyle = rg; ctx.fill();
  });
  ctx.restore();
  contours(ctx, W, H, drift, i * 1.7 + 1, 'rgba(255,255,255,.14)');
  if (m0summary(s)) { ctx.strokeStyle = rgba(acc, .85); ctx.lineWidth = 4; rr(ctx, 24, 24, W - 48, H - 48, 36); ctx.stroke(); }
  const head = Math.round(Math.min(W, H) * .07);
  ctx.fillStyle = th.accent; ctx.beginPath(); ctx.arc(W * .05, head, 9, 0, Math.PI * 2); ctx.fill();
  ctx.font = '800 20px ' + BODY; ctx.fillStyle = 'rgba(255,255,255,.82)'; ctx.textBaseline = 'middle';
  ctx.fillText('GROK BOT WRAPPED ' + d.year, W * .05 + 20, head);
  ctx.textAlign = 'right'; ctx.fillText((i + 1) + ' / ' + slides.length, W * .95, head); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const left = land
    ? { x: Math.round(W * .06), y: Math.round(H * .2), w: Math.round(W * .38), bottom: H - 64 }
    : { x: Math.round(W * .07), y: Math.round(H * .15), w: Math.round(W * .86), bottom: H - 48 };
  const right = land ? { x: Math.round(W * .48), y: Math.round(H * .16), w: Math.round(W * .46), bottom: H - 64 } : null;
  const titleBlock = (col, lines, heroTxt, leadTxt, personaTxt, kickerTxt) => {
    let y = col.y;
    ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '800 18px ' + BODY;
    ctx.fillText(String(kickerTxt || '').toUpperCase(), col.x, y); y += 42;
    const cap = land ? 64 : 56;
    if (lines && lines.length) {
      let px = cap; lines.forEach(l => { px = Math.min(px, fitText(ctx, l, col.w, cap, DISP)); });
      lines.forEach(l => { ctx.font = '800 ' + px + 'px ' + DISP; ctx.fillStyle = '#fff'; ctx.fillText(l, col.x, y + px * .8); y += px * 1.05; });
      y += 10;
    }
    if (personaTxt) {
      const px = fitText(ctx, personaTxt, col.w, land ? 68 : 56, DISP);
      const gp = ctx.createLinearGradient(col.x, 0, col.x + col.w, 0);
      gp.addColorStop(0, th.accent); gp.addColorStop(.55, '#fff'); gp.addColorStop(1, th.accent);
      ctx.font = '800 ' + px + 'px ' + DISP; ctx.fillStyle = gp;
      wrap(ctx, personaTxt, col.w).forEach(l => { ctx.fillText(l, col.x, y + px * .8); y += px * 1.05; });
      y += 8;
    }
    if (heroTxt) {
      const px = fitText(ctx, heroTxt, col.w, land ? 140 : 160, DISP);
      const g2 = ctx.createLinearGradient(0, y, 0, y + px); g2.addColorStop(0, '#fff'); g2.addColorStop(1, 'rgba(255,255,255,.75)');
      ctx.font = '800 ' + px + 'px ' + DISP; ctx.fillStyle = g2; ctx.fillText(heroTxt, col.x, y + px * .8); y += px * .95 + 8;
    }
    if (leadTxt) {
      ctx.fillStyle = '#fff'; ctx.font = '700 24px ' + BODY;
      wrap(ctx, leadTxt, col.w).forEach(l => { ctx.fillText(l, col.x, y + 26); y += 32; });
    }
    return y;
  };
  const dataBlock = (col, y0) => {
    let y = y0; const X = col.x, maxw = col.w;
    const room = () => col.bottom - y;
    const cellsOf = list => {
      const cols = 2, gap = 12, rows = Math.ceil(list.length / cols);
      const cw = (maxw - gap) / cols;
      const ch = Math.max(84, Math.min(140, (Math.max(rows * 90, room() - 8) / rows) - gap));
      list.forEach((c, k) => {
        const x = X + (k % cols) * (cw + gap), yy = y + Math.floor(k / cols) * (ch + gap);
        ctx.fillStyle = 'rgba(255,255,255,.12)'; rr(ctx, x, yy, cw, ch, 18); ctx.fill();
        ctx.fillStyle = '#fff'; const px = fitText(ctx, String(c[0]), cw - 28, Math.min(42, ch * .36), DISP);
        ctx.font = '800 ' + px + 'px ' + DISP; ctx.fillText(String(c[0]), x + 14, yy + ch * .46);
        ctx.fillStyle = 'rgba(255,255,255,.78)'; ctx.font = '700 16px ' + BODY;
        wrap(ctx, String(c[1]), cw - 28).slice(0, 2).forEach((l, li) => ctx.fillText(l, x + 14, yy + ch * .46 + 24 + li * 20));
      });
      y += rows * (ch + gap);
    };
    if (m.summary) { cellsOf((window.WrappedSettings && WrappedSettings.summaryPairs(d, fmt)) || []); return y; }
    if (m.grid) cellsOf(m.grid);
    const drawBars = (items, h) => {
      const max = Math.max(1, ...items.map(v => v.value)), bw = maxw / items.length, base = y + h;
      items.forEach((v, k) => {
        const bh = Math.max(4, (h - 36) * v.value / max), x = X + k * bw + bw * .18, w = bw * .64;
        const g3 = ctx.createLinearGradient(0, base - bh, 0, base); g3.addColorStop(0, 'rgba(255,255,255,.92)'); g3.addColorStop(1, rgba(fld, 1));
        ctx.fillStyle = g3; rr(ctx, x, base - bh, w, bh, 8); ctx.fill();
        ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '700 13px ' + BODY; ctx.fillText(v.label, x + w / 2, base + 18); ctx.textAlign = 'left';
      });
      y = base + 28;
    };
    if (m.bars) drawBars(m.bars, Math.min(land ? 240 : 180, Math.max(100, room() * .5)));
    if (m.bars2 && room() > 90) drawBars(m.bars2, Math.min(140, room() - 20));
    if (m.ranks) {
      const items = m.ranks.slice(0, land ? 5 : 4);
      const row = Math.min(64, Math.max(40, (room() - 4) / items.length));
      const max = Math.max(1, ...items.map(v => v.value));
      items.forEach((v, k) => {
        const yy = y + k * row;
        ctx.fillStyle = '#fff'; ctx.font = '700 20px ' + DISP; ctx.fillText(String(k + 1), X, yy + row * .42);
        ctx.font = '800 18px ' + BODY;
        const name = wrap(ctx, v.name, maxw - 150)[0] || '';
        ctx.fillText(name, X + 36, yy + row * .4);
        ctx.fillStyle = 'rgba(255,255,255,.16)'; rr(ctx, X + 36, yy + row * .58, maxw - 130, 8, 4); ctx.fill();
        ctx.fillStyle = k === 0 ? th.accent : 'rgba(255,255,255,.85)';
        rr(ctx, X + 36, yy + row * .58, Math.max(10, (maxw - 130) * v.value / max), 8, 4); ctx.fill();
        ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = '800 16px ' + BODY; ctx.fillText(fmt(v.value), X + maxw, yy + row * .42); ctx.textAlign = 'left';
      });
      y += items.length * row;
    }
    if (m.rows) {
      const items = m.rows.slice(0, 6);
      const row = Math.min(78, Math.max(52, (room() - 4) / items.length));
      items.forEach(r => {
        ctx.fillStyle = 'rgba(255,255,255,.11)'; rr(ctx, X, y, maxw, row - 8, 14); ctx.fill();
        ctx.fillStyle = th.accent; const sp = fitText(ctx, String(r.stat || ''), 86, 26, DISP);
        ctx.font = '800 ' + sp + 'px ' + DISP; ctx.textAlign = 'center'; ctx.fillText(String(r.stat || ''), X + 52, y + (row - 8) * .62); ctx.textAlign = 'left';
        ctx.fillStyle = '#fff'; ctx.font = '800 18px ' + BODY; ctx.fillText(wrap(ctx, r.name || '', maxw - 130)[0] || '', X + 110, y + row * .36);
        ctx.fillStyle = 'rgba(255,255,255,.74)'; ctx.font = '600 15px ' + BODY; ctx.fillText(wrap(ctx, r.detail || '', maxw - 130)[0] || '', X + 110, y + row * .66);
        y += row;
      });
    }
    if (m.wins) {
      const items = m.wins.slice(0, 5);
      const row = Math.min(92, Math.max(56, (room() - 4) / items.length));
      items.forEach(w => {
        ctx.fillStyle = th.accent; const sp = fitText(ctx, w.value, Math.min(170, maxw * .3), 32, DISP);
        ctx.font = '800 ' + sp + 'px ' + DISP; ctx.fillText(w.value, X, y + row * .42);
        const labelX = X + Math.min(180, maxw * .32);
        ctx.fillStyle = '#fff'; ctx.font = '800 18px ' + BODY; ctx.fillText(wrap(ctx, w.label, maxw - (labelX - X))[0] || '', labelX, y + row * .36);
        ctx.fillStyle = 'rgba(255,255,255,.74)'; ctx.font = '600 15px ' + BODY; ctx.fillText(wrap(ctx, w.detail || '', maxw - (labelX - X))[0] || '', labelX, y + row * .66);
        y += row;
      });
    }
    if (m.chips && room() > 36) {
      let cx = X; (m.chips || []).forEach(c => {
        ctx.font = '800 16px ' + BODY; const w = ctx.measureText(c).width + 24;
        if (cx + w > X + maxw) { cx = X; y += 36; }
        ctx.fillStyle = 'rgba(255,255,255,.14)'; rr(ctx, cx, y, w, 28, 14); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(c, cx + 12, y + 19); cx += w + 8;
      });
      y += 40;
    }
    if (m.clock && room() > 80) {
      const R = Math.min(maxw * .22, room() * .42, 150), cx = X + maxw / 2, cy = y + R + 8;
      const max = Math.max(1, ...m.clock.map(h => h.userMessages));
      m.clock.forEach(h => {
        const a0 = h.hour / 24 * Math.PI * 2 - Math.PI / 2, a1 = (h.hour + .78) / 24 * Math.PI * 2 - Math.PI / 2;
        const r0 = R * .42, r1 = r0 + R * .5 * h.userMessages / max;
        ctx.beginPath(); ctx.arc(cx, cy, r1, a0, a1); ctx.arc(cx, cy, r0, a1, a0, true); ctx.closePath();
        ctx.fillStyle = h.userMessages === max ? th.accent : 'rgba(0,224,198,.88)'; ctx.fill();
      });
      y = cy + R + 8;
    }
    if (m.footnote && room() > 28) {
      ctx.fillStyle = 'rgba(255,255,255,.72)'; ctx.font = '600 15px ' + BODY;
      wrap(ctx, m.footnote, maxw).slice(0, 4).forEach(l => { ctx.fillText(l, X, y + 16); y += 20; });
    }
    if (m.traits) {
      m.traits.slice(0, 4).forEach(tx => {
        if (y > col.bottom - 20) return;
        ctx.fillStyle = th.accent; ctx.beginPath(); ctx.arc(X + 6, y + 6, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = '600 16px ' + BODY;
        const ls = wrap(ctx, tx, maxw - 24).slice(0, 2);
        ls.forEach((l, k) => ctx.fillText(l, X + 18, y + 12 + k * 20));
        y += ls.length * 20 + 8;
      });
    }
    return y;
  };
  const shown = (window.WrappedSettings && WrappedSettings.displayName(d)) || (d.owner && d.owner.name) || '';
  const product = (window.WrappedSettings && WrappedSettings.productTitle()) || 'Grok Bot Wrapped';
  const P = personality(d);
  if (m.summary) {
    if (land) {
      titleBlock(left, [product], null, null, P.name, shown + ' · ' + d.year);
      dataBlock(right, right.y);
    } else {
      const y = titleBlock(left, [product], null, null, P.name, shown + ' · ' + d.year);
      dataBlock(left, y + 12);
    }
  } else if (land) {
    titleBlock(left, m.title, m.hero, m.lead, m.persona, m.kicker);
    dataBlock(right, right.y);
  } else {
    const y = titleBlock(left, m.title, m.hero, m.lead, m.persona, m.kicker);
    dataBlock(left, y + 14);
  }
  ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.font = '600 15px ' + BODY; ctx.textAlign = 'center';
  const foot = (d.coverage && d.coverage.note) || '';
  ctx.fillText(foot.length > 90 ? foot.slice(0, 89) + '…' : foot, W / 2, H - 26);
  ctx.textAlign = 'left';
  return cv;
}
function finishCard(src){ return toneCard(src); }
function toast(msg){ const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2200); }
async function saveSlide(i){
  const wp = playing; playing = false; updatePlayBtn();
  const cv = await drawCard(i);
  cv.toBlob(blob => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'grok-bot-wrapped-' + D.year + '-' + String(i+1).padStart(2,'0') + '-' + slides[i].id + '.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); toast('Saved slide ' + (i+1) + ' as a 1080\u00d71920 card'); }, 'image/png');
  playing = wp; updatePlayBtn();
}
$('#savecard').addEventListener('click', () => saveSlide(idx));
$('#savesummary').addEventListener('click', () => saveSlide(slides.findIndex(s => s.summary)));

/* data loading: embedded JSON, then data.json next to the page, then a dropped/loaded file */
function load(d){
  if (!d || !d.totals || (d.schema && d.schema !== 'grok-bot-wrapped/v1')) { toast('That file is not grok-bot-wrapped/v1 data'); return; }
  D = d; window.__wrappedData = d;
  if (window.WrappedSettings) WrappedSettings.applyDom();
  slides = buildSlides(d);
  if (window.WrappedSettings) slides = WrappedSettings.orderSlides(slides);
  render(); $('#loader').style.display = 'none'; sizeFx();
  const q = Q;
  if (q.has('slide')) { const n = Math.max(0, Math.min(slides.length-1, Number(q.get('slide')) - 1)); go(n, { instant: true }); }
  if (q.has('nogate') || q.has('slide') || q.has('still') || q.has('card')) { started = true; gateOpen = false; $('#gate').classList.add('gone'); if (!q.has('still')) { playing = !q.has('slide'); } updatePlayBtn(); }
  if (q.has('mute') || q.get('sound') === '0') Audio.muted = true;
  if (q.has('card')) {
    const ci = q.get('card') === 'summary' ? slides.findIndex(s => s.summary) : Math.max(0, Math.min(slides.length - 1, Number(q.get('card')) - 1));
    drawCard(ci).then(cv => { cv.toBlob(b => { document.body.innerHTML = ''; document.body.style.cssText = 'margin:0;background:#000;display:block'; const img = new Image(); img.id = 'cardimg'; img.style.cssText = 'display:block;width:' + cv.width + 'px;height:' + cv.height + 'px'; img.src = URL.createObjectURL(b); document.body.appendChild(img); document.title = 'card-ready'; }); });
    return;
  }
  if (q.has('still')) { playing = false; updatePlayBtn(); document.querySelectorAll('.rise,.pop,.pod .col,.kc,.rrow,.prow,.win,.card,.chip,.trait,.fill,.chart .bar i,.sbar i').forEach(e => { e.style.animation = 'none'; }); slidesEl.querySelectorAll('[data-count]').forEach(e => { e.textContent = (e.dataset.hours && window.WrappedSettings) ? WrappedSettings.formatHours(Number(e.dataset.count)) : fmt(Number(e.dataset.count)); });
    const cur = slidesEl.querySelector('.slide.active'); if (cur) cur.classList.add('settled'); drawBg(performance.now()); }
  const wantStatic = q.has('static') || (window.WrappedSettings && WrappedSettings.get().view === 'static');
  if (wantStatic) {
    playing = false; gateOpen = false; const gate = $('#gate'); if (gate) gate.classList.add('gone'); updatePlayBtn();
    if (window.WrappedGallery) WrappedGallery.open();
    return;
  }
  requestAnimationFrame(bgLoop);
}
window.WrappedRuntime = {
  setTempo: applyTempo,
  setReduced(v){ RM = !!(motionQuery || v); document.documentElement.classList.toggle('rm', RM); }
};
window.WrappedApp = { load, drawCard, go: i => { playing = false; updatePlayBtn(); go(i); }, start: startShow, audio: Audio, slideCount: () => slides.length, slideIds: () => slides.map(s => s.id), current: () => idx };
$('#loadbtn').addEventListener('click', () => $('#file').click());
$('#file').addEventListener('change', e => { const f = e.target.files[0]; if (f) f.text().then(t => { try { load(JSON.parse(t)); } catch (err) { toast('That file is not valid JSON'); } }); });
['dragenter','dragover'].forEach(ev => window.addEventListener(ev, e => { e.preventDefault(); $('#drop').classList.add('show'); }));
['dragleave','drop'].forEach(ev => window.addEventListener(ev, e => { e.preventDefault(); if (ev === 'drop') { const f = e.dataTransfer.files[0]; if (f) f.text().then(t => load(JSON.parse(t))); } $('#drop').classList.remove('show'); }));

function showEmpty(){
  $('#loader').innerHTML = '<div class="empty"><p class="kicker">Grok Bot Wrapped</p><h2>Load your year</h2><p class="sub">Choose a data.json. It stays in this browser.</p><button type="button" class="btn" id="empty-load">Load data</button><p class="sub">Or open examples/sample.html for the demo story.</p></div>';
  const b = $('#empty-load'); if (b) b.addEventListener('click', () => $('#file').click());
}
(function start(){
  const boot = () => {
    if (STILL) document.documentElement.classList.add('still');
    const embedded = $('#wrapped-data').textContent.trim();
    try { const d = JSON.parse(embedded); if (d && d.totals) { load(d); return; } } catch(e) {}
    const fail = () => { if (window.WRAPPED_SAMPLE && window.WRAPPED_SAMPLE.totals) load(window.WRAPPED_SAMPLE); else showEmpty(); };
    if (location.protocol === 'file:') { fail(); return; }
    fetch('data.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : Promise.reject()).then(load).catch(fail);
  };
  if (window.WrappedSettings && WrappedSettings.ready) WrappedSettings.ready.then(boot);
  else boot();
})();
})()