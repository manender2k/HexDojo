/* =====================================================================================================
 * sfx.js -> window.HexSfx  (sound and haptics, contract in docs/CONTRACTS.md)
 * A small WebAudio synth with one warm, tactile palette: wooden stones on a wooden board, soft mallets,
 * and a kalimba-like pluck for good moments. Everything is a few oscillators, filtered noise and
 * envelopes, sent through a short synthetic room. No audio files, no libraries, no network.
 * Nothing sounds before the first user gesture; every call is safe (never throws), also in Node.
 * ===================================================================================================== */
(function (root) {
  'use strict';
  var KEY = 'hexdojo.sfx.v1';
  var hasWin = typeof window !== 'undefined';
  var state = { enabled: true, volume: 0.35 };
  var ctx = null, master = null, comp = null, wet = null, dry = null, noiseBuf = null, unlocked = false;

  function load() {
    try {
      if (hasWin && window.localStorage) {
        var raw = window.localStorage.getItem(KEY);
        if (raw) {
          var o = JSON.parse(raw);
          if (typeof o.enabled === 'boolean') state.enabled = o.enabled;
          if (typeof o.volume === 'number' && o.volume >= 0 && o.volume <= 1) state.volume = o.volume;
        }
      }
    } catch (e) { /* private mode or bad JSON: keep defaults */ }
  }
  function save() {
    try { if (hasWin && window.localStorage) window.localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { }
  }
  load();

  /* ---------- audio graph (lazy) ---------- */
  function AC() { return hasWin ? (window.AudioContext || window.webkitAudioContext) : null; }

  function makeImpulse(c, seconds, decay) {
    var rate = c.sampleRate, len = Math.floor(rate * seconds), buf = c.createBuffer(2, len, rate);
    for (var ch = 0; ch < 2; ch++) {
      var d = buf.getChannelData(ch), lp = 0;
      for (var i = 0; i < len; i++) {
        // decaying noise, gently low-passed so the room sounds like wood and plaster, not a tin can
        var n = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
        lp += (n - lp) * 0.35;
        d[i] = lp;
      }
    }
    return buf;
  }

  function ensure() {
    if (ctx) return ctx;
    var Ctor = AC();
    if (!Ctor) return null;
    try {
      ctx = new Ctor();
      comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.2;
      master = ctx.createGain(); master.gain.value = state.volume;
      dry = ctx.createGain(); dry.gain.value = 1;
      wet = ctx.createGain(); wet.gain.value = 1;
      var verb = ctx.createConvolver(); verb.buffer = makeImpulse(ctx, 1.6, 3.2);
      var verbIn = ctx.createGain(); verbIn.gain.value = 0.22;
      var verbTone = ctx.createBiquadFilter(); verbTone.type = 'lowpass'; verbTone.frequency.value = 3200;
      dry.connect(comp); wet.connect(verbIn); verbIn.connect(verbTone); verbTone.connect(verb); verb.connect(comp);
      comp.connect(master); master.connect(ctx.destination);
      // one second of white noise, reused for clicks, knocks and shimmer
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      var nd = noiseBuf.getChannelData(0);
      for (var i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
    return ctx;
  }

  function unlock() {
    unlocked = true;
    if (!state.enabled) return;
    var c = ensure();
    try { if (c && c.state === 'suspended') c.resume(); } catch (e) { }
  }
  if (hasWin && window.addEventListener) {
    var once = function () {
      unlock();
      window.removeEventListener('pointerdown', once, true);
      window.removeEventListener('keydown', once, true);
      window.removeEventListener('touchstart', once, true);
    };
    window.addEventListener('pointerdown', once, true);
    window.addEventListener('keydown', once, true);
    window.addEventListener('touchstart', once, true);
  }

  /* ---------- tuning: D major pentatonic ---------- */
  var BASE = 293.66; // D4
  var PENTA = [0, 2, 4, 7, 9];
  function note(step) { // step 0 = D4, steps walk the pentatonic scale (negative ok)
    var oct = Math.floor(step / 5), deg = ((step % 5) + 5) % 5;
    return BASE * Math.pow(2, oct + PENTA[deg] / 12);
  }

  /* ---------- voices ---------- */
  // send a node to dry and (optionally) to the room
  function out(node, room) {
    node.connect(dry);
    if (room > 0) { var s = ctx.createGain(); s.gain.value = room; node.connect(s); s.connect(wet); }
  }
  function env(g, t, a, peak, d) { // fast attack, exponential decay
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function noise(t, dur, type, freq, q, peak, room) {
    var src = ctx.createBufferSource(); src.buffer = noiseBuf;
    var f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    var g = ctx.createGain(); env(g, t, 0.002, peak, dur);
    src.connect(f); f.connect(g); out(g, room || 0);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }
  // a wooden knock: short sine body with a pitch drop, a hollow resonance, and a tiny filtered click
  function knock(t, freq, peak, dur, bright, room) {
    var o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(freq * 1.6, t);
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.018);
    var g = ctx.createGain(); env(g, t, 0.002, peak, dur);
    o.connect(g); out(g, room);
    var o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = freq * 2.41; // inharmonic wood mode
    var g2 = ctx.createGain(); env(g2, t, 0.001, peak * 0.22, dur * 0.45);
    o2.connect(g2); out(g2, room * 0.6);
    noise(t, 0.018, 'bandpass', 1800 + bright * 2600, 1.4, peak * 0.5, room * 0.3);
    o.start(t); o.stop(t + dur + 0.05); o2.start(t); o2.stop(t + dur + 0.05);
  }
  // kalimba-like pluck: sine fundamental plus a bright inharmonic tine partial that dies quickly
  function pluck(t, freq, peak, dur, room) {
    var o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq;
    var g = ctx.createGain(); env(g, t, 0.004, peak, dur);
    o.connect(g); out(g, room);
    var o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = freq * 5.95;
    var g2 = ctx.createGain(); env(g2, t, 0.002, peak * 0.18, dur * 0.12);
    o2.connect(g2); out(g2, room);
    var o3 = ctx.createOscillator(); o3.type = 'triangle'; o3.frequency.value = freq * 2;
    var f3 = ctx.createBiquadFilter(); f3.type = 'lowpass'; f3.frequency.value = freq * 3;
    var g3 = ctx.createGain(); env(g3, t, 0.003, peak * 0.25, dur * 0.4);
    o3.connect(f3); f3.connect(g3); out(g3, room);
    [o, o2, o3].forEach(function (x) { x.start(t); x.stop(t + dur + 0.1); });
  }
  // soft bell: a few partials with long, staggered decays (the reward tail)
  function bell(t, freq, peak, dur, room) {
    var parts = [[1, 1, 1], [2.0, 0.35, 0.6], [2.99, 0.18, 0.4], [4.17, 0.08, 0.25]];
    parts.forEach(function (p) {
      var o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq * p[0];
      var g = ctx.createGain(); env(g, t, 0.006, peak * p[1], dur * p[2]);
      o.connect(g); out(g, room); o.start(t); o.stop(t + dur * p[2] + 0.1);
    });
  }
  // soft low pulse / swell, lowpassed triangle
  function swell(t, freq, peak, attack, dur, room, cutoff) {
    var o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = freq;
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff || 600; f.Q.value = 0.7;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + dur);
    o.connect(f); f.connect(g); out(g, room);
    o.start(t); o.stop(t + attack + dur + 0.1);
    return o;
  }

  /* ---------- the sound list ---------- */
  function clamp01(x, d) { x = +x; return isFinite(x) ? Math.max(0, Math.min(1, x)) : d; }
  var SOUNDS = {
    start: function (t) { pluck(t, note(0), 0.32, 0.9, 0.5); pluck(t + 0.14, note(3), 0.28, 1.1, 0.6); },
    place: function (t, o) {
      var f = note(Math.round(clamp01(o.pitch, 0.5) * 7)) / 2; // D3..A4 region
      knock(t, f, 0.55 * (0.7 + 0.3 * clamp01(o.intensity, 0.6)), 0.13, 0.6, 0.18);
    },
    placeOpp: function (t, o) {
      var f = note(Math.round(clamp01(o.pitch, 0.5) * 7) - 3) / 2;
      knock(t, f, 0.48 * (0.7 + 0.3 * clamp01(o.intensity, 0.6)), 0.15, 0.25, 0.2);
    },
    swap: function (t) {
      var o = swell(t, note(0) / 2, 0.22, 0.03, 0.32, 0.4, 1400);
      o.frequency.setValueAtTime(note(0) / 2, t);
      o.frequency.exponentialRampToValueAtTime(note(5) / 2, t + 0.25);
      knock(t + 0.27, note(2) / 2, 0.3, 0.1, 0.5, 0.2);
    },
    bridge: function (t) { knock(t, note(4), 0.28, 0.08, 0.8, 0.2); knock(t + 0.09, note(5), 0.24, 0.09, 0.8, 0.25); },
    threat: function (t) { swell(t, note(-5) / 2, 0.35, 0.08, 0.45, 0.25, 320); swell(t, note(-5), 0.08, 0.08, 0.35, 0.2, 500); },
    good: function (t) { pluck(t, note(5), 0.28, 0.8, 0.5); },
    brilliant: function (t) {
      pluck(t, note(5), 0.26, 0.8, 0.5); pluck(t + 0.09, note(7), 0.26, 0.8, 0.55); pluck(t + 0.18, note(9), 0.3, 1.3, 0.7);
      for (var i = 0; i < 4; i++) bell(t + 0.22 + i * 0.05, note(14 + i), 0.035, 0.9, 0.9); // soft shimmer
      noise(t + 0.2, 0.5, 'highpass', 7000, 0.5, 0.03, 0.8);
    },
    mistake: function (t) { knock(t, note(-3) / 2, 0.36, 0.14, 0.05, 0.15); },
    blunder: function (t) { knock(t, note(-2) / 2, 0.36, 0.14, 0.05, 0.15); knock(t + 0.16, note(-4) / 2, 0.34, 0.2, 0.0, 0.2); },
    tick: function (t) { noise(t, 0.012, 'bandpass', 3200, 3, 0.14, 0); knock(t, 1400, 0.03, 0.02, 0.4, 0); },
    lowtime: function (t) { SOUNDS.tick(t); SOUNDS.tick(t + 0.11); },
    flag: function (t) { pluck(t, note(4), 0.24, 0.6, 0.4); pluck(t + 0.16, note(2), 0.22, 0.6, 0.45); pluck(t + 0.32, note(0), 0.22, 1.0, 0.5); },
    win: function (t) {
      // rising pentatonic phrase, a held two-note chord, then a warm bell tail: about two seconds
      var steps = [0, 2, 3, 4, 5, 7];
      steps.forEach(function (s, i) { pluck(t + i * 0.085, note(s), 0.22 + i * 0.015, 0.7, 0.5); });
      var tc = t + steps.length * 0.085 + 0.05;
      pluck(tc, note(5), 0.26, 1.6, 0.7); pluck(tc, note(7), 0.22, 1.6, 0.7);
      bell(tc + 0.02, note(10), 0.13, 1.8, 0.9);
      bell(tc + 0.02, note(0) / 2, 0.12, 1.6, 0.6); // low root for warmth
      for (var i = 0; i < 5; i++) bell(tc + 0.18 + i * 0.07, note(12 + i), 0.025, 1.0, 1);
    },
    lose: function (t) { pluck(t, note(2), 0.22, 0.9, 0.5); pluck(t + 0.28, note(1), 0.2, 1.3, 0.6); },
    'draw-near': function (t) {
      swell(t, note(-5) / 2, 0.22, 0.6, 0.7, 0.5, 420);
      swell(t, note(-3) / 2, 0.12, 0.7, 0.6, 0.5, 520);
    },
    click: function (t) { noise(t, 0.01, 'bandpass', 2400, 2, 0.12, 0); }
  };
  var NAMES = Object.keys(SOUNDS);

  function play(name, opts) {
    try {
      if (!state.enabled || !unlocked || !SOUNDS[name]) return;
      if (hasWin && typeof document !== 'undefined' && document.hidden) return;
      var c = ensure(); if (!c) return;
      if (c.state === 'suspended') { try { c.resume(); } catch (e) { } }
      SOUNDS[name](c.currentTime + 0.01, opts || {});
    } catch (e) { /* audio must never break the game */ }
  }

  var BUZZ = { place: [8], placeOpp: [5], mistake: [20, 40, 20], blunder: [30, 50, 30], win: [20, 60, 20, 60, 40], lose: [40], lowtime: [10, 60, 10], flag: [60] };
  function vibrate(name) {
    try {
      if (!state.enabled || !BUZZ[name]) return;
      if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(BUZZ[name]);
    } catch (e) { }
  }

  var HexSfx = {
    enabled: function () { return state.enabled; },
    setEnabled: function (on) {
      state.enabled = !!on; save();
      if (state.enabled && unlocked) unlock();
    },
    volume: function (v) {
      if (v === undefined) return state.volume;
      v = clamp01(v, state.volume); state.volume = v; save();
      try { if (master) master.gain.setTargetAtTime(v, ctx.currentTime, 0.02); } catch (e) { }
      return v;
    },
    play: play,
    vibrate: vibrate,
    names: function () { return NAMES.slice(); },
    demo: function (gap) {
      gap = gap || 900; unlock();
      NAMES.forEach(function (n, i) {
        setTimeout(function () { play(n, { pitch: (i % 8) / 7, intensity: 0.7 }); }, i * gap);
      });
      return NAMES.length * gap;
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = HexSfx;
  if (hasWin) window.HexSfx = HexSfx;
})(typeof window !== 'undefined' ? window : this);
