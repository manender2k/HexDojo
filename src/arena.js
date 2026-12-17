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
  var TCS = [{ v: 'none', label: 'None' }, { v: '1+0', label: '1+0', sub: 'bullet' }, { v: '3+2', label: '3+2', sub: 'blitz' }, { v: '5+3', label: '5+3', sub: 'blitz' }, { v: '10+5', label: '10+5', sub: 'rapid' }, { v: 'custom', label: 'Custom' }];
  var MODES = {
    coach: { title: 'Coach', icon: '&#129504;', sub: 'Practice vs bot', text: 'Live insights: your best moves, the opponent\'s ideas, the engine\'s plan and a grade for every move. Undo and hints allowed.' },
    match: { title: 'Match', icon: '&#9876;', sub: 'Real conditions', text: 'Rated game vs the bot. Insights hidden, no undo, clock running. Review it afterwards.' },
    local: { title: 'Pass &amp; play', icon: '&#129309;', sub: 'Two players, one device', text: 'Take turns on this screen. Optional coaching for both sides.' },
    online: { title: 'Online', icon: '&#127760;', sub: 'Play a friend', text: 'Host a room and share the code or link. Moves, clocks and chat travel peer to peer.' }
  };
  var TAGS = { win: 'Wins now', 'stop-win': 'Stops a win', bridge: 'Bridge', 'save-bridge': 'Saves bridge', 'edge-template': 'Edge template', ladder: 'Ladder', escape: 'Ladder escape',
    block: 'Block', 'distant-block': 'Distant block', centre: 'Centre', 'short-diagonal': 'Short diagonal', intrusion: 'Intrusion', forcing: 'Forcing', 'weakest-link': 'Weakest link' };
  var GRADE = { best: ['Best', '&#9733;'], excellent: ['Excellent', '!!'], good: ['Good', '&#10003;'], inaccuracy: ['Inaccuracy', '?!'], mistake: ['Mistake', '?'], blunder: ['Blunder', '??'], forced: ['Forced', '&#8594;'], swap: ['Swap', '&#8644;'] };
  var esc = function (s) { return String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var noop = function () {};
  var now = function () { return performance.now(); };
  var pct = function (x) { return Math.round(Math.max(0, Math.min(1, x)) * 100) + '%'; };
  function dot(col) { return '<span class="ar-dot ' + NAME[col] + '"></span>'; }
  function idxOf(cell, n) { var p = C.parseCell(cell); return p ? p.r * n + p.c : -1; }
  function cname(i, n) { return C.cellName(i % n, (i - i % n) / n); }

  /* ---------- prefs ---------- */
  var P = null;
  function loadPrefs() {
    var p; try { p = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { p = null; }
    p = p && typeof p === 'object' ? p : {};
    p.cfg = Object.assign({ mode: 'coach', size: 7, colour: 'red', swap: false, level: 2, tc: 'none', customMin: 5, customInc: 3, name: 'Player', coachBoth: false, sameDevice: false }, p.cfg || {});
    p.ins = Object.assign({ best: true, threats: true, thinking: true, feedback: true, bot: true, adv: true, heat: false }, p.ins || {});
    p.real = !!p.real; p.sound = !!p.sound; p.collapsed = !!p.collapsed;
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
        if (t.indexOf('win') >= 0) return 'Completes the chain and wins on the spot.';
        if (t.indexOf('stop-win') >= 0) return 'Forced: the opponent wins there next move.';
        var s = [];
        if (t.indexOf('bridge') >= 0) s.push('makes a bridge to your own stone');
        if (t.indexOf('block') >= 0) s.push('gets in the opponent\'s way');
        if (t.indexOf('centre') >= 0) s.push('claims the centre');
        return s.length ? s.join(', ').replace(/^./, function (x) { return x.toUpperCase(); }) + '.' : 'Keeps the most winning chances in the simulations.';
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
              plan: best.length ? (CAP[col] + ' should aim for ' + best[0].cell + ': ' + best[0].why.charAt(0).toLowerCase() + best[0].why.slice(1)) : '' };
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
  function insightsOn() {
    if (!G) return false;
    if (G.mode === 'coach') return !P.real;
    if (G.mode === 'local') return !!G.coachBoth && !P.real;
    return false;
  }
  function wantThink() { return insightsOn() && (P.ins.best || P.ins.threats || P.ins.thinking || P.ins.feedback || P.ins.adv || P.ins.heat); }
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
    var lv = LEVELS[cfg.level] || LEVELS[2], players = {};
    [1, 2].forEach(function (c) {
      var p = { name: 'Player', kind: seats[c] };
      if (seats[c] === 'bot') { p.name = lv.name + ' (bot L' + cfg.level + ')'; p.level = cfg.level; }
      else if (seats[c] === 'remote') p.name = (N && N.peerName) || 'Opponent';
      else p.name = mode === 'local' ? CAP[c] + ' player' : (mode === 'online' ? cfg.name || 'You' : 'You');
      players[NAME[c]] = p;
    });
    var rec = { id: 'g_' + Date.now(), size: cfg.size, swap: !!cfg.swap, moves: (opts.moves || []).map(function (m) { return { m: m.m, by: m.by }; }),
      players: players, clock: clock, mode: mode, result: null, started: Date.now(), ended: null };
    G = { cfg: Object.assign({}, cfg), mode: mode, rec: rec, human: human, seats: seats, coachBoth: !!cfg.coachBoth, level: cfg.level,
      clockOn: !!clock, ms: [0, clock ? clock.initialMs : 0, clock ? clock.initialMs : 0], inc: clock ? clock.incrementMs : 0, turnT0: now(), paused: false,
      snaps: {}, evals: {}, grades: {}, think: null, thinkPly: -1, thinkDone: false, thinkT0: 0, thinkMs: 1, thinkTok: 0, botTok: 0, botThinking: false,
      fb: null, pend: null, botNote: '', hint: null, preview: null, fresh: -1, over: false, fromPos: !!opts.moves, resignArm: 0, flash: '', ratingDelta: null, lowWarned: {} };
    G.snaps[rec.moves.length] = [0, G.ms[1], G.ms[2]];
    view = 'game';
    renderGame();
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
    snd(src === 'human' ? 'place' : 'opp');
    var w = C.winner(p.board, n);
    if (w) { end(w, 'connection'); return true; }
    nextTurn();
    return true;
  }
  function grade(mv, mover) {
    var ply = G.rec.moves.length, T = G.thinkPly === ply ? G.think : null;
    if (mv === 'swap') { G.grades[ply + 1] = 'swap'; G.fb = { ply: ply + 1, cls: 'swap', text: 'You swapped: Red\'s opening stone is now yours (mirrored). Red moves again.' }; return; }
    if (!T || !T.best || !T.best.length) { G.fb = { ply: ply + 1, cls: null, text: 'Played before the coach finished reading the position, so no grade this time.' }; return; }
    var best = T.best[0], hit = null;
    T.best.forEach(function (b) { if (b.cell === mv && !hit) hit = b; });
    var info = { ply: ply + 1, mover: mover, bestWr: best.winrate, best: best, forced: T.best.length > 1 && best.winrate > 0.35 && T.best[1].winrate < best.winrate - 0.4 };
    if (best.cell === mv) return finishGrade(info, best.winrate, hit);
    if (hit && hit.visits > 30) return finishGrade(info, hit.winrate, hit);
    G.pend = info; G.fb = { ply: ply + 1, cls: 'pending', text: 'Grading your move...' };
  }
  function finishGrade(info, playedWr, hit) {
    var loss = Math.max(0, info.bestWr - playedWr), mv = G.rec.moves[info.ply - 1] ? G.rec.moves[info.ply - 1].m : (hit && hit.cell);
    var isBest = info.best.cell === mv, cls;
    if (isBest) cls = info.forced ? 'forced' : 'best';
    else cls = loss < 0.02 ? 'excellent' : loss < 0.05 ? 'good' : loss < 0.10 ? 'inaccuracy' : loss < 0.20 ? 'mistake' : 'blunder';
    var text;
    if (isBest) text = (info.forced ? 'The only good move. ' : 'The engine\'s top choice. ') + (info.best.why || '');
    else if (loss < 0.05) text = 'Close to the best. ' + (hit && hit.why ? hit.why : 'The engine slightly preferred ' + info.best.cell + '.');
    else text = 'Better was ' + info.best.cell + ' (' + pct(info.bestWr) + ' vs ' + pct(playedWr) + '): ' + (info.best.why || '');
    G.grades[info.ply] = cls;
    G.fb = { ply: info.ply, cls: cls, text: text, better: isBest ? null : info.best.cell, loss: loss };
    if (cls === 'blunder' || cls === 'mistake') snd('bad');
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
      }, Math.max(0, delay - (now() - t0)));
    }).catch(function (e) {
      if (!G || tok !== G.botTok || G.over || (e && e.cancelled)) return;
      G.botThinking = false; G.botNote = 'The bot had a hiccup and played a quick move.'; play(fallbackMove(), 'bot');
    });
  }
  function fallbackMove() {
    var p = pos(), n = G.rec.size, free = [];
    for (var i = 0; i < n * n; i++) if (!p.board[i]) free.push(i);
    var w = C.instantWin(p.board, n, p.toMove); if (w >= 0) return cname(w, n);
    var b = C.instantWin(p.board, n, 3 - p.toMove); if (b >= 0) return cname(b, n);
    return cname(free[Math.floor(Math.random() * free.length)], n);
  }
  function botExplain(mv, r, p) {
    var who = (LEVELS[G.level] || LEVELS[2]).name;
    if (mv === 'swap') { var f = C.parseCell(G.rec.moves[0].m); return who + ' swapped: your opening stone became blue at ' + C.cellName(f.r, f.c) + '. ' + (r && r.why ? r.why.charAt(0).toUpperCase() + r.why.slice(1) : 'It judged the opening too strong.') + ' You move again.'; }
    var why = r && r.why ? r.why : '';
    var chips = r && r.tags && r.tags.length ? ' ' + chipsHTML(r.tags) : '';
    return who + ' played <b>' + esc(mv) + '</b>' + (why ? '. ' + esc(why.charAt(0).toUpperCase() + why.slice(1)) : '.') + chips;
  }
  function flagged(col) {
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
    snd('end');
    renderAll();
  }
  function undo() {
    if (!G || !(G.mode === 'coach' || G.mode === 'local')) return;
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
    if (G.over) { G.over = false; G.rec.result = null; G.rec.ended = null; }
    G.fb = null; G.pend = null; G.botNote = ''; G.hint = null; G.preview = null; G.fresh = -1; G.turnT0 = now(); G.flash = 'Move taken back.';
    nextTurn();
  }
  function hint() {
    if (!G || G.over || !myTurn() || G.mode === 'match' || G.mode === 'online') return;
    var ply = G.rec.moves.length, T = G.thinkPly === ply ? G.think : null;
    if (T && G.thinkDone && T.best && T.best[0]) { showHint(T); renderAll(); } else { G.flash = 'Coach is reading the position for a hint...'; renderStatus(); startThink(true); }
  }
  function showHint(r) {
    var b = r && r.best && r.best[0]; if (!b) { G.flash = 'No hint available.'; return; }
    if (b.cell === 'swap') { G.hint = null; G.flash = 'Hint: press <b>Swap</b>. ' + esc(b.why || 'The opening stone is strong enough to take over.'); return; }
    G.hint = idxOf(b.cell, G.rec.size); G.flash = 'Hint: <b>' + esc(b.cell) + '</b> (dashed ring). ' + esc(b.why || '');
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
        if (low && c === toMove() && !G.lowWarned[c] && seatOf(c) === 'human') { G.lowWarned[c] = true; snd('low'); }
      });
      var s = toMove(), rem = remaining(s);
      if (rem <= 0) {
        if (G.mode === 'online' && s !== G.human) { if (rem < -4000) end(G.human, 'timeout'); }
        else { G.ms[s] = 0; flagged(s); }
      }
    }
    var bar = root.querySelector('#ar-think-prog');
    if (bar) bar.style.width = (G.over || G.thinkPly !== G.rec.moves.length ? 0 : G.thinkDone ? 100 : Math.min(100, (now() - G.thinkT0) / G.thinkMs * 100)) + '%';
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
  function seg(key, opts, cur) {
    return '<div class="ar-seg" data-key="' + key + '">' + opts.map(function (o) {
      return '<button type="button" data-v="' + o.v + '" class="' + (String(o.v) === String(cur) ? 'on' : '') + '"' + (o.dis ? ' disabled' : '') + '>' + o.label + (o.sub ? '<small>' + o.sub + '</small>' : '') + '</button>';
    }).join('') + '</div>';
  }
  function optRow(label, html, note) { return '<div class="ar-opt"><div class="ar-opt-l">' + label + (note ? '<small>' + note + '</small>' : '') + '</div>' + html + '</div>'; }
  function ago(t) { var s = (Date.now() - t) / 1000; return s < 90 ? 'just now' : s < 5400 ? Math.round(s / 60) + ' min ago' : s < 129600 ? Math.round(s / 3600) + ' h ago' : Math.round(s / 86400) + ' d ago'; }
  function renderSetup() {
    if (!root) return;
    view = 'setup';
    var cfg = P.cfg, m = cfg.mode, net = netOk();
    if (m === 'online' && !net) m = cfg.mode = 'coach';
    var html = '<div class="ar-setup">' +
      '<div class="ar-hero"><div><h1>Arena</h1><p>Play, see what the engine sees, and learn from every move.</p></div>' +
      '<div class="ar-rating" title="Match rating vs the bots (Elo)"><b>' + P.rating + '</b><span>Match rating</span><small>' + P.wins + 'W ' + P.losses + 'L</small></div></div>' +
      '<div class="ar-modes">' + Object.keys(MODES).map(function (k) {
        var M = MODES[k], dis = k === 'online' && !net;
        return '<button type="button" class="ar-mode ar-mode-' + k + (m === k ? ' on' : '') + '" data-mode="' + k + '"' + (dis ? ' disabled' : '') + '><span class="ar-mode-ic">' + M.icon + '</span><b>' + M.title + '</b><em>' + M.sub + '</em><span class="ar-mode-t">' + (dis ? 'Multiplayer module loading...' : M.text) + '</span></button>';
      }).join('') + '</div><div class="ar-card ar-opts">';
    html += optRow('Board', seg('size', [5, 7, 9, 11].map(function (s) { return { v: s, label: s + '&times;' + s, sub: { 5: 'quick', 7: 'standard', 9: 'deeper', 11: 'classic' }[s] }; }), cfg.size));
    if (m !== 'local') html += optRow(m === 'online' ? 'Host plays' : 'You play', seg('colour', [{ v: 'red', label: dot(1) + ' Red', sub: 'moves first' }, { v: 'blue', label: dot(2) + ' Blue', sub: 'second' }, { v: 'random', label: '&#127922; Random' }], cfg.colour));
    html += optRow('Swap rule', seg('swap', [{ v: 'off', label: 'Off' }, { v: 'on', label: 'On' }], cfg.swap ? 'on' : 'off'), 'Second player may take over the first stone');
    if (m === 'coach' || m === 'match') html += optRow('Bot', seg('level', [1, 2, 3, 4, 5].map(function (l) { return { v: l, label: LEVELS[l].name, sub: 'L' + l + ' &middot; ' + LEVELS[l].rating }; }), cfg.level));
    var tcs = TCS.map(function (t) { return { v: t.v, label: t.label, sub: t.sub, dis: m === 'match' && t.v === 'none' }; });
    html += optRow('Clock', seg('tc', tcs, m === 'match' && cfg.tc === 'none' ? '3+2' : cfg.tc), 'minutes + seconds per move');
    if (cfg.tc === 'custom') html += optRow('', '<div class="ar-custom"><label>Minutes <input type="number" min="0.5" max="90" step="0.5" id="ar-cmin" value="' + cfg.customMin + '"></label><label>Increment (s) <input type="number" min="0" max="60" id="ar-cinc" value="' + cfg.customInc + '"></label></div>');
    if (m === 'local') html += optRow('Coaching', '<label class="ar-switch"><input type="checkbox" id="ar-coachboth"' + (cfg.coachBoth ? ' checked' : '') + '><i></i> Coach both sides (show insights)</label>');
    html += optRow('Sound', '<label class="ar-switch"><input type="checkbox" id="ar-sound"' + (P.sound ? ' checked' : '') + '><i></i> Move clicks</label>');
    html += '</div>';
    if (m === 'online') {
      html += '<div class="ar-card ar-online"><div class="ar-online-grid"><div><h3>Host a game</h3><p class="ar-muted">You choose the settings above. Share the code or link with your friend.</p>' +
        '<label class="ar-field">Your name <input id="ar-name" maxlength="30" value="' + esc(cfg.name) + '"></label>' +
        '<button class="ar-go" id="ar-host">Create room</button></div>' +
        '<div><h3>Join a game</h3><p class="ar-muted">Enter the 6-character room code you were given.</p>' +
        '<label class="ar-field">Room code <input id="ar-code" maxlength="8" autocomplete="off" placeholder="K7PQ2M" value="' + esc((lobby && lobby.code) || '') + '"></label>' +
        '<button class="ar-go ar-go-alt" id="ar-join">Join room</button></div></div>' +
        '<label class="ar-switch ar-same"><input type="checkbox" id="ar-same"' + (cfg.sameDevice ? ' checked' : '') + '><i></i> Same device test: two tabs of this browser, no internet needed</label>' +
        (lobby && lobby.err ? '<div class="ar-err">' + esc(lobby.err) + '</div>' : '') +
        '<p class="ar-muted ar-small">Online play connects the two browsers directly (WebRTC), so each player can see the other\'s IP address. Play with people you trust.</p></div>';
    } else {
      html += '<div class="ar-start"><button class="ar-go" id="ar-start">Start ' + (m === 'local' ? 'pass &amp; play' : MODES[m].title.toLowerCase() + ' game') + ' &#9654;</button>' +
        '<span class="ar-muted ar-small">Keys: Space hint &middot; U undo &middot; N new game</span></div>';
    }
    var games = loadGames().slice(0, 5);
    if (games.length) {
      html += '<div class="ar-card ar-recent"><h3>Recent games</h3>' + games.map(function (g, i) {
        var me = g.players && (g.players.red && g.players.red.kind === 'human' && g.mode !== 'local' ? 'red' : g.players.blue && g.players.blue.kind === 'human' && g.mode !== 'local' ? 'blue' : null);
        var opp = me ? g.players[me === 'red' ? 'blue' : 'red'] : null;
        var res = g.result ? (me ? (g.result.winner === me ? '<span class="ar-w">Won</span>' : '<span class="ar-l">Lost</span>') : CAP[g.result.winner === 'red' ? 1 : 2] + ' won') + ' by ' + ({ connection: 'connection', resign: 'resignation', timeout: 'time' }[g.result.reason] || g.result.reason) : 'unfinished';
        return '<div class="ar-rg"><span class="ar-rg-m">' + esc(g.mode === 'local' ? 'Pass & play' : (MODES[g.mode] ? MODES[g.mode].title.replace('&amp;', '&') : g.mode)) + '</span><span>' + (opp ? 'vs ' + esc(opp.name) + ' &middot; ' : '') + g.size + '&times;' + g.size + ' &middot; ' + res + ' &middot; ' + (g.moves ? g.moves.length : 0) + ' moves</span><span class="ar-muted ar-small">' + ago(g.ended || g.started) + '</span>' +
          (window.DojoViews && window.DojoViews.review ? '<button class="ar-btn ar-btn-s" data-review="' + i + '">Review</button>' : '') + '</div>';
      }).join('') + '</div>';
    }
    html += '</div>';
    root.innerHTML = html;
    var sc = function (id, fn) { var e = root.querySelector(id); if (e) e.onchange = fn; };
    sc('#ar-cmin', function () { P.cfg.customMin = +this.value || 5; savePrefs(); });
    sc('#ar-cinc', function () { P.cfg.customInc = +this.value || 0; savePrefs(); });
    sc('#ar-coachboth', function () { P.cfg.coachBoth = this.checked; savePrefs(); });
    sc('#ar-sound', function () { P.sound = this.checked; savePrefs(); snd('place'); });
    sc('#ar-same', function () { P.cfg.sameDevice = this.checked; savePrefs(); });
    sc('#ar-name', function () { P.cfg.name = this.value.trim().slice(0, 30) || 'Player'; savePrefs(); });
    var bt = function (id, fn) { var e = root.querySelector(id); if (e) e.onclick = fn; };
    bt('#ar-start', startFromSetup);
    bt('#ar-host', function () { var n = root.querySelector('#ar-name'); if (n) { P.cfg.name = n.value.trim().slice(0, 30) || 'Player'; savePrefs(); } hostOnline(); });
    bt('#ar-join', function () { var n = root.querySelector('#ar-name'); if (n) { P.cfg.name = n.value.trim().slice(0, 30) || 'Player'; savePrefs(); } var c = root.querySelector('#ar-code').value; lobby = { code: c }; joinOnline(c); });
    root.querySelectorAll('[data-review]').forEach(function (b) { b.onclick = function () { var g = loadGames()[+b.getAttribute('data-review')]; if (g) api.show('review', { game: g }); }; });
  }
  function startFromSetup() {
    var cfg = Object.assign({}, P.cfg);
    if (cfg.mode === 'match' && cfg.tc === 'none') cfg.tc = '3+2';
    newGame(cfg);
  }
  function renderLobby() {
    if (!root || (G && view === 'game')) return;
    view = 'lobby';
    var h = '<div class="ar-setup"><div class="ar-card ar-lobby"><h2>' + (N && N.role === 'host' ? 'Your room' : 'Joining') + '</h2>';
    if (N && N.role === 'host' && N.code) {
      h += '<div class="ar-code">' + esc(N.code) + '</div><div class="ar-linkrow"><input readonly id="ar-link" value="' + esc(N.link || '') + '"><button class="ar-btn" id="ar-copy">Copy link</button><button class="ar-btn" id="ar-copyc">Copy code</button></div>' +
        '<p class="ar-muted">' + P.cfg.size + '&times;' + P.cfg.size + ' &middot; swap ' + (P.cfg.swap ? 'on' : 'off') + ' &middot; ' + tcLabel(tcOf(P.cfg)) + ' &middot; you play ' + (N.hostColour === 1 ? 'Red' : 'Blue') + (N.room && N.room.transport === 'local' ? ' &middot; same-device mode: open the link in another tab' : '') + '</p>';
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
  function renderGame() {
    var real = !insightsOn() && G.mode !== 'coach' && !(G.mode === 'local' && G.coachBoth);
    root.innerHTML = '<div class="ar-game ar-m-' + G.mode + '">' +
      '<div class="ar-main">' +
      '<div class="ar-pbar" id="ar-pb-top"></div>' +
      '<div class="ar-adv" id="ar-adv"></div>' +
      '<div class="ar-boardbox" id="ar-board"></div>' +
      '<div class="ar-pbar" id="ar-pb-bot"></div>' +
      '<div class="ar-status" id="ar-status" aria-live="polite"></div>' +
      '<div class="ar-over" id="ar-over"></div>' +
      '<div class="ar-actions" id="ar-actions"></div>' +
      '</div><aside class="ar-side">' +
      (real ? '<div class="ar-card ar-realcard"><b>Real game</b><p class="ar-muted ar-small">No engine help during ' + (G.mode === 'online' ? 'online games' : G.mode === 'match' ? 'matches' : 'this game') + '. When it ends, open <b>Review</b> to see the advantage graph, your accuracy and the move where it turned.</p></div>'
        : '<div class="ar-card ar-ins' + (P.collapsed ? ' ar-collapsed' : '') + '" id="ar-ins"></div>') +
      '<div class="ar-card"><div class="ar-cardh"><b>Moves</b><span class="ar-muted ar-small" id="ar-meta"></span></div><div class="ar-moves" id="ar-moves"></div></div>' +
      (G.mode === 'online' ? '<div class="ar-card ar-chat"><div class="ar-cardh"><b>Chat</b><span class="ar-small" id="ar-netst"></span></div><div class="ar-chatlog" id="ar-chatlog"></div><form id="ar-chatf" class="ar-chatf"><input id="ar-chatin" maxlength="300" placeholder="Say hi" autocomplete="off"><button class="ar-btn ar-btn-s">Send</button></form><div class="ar-row"><button class="ar-btn ar-btn-s" id="ar-resync">Resync</button></div></div>' : '') +
      '</aside></div>';
    var bh = root.querySelector('#ar-board');
    bh.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-c]') : null;
      if (!t || !myTurn()) return;
      var cell = t.getAttribute('data-c'), p = pos();
      if (p.board[idxOf(cell, G.rec.size)] !== 0) return;
      play(cell, 'human');
    });
    bh.addEventListener('mouseleave', function () { if (G && G.preview) { G.preview = null; renderBoard(); } });
    if (G.mode === 'online') {
      root.querySelector('#ar-chatf').onsubmit = function (e) { e.preventDefault(); var i = root.querySelector('#ar-chatin'); sendChat(i.value); i.value = ''; };
      root.querySelector('#ar-resync').onclick = function () { if (N && N.room) { try { N.room.send({ t: 'sync', game: G.rec }); N.status = 'Sync sent'; } catch (e) { /* ignore */ } renderChat(); } };
    }
    G.lastSig = null; G.insBuilt = false;
  }
  function renderAll() {
    if (!G || view !== 'game' || !root || !root.querySelector('#ar-board')) return;
    renderBars(); renderAdv(); renderBoard(); renderStatus(); renderOver(); renderActions(); renderInsights(); renderMoves(); renderChat();
  }
  function barHTML(col) {
    var p = G.rec.players[NAME[col]], active = !G.over && toMove() === col, s = seatOf(col);
    var sub = s === 'bot' ? (LEVELS[G.level] || LEVELS[2]).desc + ' bot' : s === 'remote' ? 'Online opponent' : G.mode === 'local' ? (col === 1 ? 'top to bottom' : 'left to right') : 'You';
    var thinking = active && (s === 'bot' && G.botThinking) ? '<span class="ar-dots"><i></i><i></i><i></i></span>' : '';
    var res = G.over && G.rec.result ? (G.rec.result.winner === NAME[col] ? '<span class="ar-tag ar-tag-w">Winner</span>' : '') : '';
    return '<div class="ar-pb ' + NAME[col] + (active ? ' ar-active' : '') + '"><span class="ar-av ' + NAME[col] + '">' + (s === 'bot' ? '&#129302;' : s === 'remote' ? '&#127760;' : '') + '</span>' +
      '<div class="ar-pn"><b>' + esc(p.name) + '</b><small>' + CAP[col] + ' &middot; ' + sub + '</small></div>' + thinking + res +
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
    var show = insightsOn() && P.ins.adv;
    if (!show) { el.style.display = 'none'; return; }
    el.style.display = '';
    var e = G.over && G.rec.result ? (G.rec.result.winner === 'red' ? 1 : 0) : (typeof live === 'number' ? live : curEval());
    if (!el.firstChild) el.innerHTML = '<div class="ar-advbar"><i class="ar-adv-r"></i><span class="ar-adv-lr"></span><span class="ar-adv-lb"></span></div><svg class="ar-spark" viewBox="0 0 100 24" preserveAspectRatio="none"></svg>';
    el.querySelector('.ar-adv-r').style.width = (e * 100).toFixed(1) + '%';
    el.querySelector('.ar-adv-lr').textContent = 'Red ' + pct(e);
    el.querySelector('.ar-adv-lb').textContent = pct(1 - e) + ' Blue';
    var ks = Object.keys(G.evals).map(Number).sort(function (a, b) { return a - b; }), n = Math.max(G.rec.moves.length, 1);
    var pts = ks.map(function (k) { return (k / n * 100).toFixed(1) + ',' + (24 - G.evals[k] * 24).toFixed(1); });
    el.querySelector('.ar-spark').innerHTML = '<line x1="0" y1="12" x2="100" y2="12" class="ar-sp-mid"/>' + (pts.length > 1 ? '<polygon class="ar-sp-area" points="0,24 ' + pts.join(' ') + ' ' + pts[pts.length - 1].split(',')[0] + ',24"/><polyline class="ar-sp-line" points="' + pts.join(' ') + '"/>' : '');
  }
  function chipsHTML(tags) { return (tags || []).map(function (t) { return '<span class="ar-chip ar-chip-' + esc(t) + '">' + esc(TAGS[t] || t) + '</span>'; }).join(''); }
  function boardOpts() {
    var g = G.rec, n = g.size, p = pos(), w = C.winner(p.board, n), mine = myTurn();
    var o = { cols: n, rows: n, board: p.board, edges: { top: 'red', bottom: 'red', left: 'blue', right: 'blue' }, cls: 'ar-b' + (G.over ? ' ar-done' : ''),
      last: p.last ? idxOf(p.last, n) : null, path: w ? C.winPath(p.board, n, w) : null, clickable: mine, ghost: [], badges: [], hint: G.hint, scale: 2.2 };
    var ins = insightsOn(), T = G.thinkPly === g.moves.length ? G.think : null, col = p.toMove;
    if (!G.over && ins && T && seatOf(col) === 'human') {
      if (G.preview) {
        G.preview.forEach(function (c, i) { if (c !== 'swap' && p.board[idxOf(c, n)] === 0) o.ghost.push({ cell: c, colour: i % 2 ? 3 - col : col, label: i + 1 }); });
      } else {
        if (P.ins.heat && T.best && T.best.length) {
          var mx = Math.max.apply(null, T.best.map(function (b) { return b.visits || 1; })); o.heat = {}; o.heatColour = NAME[col];
          T.best.forEach(function (b) { if (b.cell !== 'swap') o.heat[idxOf(b.cell, n)] = (b.visits || 1) / mx; });
        }
        if (P.ins.best && T.best) T.best.slice(0, 3).forEach(function (b, i) { if (b.cell !== 'swap') o.ghost.push({ cell: b.cell, colour: col, label: i + 1 }); });
        if (P.ins.threats && T.threats) T.threats.slice(0, 3).forEach(function (b) { if (b.cell !== 'swap') o.badges.push({ cell: b.cell, text: '!', colour: 3 - col, cls: 'thr' }); });
      }
    }
    if (ins && P.ins.feedback && G.fb && G.fb.better && G.fb.ply >= g.moves.length - 1 && !G.over && p.board[idxOf(G.fb.better, n)] === 0) o.badges.push({ cell: G.fb.better, text: '★', colour: 'gold', cls: 'better' });
    return o;
  }
  function renderBoard(force) {
    var host = root && root.querySelector('#ar-board'); if (!host || !G) return;
    var o = boardOpts(), sig = JSON.stringify([G.rec.moves.length, o.ghost, o.badges, o.heat, o.hint, o.clickable, o.path, G.over]);
    if (!force && sig === G.lastSig) return;
    G.lastSig = sig;
    if (G.fresh >= 0) { o.fresh = G.fresh; G.fresh = -1; }
    host.innerHTML = '<div class="boardwrap">' + window.HexBoard.svg(o) + '</div>';
  }
  function renderStatus() {
    var el = root && root.querySelector('#ar-status'); if (!el || !G) return;
    var col = toMove(), s = seatOf(col), t;
    if (G.over) t = '';
    else if (G.mode === 'online' && N && !N.open) t = '<span class="ar-warn">' + esc(N.status || 'Not connected') + '</span>';
    else if (s === 'bot') t = dot(col) + ' ' + esc((LEVELS[G.level] || LEVELS[2]).name) + ' is thinking...';
    else if (s === 'remote') t = dot(col) + ' Waiting for ' + esc(G.rec.players[NAME[col]].name) + '...';
    else t = dot(col) + ' <b>' + (G.mode === 'local' ? CAP[col] + ' to move' : 'Your move') + '</b> <span class="ar-muted">' + (col === 1 ? 'connect top and bottom' : 'connect left and right') + '</span>';
    if (!G.over && s === 'human' && G.rec.swap && G.rec.moves.length === 1) {
      var f = C.parseCell(G.rec.moves[0].m);
      t += '<div class="ar-swapnote">Swap available: take Red\'s opening stone as your own (it becomes blue at ' + C.cellName(f.r, f.c) + '). Do it if the opening looks strong, such as a centre stone.</div>';
    }
    if (G.flash) t += '<div class="ar-flash">' + G.flash + '</div>';
    el.innerHTML = t;
  }
  function renderActions() {
    var el = root && root.querySelector('#ar-actions'); if (!el || !G) return;
    var m = G.mode, h = '', mine = myTurn();
    if (G.over) { el.innerHTML = ''; return; }
    if (mine && G.rec.swap && G.rec.moves.length === 1) h += '<button class="ar-btn ar-btn-swap" data-a="swap">&#8644; Swap</button>';
    if (m === 'coach' || m === 'local') {
      h += '<button class="ar-btn" data-a="hint"' + (mine ? '' : ' disabled') + ' title="Space">&#128161; Hint</button>';
      h += '<button class="ar-btn" data-a="undo"' + (G.rec.moves.length ? '' : ' disabled') + ' title="U">&#8630; Undo</button>';
    }
    var armed = G.resignArm && now() - G.resignArm < 3000;
    h += '<button class="ar-btn ar-btn-danger' + (armed ? ' ar-armed' : '') + '" data-a="resign">' + (armed ? 'Click again to resign' : '&#9873; Resign') + '</button>';
    h += '<button class="ar-btn" data-a="new" title="N">New game</button>';
    if (m === 'coach') h += '<label class="ar-switch ar-sw-s" title="Hide every insight and play it like a real game"><input type="checkbox" data-a="real"' + (P.real ? ' checked' : '') + '><i></i> Real game</label>';
    el.innerHTML = h;
    el.querySelectorAll('[data-a]').forEach(function (b) {
      var a = b.getAttribute('data-a');
      if (a === 'real') b.onchange = function () { setReal(b.checked); };
      else b.onclick = function () { ({ swap: function () { play('swap', 'human'); }, hint: hint, undo: undo, resign: resign, 'new': toSetup })[a](); };
    });
  }
  function setReal(on) {
    P.real = on; savePrefs();
    if (!on && G && !G.over && seatOf(toMove()) === 'human' && (G.thinkPly !== G.rec.moves.length || !G.think)) startThink();
    renderAll();
  }
  function renderOver() {
    var el = root && root.querySelector('#ar-over'); if (!el || !G) return;
    if (!G.over || !G.rec.result) { el.innerHTML = ''; el.className = 'ar-over'; return; }
    var r = G.rec.result, wc = r.winner === 'red' ? 1 : 2, youWin = G.mode !== 'local' && wc === G.human, youLose = G.mode !== 'local' && !youWin;
    var title = G.mode === 'local' ? CAP[wc] + ' wins' : youWin ? 'You win!' : (G.rec.players[r.winner].name + ' wins');
    var how = { connection: 'by connecting ' + (wc === 1 ? 'top and bottom' : 'left and right'), resign: 'by resignation', timeout: 'on time' }[r.reason] || r.reason;
    var rd = G.ratingDelta !== null && G.ratingDelta !== undefined ? '<span class="ar-rd ' + (G.ratingDelta >= 0 ? 'up' : 'down') + '">Rating ' + P.rating + ' (' + (G.ratingDelta >= 0 ? '+' : '') + G.ratingDelta + ')</span>' : '';
    var hasRev = !!(window.DojoViews && window.DojoViews.review);
    var rm = '';
    if (G.mode === 'online') rm = N && N.rematchAsked ? '<button class="ar-btn ar-btn-p" data-o="rematch">Accept rematch</button>' : N && N.rematchMine ? '<button class="ar-btn" disabled>Rematch offered...</button>' : '<button class="ar-btn" data-o="rematch"' + (N && N.open ? '' : ' disabled') + '>Rematch</button>';
    else rm = '<button class="ar-btn" data-o="rematch">Rematch' + (G.mode !== 'local' ? ' (swap colours)' : '') + '</button>';
    el.className = 'ar-over on ' + (youLose ? 'lose' : 'win') + ' ' + r.winner;
    el.innerHTML = '<div class="ar-over-t">' + dot(wc) + ' ' + esc(title) + '</div><div class="ar-over-s">' + esc(how) + ' after ' + G.rec.moves.length + ' moves. ' + rd + '</div>' +
      (youLose && G.mode !== 'online' ? '<div class="ar-over-tip">Open Review to see the move where the advantage turned.</div>' : '') +
      '<div class="ar-row">' + (hasRev ? '<button class="ar-btn ar-btn-p" data-o="review">&#128269; Review this game</button>' : '<button class="ar-btn" disabled title="Review module not loaded">Review (loading)</button>') + rm +
      (G.mode === 'coach' ? '<button class="ar-btn" data-o="undo">&#8630; Take back</button>' : '') +
      '<button class="ar-btn" data-o="share">Copy share link</button><button class="ar-btn" data-o="new">New game</button></div>';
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
  function insToggle(k, label) { return '<button type="button" class="ar-tg' + (P.ins[k] ? ' on' : '') + '" data-ins="' + k + '">' + label + '</button>'; }
  function renderInsights() {
    var box = root && root.querySelector('#ar-ins'); if (!box || !G) return;
    if (!G.insBuilt) {
      box.innerHTML = '<div class="ar-ins-h"><b>&#10024; Insights</b><label class="ar-switch ar-sw-s"><input type="checkbox" id="ar-real"' + (P.real ? ' checked' : '') + '><i></i> Real game</label><button class="ar-collapse" id="ar-col" aria-label="Collapse insights">&#9662;</button></div>' +
        '<div class="ar-ins-b"><div class="ar-tgs" id="ar-tgs"></div>' +
        '<section class="ar-sec ar-s-fb" id="ar-s-fb"></section><section class="ar-sec ar-s-best" id="ar-s-best"></section><section class="ar-sec ar-s-thr" id="ar-s-thr"></section>' +
        '<section class="ar-sec ar-s-think" id="ar-s-think"></section><section class="ar-sec ar-s-bot" id="ar-s-bot"></section><div class="ar-off" id="ar-off"></div></div>';
      box.querySelector('#ar-real').onchange = function () { setReal(this.checked); };
      box.querySelector('#ar-col').onclick = function () { P.collapsed = !P.collapsed; savePrefs(); box.classList.toggle('ar-collapsed', P.collapsed); };
      box.addEventListener('click', function (e) {
        var t = e.target.closest('[data-ins]'); if (t) { var k = t.getAttribute('data-ins'); P.ins[k] = !P.ins[k]; savePrefs(); if (wantThink() && G.thinkPly !== G.rec.moves.length && seatOf(toMove()) === 'human' && !G.over) startThink(); G.lastSig = null; renderAll(); return; }
        var r = e.target.closest('[data-pv]'); if (r) { G.preview = G.preview ? null : r.getAttribute('data-pv').split(','); renderBoard(); }
      });
      box.addEventListener('mouseover', function (e) { var r = e.target.closest('[data-pv]'); if (r && window.matchMedia('(hover: hover)').matches) { var pv = r.getAttribute('data-pv').split(','); if (!G.preview || G.preview.join() !== pv.join()) { G.preview = pv; renderBoard(); } } });
      box.addEventListener('mouseout', function (e) { var r = e.target.closest('[data-pv]'); if (r && !r.contains(e.relatedTarget) && G.preview && window.matchMedia('(hover: hover)').matches) { G.preview = null; renderBoard(); } });
      G.insBuilt = true;
    }
    box.querySelector('#ar-real').checked = P.real;
    var on = insightsOn();
    box.classList.toggle('ar-hidden-all', !on);
    var tgHtml = insToggle('best', 'Best moves') + insToggle('threats', 'Opponent ideas') + insToggle('thinking', 'Thinking') + insToggle('feedback', 'Move grades') + (hasBot() ? insToggle('bot', 'Bot notes') : '') + insToggle('adv', 'Advantage') + insToggle('heat', 'Heat map');
    var tgs = box.querySelector('#ar-tgs'); if (tgs.__h !== tgHtml) { tgs.__h = tgHtml; tgs.innerHTML = tgHtml; }
    var off = box.querySelector('#ar-off');
    off.innerHTML = on ? '' : '<b>Real game mode</b><p class="ar-muted ar-small">All insights are hidden. Switch off "Real game" to see them again. After the game, Review shows every mistake.</p>';
    var ply = G.rec.moves.length, col = toMove(), T = G.thinkPly === ply ? G.think : null, humanTurn = seatOf(col) === 'human' && !G.over;
    var me = G.mode === 'local' ? col : G.human, sec = function (id, show, html) { var e = box.querySelector(id); e.style.display = show && on ? '' : 'none'; if (show && on && e.__h !== html) { e.__h = html; e.innerHTML = html; } };
    // (d) move feedback
    var fb = G.fb;
    sec('#ar-s-fb', P.ins.feedback, '<h4>Your last move</h4>' + (fb ? '<div class="ar-fb ar-g-' + (fb.cls || 'none') + '">' + (fb.cls && GRADE[fb.cls] ? '<span class="ar-gb">' + GRADE[fb.cls][1] + '</span><b>' + GRADE[fb.cls][0] + '</b>' : fb.cls === 'pending' ? '<span class="ar-spin"></span>' : '') + '<span>' + esc(fb.text) + '</span></div>' : '<div class="ar-muted ar-small ar-ph">Play a move and the coach grades it instantly: best, excellent, good, inaccuracy, mistake or blunder.</div>'));
    // (a) best moves
    var stale = !humanTurn || !T;
    var rows = '';
    var bl = T && T.best ? T.best.slice(0, 3) : [];
    for (var i = 0; i < 3; i++) {
      var b = bl[i];
      if (b) {
        var pv = (b.pv && b.pv.length ? b.pv : [b.cell]).slice(0, 6);
        rows += '<div class="ar-mv" data-pv="' + esc(pv.join(',')) + '" title="Hover or tap to preview the line on the board"><span class="ar-rank ' + NAME[col] + '">' + (i + 1) + '</span><span class="ar-cell">' + esc(b.cell) + '</span>' +
          '<span class="ar-wr"><i style="width:' + pct(b.winrate) + '"></i><em>' + pct(b.winrate) + '</em></span><div class="ar-why">' + chipsHTML(b.tags) + esc(b.why || '') + '</div></div>';
      } else rows += '<div class="ar-mv ar-skel"><span class="ar-rank"></span><span class="ar-cell">&nbsp;</span><span class="ar-wr"></span><div class="ar-why">&nbsp;</div></div>';
    }
    var whoBest = G.mode === 'local' ? CAP[col] + '\'s best moves' : 'Your best moves';
    sec('#ar-s-best', P.ins.best && !G.over, '<h4>' + dot(humanTurn ? col : me) + ' ' + whoBest + (stale && !G.over ? ' <span class="ar-muted ar-small">' + (humanTurn ? 'reading...' : 'waiting for your turn') + '</span>' : '') + '</h4><div class="ar-list' + (stale ? ' ar-stale' : '') + '">' + rows + '</div>');
    // (b) opponent ideas
    var tl = T && T.threats ? T.threats.slice(0, 3) : [], oc = 3 - col, th = '';
    for (var j = 0; j < 3; j++) {
      var t = tl[j];
      th += t ? '<div class="ar-th ' + NAME[oc] + '"><span class="ar-cell">' + esc(t.cell) + '</span><span class="ar-small">' + pct(t.winrate) + '</span><div class="ar-why">' + chipsHTML(t.tags) + esc(t.why || '') + '</div></div>' : '<div class="ar-th ar-skel"><span class="ar-cell">&nbsp;</span><div class="ar-why">&nbsp;</div></div>';
    }
    sec('#ar-s-thr', P.ins.threats && !G.over, '<h4>' + dot(oc) + ' If ' + CAP[oc] + ' moved now</h4><div class="ar-list' + (stale ? ' ar-stale' : '') + '">' + th + '</div>');
    // (c) thinking
    var thinkingNow = humanTurn && G.thinkPly === ply && !G.thinkDone;
    var pvTxt = T && T.best && T.best[0] && T.best[0].pv && T.best[0].pv.length > 1 ? '<div class="ar-small"><span class="ar-muted">Main line:</span> ' + T.best[0].pv.slice(0, 6).map(function (c, k) { return '<span class="ar-pvm ' + NAME[k % 2 ? oc : col] + '">' + esc(c) + '</span>'; }).join(' &rarr; ') + '</div>' : '';
    sec('#ar-s-think', P.ins.thinking && !G.over, '<h4>Engine thinking ' + (thinkingNow ? '<span class="ar-dots"><i></i><i></i><i></i></span>' : '') + '</h4>' +
      '<div class="ar-prog"><i id="ar-think-prog" style="width:' + (G.thinkDone && humanTurn ? 100 : 0) + '%"></i></div>' +
      '<div class="ar-plan' + (stale ? ' ar-stale' : '') + '">' + (T && T.plan ? esc(T.plan) : '<span class="ar-muted">' + (humanTurn ? 'Reading the position...' : G.over ? 'Game over.' : 'The engine reads your position when it is your turn.') + '</span>') + '</div>' + pvTxt +
      (T && T.sims ? '<div class="ar-muted ar-tiny">' + T.sims.toLocaleString() + ' simulations' + (realEngine() ? '' : ' &middot; basic engine') + '</div>' : ''));
    // (e) bot move
    sec('#ar-s-bot', P.ins.bot && hasBot(), '<h4>Bot\'s last move</h4><div class="ar-botn">' + (G.botNote || '<span class="ar-muted ar-small">The bot explains each move here.</span>') + '</div>');
  }
  function renderMoves() {
    var el = root && root.querySelector('#ar-moves'); if (!el || !G) return;
    var mv = G.rec.moves, h = '';
    for (var i = 0; i < mv.length; i += 2) {
      h += '<div class="ar-mp"><span class="ar-mn">' + (i / 2 + 1) + '.</span>' + mcell(i) + (mv[i + 1] ? mcell(i + 1) : '') + '</div>';
    }
    el.innerHTML = h || '<span class="ar-muted ar-small">No moves yet.</span>';
    el.scrollTop = el.scrollHeight;
    var meta = root.querySelector('#ar-meta');
    if (meta) meta.textContent = G.rec.size + '×' + G.rec.size + ' · swap ' + (G.rec.swap ? 'on' : 'off') + ' · ' + tcLabel(G.rec.clock);
    function mcell(k) {
      var g = insightsOn() && P.ins.feedback ? G.grades[k + 1] : null;
      return '<span class="ar-mc ' + (k % 2 ? 'blue' : 'red') + (k === mv.length - 1 ? ' ar-last' : '') + '">' + esc(mv[k].m) + (g && GRADE[g] ? '<i class="ar-gi ar-g-' + g + '" title="' + GRADE[g][0] + '">' + GRADE[g][1] + '</i>' : '') + '</span>';
    }
  }
  function renderChat() {
    if (!G || G.mode !== 'online' || !root) return;
    var log = root.querySelector('#ar-chatlog'), st = root.querySelector('#ar-netst'); if (!log) return;
    log.innerHTML = N && N.chat.length ? N.chat.map(function (c) { return '<div class="ar-cm' + (c.me ? ' me' : '') + '">' + esc(c.text) + '</div>'; }).join('') : '<span class="ar-muted ar-small">Messages stay between the two of you.</span>';
    log.scrollTop = log.scrollHeight;
    if (st) { st.textContent = N ? (N.open ? '● ' + (N.status || 'connected') : '○ ' + (N.status || 'offline')) : 'offline'; st.className = 'ar-small ' + (N && N.open ? 'ar-ok' : 'ar-warn'); }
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
    document.addEventListener('visibilitychange', onVis);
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
        P.cfg[key] = key === 'size' || key === 'level' ? +v : key === 'swap' ? v === 'on' : v;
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
