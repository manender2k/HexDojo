/* Hex Dojo Arena: play vs bot (Coach / Match), pass & play, online. Live insights, clocks, advantage tracking.
   Depends on HexCore, HexBoard; uses HexEngine (engine.js) and HexNet (net.js) when present. See docs/CONTRACTS.md. */
(function () {
  'use strict';
  var C = window.HexCore; if (!C || !window.HexBoard) return;
  var NAME = [null, 'red', 'blue'], CAP = [null, 'Red', 'Blue'];
  var KEY = 'hexdojo.arena.v1', GAMES = 'hexdojo.games.v1';
  var LEVELS = [null,
    { name: 'Pebble', desc: 'Beginner', rating: 800 },
    { name: 'Apprentice', desc: 'Casual', rating: 1100 },
    { name: 'Ronin', desc: 'Club', rating: 1400 },
    { name: 'Sensei', desc: 'Strong', rating: 1700 },
    { name: 'Grandmaster', desc: 'Maximum', rating: 2000 }];
  var TCS = [{ v: 'none', label: 'None' }, { v: '1+0', label: '1+0' }, { v: '3+2', label: '3+2' }, { v: '5+3', label: '5+3' }, { v: '10+5', label: '10+5' }, { v: 'custom', label: 'Custom' }];
  var MODES = {
    coach: { title: 'Coach', text: 'Practise against the bot with a coach beside you.' },
    match: { title: 'Match', text: 'A rated game on the clock. No help until it is over.' },
    local: { title: 'Pass &amp; play', text: 'Two players taking turns on one screen.' },
    online: { title: 'Online', text: 'Send a friend a code and play over the internet.' }
  };
  var COACH = [{ v: 'off', label: 'Off' }, { v: 'light', label: 'Light' }, { v: 'full', label: 'Full' }];
  var COACH_NOTE = { off: 'Real game: no hints and no take-backs.', light: 'A grade for each move and the best reply.', full: 'Everything, including the opponent\'s ideas and markers on the board.' };
  /* grade name and the classic annotation mark (only shown in the move list for the moves worth a second look) */
  var GRADE = { best: ['Best', ''], excellent: ['Excellent', ''], good: ['Good', ''], inaccuracy: ['Inaccuracy', '?!'], mistake: ['Mistake', '?'], blunder: ['Blunder', '??'], forced: ['Forced', ''], swap: ['Swap', ''] };
  var ICON = {
    gear: '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M3 6h9M15 6h2M3 14h3M9 14h8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="13.5" cy="6" r="1.8" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="7.5" cy="14" r="1.8" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>'
  };
  var esc = function (s) { return String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var noop = function () {};
  var now = function () { return performance.now(); };
  var pct = function (x) { return Math.round(Math.max(0, Math.min(1, x)) * 100) + '%'; };
  function dot(col) { return '<span class="ar-dot ' + NAME[col] + '"></span>'; }
  function idxOf(cell, n) { var p = C.parseCell(cell); return p ? p.r * n + p.c : -1; }
  function cname(i, n) { return C.cellName(i % n, (i - i % n) / n); }

  /* ---------- personality, sound, motion (HexPersona / HexSfx are optional) ---------- */
  var SVGNS = 'http://www.w3.org/2000/svg', CH = 75; // ms per stone when the winning chain lights up
  function reduced() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function persona(l) { try { return window.HexPersona && window.HexPersona.get ? window.HexPersona.get(l) : null; } catch (e) { return null; } }
  function botName(l) { var p = persona(l); return (p && p.name) || (LEVELS[l] || LEVELS[2]).name; }
  function avatar(l, px) { var p = persona(l); try { return p && p.avatar ? p.avatar(px) : ''; } catch (e) { return ''; } }
  function sfx(name, opts) {
    if (window.HexSfx && window.HexSfx.play) { try { window.HexSfx.play(name, opts); } catch (e) { /* ignore */ } return; }
    var old = { place: 'place', placeOpp: 'opp', swap: 'opp', win: 'end', lose: 'end', mistake: 'bad', blunder: 'bad', lowtime: 'low', flag: 'low' }[name];
    if (old) snd(old);
  }
  function buzz(name) { try { var ua = navigator.userActivation; if ((ua && !ua.hasBeenActive) || !window.matchMedia('(pointer: coarse)').matches) return; if (window.HexSfx && window.HexSfx.vibrate) window.HexSfx.vibrate(name); } catch (e) { /* ignore */ } }
  function soundOn() { try { if (window.HexSfx && window.HexSfx.enabled) return !!window.HexSfx.enabled(); } catch (e) { /* ignore */ } return !!(P && P.sound); }
  function setSound(on) {
    if (window.HexSfx && window.HexSfx.setEnabled) { try { window.HexSfx.setEnabled(!!on); } catch (e) { /* ignore */ } }
    else { P.sound = !!on; savePrefs(); }
    if (on) sfx('click');
  }
  var SPEAKER = function (on) { return '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M3.5 8v4h3l4 3.2V4.8L6.5 8z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>' + (on ? '<path d="M13.2 7.4a3.6 3.6 0 0 1 0 5.2M15.3 5.4a6.4 6.4 0 0 1 0 9.2" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>' : '<path d="M13.5 8l4 4M17.5 8l-4 4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>') + '</svg>'; };
  function hexPts(x, y, r) { var p = []; for (var k = 0; k < 6; k++) { var a = (-90 + 60 * k) * Math.PI / 180; p.push((x + r * Math.cos(a)).toFixed(1) + ',' + (y + r * Math.sin(a)).toFixed(1)); } return p.join(' '); }
  var HEXTICK = '<svg class="ar-hextick" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><polygon points="' + hexPts(8, 8, 7.2) + '"/><path d="M5 8.3l2 2 4-4.3" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  /* ---------- prefs ---------- */
  var P = null;
  function loadPrefs() {
    var p; try { p = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { p = null; }
    p = p && typeof p === 'object' ? p : {};
    p.cfg = Object.assign({ mode: 'coach', size: 7, colour: 'red', swap: false, level: 2, tc: 'none', customMin: 5, customInc: 3, name: 'Player', sameDevice: false }, p.cfg || {});
    if (!p.cfg.localCoach) p.cfg.localCoach = p.cfg.coachBoth ? 'full' : 'off';
    if (!p.coach) p.coach = p.real ? 'off' : 'full';
    p.show = Object.assign({ adv: !(p.ins && p.ins.adv === false), heat: !!(p.ins && p.ins.heat) }, p.show || {});
    delete p.ins; delete p.real; delete p.cfg.coachBoth;
    p.sound = !!p.sound; p.collapsed = !!p.collapsed; p.chat = p.chat !== false;
    p.streak = p.streak || 0; p.bestStreak = p.bestStreak || 0; p.beaten = p.beaten && typeof p.beaten === 'object' ? p.beaten : {};
    p.rating = typeof p.rating === 'number' ? p.rating : 1200; p.rated = p.rated || 0; p.wins = p.wins || 0; p.losses = p.losses || 0;
    return p;
  }
  function savePrefs() { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) { /* private mode */ } }
  function loadGames() { try { var a = JSON.parse(localStorage.getItem(GAMES) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function saveRecord(rec) {
    try {
      var a = loadGames().filter(function (x) { return x && x.id !== rec.id; });
      a.unshift(JSON.parse(JSON.stringify(rec)));
      localStorage.setItem(GAMES, JSON.stringify(a.slice(0, 100)));
    } catch (e) { /* storage full or blocked */ }
  }
  function tcOf(cfg) {
    if (cfg.tc === 'none') return null;
    var m, i;
    if (cfg.tc === 'custom') { m = Math.max(0.25, +cfg.customMin || 5); i = Math.max(0, +cfg.customInc || 0); }
    else { var p = cfg.tc.split('+'); m = +p[0]; i = +p[1]; }
    return { initialMs: Math.round(m * 60000), incrementMs: Math.round(i * 1000) };
  }
  function tcLabel(clock) { return clock ? (clock.initialMs / 60000) + '+' + (clock.incrementMs / 1000) : 'no clock'; }

  /* ---------- engine (real HexEngine, or a small main-thread shim until engine.js lands) ---------- */
  var Shim = {
    create: function () {
      var J = 0;
      function search(job, board, n, toMove, ms, onTick) {
        return new Promise(function (res, rej) {
          var s = new C.Search(Int8Array.from(board), n, toMove), t0 = now(), lastTick = t0;
          (function step() {
            if (job !== J) return rej({ cancelled: true });
            var t1 = now(); while (now() - t1 < 18) s.run(40);
            var el = now() - t0;
            if (onTick && now() - lastTick > 240) { lastTick = now(); onTick(s, Math.min(1, el / ms)); }
            if (el >= ms) res(s); else setTimeout(step, 0);
          })();
        });
      }
      function tagsFor(board, n, col, i) {
        var t = [], c = i % n, r = (i - c) / n, b = Int8Array.from(board);
        b[i] = col; if (C.connected(b, n, col)) t.push('win');
        b[i] = 3 - col; if (C.connected(b, n, 3 - col)) t.push('stop-win'); b[i] = 0;
        if (C.bridgeLinks(c, r, n, n).some(function (l) { return board[l.to[1] * n + l.to[0]] === col && !board[l.via[0][1] * n + l.via[0][0]] && !board[l.via[1][1] * n + l.via[1][0]]; })) t.push('bridge');
        if (C.neighbours(c, r, n, n).some(function (q) { return board[q[1] * n + q[0]] === 3 - col; })) t.push('block');
        if (Math.abs(c - (n - 1) / 2) + Math.abs(r - (n - 1) / 2) <= 1.5) t.push('centre');
        return t;
      }
      function why(t) {
        if (t.indexOf('win') >= 0) return 'Completes the chain and wins.';
        if (t.indexOf('stop-win') >= 0) return 'Stops the opponent connecting next move.';
        var s = [];
        if (t.indexOf('bridge') >= 0) s.push('bridges to a friendly stone');
        if (t.indexOf('block') >= 0) s.push('stands in the opponent\'s way');
        if (t.indexOf('centre') >= 0) s.push('holds the centre');
        return s.length ? s.slice(0, 2).join(' and ').replace(/^./, function (x) { return x.toUpperCase(); }) + '.' : 'Keeps the most options open.';
      }
      function list(s, board, n, col, k) {
        return s.result().slice(0, k).map(function (x) { var t = tagsFor(board, n, col, x.idx); return { cell: x.cell, winrate: x.winrate, visits: x.visits, pv: [x.cell], tags: t, why: why(t) }; });
      }
      return {
        think: function (o, onProgress) {
          var job = ++J, n = o.size, ms = o.timeMs || 1500, col = o.toMove, opp = 3 - col, out = null;
          var make = function (s, s2, frac) {
            var best = list(s, o.board, n, col, o.multiPV || 5), thr = s2 ? list(s2, o.board, n, opp, 3) : [];
            var w = best.length ? best[0].winrate : 0.5;
            return { toMove: col, evalRed: col === 1 ? w : 1 - w, best: best, threats: thr, sims: s.sims, ms: Math.round(ms * frac),
              plan: best.length ? (CAP[col] + ' should aim for ' + best[0].cell + '. It ' + best[0].why.charAt(0).toLowerCase() + best[0].why.slice(1)) : '' };
          };
          return search(job, o.board, n, col, ms * 0.7, function (s, f) { out = make(s, null, f * 0.7); if (onProgress) onProgress(out); })
            .then(function (s) { return search(job, o.board, n, opp, ms * 0.3).then(function (s2) { return make(s, s2, 1); }); });
        },
        bestMove: function (o) {
          var job = ++J, n = o.size, col = o.toMove, mid = (n - 1) / 2;
          if (o.firstMove || !o.board.some(function (v) { return v; })) {
            var fair = { 5: ['a3', 'b2', 'e3'], 7: ['a3', 'b2', 'g5', 'f6'], 9: ['a3', 'b2', 'i7', 'h8'], 11: ['a3', 'c2', 'i10', 'k9'] }[n] || ['a2'];
            var cell = !o.swapRule ? C.cellName(mid, mid) : fair[Math.floor(Math.random() * fair.length)];
            return Promise.resolve({ cell: cell, evalRed: 0.5, why: 'a modest opening, since you may swap a strong one.' });
          }
          var bi = Int8Array.from(o.board), w = C.instantWin(bi, n, col);
          if (w >= 0) return Promise.resolve({ cell: cname(w, n), evalRed: col === 1 ? 1 : 0, why: 'completes the chain.' });
          var bl = C.instantWin(bi, n, 3 - col);
          if (bl >= 0) return Promise.resolve({ cell: cname(bl, n), evalRed: 0.5, why: 'forced block: you threatened to win there.' });
          var ms = [0, 250, 600, 1100, 1800, 2600][o.level || 2];
          return search(job, o.board, n, col, ms).then(function (s) {
            var res = s.result(), pick = res[0];
            if (o.swapAvailable && pick.winrate < 0.5) return { cell: 'swap', evalRed: col === 1 ? pick.winrate : 1 - pick.winrate, why: 'your opening stone looked too strong, so the bot took it over.' };
            if (o.level === 1 && res.length > 3 && Math.random() < 0.35) pick = res[1 + Math.floor(Math.random() * 3)];
            var t = tagsFor(o.board, n, col, pick.idx);
            return { cell: pick.cell, evalRed: col === 1 ? pick.winrate : 1 - pick.winrate, why: why(t).charAt(0).toLowerCase() + why(t).slice(1), tags: t };
          });
        },
        cancel: function () { J++; },
        terminate: function () { J++; }
      };
    }
  };
  var engBot = null, engCoach = null;
  function realEngine() { return !!(window.HexEngine && window.HexEngine.create); }
  function engines() {
    if (!engBot) { engBot = realEngine() ? window.HexEngine.create() : Shim.create(); engCoach = realEngine() ? window.HexEngine.create() : Shim.create(); }
  }
  function safe(p) { return p && p.then ? p : Promise.resolve(p); }

  /* ---------- sound ---------- */
  var AC = null;
  function snd(kind) {
    if (!P || !P.sound) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      var o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
      o.type = kind === 'end' ? 'sine' : 'triangle';
      o.frequency.setValueAtTime({ place: 540, opp: 420, end: 660, low: 300, bad: 220 }[kind] || 500, t);
      if (kind === 'end') o.frequency.exponentialRampToValueAtTime(990, t + 0.25);
      g.gain.setValueAtTime(0.13, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'end' ? 0.35 : 0.11));
      o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + 0.4);
    } catch (e) { /* no audio */ }
  }

  /* ---------- state ---------- */
  var api = null, root = null, G = null, N = null, view = 'setup', ticker = null, lobby = null;

  function seatOf(col) { return G.seats[col]; }
  function pos() { return C.positionAt(G.rec); }
  function toMove() { return G.rec.moves.length % 2 === 0 ? 1 : 2; }
  function hasBot() { return G.mode === 'coach' || G.mode === 'match'; }
  /* one coaching level per game type: 'off' (real game) | 'light' | 'full' */
  function coachLevel() {
    if (!G) return 'off';
    if (G.mode === 'coach') return P.coach;
    if (G.mode === 'local') return P.cfg.localCoach;
    return 'off';
  }
  function setCoachLevel(v) { if (G && G.mode === 'local') P.cfg.localCoach = v; else P.coach = v; savePrefs(); }
  function insightsOn() { return coachLevel() !== 'off'; }
  function fullCoach() { return coachLevel() === 'full'; }
  function canUndo() { return !!G && (G.mode === 'local' || (G.mode === 'coach' && insightsOn())); }
  function wantThink() { return insightsOn(); }
  function myTurn() {
    if (!G || G.over || G.botThinking) return false;
    var s = seatOf(toMove());
    if (s !== 'human') return false;
    if (G.mode === 'online' && (!N || !N.open)) return false;
    return true;
  }
  function viewer() { // the colour shown at the bottom
    if (G.mode === 'local') return 1;
    return G.human;
  }

  function newGame(cfg, opts) {
    opts = opts || {};
    engines();
    if (G) { G.botTok++; G.thinkTok++; }
    try { engBot.cancel(); engCoach.cancel(); } catch (e) { /* ignore */ }
    var mode = cfg.mode, clock = opts.clock !== undefined ? opts.clock : tcOf(cfg);
    if (mode === 'match' && !clock) clock = { initialMs: 180000, incrementMs: 2000 };
    var human = opts.human || (cfg.colour === 'blue' ? 2 : cfg.colour === 'random' ? (Math.random() < 0.5 ? 1 : 2) : 1);
    var seats = [null, 'human', 'human'];
    if (mode === 'coach' || mode === 'match') seats[3 - human] = 'bot';
    if (mode === 'online') seats[3 - human] = 'remote';
    var players = {};
    [1, 2].forEach(function (c) {
      var p = { name: 'Player', kind: seats[c] };
      if (seats[c] === 'bot') { p.name = botName(cfg.level) + ' (bot L' + cfg.level + ')'; p.level = cfg.level; }
      else if (seats[c] === 'remote') p.name = (N && N.peerName) || 'Opponent';
      else p.name = mode === 'local' ? CAP[c] + ' player' : (mode === 'online' ? cfg.name || 'You' : 'You');
      players[NAME[c]] = p;
    });
    var rec = { id: 'g_' + Date.now(), size: cfg.size, swap: !!cfg.swap, moves: (opts.moves || []).map(function (m) { return { m: m.m, by: m.by }; }),
      players: players, clock: clock, mode: mode, result: null, started: Date.now(), ended: null };
    G = { cfg: Object.assign({}, cfg), mode: mode, rec: rec, human: human, seats: seats, level: cfg.level,
      clockOn: !!clock, ms: [0, clock ? clock.initialMs : 0, clock ? clock.initialMs : 0], inc: clock ? clock.incrementMs : 0, turnT0: now(), paused: false,
      snaps: {}, evals: {}, grades: {}, think: null, thinkPly: -1, thinkDone: false, thinkT0: 0, thinkMs: 1, thinkTok: 0, botTok: 0, botThinking: false,
      fb: null, pend: null, botNote: '', hint: null, preview: null, fresh: -1, over: false, fromPos: !!opts.moves, resignArm: 0, flash: '', ratingDelta: null, lowWarned: {} };
    G.snaps[rec.moves.length] = [0, G.ms[1], G.ms[2]];
    view = 'game';
    renderGame();
    sfx('start');
    if (hasBot() && !opts.moves) { var gg = G; setTimeout(function () { if (G === gg && !G.over) say('greet'); }, 650); }
    nextTurn();
  }

  /* ---------- moves ---------- */
  function play(mv, src, remoteClock) {
    if (!G || G.over) return false;
    var g = G.rec, why = C.illegalReason(g, mv);
    if (why) { G.flash = why; renderStatus(); return false; }
    var mover = toMove(), n = g.size, t = now(), spent = G.paused ? 0 : t - G.turnT0;
    var entry = { m: mv, by: NAME[mover], ms: Math.round(spent) };
    if (G.clockOn) {
      if (typeof remoteClock === 'number') G.ms[mover] = remoteClock;
      else {
        G.ms[mover] -= spent;
        if (G.ms[mover] <= 0) { G.ms[mover] = 0; return flagged(mover); }
        G.ms[mover] += G.inc;
      }
      entry.clock = Math.round(G.ms[mover]);
    }
    if (src === 'human' && insightsOn()) grade(mv, mover);
    else if (src === 'human') G.fb = null;
    g.moves.push(entry);
    var ply = g.moves.length;
    G.snaps[ply] = [0, G.ms[1], G.ms[2]];
    G.turnT0 = t; G.hint = null; G.preview = null; G.flash = ''; G.resignArm = 0;
    var p = pos(); G.fresh = p.last ? idxOf(p.last, n) : -1;
    G.thinkTok++; try { engCoach.cancel(); } catch (e) { /* ignore */ }
    G.think = null; G.thinkPly = -1;
    if (src === 'human' && G.mode === 'online' && N && N.room) { try { N.room.send({ t: 'move', m: mv, ply: ply, clock: entry.clock, ms: entry.ms }); } catch (e) { G.flash = 'Could not send the move.'; } }
    var pi = mv === 'swap' ? -1 : idxOf(mv, n), pc = pi >= 0 ? pi % n : 0;
    if (mv === 'swap') { sfx('swap'); if (src === 'human' && hasBot()) say('swapped', { by: 'player' }); }
    else sfx(src === 'human' || G.mode === 'local' ? 'place' : 'placeOpp', { pitch: pc / Math.max(1, n - 1) });
    if (src === 'human') buzz('place');
    var w = C.winner(p.board, n);
    if (w) { end(w, 'connection'); return true; }
    nextTurn();
    if (pi >= 0) moveFx(p.board, n, pi, mover, src);
    return true;
  }
  function grade(mv, mover) {
    var ply = G.rec.moves.length, T = G.thinkPly === ply ? G.think : null;
    if (mv === 'swap') { G.grades[ply + 1] = 'swap'; G.fb = { ply: ply + 1, cls: 'swap', text: 'Swapped. Red\'s opening stone is yours now, mirrored, and Red moves again.' }; return; }
    if (!T || !T.best || !T.best.length) { G.fb = { ply: ply + 1, cls: null, text: 'Played before the coach had a look, so no grade this time.' }; return; }
    var best = T.best[0], hit = null;
    T.best.forEach(function (b) { if (b.cell === mv && !hit) hit = b; });
    var info = { ply: ply + 1, mover: mover, bestWr: best.winrate, best: best, second: T.best[1] ? T.best[1].winrate : null, forced: T.best.length > 1 && best.winrate > 0.35 && T.best[1].winrate < best.winrate - 0.4 };
    if (best.cell === mv) return finishGrade(info, best.winrate, hit);
    if (hit && hit.visits > 30) return finishGrade(info, hit.winrate, hit);
    G.pend = info; G.fb = { ply: ply + 1, cls: 'pending', text: 'Checking ' + mv + '…' };
  }
  function lc(s) { s = String(s || ''); return s.charAt(0).toLowerCase() + s.slice(1); }
  function noDot(s) { return String(s || '').replace(/\.\s*$/, ''); }
  function finishGrade(info, playedWr, hit) {
    var loss = Math.max(0, info.bestWr - playedWr), mv = G.rec.moves[info.ply - 1] ? G.rec.moves[info.ply - 1].m : (hit && hit.cell);
    var isBest = info.best.cell === mv, cls;
    if (isBest) cls = info.forced ? 'forced' : 'best';
    else cls = loss < 0.02 ? 'excellent' : loss < 0.05 ? 'good' : loss < 0.10 ? 'inaccuracy' : loss < 0.20 ? 'mistake' : 'blunder';
    var text, bw = info.best.why ? ', which ' + lc(noDot(info.best.why)) : '';
    if (info.best.cell === 'swap') bw = '';
    if (isBest) text = info.forced ? mv + ' was the only move.' : mv + ', the engine\'s first choice.';
    else if (cls === 'excellent') text = mv + ' is as good as the top choice.';
    else if (cls === 'good') text = info.best.cell + ' was slightly better.';
    else if (cls === 'inaccuracy') text = 'Better was ' + info.best.cell + bw + '.';
    else text = mv + ' costs about ' + pct(loss) + '. Better was ' + info.best.cell + bw + '.';
    G.grades[info.ply] = cls;
    var brilliant = cls === 'best' && info.second !== null && info.bestWr - info.second > 0.12 && info.ply > 2;
    G.fb = { ply: info.ply, cls: cls, text: text, better: isBest ? null : info.best.cell, loss: loss, brilliant: brilliant,
      anim: brilliant || cls === 'best' ? 'ar-fl' : cls === 'mistake' || cls === 'blunder' ? 'ar-shake' : '' };
    var gs = brilliant ? 'brilliant' : cls === 'best' || cls === 'excellent' ? 'good' : cls === 'mistake' || cls === 'blunder' ? cls : '';
    if (gs) setTimeout(function () { sfx(gs); if (gs === 'mistake' || gs === 'blunder') buzz('mistake'); }, 260);
    if (hasBot() && info.mover === G.human) {
      if (cls === 'best' && !info.forced) say('playerBest', { move: mv });
      else if (cls === 'mistake' || cls === 'blunder') say(cls === 'mistake' ? 'playerMistake' : 'playerBlunder', { move: mv, better: info.best.cell });
    }
    G.pend = null;
  }
  function setEval(ply, evalRed) {
    if (typeof evalRed !== 'number' || !isFinite(evalRed)) return;
    G.evals[ply] = Math.max(0, Math.min(1, evalRed));
    if (G.pend && G.pend.ply === ply) {
      var wr = G.pend.mover === 1 ? evalRed : 1 - evalRed;
      finishGrade(G.pend, Math.min(wr, G.pend.bestWr), null);
      renderInsights(); renderMoves(); renderBoard();
    }
  }
  function nextTurn() {
    var col = toMove(), s = seatOf(col);
    if (s === 'bot') botTurn();
    else if (s === 'human' && wantThink()) startThink();
    renderAll();
  }
  function thinkMsFor(n) { return { 5: 1100, 7: 1600, 9: 2200, 11: 2800 }[n] || 2000; }
  function startThink(forHint) {
    if (!G || G.over) return;
    var ply = G.rec.moves.length, p = pos(), tok = ++G.thinkTok, ms = thinkMsFor(G.rec.size);
    G.think = null; G.thinkPly = ply; G.thinkDone = false; G.thinkT0 = now(); G.thinkMs = ms;
    var job;
    try {
      job = engCoach.think({ size: G.rec.size, board: Array.prototype.slice.call(p.board), toMove: p.toMove, timeMs: ms, multiPV: 5,
        swapAvailable: !!(G.rec.swap && ply <= 1) }, function (part) {
        if (!G || tok !== G.thinkTok || !part) return;
        G.think = part; renderInsights(); renderBoard(); if (part.evalRed !== undefined) renderAdv(part.evalRed);
      });
    } catch (e) { return; }
    safe(job).then(function (r) {
      if (!G || tok !== G.thinkTok || !r) return;
      G.think = r; G.thinkDone = true;
      setEval(ply, r.evalRed);
      if (forHint) showHint(r);
      renderAll();
    }).catch(noop);
  }
  function botTurn() {
    var tok = ++G.botTok, p = pos(), col = p.toMove, t0 = now(), ply = G.rec.moves.length;
    G.botThinking = true;
    var delay = 350 + Math.random() * 450;
    var job;
    try {
      job = engBot.bestMove({ size: G.rec.size, board: Array.prototype.slice.call(p.board), toMove: col, level: G.level,
        swapAvailable: !!(G.rec.swap && ply <= 1), firstMove: ply === 0, swapRule: !!G.rec.swap,
        timeMs: G.clockOn ? Math.max(250, Math.min(6000, remaining(col) / 25)) : undefined });
    } catch (e) { job = Promise.reject(e); }
    safe(job).then(function (r) {
      if (!G || tok !== G.botTok || G.over) return;
      setTimeout(function () {
        if (!G || tok !== G.botTok || G.over) return;
        G.botThinking = false;
        var mv = r && r.cell;
        if (!mv || C.illegalReason(G.rec, mv)) mv = fallbackMove();
        if (r && typeof r.evalRed === 'number') setEval(ply, r.evalRed);
        G.botNote = botExplain(mv, r, p);
        play(mv, 'bot');
        if (G && !G.over) botReact(mv, r, col, ply);
      }, Math.max(0, delay - (now() - t0)));
    }).catch(function (e) {
      if (!G || tok !== G.botTok || G.over || (e && e.cancelled)) return;
      G.botThinking = false; G.botNote = 'The bot had a hiccup and played a quick move.'; play(fallbackMove(), 'bot');
    });
  }
  /* the bot's mood, from its own evaluation after each of its moves; HexPersona decides whether to speak */
  function botReact(mv, r, col, ply) {
    var ev = r && typeof r.evalRed === 'number' ? (col === 1 ? r.evalRed : 1 - r.evalRed) : null, prev = G.lastBotEval;
    if (ev !== null) G.lastBotEval = ev;
    var ctx = { move: mv, evalBot: ev };
    if (mv === 'swap') return say('swapped', { by: 'bot', evalBot: ev });
    if (ply === 0 && G.rec.swap) return say('swapOffer', ctx);
    if (ev === null) return;
    if (typeof prev === 'number') {
      if (!insightsOn() && ev - prev > 0.25) return say('playerBlunder', ctx);
      if (!insightsOn() && ev - prev > 0.12) return say('playerMistake', ctx);
      if (prev > 0.7 && ev < 0.4) { G.comebackSaid = true; return say('comeback', ctx); }
      if (prev < 0.6 && ev >= 0.7) return say('botStrong', ctx);
    }
    if (ev > 0.85 && !G.saidAhead) { G.saidAhead = true; return say('botAhead', ctx); }
    if (ev < 0.2 && !G.saidBehind) { G.saidBehind = true; return say('botBehind', ctx); }
  }
  /* speech bubble beside the bot's bar: one at a time, ~4 s, muted by the "Opponent chat" setting */
  function say(ev, ctx) {
    if (!G || !hasBot() || !P.chat || !window.HexPersona || !window.HexPersona.say) return;
    var line; try { line = window.HexPersona.say(G.level, ev, Object.assign({ ply: G.rec.moves.length, size: G.rec.size, playerName: P.cfg.name, name: P.cfg.name }, ctx || {})); } catch (e) { line = null; }
    if (!line) return;
    G.bubble = { text: String(line), until: Date.now() + 4200 }; renderBubble();
  }
  function renderBubble() {
    var el = root && root.querySelector('#ar-bubble'); if (!el || !G) return;
    var b = G.bubble, on = !!(b && Date.now() < b.until && !G.over);
    if (!on) { if (el.classList.contains('on')) el.classList.remove('on'); return; }
    if (el.__t !== b.text) { el.__t = b.text; el.textContent = b.text; el.classList.remove('on'); void el.offsetWidth; }
    el.classList.add('on');
  }

  /* ---------- board effects: an overlay SVG in the board's own coordinates, so re-renders never cut an effect short ---------- */
  function syncFx() {
    var fx = root && root.querySelector('#ar-fx'), sv = root && root.querySelector('#ar-board svg.board'); if (!fx || !sv) return;
    var box = fx.parentNode.getBoundingClientRect(), r = sv.getBoundingClientRect();
    if (fx.getAttribute('viewBox') !== sv.getAttribute('viewBox')) fx.setAttribute('viewBox', sv.getAttribute('viewBox'));
    fx.style.left = (r.left - box.left) + 'px'; fx.style.top = (r.top - box.top) + 'px'; fx.style.width = r.width + 'px'; fx.style.height = r.height + 'px';
  }
  function fxAdd(tag, attrs, cls, ms) {
    var fx = root && root.querySelector('#ar-fx'); if (!fx) return null;
    var e = document.createElementNS(SVGNS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]);
    e.setAttribute('class', cls); fx.appendChild(e);
    if (ms) setTimeout(function () { if (e.parentNode) e.parentNode.removeChild(e); }, ms);
    return e;
  }
  function cxy(i) { var n = G.rec.size, c = i % n, r = (i - c) / n, g = window.HexBoard.geom; return g ? [g.x(c, r), g.y(c, r)] : [0, 0]; }
  function bridgesAt(board, n, i, col) {
    var c = i % n, r = (i - c) / n, out = [];
    C.bridgeLinks(c, r, n, n).forEach(function (l) {
      var t = l.to[1] * n + l.to[0];
      if (board[t] === col && !board[l.via[0][1] * n + l.via[0][0]] && !board[l.via[1][1] * n + l.via[1][0]]) out.push(t);
    });
    return out;
  }
  function winCells(board, n, col) {
    var out = [], b = Int8Array.from(board);
    for (var i = 0; i < n * n && out.length < 3; i++) { if (b[i]) continue; b[i] = col; if (C.connected(b, n, col)) out.push(i); b[i] = 0; }
    return out;
  }
  function moveFx(board, n, i, col, src) {
    if (!window.HexBoard.geom || !root) return;
    syncFx();
    var p = cxy(i), S = window.HexBoard.geom.S, gid = G.rec.id;
    fxAdd('circle', { cx: p[0].toFixed(1), cy: p[1].toFixed(1), r: (S * 0.7).toFixed(1) }, 'ar-ripple ' + NAME[col], 800);
    var br = bridgesAt(board, n, i, col).slice(0, 2);
    if (br.length) {
      setTimeout(function () {
        if (!G || G.rec.id !== gid) return;
        br.forEach(function (t) { var q = cxy(t); fxAdd('line', { x1: p[0].toFixed(1), y1: p[1].toFixed(1), x2: q[0].toFixed(1), y2: q[1].toFixed(1) }, 'ar-bridge ' + NAME[col], 1300); });
        sfx('bridge', { pitch: (i % n) / Math.max(1, n - 1) });
      }, 140);
    }
    // the side that just moved threatens to connect next turn: pulse those cells once (for the player who must answer)
    var answerer = 3 - col, warn = G.mode === 'local' || (seatOf(answerer) === 'human' && src !== 'human');
    if (!warn) return;
    var th = winCells(board, n, col);
    if (!th.length) return;
    setTimeout(function () {
      if (!G || G.rec.id !== gid || G.over) return;
      th.forEach(function (t) { var q = cxy(t); fxAdd('polygon', { points: hexPts(q[0], q[1], S * 0.96) }, 'ar-threat ' + NAME[col], 1700); });
      sfx('threat');
    }, 260);
  }
  function hoverGhost(cell) {
    var fx = root && root.querySelector('#ar-fx'); if (!fx || !G) return;
    var h = fx.querySelector('.ar-hov');
    var ok = cell && myTurn() && window.HexBoard.geom && pos().board[idxOf(cell, G.rec.size)] === 0;
    if (!ok) { if (h) h.style.display = 'none'; return; }
    if (!h) { h = fxAdd('circle', { r: (window.HexBoard.geom.S * 0.68).toFixed(1) }, 'ar-hov'); }
    var q = cxy(idxOf(cell, G.rec.size));
    h.setAttribute('cx', q[0].toFixed(1)); h.setAttribute('cy', q[1].toFixed(1));
    h.setAttribute('class', 'ar-hov ' + NAME[toMove()]); h.style.display = '';
  }

  /* ---------- the end of a game: chain lights up stone by stone, edges glow, hexes rise and fall, the card slides up ---------- */
  function humanEvals() {
    var out = [], h = G.mode === 'local' ? 0 : G.human;
    if (!h) return out;
    Object.keys(G.evals).forEach(function (k) { var v = G.evals[k]; out.push(h === 1 ? v : 1 - v); });
    return out;
  }
  function endStory(winner, reason) {
    var r = reason, wc = winner, n = G.rec.moves.length, mv = n + ' move' + (n === 1 ? '' : 's');
    var oppName = function (c) { return seatOf(c) === 'bot' ? botName(G.level) : G.rec.players[NAME[c]].name; };
    var E = { head: '', sub: '', kind: 'win' };
    if (G.mode === 'local') {
      E.head = CAP[wc] + ' wins.';
      E.sub = r === 'connection' ? 'Joined ' + (wc === 1 ? 'top and bottom' : 'left and right') + ' in ' + mv + '.' : r === 'resign' ? CAP[3 - wc] + ' resigned after ' + mv + '.' : CAP[3 - wc] + '\'s clock ran out after ' + mv + '.';
      return E;
    }
    var youWin = wc === G.human, ev = humanEvals(), lo = ev.length ? Math.min.apply(null, ev) : 0.5;
    if (youWin) {
      var grades = Object.keys(G.grades).filter(function (k) { return (+k % 2 === 1) === (G.human === 1); }).map(function (k) { return G.grades[k]; });
      var clean = grades.length >= 3 ? grades.every(function (g) { return /^(best|excellent|good|forced|swap)$/.test(g); }) : (ev.length >= 4 && lo >= 0.42);
      E.comeback = lo < 0.28; E.flawless = !E.comeback && clean && n >= 6;
      if (r === 'connection') { E.head = E.flawless ? 'Flawless.' : E.comeback ? 'What a comeback.' : 'You win.'; E.sub = 'Connected in ' + mv + '.'; }
      else if (r === 'resign') { E.head = 'You win.'; E.sub = oppName(3 - wc) + ' resigned after ' + mv + '.'; }
      else { E.head = 'You win on time.'; E.sub = oppName(3 - wc) + '\'s clock ran out after ' + mv + '.'; }
    } else {
      E.kind = 'lose';
      if (r === 'connection') { E.head = oppName(wc) + ' wins.'; E.sub = 'Connected in ' + mv + '.'; }
      else if (r === 'resign') { E.head = 'Resigned.'; E.sub = 'After ' + mv + '.'; }
      else { E.head = 'Out of time.'; E.sub = 'Your clock ran out after ' + mv + '.'; }
    }
    return E;
  }
  function celebrate() {
    var E = G.endFx; if (!E || !root) return;
    var gid = G.rec.id, host = root.querySelector('#ar-board');
    if (host) host.style.setProperty('--ed', (E.path ? Math.min(E.path.length * CH, 1600) : 0) + 'ms');
    setTimeout(function () { if (G && G.rec.id === gid && G.endFx === E) { E.phase = 'done'; } }, E.delay + 900);
    if (E.kind !== 'win' || reduced()) return;
    // particles: small hexes in the winner's colour (and a little gold) rising from the chain, then drifting down
    var box = root.querySelector('.ar-boardbox'); if (!box || !box.getBoundingClientRect) return;
    var cv = document.createElement('canvas'); cv.className = 'ar-cv'; box.appendChild(cv);
    var rb = box.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(rb.width * dpr); cv.height = Math.round(rb.height * dpr);
    var ctx = cv.getContext && cv.getContext('2d'); if (!ctx) { cv.remove(); return; }
    ctx.scale(dpr, dpr);
    var cs = getComputedStyle(root), col = (cs.getPropertyValue(E.colour === 1 ? '--red' : '--blue') || (E.colour === 1 ? '#c8382c' : '#2a5fb0')).trim(), gold = (cs.getPropertyValue('--gold') || '#9a7420').trim();
    var src = [];
    (E.path && E.path.length ? E.path : []).forEach(function (i, k) {
      var st = root.querySelector('#ar-board [data-i="' + i + '"]'); if (!st) return;
      var q = st.getBoundingClientRect(); src.push({ x: q.left + q.width / 2 - rb.left, y: q.top + q.height / 2 - rb.top, t: k * CH, s: q.width });
    });
    if (!src.length) src.push({ x: rb.width / 2, y: rb.height / 2, t: 0, s: 30 });
    var per = Math.max(4, Math.min(12, Math.round(150 / src.length))), P2 = [];
    src.forEach(function (o) {
      for (var j = 0; j < per; j++) {
        var a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, v = 120 + Math.random() * 230;
        P2.push({ x: o.x + (Math.random() - 0.5) * o.s * 0.5, y: o.y + (Math.random() - 0.5) * o.s * 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t0: o.t + Math.random() * 120,
          life: 1300 + Math.random() * 900, r: 2.5 + Math.random() * 3.5, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 8, c: Math.random() < 0.22 ? gold : col });
      }
    });
    var t0 = performance.now(), last = t0, end = Math.max.apply(null, P2.map(function (p) { return p.t0 + p.life; }));
    function frame(t) {
      if (!G || G.rec.id !== gid || !cv.isConnected) { cv.remove(); return; }
      var dt = Math.min(0.05, (t - last) / 1000), el = t - t0; last = t;
      ctx.clearRect(0, 0, rb.width, rb.height);
      P2.forEach(function (p) {
        var a = el - p.t0; if (a < 0 || a > p.life) return;
        p.vy += 520 * dt; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        var f = a / p.life, al = f < 0.1 ? f / 0.1 : f > 0.6 ? (1 - f) / 0.4 : 1;
        ctx.globalAlpha = Math.max(0, al) * 0.9; ctx.fillStyle = p.c; ctx.beginPath();
        for (var k = 0; k < 6; k++) { var an = p.rot + k * Math.PI / 3, px = p.x + p.r * Math.cos(an), py = p.y + p.r * Math.sin(an); if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
        ctx.closePath(); ctx.fill();
      });
      if (el < end) requestAnimationFrame(frame); else cv.remove();
    }
    requestAnimationFrame(frame);
  }
  function countUp(el, from, to, delay) {
    if (!el || from === to) return;
    if (reduced()) { el.textContent = to; return; }
    el.textContent = from;
    setTimeout(function () {
      var t0 = performance.now();
      (function f(t) { var k = Math.min(1, (t - t0) / 900), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(from + (to - from) * e); if (k < 1 && el.isConnected) requestAnimationFrame(f); })(t0);
    }, delay);
  }

  function fallbackMove() {
    var p = pos(), n = G.rec.size, free = [];
    for (var i = 0; i < n * n; i++) if (!p.board[i]) free.push(i);
    var w = C.instantWin(p.board, n, p.toMove); if (w >= 0) return cname(w, n);
    var b = C.instantWin(p.board, n, 3 - p.toMove); if (b >= 0) return cname(b, n);
    return cname(free[Math.floor(Math.random() * free.length)], n);
  }
  function botExplain(mv, r, p) {
    var who = botName(G.level);
    if (mv === 'swap') { var f = C.parseCell(G.rec.moves[0].m); return who + ' swapped, so your opening stone is now blue at ' + C.cellName(f.r, f.c) + '. You move again.'; }
    var why = r && r.why ? String(r.why) : '';
    if (why && /^(Red|Blue) /.test(why)) why = why.replace(/^(Red|Blue) /, '');
    return who + ' played <b>' + esc(mv) + '</b>' + (why ? ', which ' + esc(lc(noDot(why))) + '.' : '.');
  }
  function flagged(col) {
    sfx('flag');
    if (G.mode === 'online' && N && N.room && col === G.human) { try { N.room.send({ t: 'timeout' }); } catch (e) { /* ignore */ } }
    end(3 - col, 'timeout');
    return false;
  }
  function end(winner, reason) {
    if (!G || G.over) return;
    if (G.clockOn && !G.paused) { var s = toMove(); G.ms[s] = Math.max(0, G.ms[s] - (now() - G.turnT0)); }
    G.over = true; G.botTok++; G.thinkTok++; G.botThinking = false; G.hint = null; G.preview = null;
    try { engBot.cancel(); engCoach.cancel(); } catch (e) { /* ignore */ }
    G.rec.result = { winner: NAME[winner], reason: reason }; G.rec.ended = Date.now();
    if (G.mode === 'match' && !G.fromPos && !G.rated) {
      G.rated = true;
      var opp = (LEVELS[G.level] || LEVELS[2]).rating, exp = 1 / (1 + Math.pow(10, (opp - P.rating) / 400)), sc = winner === G.human ? 1 : 0;
      var d = Math.round(32 * (sc - exp)); P.rating += d; P.rated++; if (sc) P.wins++; else P.losses++; G.ratingDelta = d; savePrefs();
    }
    saveRecord(G.rec);
    // story, streak and first wins against each bot
    var E = endStory(winner, reason), p = pos(), rm = reduced();
    E.colour = winner; E.path = reason === 'connection' ? C.winPath(p.board, G.rec.size, winner) : null;
    E.delay = rm ? 0 : E.path ? Math.min(E.path.length * CH, 1600) + 380 : 260; E.phase = 'live';
    if (G.mode === 'local' || G.mode === 'online') E.kind = G.mode === 'local' || winner === G.human ? 'win' : 'lose';
    if (hasBot() && !G.fromPos && !G.counted) {
      G.counted = true;
      if (winner === G.human) {
        P.streak++; P.bestStreak = Math.max(P.bestStreak, P.streak);
        var bk = String(G.level), list = P.beaten[bk] || [];
        if (list.indexOf(G.rec.size) < 0) { list.push(G.rec.size); P.beaten[bk] = list; E.unlock = 'First win against ' + botName(G.level) + ' on ' + G.rec.size + '\u00d7' + G.rec.size + '.'; }
      } else P.streak = 0;
      savePrefs();
      if (P.streak >= 2 && winner === G.human) E.streak = P.streak + ' wins in a row.';
    }
    if (hasBot() && P.chat && window.HexPersona && window.HexPersona.say) {
      var ev = winner === G.human ? 'lose' : reason === 'resign' ? 'resign' : reason === 'timeout' ? 'timeout' : 'win';
      try { E.line = window.HexPersona.say(G.level, ev, { ply: G.rec.moves.length, size: G.rec.size, playerName: P.cfg.name, name: P.cfg.name, evalBot: winner === G.human ? 0 : 1 }); } catch (e) { E.line = null; }
      if (!E.line && ev !== 'win' && ev !== 'lose') { try { E.line = window.HexPersona.say(G.level, winner === G.human ? 'lose' : 'win', {}); } catch (e) { /* ignore */ } }
    }
    G.endFx = E; G.cardShown = false; G.bubble = null;
    sfx(E.kind === 'win' ? 'win' : 'lose'); buzz(E.kind === 'win' ? 'win' : 'lose');
    renderAll();
    celebrate();
  }
  function undo() {
    if (!canUndo()) return;
    var g = G.rec; if (!g.moves.length) return;
    G.botTok++; G.thinkTok++; G.botThinking = false;
    try { engBot.cancel(); engCoach.cancel(); } catch (e) { /* ignore */ }
    if (G.mode === 'coach') {
      while (g.moves.length && seatOf(g.moves.length % 2 === 1 ? 1 : 2) === 'bot') g.moves.pop();
      if (g.moves.length) g.moves.pop();
    } else g.moves.pop();
    var ply = g.moves.length, sn = G.snaps[ply];
    if (sn) { G.ms[1] = sn[1]; G.ms[2] = sn[2]; }
    Object.keys(G.evals).forEach(function (k) { if (+k > ply) delete G.evals[k]; });
    Object.keys(G.grades).forEach(function (k) { if (+k > ply) delete G.grades[k]; });
    if (G.over) { G.over = false; G.rec.result = null; G.rec.ended = null; G.endFx = null; G.cardShown = false; var cv = root && root.querySelector('.ar-cv'); if (cv) cv.remove(); }
    G.fb = null; G.pend = null; G.botNote = ''; G.hint = null; G.preview = null; G.fresh = -1; G.turnT0 = now(); G.flash = 'Move taken back.';
    nextTurn();
  }
  function hint() {
    if (!G || G.over || !myTurn() || !insightsOn()) return;
    var ply = G.rec.moves.length, T = G.thinkPly === ply ? G.think : null;
    if (T && G.thinkDone && T.best && T.best[0]) { showHint(T); renderAll(); } else { G.flash = 'Looking for a hint…'; renderStatus(); startThink(true); }
  }
  function showHint(r) {
    var b = r && r.best && r.best[0]; if (!b) { G.flash = 'No hint available.'; return; }
    if (b.cell === 'swap') { G.hint = null; G.flash = 'Try swapping. ' + esc(b.why || ''); return; }
    G.hint = idxOf(b.cell, G.rec.size); G.flash = 'Try <b>' + esc(b.cell) + '</b>, circled on the board.';
  }
  function resign() {
    if (!G || G.over) return;
    if (G.mode === 'local' && !G.rec.moves.length) return;
    if (!G.resignArm || now() - G.resignArm > 3000) { G.resignArm = now(); renderActions(); return; }
    var loser = G.mode === 'local' ? toMove() : G.human;
    if (G.mode === 'online' && N && N.room) { try { N.room.send({ t: 'resign' }); } catch (e) { /* ignore */ } }
    end(3 - loser, 'resign');
  }
  function rematch() {
    if (!G) return;
    if (G.mode === 'online') { askRematch(); return; }
    var cfg = Object.assign({}, G.cfg);
    newGame(cfg, { human: G.mode === 'local' ? 1 : 3 - G.human, clock: G.rec.clock });
  }
  function toSetup() {
    if (G) { G.botTok++; G.thinkTok++; try { engBot.cancel(); engCoach.cancel(); } catch (e) { /* ignore */ } }
    if (G && !G.over && G.mode === 'online' && N && N.room) { /* leaving an online game counts as resign */ try { N.room.send({ t: 'resign' }); } catch (e) { /* ignore */ } }
    if (N && N.room && (!G || G.mode === 'online')) { try { N.room.close(); } catch (e) { /* ignore */ } N = null; }
    G = null; view = 'setup'; renderSetup();
  }

  /* ---------- clock ---------- */
  function remaining(col) {
    if (!G.clockOn) return Infinity;
    if (!G.over && col === toMove() && !G.paused) return G.ms[col] - (now() - G.turnT0);
    return G.ms[col];
  }
  function fmt(ms) {
    if (ms === Infinity) return '';
    ms = Math.max(0, ms);
    if (ms < 10000) return '0:0' + (ms / 1000).toFixed(1);
    var s = Math.ceil(ms / 1000), m = Math.floor(s / 60); s = s % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function tick() {
    if (!G || view !== 'game' || !root) return;
    if (G.clockOn && !G.over) {
      [1, 2].forEach(function (c) {
        var el = root.querySelector('#ar-clock-' + c); if (!el) return;
        var r = remaining(c);
        el.textContent = fmt(r);
        var low = r < Math.min(20000, G.rec.clock.initialMs * 0.2);
        el.classList.toggle('ar-low', low);
        if (low && c === toMove() && !G.lowWarned[c] && seatOf(c) === 'human') { G.lowWarned[c] = true; sfx('lowtime'); if (hasBot()) say('lowtime'); }
        if (c === toMove() && seatOf(c) === 'human' && r < 10000 && r > 0) { var sec = Math.ceil(r / 1000); if (G.tickSec !== sec) { if (G.tickSec !== undefined && sec < G.tickSec) sfx('tick', { intensity: 1 - sec / 10 }); G.tickSec = sec; } }
      });
      var s = toMove(), rem = remaining(s);
      if (rem <= 0) {
        if (G.mode === 'online' && s !== G.human) { if (rem < -4000) end(G.human, 'timeout'); }
        else { G.ms[s] = 0; flagged(s); }
      }
    }
    renderBubble();
    var bar = root.querySelector('#ar-think-prog');
    if (bar) {
      bar.style.width = (G.over || G.thinkPly !== G.rec.moves.length ? 0 : G.thinkDone ? 100 : Math.min(100, (now() - G.thinkT0) / G.thinkMs * 100)) + '%';
      bar.style.opacity = G.thinkDone ? '0' : '1';
    }
  }
  function onVis() {
    if (!G || G.over || !G.clockOn || G.mode !== 'coach') return;
    if (document.hidden && !G.paused) { var s = toMove(); G.ms[s] -= now() - G.turnT0; G.paused = true; }
    else if (!document.hidden && G.paused && view === 'game') { G.paused = false; G.turnT0 = now(); }
  }

  /* ---------- online ---------- */
  function netOk() { return !!(window.HexNet && window.HexNet.host); }
  function netHandlers() {
    return {
      onOpen: function (peer) {
        N.open = true; N.peerName = (peer && peer.name) || 'Opponent'; N.status = 'Connected to ' + N.peerName;
        if (N.role === 'host') {
          if (G && G.mode === 'online' && !G.over && view === 'game') { // guest came back as a new session: resend start + full record
            try { N.room.send({ t: 'start', settings: N.settings, hostColour: NAME[N.hostColour] }); N.room.send({ t: 'sync', game: G.rec }); } catch (e) { /* ignore */ }
            renderAll();
          } else hostStart(N.hostColour);
        } else renderLobby();
      },
      onMessage: onNetMsg,
      onClose: function (reason) {
        N.open = false; N.status = reason === 'full' ? 'That room is full.' : reason === 'lost' ? 'Opponent did not come back.' : 'Opponent left the room.';
        if (G && view === 'game') { renderAll(); } else renderLobby();
      },
      onError: function (err) {
        var c = err && err.code, msg = { cdn: 'Could not load the multiplayer library (offline?). Try the same-device option.', broker: 'Could not reach the matchmaking server.', 'not-found': 'No room with that code.', taken: 'Code clash, try hosting again.', timeout: 'Connection timed out.', unsupported: 'This browser cannot do peer-to-peer play.', full: 'That room already has two players.', webrtc: 'Peer-to-peer connection failed.' }[c];
        if (N) { N.status = (err && err.message) || msg || ('Network error: ' + err); if (c === 'cdn' || c === 'broker') N.status += ' Tip: tick "Same device test" to play in two tabs without the internet.'; N.err = true; }
        if (G && view === 'game') renderAll(); else renderLobby();
      },
      onPeerLost: function () { if (!N) return; N.open = false; N.status = 'Connection lost, reconnecting...'; if (G) renderAll(); },
      onReconnect: function () { if (!N) return; N.open = true; N.status = 'Reconnected'; if (G) { G.turnT0 = now(); renderAll(); } },
      getSync: function () { return G && G.mode === 'online' ? G.rec : null; }
    };
  }
  function hostOnline() {
    if (!netOk()) return;
    var cfg = P.cfg, clock = tcOf(cfg);
    var hc = cfg.colour === 'blue' ? 2 : cfg.colour === 'random' ? (Math.random() < 0.5 ? 1 : 2) : 1;
    N = { role: 'host', open: false, status: 'Creating room...', chat: [], hostColour: hc, settings: { size: cfg.size, swap: !!cfg.swap, clock: clock, hostColour: NAME[hc] } };
    renderLobby();
    safe(window.HexNet.host({ name: cfg.name || 'Host', settings: N.settings, transport: cfg.sameDevice ? 'local' : 'peerjs' }, netHandlers())).then(function (room) {
      if (!N) { try { room.close(); } catch (e) { /* ignore */ } return; }
      N.room = room; N.code = room.code; N.link = room.link; if (!N.open) N.status = 'Waiting for your opponent to join...';
      renderLobby();
    }).catch(function (e) { netHandlers().onError(e); });
  }
  function joinOnline(code, transport) {
    if (!netOk()) return;
    var c = window.HexNet.normalizeCode ? window.HexNet.normalizeCode(code) : String(code || '').trim().toUpperCase();
    if (!c) { lobby = { err: 'Codes are 6 letters or digits, e.g. K7PQ2M.' }; renderSetup(); return; }
    N = { role: 'guest', open: false, status: 'Joining room ' + c + '...', chat: [], code: c };
    renderLobby();
    safe(window.HexNet.join(c, { name: P.cfg.name || 'Guest', transport: transport || (P.cfg.sameDevice ? 'local' : 'peerjs') }, netHandlers())).then(function (room) {
      if (!N) { try { room.close(); } catch (e) { /* ignore */ } return; }
      N.room = room; if (!N.open) N.status = 'Connecting to the host...'; renderLobby();
    }).catch(function (e) { netHandlers().onError(e); });
  }
  function hostStart(hc) {
    N.hostColour = hc; N.settings.hostColour = NAME[hc]; N.rematchAsked = N.rematchMine = false;
    try { N.room.send({ t: 'start', settings: N.settings, hostColour: NAME[hc] }); } catch (e) { /* ignore */ }
    startOnline(N.settings, hc);
  }
  function startOnline(settings, hc) {
    var my = N.role === 'host' ? hc : 3 - hc;
    var cfg = Object.assign({}, P.cfg, { mode: 'online', size: +settings.size || 7, swap: !!settings.swap });
    N.rematchAsked = N.rematchMine = false;
    newGame(cfg, { human: my, clock: settings.clock && settings.clock.initialMs ? { initialMs: +settings.clock.initialMs, incrementMs: +settings.clock.incrementMs || 0 } : null });
  }
  function onNetMsg(m) {
    if (!N) return;
    switch (m.t) {
      case 'start': if (N.role === 'guest' && !(G && G.mode === 'online' && !G.over && G.rec.moves.length)) { var hc = m.hostColour === 'blue' || m.hostColour === 2 ? 2 : 1; N.settings = m.settings; startOnline(m.settings, hc); } break;
      case 'move':
        if (!G || G.mode !== 'online' || G.over) return;
        if (m.ply !== G.rec.moves.length + 1 || seatOf(toMove()) !== 'remote') { N.status = 'Out of sync: press Resync.'; renderAll(); return; }
        var why = C.illegalReason(G.rec, m.m);
        if (why) { N.status = 'Opponent sent an illegal move (' + why + ') Press Resync.'; renderAll(); return; }
        play(m.m, 'remote', typeof m.clock === 'number' ? m.clock : undefined);
        break;
      case 'resign': if (G && !G.over) end(G.human, 'resign'); break;
      case 'timeout': if (G && !G.over) end(G.human, 'timeout'); break;
      case 'rematch?': N.rematchAsked = true; if (N.rematchMine) acceptRematch(); else renderAll(); break;
      case 'rematch!': if (N.role === 'host') hostStart(3 - N.hostColour); break;
      case 'chat': N.chat.push({ me: false, text: m.text }); if (N.chat.length > 50) N.chat.shift(); renderChat(); break;
      case 'sync': adoptSync(m.game); break;
    }
  }
  function adoptSync(game) {
    if (!G || G.mode !== 'online' || !game || !Array.isArray(game.moves)) return;
    var test = { size: G.rec.size, swap: G.rec.swap, moves: [] };
    for (var i = 0; i < game.moves.length; i++) { var mv = game.moves[i] && game.moves[i].m; if (C.illegalReason(test, mv)) break; test.moves.push({ m: mv, by: i % 2 ? 'blue' : 'red', clock: game.moves[i].clock }); }
    if (test.moves.length < G.rec.moves.length) return;
    G.rec.moves = test.moves;
    if (G.clockOn) [1, 2].forEach(function (c) { for (var k = test.moves.length - 1; k >= 0; k--) if (k % 2 === c - 1 && typeof test.moves[k].clock === 'number') { G.ms[c] = test.moves[k].clock; break; } });
    G.turnT0 = now(); N.status = 'Synced'; G.fresh = -1;
    if (game.result && game.result.winner && !G.over) { end(game.result.winner === 'red' ? 1 : 2, game.result.reason || 'connection'); return; }
    var p = pos(), w = C.winner(p.board, G.rec.size); if (w) { end(w, 'connection'); return; }
    renderAll();
  }
  function askRematch() {
    if (!N || !N.room) return;
    if (N.rematchAsked) { acceptRematch(); return; }
    N.rematchMine = true; try { N.room.send({ t: 'rematch?' }); } catch (e) { /* ignore */ } renderAll();
  }
  function acceptRematch() {
    try { N.room.send({ t: 'rematch!' }); } catch (e) { /* ignore */ }
    if (N.role === 'host') hostStart(3 - N.hostColour);
  }
  function sendChat(text) {
    text = String(text || '').trim(); if (!text || !N || !N.room) return;
    try { N.room.send({ t: 'chat', text: text.slice(0, 300) }); } catch (e) { return; }
    N.chat.push({ me: true, text: text }); if (N.chat.length > 50) N.chat.shift(); renderChat();
  }

  /* ---------- setup screen ---------- */
  function seg(key, opts, cur, cls) {
    return '<div class="ar-seg' + (cls ? ' ' + cls : '') + '" data-key="' + key + '" role="group">' + opts.map(function (o) {
      var on = String(o.v) === String(cur);
      return '<button type="button" data-v="' + o.v + '" class="' + (on ? 'on' : '') + '" aria-pressed="' + on + '"' + (o.dis ? ' disabled' : '') + (o.title ? ' title="' + o.title + '"' : '') + '>' + o.label + '</button>';
    }).join('') + '</div>';
  }
  function optRow(label, html, note) { return '<div class="ar-opt"><div class="ar-opt-l">' + label + '</div><div class="ar-opt-c">' + html + (note ? '<p class="ar-note">' + note + '</p>' : '') + '</div></div>'; }
  function ago(t) { var s = (Date.now() - t) / 1000; return s < 90 ? 'just now' : s < 5400 ? Math.round(s / 60) + ' min ago' : s < 129600 ? Math.round(s / 3600) + ' h ago' : Math.round(s / 86400) + ' d ago'; }
  function playing(on) { try { document.body.classList.toggle('ar-playing', !!on); } catch (e) { /* no body */ } }
  var moreOpen = false;
  function renderSetup() {
    if (!root) return;
    view = 'setup'; playing(false);
    var cfg = P.cfg, m = cfg.mode, net = netOk();
    if (m === 'online' && !net) m = cfg.mode = 'coach';
    var bot = m === 'coach' || m === 'match';
    var html = '<div class="ar-setup">' +
      '<header class="ar-head"><div><h1>Arena</h1><p>Choose how you want to play.</p></div>' +
      '<div class="ar-rating" title="Your rating from Match games against the bots"><span>Match rating</span><b>' + P.rating + '</b><small>' + P.wins + ' won &middot; ' + P.losses + ' lost</small>' + streakHTML() + '</div></header>' +
      '<div class="ar-modes" role="radiogroup" aria-label="Game type">' + Object.keys(MODES).map(function (k) {
        var M = MODES[k], dis = k === 'online' && !net;
        return '<button type="button" role="radio" aria-checked="' + (m === k) + '" class="ar-mode' + (m === k ? ' on' : '') + '" data-mode="' + k + '"' + (dis ? ' disabled' : '') + '><b>' + M.title + '</b><span>' + (dis ? 'Loading the multiplayer module…' : M.text) + '</span></button>';
      }).join('') + '</div><div class="ar-opts">';
    html += optRow('Board', seg('size', [5, 7, 9, 11].map(function (s) { return { v: s, label: s + '&times;' + s }; }), cfg.size), cfg.size === 5 ? 'Quick games, good for a first try.' : cfg.size === 11 ? 'The classic size. Games take a while.' : '');
    if (m !== 'local') html += optRow(m === 'online' ? 'Host plays' : 'You play', seg('colour', [{ v: 'red', label: dot(1) + ' Red' }, { v: 'blue', label: dot(2) + ' Blue' }, { v: 'random', label: 'Random' }], cfg.colour), cfg.colour === 'red' ? 'Red moves first and joins top to bottom.' : cfg.colour === 'blue' ? 'Blue moves second and joins left to right.' : '');
    if (bot) html += optRow('Opponent', seg('level', [1, 2, 3, 4, 5].map(function (l) { return { v: l, label: esc(botName(l)) }; }), cfg.level, 'ar-seg-wrap') + personaCard(cfg.level));
    if (m === 'coach' || m === 'local') {
      var cv = m === 'local' ? cfg.localCoach : P.coach;
      html += optRow('Coaching', seg('coach', COACH, cv), COACH_NOTE[cv]);
    }
    var tcs = TCS.map(function (t) { return { v: t.v, label: t.label, dis: m === 'match' && t.v === 'none' }; });
    html += optRow('Clock', seg('tc', tcs, m === 'match' && cfg.tc === 'none' ? '3+2' : cfg.tc), 'Minutes per player, plus seconds added each move.');
    if (cfg.tc === 'custom') html += optRow('', '<div class="ar-custom"><label>Minutes <input type="number" min="0.5" max="90" step="0.5" id="ar-cmin" value="' + cfg.customMin + '"></label><label>Seconds per move <input type="number" min="0" max="60" id="ar-cinc" value="' + cfg.customInc + '"></label></div>');
    html += '</div><details class="ar-more" id="ar-more"' + (moreOpen ? ' open' : '') + '><summary>More options</summary><div class="ar-opts">' +
      optRow('Swap rule', seg('swap', [{ v: 'off', label: 'Off' }, { v: 'on', label: 'On' }], cfg.swap ? 'on' : 'off'), 'The second player may take over the first stone. Keeps openings fair.') +
      optRow('Sound', '<label class="ar-check"><input type="checkbox" id="ar-sound"' + (soundOn() ? ' checked' : '') + '> Sounds for moves, the clock and the end of the game</label>') +
      (bot ? optRow('Opponent chat', '<label class="ar-check"><input type="checkbox" id="ar-chat"' + (P.chat ? ' checked' : '') + '> Let the bot say the odd word during the game</label>') : '') +
      '</div></details>';
    if (m === 'online') {
      html += '<div class="ar-online"><div class="ar-online-grid"><div><h3>Host a game</h3><p class="ar-muted">Uses the settings above. You get a code to send to your friend.</p>' +
        '<label class="ar-field">Your name <input id="ar-name" maxlength="30" value="' + esc(cfg.name) + '"></label>' +
        '<button class="ar-go" id="ar-host">Create room</button></div>' +
        '<div><h3>Join a game</h3><p class="ar-muted">Enter the six-character code you were given.</p>' +
        '<label class="ar-field">Room code <input id="ar-code" maxlength="8" autocomplete="off" placeholder="K7PQ2M" value="' + esc((lobby && lobby.code) || '') + '"></label>' +
        '<button class="ar-btn ar-btn-o" id="ar-join">Join room</button></div></div>' +
        '<label class="ar-check ar-same"><input type="checkbox" id="ar-same"' + (cfg.sameDevice ? ' checked' : '') + '> Same-device test: two tabs of this browser, no internet needed</label>' +
        (lobby && lobby.err ? '<div class="ar-err">' + esc(lobby.err) + '</div>' : '') +
        '<p class="ar-muted ar-small">Online games connect the two browsers directly, so each side can see the other\'s IP address. Play with people you trust.</p></div>';
    } else {
      html += '<div class="ar-start"><button class="ar-go" id="ar-start">' + (m === 'local' ? 'Start pass &amp; play' : m === 'match' ? 'Start match' : 'Start game') + '</button>' +
        '<span class="ar-muted ar-small">' + summaryLine(m) + '</span></div>';
    }
    var games = loadGames().slice(0, 5);
    if (games.length) {
      html += '<section class="ar-recent"><h3>Recent games</h3>' + games.map(function (g, i) {
        var me = g.players && (g.players.red && g.players.red.kind === 'human' && g.mode !== 'local' ? 'red' : g.players.blue && g.players.blue.kind === 'human' && g.mode !== 'local' ? 'blue' : null);
        var opp = me ? g.players[me === 'red' ? 'blue' : 'red'] : null;
        var res = g.result ? (me ? (g.result.winner === me ? '<span class="ar-w">Won</span>' : '<span class="ar-l">Lost</span>') : CAP[g.result.winner === 'red' ? 1 : 2] + ' won') : '<span class="ar-muted">Unfinished</span>';
        var how = g.result ? ({ connection: '', resign: ' by resignation', timeout: ' on time' }[g.result.reason] || '') : '';
        return '<div class="ar-rg">' + res + '<span>' + how + (opp ? ' vs ' + esc(String(opp.name).replace(/ \(bot L\d\)$/, '')) : (g.mode === 'local' ? ' &middot; pass &amp; play' : '')) + ' <span class="ar-muted">&middot; ' + g.size + '&times;' + g.size + ' &middot; ' + (g.moves ? g.moves.length : 0) + ' moves &middot; ' + ago(g.ended || g.started) + '</span></span>' +
          (window.DojoViews && window.DojoViews.review ? '<button class="ar-link" data-review="' + i + '">Review</button>' : '') + '</div>';
      }).join('') + '</section>';
    }
    html += '</div>';
    root.innerHTML = html;
    var sc = function (id, fn) { var e = root.querySelector(id); if (e) e.onchange = fn; };
    sc('#ar-cmin', function () { P.cfg.customMin = +this.value || 5; savePrefs(); });
    sc('#ar-cinc', function () { P.cfg.customInc = +this.value || 0; savePrefs(); });
    sc('#ar-sound', function () { setSound(this.checked); });
    sc('#ar-chat', function () { P.chat = this.checked; savePrefs(); });
    sc('#ar-same', function () { P.cfg.sameDevice = this.checked; savePrefs(); });
    sc('#ar-name', function () { P.cfg.name = this.value.trim().slice(0, 30) || 'Player'; savePrefs(); });
    var mo = root.querySelector('#ar-more'); if (mo) mo.addEventListener('toggle', function () { moreOpen = mo.open; });
    var bt = function (id, fn) { var e = root.querySelector(id); if (e) e.onclick = fn; };
    bt('#ar-start', startFromSetup);
    bt('#ar-host', function () { var n = root.querySelector('#ar-name'); if (n) { P.cfg.name = n.value.trim().slice(0, 30) || 'Player'; savePrefs(); } hostOnline(); });
    bt('#ar-join', function () { var n = root.querySelector('#ar-name'); if (n) { P.cfg.name = n.value.trim().slice(0, 30) || 'Player'; savePrefs(); } var c = root.querySelector('#ar-code').value; lobby = { code: c }; joinOnline(c); });
    root.querySelectorAll('[data-review]').forEach(function (b) { b.onclick = function () { var g = loadGames()[+b.getAttribute('data-review')]; if (g) api.show('review', { game: g }); }; });
  }
  function streakHTML() {
    if (P.streak < 2) return '';
    var k = Math.min(P.streak, 5), marks = '';
    for (var i = 0; i < k; i++) marks += '<svg viewBox="0 0 10 10" width="8" height="8" aria-hidden="true"><polygon points="' + hexPts(5, 5, 4.6) + '"/></svg>';
    return '<small class="ar-streak"><span class="ar-streak-m">' + marks + '</span>' + P.streak + ' wins in a row</small>';
  }
  function personaCard(l) {
    var L = LEVELS[l] || LEVELS[2], p = persona(l), sizes = P.beaten[String(l)] || [];
    var won = sizes.length ? '<p class="ar-unlock">' + HEXTICK + 'You beat ' + esc(botName(l)) + ' on ' + sizes.slice().sort(function (a, b) { return a - b; }).map(function (z) { return z + '&times;' + z; }).join(', ') + '.</p>' : '';
    if (!p) return '<p class="ar-note">' + L.desc + ' strength, rated about ' + L.rating + '.</p>' + won;
    return '<div class="ar-persona"><div class="ar-av">' + avatar(l, 48) + '</div><div class="ar-persona-t"><p><b>' + esc(p.name) + '</b>' + (p.title ? ' <span class="ar-muted">' + esc(p.title) + '</span>' : '') + '</p>' +
      (p.blurb ? '<p class="ar-persona-b">' + esc(p.blurb) + '</p>' : '') + '<p class="ar-note">' + L.desc + ' strength, rated about ' + L.rating + '.</p>' + won + '</div></div>';
  }
  function summaryLine(m) {
    var cfg = P.cfg, tc = m === 'match' && cfg.tc === 'none' ? '3+2' : cfg.tc, clk = tc === 'none' ? 'no clock' : tc === 'custom' ? tcLabel(tcOf(cfg)) + ' clock' : tc + ' clock';
    var bits = [cfg.size + '&times;' + cfg.size, clk];
    if (m === 'coach' || m === 'match') bits.unshift(esc(botName(cfg.level)));
    if (cfg.swap) bits.push('swap rule');
    if (m === 'match') bits.push('rated');
    return bits.join(' &middot; ');
  }
  function startFromSetup() {
    var cfg = Object.assign({}, P.cfg);
    if (cfg.mode === 'match' && cfg.tc === 'none') cfg.tc = '3+2';
    newGame(cfg);
  }
  function renderLobby() {
    if (!root || (G && view === 'game')) return;
    view = 'lobby'; playing(false);
    var h = '<div class="ar-setup"><div class="ar-lobby"><h2>' + (N && N.role === 'host' ? 'Your room' : 'Joining') + '</h2>';
    if (N && N.role === 'host' && N.code) {
      h += '<p class="ar-muted">Send this code to your friend.</p><div class="ar-code">' + esc(N.code) + '</div><div class="ar-linkrow"><input readonly id="ar-link" value="' + esc(N.link || '') + '"><button class="ar-btn ar-btn-o" id="ar-copy">Copy link</button><button class="ar-btn ar-btn-o" id="ar-copyc">Copy code</button></div>' +
        '<p class="ar-muted ar-small">' + P.cfg.size + '&times;' + P.cfg.size + ' &middot; swap ' + (P.cfg.swap ? 'on' : 'off') + ' &middot; ' + tcLabel(tcOf(P.cfg)) + ' &middot; you play ' + (N.hostColour === 1 ? 'Red' : 'Blue') + (N.room && N.room.transport === 'local' ? ' &middot; same-device mode: open the link in another tab' : '') + '</p>';
    }
    h += '<div class="ar-lobby-st' + (N && N.err ? ' ar-err' : '') + '">' + (N && !N.err && !N.open ? '<span class="ar-spin"></span>' : '') + esc(N ? N.status : '') + '</div>' +
      '<div class="ar-row"><button class="ar-btn" id="ar-cancel">' + (N && N.err ? 'Back' : 'Cancel') + '</button></div></div></div>';
    root.innerHTML = h;
    var cp = function (txt, btn) { try { navigator.clipboard.writeText(txt).then(function () { btn.textContent = 'Copied'; }, function () { btn.textContent = 'Select and copy'; }); } catch (e) { btn.textContent = 'Select and copy'; } };
    var b = root.querySelector('#ar-copy'); if (b) b.onclick = function () { cp(N.link, b); };
    var b2 = root.querySelector('#ar-copyc'); if (b2) b2.onclick = function () { cp(N.code, b2); };
    root.querySelector('#ar-cancel').onclick = function () { if (N && N.room) { try { N.room.close(); } catch (e) { /* ignore */ } } N = null; lobby = null; renderSetup(); };
  }

  /* ---------- game screen ---------- */
  function hasCoachPanel() { return G.mode === 'coach' || G.mode === 'local'; }
  function renderGame() {
    playing(true);
    var note = G.mode === 'online' ? 'online games' : G.mode === 'match' ? 'matches' : 'this game';
    root.innerHTML = '<div class="ar-game ar-m-' + G.mode + '">' +
      '<div class="ar-main">' +
      '<div class="ar-topwrap"><div class="ar-pbar" id="ar-pb-top"></div><div class="ar-bubble" id="ar-bubble" role="status" aria-live="polite"></div></div>' +
      '<div class="ar-boardbox"><div id="ar-board"></div><svg class="ar-fx" id="ar-fx" aria-hidden="true"></svg></div>' +
      '<div class="ar-pbar" id="ar-pb-bot"></div>' +
      '<div class="ar-adv" id="ar-adv"></div>' +
      '<div class="ar-status" id="ar-status" aria-live="polite"></div>' +
      '<div class="ar-over" id="ar-over"></div>' +
      '<div class="ar-actions" id="ar-actions"></div>' +
      '</div><aside class="ar-side">' +
      (hasCoachPanel() ? '<section class="ar-panel ar-ins" id="ar-ins"></section>'
        : '<section class="ar-panel ar-realcard"><h3>Real game</h3><p class="ar-muted ar-small">No engine help during ' + note + '. Afterwards, Review shows the advantage graph, your accuracy and the move where it turned.</p></section>') +
      '<section class="ar-panel"><div class="ar-cardh"><h3>Moves</h3><span class="ar-muted ar-small ar-meta" id="ar-meta"></span><button type="button" class="ar-icon ar-snd" id="ar-snd" aria-pressed="' + soundOn() + '" aria-label="Sound" title="Sound">' + SPEAKER(soundOn()) + '</button></div><div class="ar-moves" id="ar-moves"></div></section>' +
      (G.mode === 'online' ? '<section class="ar-panel ar-chat"><div class="ar-cardh"><h3>Chat</h3><span class="ar-small" id="ar-netst"></span></div><div class="ar-chatlog" id="ar-chatlog"></div><form id="ar-chatf" class="ar-chatf"><input id="ar-chatin" maxlength="300" placeholder="Say hi" autocomplete="off"><button class="ar-btn ar-btn-o">Send</button></form><button class="ar-link" id="ar-resync">Resync the game</button></section>' : '') +
      '</aside></div>';
    var bh = root.querySelector('#ar-board');
    bh.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-c]') : null;
      if (!t || !myTurn()) return;
      var cell = t.getAttribute('data-c'), p = pos();
      if (p.board[idxOf(cell, G.rec.size)] !== 0) return;
      play(cell, 'human');
    });
    bh.addEventListener('mouseleave', function () { hoverGhost(null); if (G && G.preview) { G.preview = null; renderBoard(); } });
    var hov = window.matchMedia && window.matchMedia('(hover: hover)').matches;
    if (hov) bh.addEventListener('mousemove', function (e) { var t = e.target.closest ? e.target.closest('[data-c]') : null; var c = t ? t.getAttribute('data-c') : null; if (c !== G.hovCell) { G.hovCell = c; hoverGhost(c); } });
    var sb = root.querySelector('#ar-snd');
    sb.onclick = function () { var on = !soundOn(); setSound(on); sb.innerHTML = SPEAKER(soundOn()); sb.setAttribute('aria-pressed', String(soundOn())); };
    if (G.mode === 'online') {
      root.querySelector('#ar-chatf').onsubmit = function (e) { e.preventDefault(); var i = root.querySelector('#ar-chatin'); sendChat(i.value); i.value = ''; };
      root.querySelector('#ar-resync').onclick = function () { if (N && N.room) { try { N.room.send({ t: 'sync', game: G.rec }); N.status = 'Sync sent'; } catch (e) { /* ignore */ } renderChat(); } };
    }
    G.lastSig = null; G.insBuilt = false; G.hovCell = null;
  }
  function renderAll() {
    if (!G || view !== 'game' || !root || !root.querySelector('#ar-board')) return;
    renderBars(); renderAdv(); renderBoard(); renderStatus(); renderOver(); renderActions(); renderInsights(); renderMoves(); renderChat(); renderBubble();
  }
  function barHTML(col) {
    var p = G.rec.players[NAME[col]], active = !G.over && toMove() === col, s = seatOf(col);
    var sub = s === 'bot' ? (LEVELS[G.level] || LEVELS[2]).desc + ' bot' : s === 'remote' ? 'online' : G.mode === 'local' ? (col === 1 ? 'top to bottom' : 'left to right') : '';
    var name = s === 'bot' ? botName(G.level) : p.name;
    var thinking = active && (s === 'bot' && G.botThinking) ? '<span class="ar-dots" aria-label="thinking"><i></i><i></i><i></i></span>' : '';
    var res = G.over && G.rec.result && G.rec.result.winner === NAME[col] ? '<span class="ar-won">won</span>' : '';
    var av = s === 'bot' ? avatar(G.level, 30) : '';
    return '<div class="ar-pb ' + NAME[col] + (active ? ' ar-active' : '') + '">' + (av ? '<span class="ar-pav ' + NAME[col] + '">' + av + '</span>' : dot(col)) +
      '<div class="ar-pn"><b>' + esc(name) + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + thinking + res + '</div>' +
      (G.clockOn ? '<div class="ar-clock' + (active ? ' ar-run' : '') + '" id="ar-clock-' + col + '">' + fmt(remaining(col)) + '</div>' : '') + '</div>';
  }
  function renderBars() {
    var v = viewer();
    root.querySelector('#ar-pb-top').innerHTML = barHTML(3 - v);
    root.querySelector('#ar-pb-bot').innerHTML = barHTML(v);
  }
  function curEval() {
    var ply = G.rec.moves.length;
    if (G.thinkPly === ply && G.think && typeof G.think.evalRed === 'number') return G.think.evalRed;
    for (var k = ply; k >= 0; k--) if (G.evals[k] !== undefined) return G.evals[k];
    return 0.5;
  }
  function renderAdv(live) {
    var el = root && root.querySelector('#ar-adv'); if (!el) return;
    var show = insightsOn() && P.show.adv;
    if (!show) { el.style.display = 'none'; return; }
    el.style.display = '';
    var e = G.over && G.rec.result ? (G.rec.result.winner === 'red' ? 1 : 0) : (typeof live === 'number' ? live : curEval());
    if (!el.firstChild) el.innerHTML = '<span class="ar-adv-l red"></span><div class="ar-advbar" title="Winning chances, as the engine sees them"><i class="ar-adv-r"></i></div><span class="ar-adv-l blue"></span><svg class="ar-spark" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true"></svg>';
    el.querySelector('.ar-adv-r').style.width = (e * 100).toFixed(1) + '%';
    if (typeof live !== 'number' && !G.over) {
      if (typeof G.advPrev === 'number' && Math.abs(e - G.advPrev) > 0.15 && G.advPly !== G.rec.moves.length) {
        var ab = el.querySelector('.ar-advbar'); ab.classList.remove('ar-swing'); void ab.offsetWidth; ab.classList.add('ar-swing');
      }
      if (G.advPly !== G.rec.moves.length || G.advPrev === undefined) { G.advPrev = e; G.advPly = G.rec.moves.length; }
    }
    el.querySelector('.ar-adv-l.red').textContent = 'Red ' + pct(e);
    el.querySelector('.ar-adv-l.blue').textContent = pct(1 - e) + ' Blue';
    var ks = Object.keys(G.evals).map(Number).sort(function (a, b) { return a - b; }), n = Math.max(G.rec.moves.length, 1);
    var pts = ks.map(function (k) { return (k / n * 100).toFixed(1) + ',' + (20 - G.evals[k] * 20).toFixed(1); });
    var sp = el.querySelector('.ar-spark');
    sp.style.display = fullCoach() && pts.length > 1 ? '' : 'none';
    sp.innerHTML = '<line x1="0" y1="10" x2="100" y2="10" class="ar-sp-mid"/>' + (pts.length > 1 ? '<polyline class="ar-sp-line" points="' + pts.join(' ') + '"/>' : '');
  }
  function boardOpts() {
    var g = G.rec, n = g.size, p = pos(), w = C.winner(p.board, n), mine = myTurn();
    var o = { cols: n, rows: n, board: p.board, edges: { top: 'red', bottom: 'red', left: 'blue', right: 'blue' }, cls: 'ar-b' + (G.over ? ' ar-done' : '') + endCls(w),
      last: p.last ? idxOf(p.last, n) : null, path: w ? C.winPath(p.board, n, w) : null, clickable: mine, ghost: [], dots: [], hint: G.hint, scale: 2.2 };
    var T = G.thinkPly === g.moves.length ? G.think : null, col = p.toMove;
    if (!G.over && insightsOn() && T && seatOf(col) === 'human') {
      if (G.preview) {
        G.preview.forEach(function (c, i) { if (c !== 'swap' && p.board[idxOf(c, n)] === 0) o.ghost.push({ cell: c, colour: i % 2 ? 3 - col : col, label: i + 1 }); });
      } else {
        if (P.show.heat && T.best && T.best.length) {
          var mx = Math.max.apply(null, T.best.map(function (b) { return b.visits || 1; })); o.heat = {}; o.heatColour = NAME[col];
          T.best.forEach(function (b) { if (b.cell !== 'swap') o.heat[idxOf(b.cell, n)] = (b.visits || 1) / mx; });
        }
        var b0 = T.best && T.best[0];
        if (b0 && b0.cell !== 'swap' && G.hint === null) o.dots.push({ cell: b0.cell, colour: col, kind: 'dot', cls: 'best' });
        var t0 = fullCoach() && T.threats && T.threats[0];
        if (t0 && t0.cell !== 'swap' && (!b0 || t0.cell !== b0.cell)) o.dots.push({ cell: t0.cell, colour: 3 - col, kind: 'ring', cls: 'thr' });
      }
    }
    return o;
  }
  function endCls(w) {
    var E = G.endFx; if (!G.over || !E) return '';
    var c = ' ar-dim-' + NAME[3 - E.colour];
    if (w) c += (E.phase === 'live' ? ' ar-cele' : ' ar-celed') + ' ar-cele-' + NAME[w] + (E.kind === 'lose' ? ' ar-quiet' : '');
    return c;
  }
  function renderBoard(force) {
    var host = root && root.querySelector('#ar-board'); if (!host || !G) return;
    var o = boardOpts(), sig = JSON.stringify([G.rec.moves.length, o.ghost, o.dots, o.heat, o.hint, o.clickable, o.path, G.over]);
    if (!force && sig === G.lastSig) return;
    G.lastSig = sig;
    if (G.fresh >= 0) { o.fresh = G.fresh; G.fresh = -1; }
    host.innerHTML = '<div class="boardwrap">' + window.HexBoard.svg(o) + '</div>';
    syncFx();
    if (G.hovCell) hoverGhost(G.hovCell);
  }
  function renderStatus() {
    var el = root && root.querySelector('#ar-status'); if (!el || !G) return;
    var col = toMove(), s = seatOf(col), t;
    if (G.over) t = '';
    else if (G.mode === 'online' && N && !N.open) t = '<span class="ar-warn">' + esc(N.status || 'Not connected') + '</span>';
    else if (s === 'bot') t = '<span class="ar-muted">' + esc(botName(G.level)) + ' is thinking…</span>';
    else if (s === 'remote') t = '<span class="ar-muted">Waiting for ' + esc(G.rec.players[NAME[col]].name) + '…</span>';
    else t = '<b>' + (G.mode === 'local' ? CAP[col] + ' to move' : 'Your move') + '</b> <span class="ar-muted">&middot; ' + (col === 1 ? 'join top and bottom' : 'join left and right') + '</span>';
    if (!G.over && s === 'human' && G.rec.swap && G.rec.moves.length === 1) {
      var f = C.parseCell(G.rec.moves[0].m);
      t += '<p class="ar-swapnote">You may swap: Red\'s first stone becomes yours, mirrored to ' + C.cellName(f.r, f.c) + '. Worth it when the opening is strong, such as a centre stone.</p>';
    }
    if (G.flash) t += '<p class="ar-flash">' + G.flash + '</p>';
    el.innerHTML = t;
  }
  function renderActions() {
    var el = root && root.querySelector('#ar-actions'); if (!el || !G) return;
    var h = '', mine = myTurn();
    if (G.over) { el.innerHTML = ''; return; }
    if (mine && G.rec.swap && G.rec.moves.length === 1) h += '<button class="ar-btn ar-btn-p" data-a="swap">Swap</button>';
    if (canUndo()) h += '<button class="ar-link" data-a="undo"' + (G.rec.moves.length ? '' : ' disabled') + ' title="Shortcut: U">Take back</button>';
    var armed = G.resignArm && now() - G.resignArm < 3000;
    h += '<button class="ar-link ar-link-bad' + (armed ? ' ar-armed' : '') + '" data-a="resign">' + (armed ? 'Click again to resign' : 'Resign') + '</button>';
    h += '<button class="ar-link" data-a="new" title="Shortcut: N">New game</button>';
    el.innerHTML = h;
    el.querySelectorAll('[data-a]').forEach(function (b) {
      var a = b.getAttribute('data-a');
      b.onclick = function () { ({ swap: function () { play('swap', 'human'); }, undo: undo, resign: resign, 'new': toSetup })[a](); };
    });
  }
  function setCoach(v) {
    setCoachLevel(v);
    G.hint = null; G.preview = null; G.lastSig = null;
    if (v !== 'off' && G && !G.over && seatOf(toMove()) === 'human' && (G.thinkPly !== G.rec.moves.length || !G.think)) startThink();
    renderAll();
  }
  function renderOver() {
    var el = root && root.querySelector('#ar-over'); if (!el || !G) return;
    if (!G.over || !G.rec.result) { el.innerHTML = ''; el.className = 'ar-over'; el.__sig = null; return; }
    var r = G.rec.result, wc = r.winner === 'red' ? 1 : 2, youLose = G.mode !== 'local' && wc !== G.human;
    var E = G.endFx || endStory(wc, r.reason);
    var sig = JSON.stringify([G.rec.id, r, G.mode === 'online' && N ? [N.rematchAsked, N.rematchMine, N.open] : 0, canUndo(), G.ratingDelta]);
    if (el.__sig === sig && el.innerHTML) return;
    el.__sig = sig;
    var first = !G.cardShown; G.cardShown = true;
    var d = G.ratingDelta, hasRd = d !== null && d !== undefined;
    var rd = hasRd ? ' <span class="ar-rd ' + (d >= 0 ? 'up' : 'down') + '">Rating <b class="ar-rnum">' + P.rating + '</b> ' + (d >= 0 ? '+' : '&minus;') + Math.abs(d) + '</span>' : '';
    var hasRev = !!(window.DojoViews && window.DojoViews.review);
    var rm = '';
    if (G.mode === 'online') rm = N && N.rematchAsked ? '<button class="ar-btn ar-btn-o" data-o="rematch">Accept rematch</button>' : N && N.rematchMine ? '<button class="ar-link" disabled>Rematch offered…</button>' : '<button class="ar-link" data-o="rematch"' + (N && N.open ? '' : ' disabled') + '>Rematch</button>';
    else rm = '<button class="ar-link" data-o="rematch">' + (G.mode !== 'local' ? 'Rematch, colours swapped' : 'Rematch') + '</button>';
    var quote = E.line ? '<div class="ar-quote">' + (hasBot() ? '<span class="ar-qav">' + avatar(G.level, 26) + '</span>' : '') + '<p><q>' + esc(E.line) + '</q> <span class="ar-muted">&mdash; ' + esc(botName(G.level)) + '</span></p></div>' : '';
    var extras = (E.unlock ? '<p class="ar-unlock">' + HEXTICK + esc(E.unlock) + '</p>' : '') + (E.streak && !E.unlock ? '<p class="ar-unlock ar-unlock-s">' + esc(E.streak) + '</p>' : '');
    el.className = 'ar-over on ' + (youLose ? 'lose' : 'win') + ' ' + r.winner + ' ar-r-' + r.reason + (first ? ' ar-enter' : '');
    el.style.setProperty('--d', (first ? E.delay || 0 : 0) + 'ms');
    el.innerHTML = '<div class="ar-over-t"><span class="ar-over-bar ' + r.winner + '"></span>' + esc(E.head) + '</div><p class="ar-over-s">' + esc(E.sub) + rd + '</p>' + quote + extras +
      (youLose && G.mode !== 'online' ? '<p class="ar-over-tip">Review shows the move where the game turned.</p>' : '') +
      '<div class="ar-row">' + (hasRev ? '<button class="ar-btn ar-btn-p" data-o="review">Review the game</button>' : '<button class="ar-btn" disabled title="Review module not loaded">Review</button>') + rm +
      (G.mode === 'coach' && canUndo() ? '<button class="ar-link" data-o="undo">Take back</button>' : '') +
      '<button class="ar-link" data-o="share">Copy link</button><button class="ar-link" data-o="new">New game</button></div>';
    if (first) setTimeout(function () { if (!el.isConnected || !G || !G.over) return; var rc = el.getBoundingClientRect(); if (rc.bottom > window.innerHeight) { try { el.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }); } catch (e) { /* ignore */ } } }, (E.delay || 0) + 120);
    if (first && hasRd) countUp(el.querySelector('.ar-rnum'), P.rating - d, P.rating, (E.delay || 0) + 350);
    if (first && !reduced()) setTimeout(function () { var b = el.querySelector('[data-o="review"]'); if (b && G && G.over && !document.activeElement.closest('input,textarea')) { try { b.focus({ preventScroll: true }); } catch (e) { /* ignore */ } } }, (E.delay || 0) + 500);
    el.querySelectorAll('[data-o]').forEach(function (b) {
      b.onclick = function () {
        var a = b.getAttribute('data-o');
        if (a === 'review') api.show('review', { game: G.rec });
        else if (a === 'rematch') rematch();
        else if (a === 'undo') undo();
        else if (a === 'new') toSetup();
        else if (a === 'share') {
          var link = shareLink(G.rec);
          try { navigator.clipboard.writeText(link).then(function () { b.textContent = 'Link copied'; }, function () { window.prompt('Copy this link', link); }); } catch (e) { window.prompt('Copy this link', link); }
        }
      };
    });
  }
  function shareLink(rec) {
    var j = JSON.stringify({ s: rec.size, w: rec.swap ? 1 : 0, m: rec.moves.map(function (x) { return x.m; }).join(',') });
    var b64 = btoa(unescape(encodeURIComponent(j))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return location.href.split('#')[0] + '#review=' + b64;
  }
  /* "Best: e2 — bridges to d4 and reaches the top edge." */
  function lineFor(b) {
    if (!b) return '';
    if (b.cell === 'swap') return '<b>Swap</b> &mdash; ' + esc(lc(noDot(b.why || 'take over the opening stone'))) + '.';
    return '<b class="ar-cellname">' + esc(b.cell) + '</b>' + (b.why ? ' &mdash; ' + esc(lc(b.why)) : '');
  }
  function renderInsights() {
    var box = root && root.querySelector('#ar-ins'); if (!box || !G) return;
    if (!G.insBuilt) {
      box.innerHTML = '<div class="ar-ins-h"><h3>Coach</h3>' + seg('coachlv', COACH, coachLevel(), 'ar-seg-s') +
        '<button type="button" class="ar-icon" id="ar-cog" aria-label="Display settings" aria-expanded="false" title="Display settings">' + ICON.gear + '</button>' +
        '<div class="ar-pop" id="ar-pop" hidden><label class="ar-check"><input type="checkbox" data-show="adv"> Advantage bar</label><label class="ar-check"><input type="checkbox" data-show="heat"> Heat map of candidate moves</label></div></div>' +
        '<div class="ar-prog"><i id="ar-think-prog"></i></div>' +
        '<div class="ar-ins-b"><p class="ar-fb" id="ar-fb"></p><div class="ar-best" id="ar-best"></div><p class="ar-opp" id="ar-opp"></p>' +
        '<details class="ar-moreins" id="ar-moreins"><summary>More</summary><div id="ar-alt"></div></details><p class="ar-off" id="ar-off"></p></div>';
      box.addEventListener('click', function (e) {
        var sb = e.target.closest('.ar-seg[data-key="coachlv"] button');
        if (sb) { setCoach(sb.getAttribute('data-v')); return; }
        if (e.target.closest('#ar-cog')) { var pop = box.querySelector('#ar-pop'), cog = box.querySelector('#ar-cog'); pop.hidden = !pop.hidden; cog.setAttribute('aria-expanded', String(!pop.hidden)); return; }
        var r = e.target.closest('[data-pv]'); if (r) { G.preview = G.preview ? null : r.getAttribute('data-pv').split(','); renderBoard(); }
      });
      box.addEventListener('change', function (e) {
        var k = e.target.getAttribute && e.target.getAttribute('data-show'); if (!k) return;
        P.show[k] = e.target.checked; savePrefs(); G.lastSig = null; renderAdv(); renderBoard();
      });
      box.addEventListener('mouseover', function (e) { var r = e.target.closest('[data-pv]'); if (r && window.matchMedia('(hover: hover)').matches) { var pv = r.getAttribute('data-pv').split(','); if (!G.preview || G.preview.join() !== pv.join()) { G.preview = pv; renderBoard(); } } });
      box.addEventListener('mouseout', function (e) { var r = e.target.closest('[data-pv]'); if (r && !r.contains(e.relatedTarget) && G.preview && window.matchMedia('(hover: hover)').matches) { G.preview = null; renderBoard(); } });
      G.insBuilt = true;
    }
    var lv = coachLevel(), on = lv !== 'off', full = lv === 'full';
    box.querySelectorAll('.ar-seg[data-key="coachlv"] button').forEach(function (b) { var v = b.getAttribute('data-v') === lv; b.classList.toggle('on', v); b.setAttribute('aria-pressed', String(v)); });
    box.querySelectorAll('[data-show]').forEach(function (c) { c.checked = !!P.show[c.getAttribute('data-show')]; });
    box.classList.toggle('ar-coach-off', !on);
    var set = function (id, show, html) { var e = box.querySelector(id); e.style.display = show ? '' : 'none'; if (show && e.__h !== html) { e.__h = html; e.innerHTML = html; } };
    set('#ar-off', !on, COACH_NOTE.off + ' Review shows every mistake once the game is over.');
    var ply = G.rec.moves.length, col = toMove(), T = G.thinkPly === ply ? G.think : null, humanTurn = seatOf(col) === 'human' && !G.over;
    // grade of your last move
    var fb = G.fb, fbHtml = '';
    if (fb && fb.cls === 'pending') fbHtml = '<span class="ar-spin"></span> ' + esc(fb.text);
    else if (fb && fb.cls && GRADE[fb.cls]) fbHtml = (fb.brilliant ? HEXTICK : '') + '<span class="ar-g ar-g-' + fb.cls + '">' + (fb.brilliant ? 'Best, and the only one' : GRADE[fb.cls][0]) + '</span> &mdash; ' + esc(fb.text);
    else if (fb) fbHtml = '<span class="ar-muted">' + esc(fb.text) + '</span>';
    set('#ar-fb', on && !!fbHtml, fbHtml);
    if (on && fb && fb.anim && !fb.animDone) {
      fb.animDone = true; var fe = box.querySelector('#ar-fb');
      fe.classList.remove('ar-fl', 'ar-shake'); void fe.offsetWidth; fe.classList.add(fb.anim);
    }
    // best move: one line
    var b0 = T && T.best && T.best[0], bestHtml;
    if (G.over) bestHtml = '';
    else if (!humanTurn) bestHtml = '<p class="ar-muted">' + (seatOf(col) === 'bot' ? 'Waiting for ' + esc(botName(G.level)) + '.' : 'Waiting for your turn.') + '</p>';
    else if (!b0) bestHtml = '<p class="ar-muted">Reading the position…</p>';
    else {
      var pv = (b0.pv && b0.pv.length ? b0.pv : [b0.cell]).slice(0, 6);
      bestHtml = '<div class="ar-bestline" data-pv="' + esc(pv.join(',')) + '" title="Hover or tap to see the line on the board"><p><span class="ar-lbl">Best</span> ' + lineFor(b0) + '</p>' +
        '<span class="ar-wc" title="' + (G.mode === 'local' ? CAP[col] : 'Your') + ' winning chance with this move">' + pct(b0.winrate) + '</span></div>';
    }
    set('#ar-best', on && !!bestHtml, bestHtml);
    // opponent's main idea (Full)
    var t0 = T && T.threats && T.threats[0], oc = 3 - col;
    set('#ar-opp', on && full && humanTurn && !!t0, t0 ? dot(oc) + ' ' + CAP[oc] + ' wants <b class="ar-cellname">' + esc(t0.cell) + '</b>' + (b0 && b0.cell === t0.cell ? ' too, so take it first.' : '.') : '');
    // the rest, behind "More"
    var alt = '';
    if (humanTurn && T) {
      var bl = (T.best || []).slice(1, 3);
      if (bl.length) alt += '<h4>Also good</h4><ul class="ar-alts">' + bl.map(function (b) { return '<li data-pv="' + esc((b.pv && b.pv.length ? b.pv : [b.cell]).slice(0, 6).join(',')) + '"><span>' + lineFor(b) + '</span><span class="ar-wc">' + pct(b.winrate) + '</span></li>'; }).join('') + '</ul>';
      var tl = (T.threats || []).slice(0, 3);
      if (tl.length) alt += '<h4>' + CAP[oc] + '\'s ideas</h4><ul class="ar-alts">' + tl.map(function (t) { return '<li><span>' + lineFor({ cell: t.cell, why: String(t.why || '').replace(/^(Red|Blue) /, '') }) + '</span></li>'; }).join('') + '</ul>';
      if (T.plan) alt += '<h4>Plan</h4><p>' + esc(T.plan) + '</p>';
      if (b0 && b0.pv && b0.pv.length > 1) alt += '<p class="ar-small ar-muted">Main line: ' + b0.pv.slice(0, 6).map(function (c, k) { return '<span class="ar-pvm ' + NAME[k % 2 ? oc : col] + '">' + esc(c) + '</span>'; }).join(' ') + '</p>';
    }
    if (hasBot() && G.botNote) alt += '<h4>Last bot move</h4><p>' + G.botNote + '</p>';
    if (T && T.sims) alt += '<p class="ar-tiny ar-muted">' + T.sims.toLocaleString() + ' simulations' + (realEngine() ? '' : ', basic engine') + '</p>';
    box.querySelector('#ar-moreins').style.display = on && full && alt ? '' : 'none';
    var altEl = box.querySelector('#ar-alt'); if (altEl.__h !== alt) { altEl.__h = alt; altEl.innerHTML = alt; }
    box.querySelector('.ar-prog').style.visibility = on && humanTurn ? '' : 'hidden';
  }
  function renderMoves() {
    var el = root && root.querySelector('#ar-moves'); if (!el || !G) return;
    var mv = G.rec.moves, h = '';
    for (var i = 0; i < mv.length; i += 2) {
      h += '<li><span class="ar-mn">' + (i / 2 + 1) + '</span>' + mcell(i) + (mv[i + 1] ? mcell(i + 1) : '<span></span>') + '</li>';
    }
    el.innerHTML = h ? '<ol>' + h + '</ol>' : '<span class="ar-muted ar-small">No moves yet.</span>';
    el.scrollTop = el.scrollHeight;
    var meta = root.querySelector('#ar-meta');
    if (meta) meta.textContent = G.rec.size + '×' + G.rec.size + (G.rec.swap ? ' · swap' : '') + ' · ' + tcLabel(G.rec.clock);
    function mcell(k) {
      var g = insightsOn() ? G.grades[k + 1] : null, mark = g && GRADE[g] ? GRADE[g][1] : '';
      return '<span class="ar-mc ' + (k % 2 ? 'blue' : 'red') + (k === mv.length - 1 ? ' ar-last' : '') + '">' + esc(mv[k].m) + (mark ? '<i class="ar-gi ar-g-' + g + '" title="' + GRADE[g][0] + '">' + mark + '</i>' : '') + '</span>';
    }
  }
  function renderChat() {
    if (!G || G.mode !== 'online' || !root) return;
    var log = root.querySelector('#ar-chatlog'), st = root.querySelector('#ar-netst'); if (!log) return;
    log.innerHTML = N && N.chat.length ? N.chat.map(function (c) { return '<div class="ar-cm' + (c.me ? ' me' : '') + '">' + esc(c.text) + '</div>'; }).join('') : '<span class="ar-muted ar-small">Messages stay between the two of you.</span>';
    log.scrollTop = log.scrollHeight;
    if (st) { st.textContent = N ? (N.open ? (N.status || 'connected') : (N.status || 'offline')) : 'offline'; st.className = 'ar-small ' + (N && N.open ? 'ar-ok' : 'ar-warn'); }
  }

  /* ---------- from Review: practise from a position ---------- */
  function startFromPosition(arg) {
    var rec = arg.position, ply = Math.max(0, Math.min(+arg.ply || 0, rec.moves.length));
    var test = { size: rec.size, swap: !!rec.swap, moves: [] };
    for (var i = 0; i < ply; i++) { var m = rec.moves[i] && rec.moves[i].m; if (C.illegalReason(test, m)) break; test.moves.push({ m: m, by: i % 2 ? 'blue' : 'red' }); }
    var tm = test.moves.length % 2 === 0 ? 1 : 2;
    var cfg = Object.assign({}, P.cfg, { mode: 'coach', size: rec.size, swap: !!rec.swap });
    if (N && N.room) { try { N.room.close(); } catch (e) { /* ignore */ } N = null; }
    newGame(cfg, { human: tm, moves: test.moves, clock: null });
    G.flash = 'Practising from move ' + test.moves.length + ' of the reviewed game. You play ' + CAP[tm] + '.';
    renderStatus();
  }

  /* ---------- keys ---------- */
  function onKey(e) {
    if (!root || !root.classList.contains('on') || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target && e.target.tagName; if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || (e.target && e.target.isContentEditable)) return;
    if (document.querySelector('dialog[open]')) return;
    var k = e.key.toLowerCase();
    if (view === 'game' && G) {
      if (k === ' ') { e.preventDefault(); hint(); }
      else if (k === 'u') undo();
      else if (k === 'n' && (G.over || G.mode === 'coach' || G.mode === 'local')) toSetup();
    } else if (view === 'setup' && k === 'enter' && t !== 'BUTTON') { var b = root.querySelector('#ar-start'); if (b) b.click(); }
  }

  /* ---------- view registration ---------- */
  var bound = false;
  function bindOnce() {
    if (bound) return; bound = true;
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', function (e) { // close the coach display popover on an outside click
      var pop = root && root.querySelector('#ar-pop');
      if (pop && !pop.hidden && !(e.target.closest && e.target.closest('#ar-pop, #ar-cog'))) { pop.hidden = true; var cg = root.querySelector('#ar-cog'); if (cg) cg.setAttribute('aria-expanded', 'false'); }
    });
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('resize', function () { if (G && view === 'game') syncFx(); });
    ticker = setInterval(tick, 100);
  }
  function setupClicks() {
    root.addEventListener('click', function (e) {
      if (view !== 'setup') return;
      var md = e.target.closest('[data-mode]');
      if (md && !md.disabled) { P.cfg.mode = md.getAttribute('data-mode'); lobby = null; savePrefs(); renderSetup(); return; }
      var sb = e.target.closest('.ar-seg button');
      if (sb && !sb.disabled) {
        var key = sb.parentNode.getAttribute('data-key'), v = sb.getAttribute('data-v');
        if (key === 'coach') { if (P.cfg.mode === 'local') P.cfg.localCoach = v; else P.coach = v; }
        else P.cfg[key] = key === 'size' || key === 'level' ? +v : key === 'swap' ? v === 'on' : v;
        savePrefs(); renderSetup();
      }
    });
  }
  window.DojoViews = window.DojoViews || {};
  window.DojoViews.arena = {
    init: function (sec, a, arg) {
      api = a; root = sec; root.classList.add('ar-root'); P = loadPrefs(); bindOnce(); setupClicks();
      if (arg && arg.position) return startFromPosition(arg);
      var j = window.HexNet && window.HexNet.parseJoinHash ? window.HexNet.parseJoinHash(location.hash) : null;
      if (j && j.code) { try { history.replaceState(null, '', location.pathname + location.search + '#arena'); } catch (e) { /* file:// */ } }
      if (j && j.code && netOk()) { P.cfg.mode = 'online'; lobby = { code: j.code }; renderSetup(); joinOnline(j.code, j.transport); return; }
      renderSetup();
    },
    refresh: function (sec, a, arg) {
      api = a; root = sec;
      if (arg && arg.position) return startFromPosition(arg);
      if (G && view === 'game') {
        if (G.paused && G.mode === 'coach') { G.paused = false; G.turnT0 = now(); }
        renderGame(); renderAll(); if (!G.over && seatOf(toMove()) === 'human' && wantThink() && (!G.think || !G.thinkDone)) startThink();
        else if (!G.over && seatOf(toMove()) === 'bot' && !G.botThinking) botTurn();
      } else if (view === 'lobby') renderLobby(); else renderSetup();
    },
    leave: function () {
      playing(false);
      // close the room when nothing is in progress (lobby or finished game); a running online game survives a quick tab switch
      if (N && N.room && (!G || G.over || view !== 'game')) { try { N.room.close(); } catch (e) { /* ignore */ } N = null; if (view === 'lobby') view = 'setup'; }
      if (!G || G.over) return;
      if (G.mode === 'coach') {
        G.thinkTok++; G.botTok++; G.botThinking = false; try { engCoach.cancel(); engBot.cancel(); } catch (e) { /* ignore */ }
        if (G.clockOn && !G.paused) { var s = toMove(); G.ms[s] -= now() - G.turnT0; G.paused = true; }
      }
    }
  };
  window.HexArena = { state: function () { return G; }, prefs: function () { return P; } }; // debugging hook
})();
