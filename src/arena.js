/* Hex Dojo Arena: play a character (Coach / Match), pass & play, online. Live insights, clocks, advantage tracking.
   Depends on HexCore, HexBoard; uses HexEngine (engine.js) and HexNet (net.js) when present. See docs/CONTRACTS.md. */
(function () {
  'use strict';
  var C = window.HexCore; if (!C || !window.HexBoard) return;
  var NAME = [null, 'red', 'blue'], CAP = [null, 'Red', 'Blue'];
  var KEY = 'hexdojo.arena.v1', GAMES = 'hexdojo.games.v1';
  var LEVELS = [null,
    { name: 'Pebble', desc: 'just starting out', rating: 800 },
    { name: 'Apprentice', desc: 'keen and improving', rating: 1100 },
    { name: 'Ronin', desc: 'seasoned wanderer', rating: 1400 },
    { name: 'Sensei', desc: 'formidable', rating: 1700 },
    { name: 'Grandmaster', desc: 'the final boss', rating: 2000 }];
  var TCS = [{ v: 'none', label: 'None' }, { v: '1+0', label: '1+0' }, { v: '3+2', label: '3+2' }, { v: '5+3', label: '5+3' }, { v: '10+5', label: '10+5' }, { v: 'custom', label: 'Custom' }];
  var MODES = {
    coach: { title: 'Coach', text: 'Practise against a character, with a coach at your elbow.' },
    match: { title: 'Match', text: 'Rated, on the clock, no help. Just you and your talent.' },
    local: { title: 'Pass &amp; play', text: 'Two players, one screen. Bragging rights only.' },
    online: { title: 'Online', text: 'Send a friend a code. Then beat them.' }
  };
  var COACH = [{ v: 'off', label: 'Off' }, { v: 'light', label: 'Light' }, { v: 'full', label: 'Full' }];
  var COACH_NOTE = { off: 'A real game: no hints, no take-backs.', light: 'A grade for each move and the best reply.', full: 'Everything, including what your opponent is plotting.' };
  /* grade name and the classic annotation mark (only shown in the move list for the moves worth a second look) */
  var GRADE = { best: ['Best', ''], excellent: ['Excellent', ''], good: ['Good', ''], inaccuracy: ['Inaccuracy', '?!'], mistake: ['Mistake', '?'], blunder: ['Blunder', '??'], forced: ['Forced', ''], swap: ['Swap', ''] };
  var ICON = {
    close: '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    menu: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M4 6h12M4 10h12M4 14h12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    gear: '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M3 6h9M15 6h2M3 14h3M9 14h8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="13.5" cy="6" r="1.8" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="7.5" cy="14" r="1.8" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>'
  };
  var esc = function (s) { return String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var noop = function () {};
  /* a line from a small pool, never the same one twice in a row for that pool */
  var lastPick = {};
  function pick(key, pool) {
    if (!pool || !pool.length) return '';
    var i = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && i === lastPick[key]) i = (i + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;
    lastPick[key] = i; return pool[i];
  }
  /* a greeting for the setup screen: the line is chosen once per visit so it does not flicker on re-renders; the name stays current */
  var greetSeed = Math.random();
  function greeting() {
    var h = new Date().getHours(), nm = P && P.cfg && P.cfg.name && P.cfg.name !== 'Player' ? P.cfg.name : 'champion';
    var pools = !P.played ? ['Welcome, ' + nm + '. Pick an opponent. Any opponent.', 'Fresh talent in the Arena. Everyone, look busy.', 'Welcome, ' + nm + '. The characters have heard about you.']
      : h < 5 ? ['Up late, ' + nm + '? The board never sleeps either.', 'Midnight Hex. Bold, ' + nm + '.', 'Night owl hours, ' + nm + '. The best moves come now.']
      : h < 12 ? ['Morning, ' + nm + '. Fresh mind, sharp moves.', 'Good morning, ' + nm + '. Someone is about to have a bad day.', 'Coffee and Hex, ' + nm + '? Excellent choice.']
      : h < 18 ? ['Good afternoon, ' + nm + '. The board missed you.', 'Afternoon, ' + nm + '. Ready to ruin someone\'s day?', 'Back already, ' + nm + '? The others were hoping for a break.']
      : ['Good evening, ' + nm + '. Perfect time for a win.', 'Evening, ' + nm + '. The characters have been nervous all day.', 'Welcome back, ' + nm + '. Let\'s end the day on a high.'];
    return pools[Math.floor(greetSeed * pools.length) % pools.length];
  }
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
    p.sound = !!p.sound; p.collapsed = !!p.collapsed; p.chat = p.chat !== false; p.comm = p.comm !== false;
    p.streak = p.streak || 0; p.bestStreak = p.bestStreak || 0; p.beaten = p.beaten && typeof p.beaten === 'object' ? p.beaten : {};
    p.rating = typeof p.rating === 'number' ? p.rating : 1200; p.rated = p.rated || 0; p.wins = p.wins || 0; p.losses = p.losses || 0;
    p.last = p.last && typeof p.last === 'object' ? p.last : null; p.played = p.played || 0;
    var pn = profName(); if (pn && (!p.cfg.name || p.cfg.name === 'Player')) p.cfg.name = pn;
    return p;
  }
  function profName() { try { var pr = window.HexDojo && window.HexDojo.profile && window.HexDojo.profile(); return pr && pr.name ? String(pr.name).slice(0, 30) : ''; } catch (e) { return ''; } }
  function toast(msg) { try { if (window.HexDojo && window.HexDojo.toast) { window.HexDojo.toast(msg); return true; } } catch (e) { /* ignore */ } return false; }
  function savePrefs() { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) { /* private mode */ } }
  /* an unfinished Coach / pass & play game survives a reload or a trip to the setup screen */
  var LIVE = 'hexdojo.arena.live.v1';
  function saveLive() {
    if (!G || G.over || !G.rec.moves.length || (G.mode !== 'coach' && G.mode !== 'local')) return;
    try { localStorage.setItem(LIVE, JSON.stringify({ rec: G.rec, cfg: G.cfg, human: G.human, ms: [G.ms[1], G.ms[2]], fromPos: G.fromPos, startMoves: G.startMoves || null, t: Date.now() })); } catch (e) { /* ignore */ }
  }
  function clearLive() { try { localStorage.removeItem(LIVE); } catch (e) { /* ignore */ } }
  function loadLive() {
    try { var o = JSON.parse(localStorage.getItem(LIVE) || 'null'); return o && o.rec && Array.isArray(o.rec.moves) && o.rec.moves.length && !o.rec.result && o.cfg ? o : null; } catch (e) { return null; }
  }
  var LASTKEYS = ['mode', 'level', 'size', 'tc', 'customMin', 'customInc', 'colour', 'swap'];
  function sameCfg(a, b) { return !!a && !!b && LASTKEYS.every(function (k) { return String(a[k]) === String(b[k]); }); }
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
            if (o.swapAvailable && pick.winrate < 0.5) return { cell: 'swap', evalRed: col === 1 ? pick.winrate : 1 - pick.winrate, why: 'your opening stone was too good to leave alone, so they took it over.' };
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

  function fxCall(name, a) {
    var box = root && root.querySelector('#ar-board');
    if (!window.HexFx || !window.HexFx[name] || !box) return null;
    if (a && G && a.size === undefined) a.size = G.rec.size;
    try { return window.HexFx[name](box, a); } catch (e) { return null; }
  }
  function ambient(on) {
    if (!G) return;
    var key = on ? 'on:' + G.rec.moves.length : 'off';
    if (G.amb === key || (!on && G.amb === null)) return;
    G.amb = key; var p = pos(); fxCall('ambient', { on: on, toMove: p.toMove, last: p.last ? idxOf(p.last, G.rec.size) : null });
  }
  function newGame(cfg, opts) {
    opts = opts || {};
    engines();
    if (G) { G.botTok++; G.thinkTok++; fxCall('cancel'); }
    try { engBot.cancel(); engCoach.cancel(); } catch (e) { /* ignore */ }
    sheet = null; helpOpen = false;
    var L = opts.resume || null;
    if (!L) clearLive();
    var mode = cfg.mode, clock = opts.clock !== undefined ? opts.clock : tcOf(cfg);
    if (mode === 'match' && !clock) clock = { initialMs: 180000, incrementMs: 2000 };
    var human = opts.human || (cfg.colour === 'blue' ? 2 : cfg.colour === 'random' ? (Math.random() < 0.5 ? 1 : 2) : 1);
    var seats = [null, 'human', 'human'];
    if (mode === 'coach' || mode === 'match') seats[3 - human] = 'bot';
    if (mode === 'online') seats[3 - human] = 'remote';
    var players = {};
    [1, 2].forEach(function (c) {
      var p = { name: 'Player', kind: seats[c] };
      if (seats[c] === 'bot') { p.name = botName(cfg.level); p.level = cfg.level; }
      else if (seats[c] === 'remote') p.name = (N && N.peerName) || 'Opponent';
      else p.name = mode === 'local' ? CAP[c] + ' player' : (mode === 'online' ? cfg.name || 'You' : 'You');
      players[NAME[c]] = p;
    });
    var rec = { id: 'g_' + Date.now(), size: cfg.size, swap: !!cfg.swap, moves: (opts.moves || []).map(function (m) { return L ? Object.assign({}, m) : { m: m.m, by: m.by }; }),
      players: players, clock: clock, mode: mode, result: null, started: Date.now(), ended: null };
    if (L) { rec.id = L.rec.id || rec.id; rec.started = L.rec.started || rec.started; }
    G = { cfg: Object.assign({}, cfg), mode: mode, rec: rec, human: human, seats: seats, level: cfg.level,
      clockOn: !!clock, ms: [0, clock ? clock.initialMs : 0, clock ? clock.initialMs : 0], inc: clock ? clock.incrementMs : 0, turnT0: now(), paused: false,
      snaps: {}, evals: {}, grades: {}, think: null, thinkPly: -1, thinkDone: false, thinkT0: 0, thinkMs: 1, thinkTok: 0, botTok: 0, botThinking: false,
      fb: null, pend: null, botNote: '', hint: null, preview: null, fresh: -1, over: false, fromPos: L ? !!L.fromPos : !!opts.moves, resignArm: 0, newArm: 0, flash: '', ratingDelta: null, lowWarned: {},
      startMoves: L ? L.startMoves : opts.moves ? opts.moves.slice() : null, amb: null };
    if (L && clock && L.ms) { G.ms[1] = +L.ms[0] || G.ms[1]; G.ms[2] = +L.ms[1] || G.ms[2]; }
    G.snaps[rec.moves.length] = [0, G.ms[1], G.ms[2]];
    commStart();
    if (!L && !opts.moves && mode !== 'online') {
      P.last = {}; LASTKEYS.forEach(function (k) { P.last[k] = cfg[k]; }); P.played++;
      P.cfg.mode = mode; savePrefs();
    }
    view = 'game';
    renderGame();
    sfx('start');
    if (hasBot() && !opts.moves) { var gg = G; setTimeout(function () { if (G === gg && !G.over) say('greet'); }, 650); }
    nextTurn();
  }
  function resumeLive(L) {
    L = L || loadLive(); if (!L) return;
    var cfg = Object.assign({}, P.cfg, L.cfg);
    newGame(cfg, { human: L.human, moves: L.rec.moves, clock: L.rec.clock || null, resume: L });
    G.flash = 'Welcome back. Your game kept your seat warm.'; renderStatus();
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
    if (src === 'human' && G.mode === 'online' && N && N.room) { try { N.room.send({ t: 'move', m: mv, ply: ply, clock: entry.clock, ms: entry.ms }); } catch (e) { G.flash = 'Your move didn\'t reach your opponent. Check the connection.'; } }
    var pi = mv === 'swap' ? -1 : idxOf(mv, n), pc = pi >= 0 ? pi % n : 0;
    if (mv === 'swap') {
      sfx('swap'); if (src === 'human' && hasBot()) say('swapped', { by: 'player' });
      var sw = C.parseCell(g.moves[0].m); if (sw) { var swc = C.cellName(sw.r, sw.c); setTimeout(function () { fxCall('moment', { kind: 'swap', cell: swc, colour: 2 }); }, 60); }
    }
    else sfx(src === 'human' || G.mode === 'local' ? 'place' : 'placeOpp', { pitch: pc / Math.max(1, n - 1) });
    if (src === 'human') buzz('place');
    var w = C.winner(p.board, n);
    if (w) { end(w, 'connection'); return true; }
    if (G.comm) commPush(G.comm.move({ ply: ply, move: mv, by: mover, board: p.board }));
    saveLive();
    nextTurn();
    if (pi >= 0) moveFx(p.board, n, pi, mover, src);
    return true;
  }
  function grade(mv, mover) {
    var ply = G.rec.moves.length, T = G.thinkPly === ply ? G.think : null;
    if (mv === 'swap') { G.grades[ply + 1] = 'swap'; G.fb = { ply: ply + 1, cls: 'swap', text: 'Swapped. Red\'s opening stone is yours now, mirrored, and Red moves again.' }; return; }
    if (!T || !T.best || !T.best.length) { G.fb = { ply: ply + 1, cls: null, text: 'Too quick for the coach. No grade, but it looked confident.' }; return; }
    var best = T.best[0], hit = null;
    T.best.forEach(function (b) { if (b.cell === mv && !hit) hit = b; });
    var info = { ply: ply + 1, mover: mover, bestWr: best.winrate, best: best, second: T.best[1] ? T.best[1].winrate : null, forced: T.best.length > 1 && best.winrate > 0.35 && T.best[1].winrate < best.winrate - 0.4 };
    if (best.cell === mv) return finishGrade(info, best.winrate, hit);
    if (hit && hit.visits > 30) return finishGrade(info, hit.winrate, hit);
    G.pend = info; G.fb = { ply: ply + 1, cls: 'pending', text: 'Studying ' + mv + '…' };
  }
  function lc(s) { s = String(s || ''); return s.charAt(0).toLowerCase() + s.slice(1); }
  function noDot(s) { return String(s || '').replace(/\.\s*$/, ''); }
  function finishGrade(info, playedWr, hit) {
    var loss = Math.max(0, info.bestWr - playedWr), mv = G.rec.moves[info.ply - 1] ? G.rec.moves[info.ply - 1].m : (hit && hit.cell);
    var isBest = info.best.cell === mv, cls;
    if (isBest) cls = info.forced ? 'forced' : 'best';
    else cls = loss < 0.02 ? 'excellent' : loss < 0.05 ? 'good' : loss < 0.10 ? 'inaccuracy' : loss < 0.20 ? 'mistake' : 'blunder';
    var text, bw = info.best.why ? ': it ' + lc(noDot(info.best.why)) : '';
    if (info.best.cell === 'swap') bw = '';
    if (isBest) text = info.forced ? pick('forced', [mv + ' was the only move, and you found it.', 'Only one move held, and you played it. ' + mv + '.', mv + '. No other way, and you knew it.']) : pick('best', [mv + '. The sharpest move on the board.', mv + '. Exactly right.', mv + '. Couldn\'t have played it better ourselves.', mv + '. Textbook, and then some.', mv + '. Your opponent felt that one.']);
    else if (cls === 'excellent') text = pick('excellent', [mv + ' is every bit as good as the top move.', mv + '. Just as strong as the best. Nicely done.', mv + '. A different road, same destination.']);
    else if (cls === 'good') text = pick('good', [info.best.cell + ' was a touch sharper. Still a good move.', 'Solid. ' + info.best.cell + ' was a hair better.']);
    else if (cls === 'inaccuracy') text = info.best.cell + ' was tidier' + bw + '.';
    else text = mv + ' let them breathe, about ' + pct(loss) + ' slipped. ' + info.best.cell + ' would have kept the door shut' + bw + '.';
    G.grades[info.ply] = cls;
    var brilliant = cls === 'best' && info.second !== null && info.bestWr - info.second > 0.12 && info.ply > 2;
    G.fb = { ply: info.ply, cls: cls, text: text, better: isBest ? null : info.best.cell, loss: loss, brilliant: brilliant,
      anim: brilliant || cls === 'best' ? 'ar-fl' : cls === 'mistake' || cls === 'blunder' ? 'ar-shake' : '' };
    if (brilliant && mv && mv !== 'swap') { var bc = mv; setTimeout(function () { fxCall('moment', { kind: 'brilliant', cell: bc, colour: info.mover }); }, 200); }
    var gs = brilliant ? 'brilliant' : cls === 'best' || cls === 'excellent' ? 'good' : cls === 'mistake' || cls === 'blunder' ? cls : '';
    if (gs) setTimeout(function () { sfx(gs); if (gs === 'mistake' || gs === 'blunder') buzz('mistake'); }, 260);
    if (hasBot() && info.mover === G.human) {
      if (cls === 'best' && !info.forced) say('playerBest', { move: mv });
      else if (cls === 'mistake' || cls === 'blunder') say(cls === 'mistake' ? 'playerMistake' : 'playerBlunder', { move: mv, better: info.best.cell });
    }
    if (G.comm && (G.mode === 'local' || info.mover === G.human)) commPush(G.comm.grade(info.ply, cls, { move: mv, brilliant: brilliant, by: info.mover }));
    G.pend = null;
  }
  function setEval(ply, evalRed) {
    if (typeof evalRed !== 'number' || !isFinite(evalRed)) return;
    G.evals[ply] = Math.max(0, Math.min(1, evalRed));
    if (G.comm && !G.over) commPush(G.comm.eval(ply, G.evals[ply]));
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
    ambient(s === 'human' && !G.over);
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
    // a short, human pause; a little longer for the very first move so the player sees the empty board first
    var delay = ply === 0 ? 900 : 350 + Math.random() * 450;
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
      G.botThinking = false; G.botNote = botName(G.level) + ' rushed that one.'; play(fallbackMove(), 'bot');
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
      if (prev > 0.7 && ev < 0.4) { G.comebackSaid = true; var pl = C.parseCell(String(G.rec.moves.length > 1 ? G.rec.moves[G.rec.moves.length - 2].m : '')); fxCall('moment', { kind: 'comeback', cell: pl ? C.cellName(pl.c, pl.r) : null, colour: G.human }); return say('comeback', ctx); }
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
    G.bubble = { text: String(line), until: Date.now() + 4200 }; G.bubblePly = G.rec.moves.length; renderBubble();
  }
  function renderBubble() {
    var el = root && root.querySelector('#ar-bubble'); if (!el || !G) return;
    var b = G.bubble, on = !!(b && Date.now() < b.until && !G.over);
    if (!on) { if (el.classList.contains('on')) el.classList.remove('on'); return; }
    if (el.__t !== b.text) { el.__t = b.text; el.textContent = b.text; el.classList.remove('on'); void el.offsetWidth; }
    el.classList.add('on');
  }

  /* ---------- live commentary (HexCommentary is optional): a play-by-play voice plus the opponent's asides ---------- */
  function commStart() {
    G.comm = null; G.commLog = []; G.commSeq = 0;
    if (!window.HexCommentary || !window.HexCommentary.create) return;
    var nm = {};
    [1, 2].forEach(function (c) { var s = G.seats[c]; nm[c] = s === 'bot' ? botName(G.level) : s === 'remote' ? G.rec.players[NAME[c]].name || 'Your opponent' : G.mode === 'local' ? CAP[c] : 'You'; });
    var hp = window.HexPersona, lv = hasBot() ? G.level : 0; // online and pass & play: the neutral commentator only
    try {
      G.comm = window.HexCommentary.create({ size: G.rec.size, mode: G.mode, human: G.mode === 'local' ? 0 : G.human, level: lv, names: nm,
        playerName: P.cfg.name && P.cfg.name !== 'Player' ? P.cfg.name : 'friend', startPly: G.rec.moves.length,
        hide: function () { return !insightsOn(); }, // a real game: only what is already on the board, never the best move
        persona: hp && hp.remark ? { remark: function (l, k, c) { return P.chat ? hp.remark(l, k, c) : null; } } : null });
    } catch (e) { G.comm = null; }
  }
  function commPush(lines) {
    if (!G || !lines || !lines.length) return;
    var ply = G.rec.moves.length;
    lines.forEach(function (l) {
      if (l.voice === 'colour' && G.bubblePly === ply && G.bubble && Date.now() < G.bubble.until) return; // they already spoke in the bubble
      G.commLog.push({ id: ++G.commSeq, voice: l.voice, text: l.text, who: l.who, heat: l.heat || 0, ply: typeof l.ply === 'number' ? l.ply : ply, kind: l.kind });
    });
    if (G.commLog.length > 12) G.commLog.splice(0, G.commLog.length - 12);
    renderComm();
  }
  function renderComm() {
    var box = root && root.querySelector('#ar-comm'), ol = box && box.querySelector('#ar-comm-l'); if (!ol || !G) return;
    var on = !!(P.comm && G.comm);
    box.style.display = on ? '' : 'none';
    if (!on) return;
    var last = G.commLog.slice(-3), sig = last.map(function (l) { return l.id; }).join(',');
    if (ol.__sig === sig) return;
    var seen = ol.__ids || {}, ids = {};
    ol.innerHTML = last.length ? last.map(function (l, k) {
      ids[l.id] = 1;
      var age = last.length - 1 - k, cls = 'ar-cl ar-cl-' + l.voice + ' ar-age' + age + (seen[l.id] ? '' : ' ar-new') + (l.heat >= 0.7 && l.voice === 'pbp' ? ' ar-hot' : '');
      var who = l.voice === 'colour' ? '<span class="ar-cl-av" aria-hidden="true">' + avatar(G.level, 18) + '</span><b>' + esc(l.who) + '</b> ' : '';
      return '<li class="' + cls + '">' + who + '<span class="ar-cl-t">' + esc(l.text) + '</span></li>';
    }).join('') : '<li class="ar-cl ar-cl-idle">' + (G.mode === 'local' ? 'The booth is ready. Somebody make a move.' : 'The booth is warming up. Your move will give them something to talk about.') + '</li>';
    ol.__sig = sig; ol.__ids = ids;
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
  /* low-time reminder: a thin line traces the board's outline in the mover's colour and shrinks with the clock */
  function lowLine(col, r, la) {
    var fx = root && root.querySelector('#ar-fx'); if (!fx || !G) return;
    var el = fx.querySelector('.ar-lowline');
    var on = col && (seatOf(col) === 'human') && r < la && r > 0;
    if (!on) { if (el) el.style.display = 'none'; return; }
    if (!el) {
      var pts = window.HexBoard.outline ? window.HexBoard.outline(G.rec.size, G.rec.size) : null; if (!pts) return;
      el = fxAdd('polyline', { points: pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' '), pathLength: '100' }, 'ar-lowline');
      if (!el) return;
    }
    var cls = 'ar-lowline ' + NAME[col] + (r < 10000 ? ' ar-urgent' : '');
    if (el.getAttribute('class') !== cls) el.setAttribute('class', cls);
    el.style.display = '';
    var f = Math.max(0, Math.min(1, r / la)) * 100;
    el.setAttribute('stroke-dasharray', f.toFixed(2) + ' 100');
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
      E.head = pick('localwin', [CAP[wc] + ' wins.', CAP[wc] + ' takes it.', CAP[wc] + ' connects. Bragging rights secured.']);
      E.sub = r === 'connection' ? 'Joined ' + (wc === 1 ? 'top and bottom' : 'left and right') + ' in ' + mv + '.' : r === 'resign' ? CAP[3 - wc] + ' resigned after ' + mv + '.' : CAP[3 - wc] + '\'s clock ran out after ' + mv + '.';
      return E;
    }
    var youWin = wc === G.human, ev = humanEvals(), lo = ev.length ? Math.min.apply(null, ev) : 0.5;
    if (youWin) {
      var grades = Object.keys(G.grades).filter(function (k) { return (+k % 2 === 1) === (G.human === 1); }).map(function (k) { return G.grades[k]; });
      var clean = grades.length >= 3 ? grades.every(function (g) { return /^(best|excellent|good|forced|swap)$/.test(g); }) : (ev.length >= 4 && lo >= 0.42);
      E.comeback = lo < 0.28; E.flawless = !E.comeback && clean && n >= 6;
      var on = oppName(3 - wc);
      if (r === 'connection') {
        E.head = E.flawless ? pick('flawless', ['Flawless.', 'Not a single slip.', 'Textbook. Frame this one.', 'Perfection. ' + on + ' never got a look in.'])
          : E.comeback ? pick('comeback', ['What a comeback.', 'Back from the dead.', on + ' had it. Then you happened.', 'Never in doubt. (It was in doubt.)'])
          : pick('win', ['Connected. They never stood a chance.', 'Clean win.', 'That\'s how it\'s done.', 'Edge to edge. Beautiful.', 'Another one for the collection.', 'Too good. Simply too good.']);
        E.sub = 'Connected in ' + mv + '.';
      }
      else if (r === 'resign') { E.head = pick('winresign', [on + ' saw the writing on the wall.', 'They folded. Wise of them.', 'Victory by intimidation.', 'You win. They couldn\'t bear to watch.']); E.sub = on + ' resigned after ' + mv + '.'; }
      else { E.head = pick('wintime', ['You win on time.', 'Their clock gave up before you did.', 'Too fast for them.', 'Out-thought and out-paced.']); E.sub = on + '\'s clock ran out after ' + mv + '.'; }
    } else {
      E.kind = 'lose';
      var ow = oppName(wc);
      if (r === 'connection') { E.head = pick('lose', [ow + ' got lucky. Rematch?', 'Even legends need a warm-up.', ow + ' sneaks one. Don\'t let it go to their head.', 'A lesson with your name on it.', 'That one was a warm-up. Clearly.']); E.sub = ow + ' connected in ' + mv + '.'; }
      else if (r === 'resign') { E.head = pick('loseresign', ['A tactical retreat.', 'Live to fight another board.', 'Strategic exit. Rematch?', 'Saving the good moves for next time.']); E.sub = 'You resigned after ' + mv + '.'; }
      else { E.head = pick('losetime', ['Out of time.', 'The clock beat you, not ' + ow + '.', 'Out of time. You were winning on style.']); E.sub = 'Your clock ran out after ' + mv + '.'; }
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
      var d = Math.round(32 * (sc - exp)); P.rating += d; P.rated++; if (sc) P.wins++; else P.losses++; G.ratingDelta = d; G.rec.ratingDelta = d; savePrefs();
    }
    saveRecord(G.rec);
    if (G.comm) commPush(G.comm.event('end', { winner: winner, reason: reason, ply: G.rec.moves.length }));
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
        if (list.indexOf(G.rec.size) < 0) { list.push(G.rec.size); P.beaten[bk] = list; E.unlock = 'First win against ' + botName(G.level) + ' on ' + G.rec.size + '\u00d7' + G.rec.size + '. They\'ll remember this.'; }
      } else P.streak = 0;
      savePrefs();
      if (P.streak >= 2 && winner === G.human) E.streak = pick('streak', [P.streak + ' wins in a row. Somebody stop this player.', P.streak + ' straight. The others are taking notes.', P.streak + ' in a row. Is it even fair any more?', P.streak + ' wins on the trot. Heating up.']);
    }
    if (hasBot() && P.chat && window.HexPersona && window.HexPersona.say) {
      var ev = winner === G.human ? 'lose' : reason === 'resign' ? 'resign' : reason === 'timeout' ? 'timeout' : 'win';
      try { E.line = window.HexPersona.say(G.level, ev, { ply: G.rec.moves.length, size: G.rec.size, playerName: P.cfg.name, name: P.cfg.name, evalBot: winner === G.human ? 0 : 1 }); } catch (e) { E.line = null; }
      if (!E.line && ev !== 'win' && ev !== 'lose') { try { E.line = window.HexPersona.say(G.level, winner === G.human ? 'lose' : 'win', {}); } catch (e) { /* ignore */ } }
    }
    G.endFx = E; G.cardShown = false; G.bubble = null; G.endedAt = Date.now(); G.revealed = false; sheet = null;
    E.fx = !!(window.HexFx && (E.kind === 'win' ? window.HexFx.victory : window.HexFx.defeat));
    clearLive(); ambient(false);
    try { if (window.HexDojo && window.HexDojo.practised) window.HexDojo.practised('game'); } catch (e) { /* ignore */ }
    sfx(E.kind === 'win' ? 'win' : 'lose'); buzz(E.kind === 'win' ? 'win' : 'lose');
    renderAll();
    var gid = G.rec.id, done = function () { if (G && G.rec.id === gid && G.over && !G.revealed) reveal(); };
    if (E.fx) {
      var fo = { size: G.rec.size, winPath: E.path || [], winner: winner, moves: G.rec.moves.length, last: p.last ? idxOf(p.last, G.rec.size) : null }, fp;
      if (E.kind === 'win') fp = fxCall('victory', Object.assign(fo, { mover: G.mode === 'local' ? NAME[winner] : 'you', flawless: !!E.flawless, comeback: !!E.comeback }));
      else { var ls = []; for (var i = 0; i < p.board.length; i++) if (p.board[i] === 3 - winner) ls.push(i); fp = fxCall('defeat', Object.assign(fo, { loserStones: ls })); }
      // the result panel follows the effect, but never waits long: the player should not feel stuck
      if (fp && fp.then) fp.then(done, done);
      setTimeout(done, rm ? 0 : 1200);
    } else {
      var bx = root && root.querySelector('.ar-boardbox');
      if (bx && E.kind === 'lose') bx.classList.add('ar-defeat');
      celebrate();
      setTimeout(done, rm ? 0 : E.delay + (E.kind === 'win' ? 250 : 500));
    }
  }
  /* the result panel appears at the top of the sidebar; Play again takes the focus */
  function reveal() {
    G.revealed = true; renderOver(); renderMbar();
    var el = root && root.querySelector('#ar-over'); if (!el) return;
    var b = el.querySelector('[data-a="again"]'), ae = document.activeElement;
    if (b && !(ae && ae.closest && ae.closest('input,textarea'))) { try { b.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    var d = G.ratingDelta; if (d !== null && d !== undefined) countUp(el.querySelector('.ar-rnum'), P.rating - d, P.rating, 250);
    var side = root.querySelector('.ar-side'); if (side && side.scrollTop > 0) side.scrollTop = 0;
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
    if (G.comm) { G.comm.undo(ply); G.commLog = G.commLog.filter(function (l) { return l.ply <= ply; }); renderComm(); }
    if (G.over) {
      G.over = false; G.rec.result = null; G.rec.ended = null; G.endFx = null; G.cardShown = false; G.revealed = false; fxCall('cancel');
      var cv = root && root.querySelector('.ar-cv'); if (cv) cv.remove();
      var bx = root && root.querySelector('.ar-boardbox'); if (bx) bx.classList.remove('ar-defeat');
      G.amb = null; G.lastSig = null; G.insBuilt = false; renderGame();
    }
    G.fb = null; G.pend = null; G.botNote = ''; G.hint = null; G.preview = null; G.fresh = -1; G.turnT0 = now(); G.flash = pick('undo', ['Move taken back. We saw nothing.', 'Taken back. Happens to the best.', 'Move taken back.', 'Undone. Fresh eyes.']);
    if (g.moves.length) saveLive(); else clearLive();
    nextTurn();
  }
  function hint() {
    if (!G || G.over || !myTurn() || !insightsOn()) return;
    var ply = G.rec.moves.length, T = G.thinkPly === ply ? G.think : null;
    if (T && G.thinkDone && T.best && T.best[0]) { showHint(T); renderAll(); } else { G.flash = 'Coach is looking…'; renderStatus(); startThink(true); }
  }
  function showHint(r) {
    var b = r && r.best && r.best[0]; if (!b) { G.flash = 'No hint this time. Trust your instincts.'; return; }
    if (b.cell === 'swap') { G.hint = null; G.flash = 'Try swapping. ' + esc(b.why || ''); return; }
    G.hint = idxOf(b.cell, G.rec.size); G.flash = 'Try <b>' + esc(b.cell) + '</b>, circled on the board. You were probably about to.';
  }
  /* before the player has made a move of their own, "Resign" is an abort: nothing is recorded */
  function canAbort() {
    if (!G || G.over || G.mode === 'online' || G.fromPos) return false;
    if (G.mode === 'local') return !G.rec.moves.length;
    return !G.rec.moves.some(function (m) { return m.by === NAME[G.human]; });
  }
  function armed(t) { return t && now() - t < 3000; }
  function rearmLater() { setTimeout(function () { if (G && view === 'game') { renderMenu(); renderMbar(); } }, 3100); }
  function resign() {
    if (!G || G.over) return;
    if (canAbort()) { clearLive(); toSetup(); return; }
    if (!armed(G.resignArm)) { G.resignArm = now(); renderMenu(); renderMbar(); rearmLater(); return; }
    var loser = G.mode === 'local' ? toMove() : G.human;
    if (G.mode === 'online' && N && N.room) { try { N.room.send({ t: 'resign' }); } catch (e) { /* ignore */ } }
    end(3 - loser, 'resign');
  }
  /* "New game" mid-game: Coach and pass & play games are kept (Resume on the setup screen); a running
     match or online game must be resigned first, so New is not offered there */
  function newFromGame() {
    if (G && !G.over && (G.mode === 'match' || G.mode === 'online') && !canAbort()) { G.flash = 'Finish or resign this game first.'; renderStatus(); return; }
    toSetup();
  }
  function playAgain() {
    if (!G) { startFromSetup(); return; }
    if (G.mode === 'online') { askRematch(); return; }
    var cfg = Object.assign({}, G.cfg), o = { clock: G.rec.clock };
    if (G.startMoves && G.startMoves.length) { o.moves = G.startMoves; o.human = G.human; o.clock = null; }
    var from = G.startMoves && G.startMoves.length;
    newGame(cfg, o);
    if (from) { G.flash = 'Same position again. You play ' + CAP[G.human] + '.'; renderStatus(); }
  }
  var rematch = playAgain;
  function nextLevel() { return G && hasBot() && G.over && G.rec.result && G.rec.result.winner === NAME[G.human] && G.level < 5 && !G.startMoves ? G.level + 1 : 0; }
  function nextOpponent() {
    var l = nextLevel(); if (!l) return;
    P.cfg.level = l; savePrefs();
    newGame(Object.assign({}, G.cfg, { level: l }), { clock: G.rec.clock });
  }
  function toSetup(openDrawer) {
    if (G) { G.botTok++; G.thinkTok++; try { engBot.cancel(); engCoach.cancel(); } catch (e) { /* ignore */ } fxCall('cancel'); }
    if (G && !G.over && G.mode === 'online' && N && N.room) { /* leaving an online game counts as resign */ try { N.room.send({ t: 'resign' }); } catch (e) { /* ignore */ } }
    if (N && N.room && (!G || G.mode === 'online')) { try { N.room.close(); } catch (e) { /* ignore */ } N = null; }
    if (G && !G.over) saveLive();
    G = null; view = 'setup'; sheet = null; helpOpen = false; drawer = !!openDrawer; drawerAnim = drawer; renderSetup();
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
  /* low time: under 20% of the starting time or under 30 s, whichever comes first */
  function lowAt() { return G && G.clockOn ? Math.max(30000, G.rec.clock.initialMs * 0.2) : 0; }
  function setTxt(el, t) { if (el && el.textContent !== t) el.textContent = t; }
  function tick() {
    if (!G || view !== 'game' || !root) return;
    if (G.clockOn && !G.over) {
      var tm = toMove(), la = lowAt(), init = G.rec.clock.initialMs;
      [1, 2].forEach(function (c) {
        var el = root.querySelector('#ar-clock-' + c); if (!el) return;
        var r = remaining(c), act = c === tm, low = act && r < la;
        setTxt(el, fmt(r));
        if (el.classList.contains('ar-low') !== low) el.classList.toggle('ar-low', low);
        var row = el.closest('.ar-pr'); if (row && row.classList.contains('ar-lowrow') !== low) row.classList.toggle('ar-lowrow', low);
        var bar = root.querySelector('#ar-cbar-' + c); if (bar) bar.style.transform = 'scaleX(' + Math.max(0, Math.min(1, r / init)).toFixed(4) + ')';
        if (!act || seatOf(c) !== 'human' || r <= 0) return;
        // one soft reminder at 30 s and one at 10 s, then a quiet tick each second
        [30000, 10000].forEach(function (mark) { if (r < mark && init > mark && !G.lowWarned[c + ':' + mark]) { G.lowWarned[c + ':' + mark] = true; sfx('lowtime'); if (mark === 30000 && hasBot()) say('lowtime'); if (mark === 30000 && G.comm) commPush(G.comm.event('lowtime', { col: c, ply: G.rec.moves.length })); } });
        if (r < 10000) { var sec = Math.ceil(r / 1000); if (G.tickSec !== sec) { if (G.tickSec !== undefined && sec < G.tickSec) sfx('tick', { intensity: 1 - sec / 10 }); G.tickSec = sec; } }
      });
      var mr = remaining(tm), mc = root.querySelector('#ar-mclock');
      if (mc) { setTxt(mc.querySelector('b'), fmt(mr)); mc.classList.toggle('ar-low', mr < la); mc.className = mc.className.replace(/\b(red|blue)\b/, NAME[tm]); }
      lowLine(tm, mr, la);
      var s = tm, rem = mr;
      if (rem <= 0) {
        if (G.mode === 'online' && s !== G.human) { if (rem < -4000) end(G.human, 'timeout'); }
        else { G.ms[s] = 0; flagged(s); }
      }
    } else if (G.clockOn) lowLine(0);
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
        N.open = true; N.peerName = (peer && peer.name) || 'your friend'; N.status = 'Connected to ' + N.peerName;
        if (N.role === 'host') {
          if (G && G.mode === 'online' && !G.over && view === 'game') { // guest came back as a new session: resend start + full record
            try { N.room.send({ t: 'start', settings: N.settings, hostColour: NAME[N.hostColour] }); N.room.send({ t: 'sync', game: G.rec }); } catch (e) { /* ignore */ }
            renderAll();
          } else hostStart(N.hostColour);
        } else renderLobby();
      },
      onMessage: onNetMsg,
      onClose: function (reason) {
        N.open = false; N.status = reason === 'full' ? 'That room is full.' : reason === 'lost' ? 'Your opponent didn\'t come back.' : 'Your opponent left the room.';
        if (G && view === 'game') { renderAll(); } else renderLobby();
      },
      onError: function (err) {
        var c = err && err.code, msg = { cdn: 'Online play couldn\'t load. Are you offline? The same-device option works without internet.', broker: 'We couldn\'t reach the meeting point for online games. Try again in a moment.', 'not-found': 'There\'s no room with that code. Check it with your friend.', taken: 'That code is already taken. Create the room again for a new one.', timeout: 'The connection took too long. Try again.', unsupported: 'This browser can\'t connect directly to another player. Try a different browser.', full: 'That room already has two players.', webrtc: 'The direct connection failed. Try again, or try another network.' }[c];
        if (N) { N.status = (err && err.message) || msg || ('Connection problem: ' + err); if (c === 'cdn' || c === 'broker') N.status += ' Tip: tick "Same-device test" to play in two tabs without the internet.'; N.err = true; }
        if (G && view === 'game') renderAll(); else renderLobby();
      },
      onPeerLost: function () { if (!N) return; N.open = false; N.status = 'Connection lost. Reconnecting…'; if (G) renderAll(); },
      onReconnect: function () { if (!N) return; N.open = true; N.status = 'Back online'; if (G) { G.turnT0 = now(); renderAll(); } },
      getSync: function () { return G && G.mode === 'online' ? G.rec : null; }
    };
  }
  function hostOnline() {
    if (!netOk()) return;
    var cfg = P.cfg, clock = tcOf(cfg);
    var hc = cfg.colour === 'blue' ? 2 : cfg.colour === 'random' ? (Math.random() < 0.5 ? 1 : 2) : 1;
    N = { role: 'host', open: false, status: 'Setting up your room…', chat: [], hostColour: hc, settings: { size: cfg.size, swap: !!cfg.swap, clock: clock, hostColour: NAME[hc] } };
    renderLobby();
    safe(window.HexNet.host({ name: cfg.name || 'Host', settings: N.settings, transport: cfg.sameDevice ? 'local' : 'peerjs' }, netHandlers())).then(function (room) {
      if (!N) { try { room.close(); } catch (e) { /* ignore */ } return; }
      N.room = room; N.code = room.code; N.link = room.link; if (!N.open) N.status = 'Waiting for your friend to join…';
      renderLobby();
    }).catch(function (e) { netHandlers().onError(e); });
  }
  function joinOnline(code, transport) {
    if (!netOk()) return;
    var c = window.HexNet.normalizeCode ? window.HexNet.normalizeCode(code) : String(code || '').trim().toUpperCase();
    if (!c) { lobby = { err: 'Room codes are 6 letters or digits, like K7PQ2M.' }; renderSetup(); return; }
    N = { role: 'guest', open: false, status: 'Joining room ' + c + '…', chat: [], code: c };
    renderLobby();
    safe(window.HexNet.join(c, { name: P.cfg.name || 'Guest', transport: transport || (P.cfg.sameDevice ? 'local' : 'peerjs') }, netHandlers())).then(function (room) {
      if (!N) { try { room.close(); } catch (e) { /* ignore */ } return; }
      N.room = room; if (!N.open) N.status = 'Connecting to your friend…'; renderLobby();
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
        if (m.ply !== G.rec.moves.length + 1 || seatOf(toMove()) !== 'remote') { N.status = 'The two boards drifted apart. Press Resync to line them up.'; renderAll(); return; }
        var why = C.illegalReason(G.rec, m.m);
        if (why) { N.status = 'Your opponent\'s move arrived garbled (' + why + ') Press Resync.'; renderAll(); return; }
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
    G.turnT0 = now(); N.status = 'In sync'; G.fresh = -1;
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
  var drawer = false, drawerAnim = false, sheet = null, helpOpen = false;
  function modeLine(m) {
    var cfg = P.cfg, bits = [];
    if (m === 'coach') bits.push('Coach', P.coach === 'off' ? 'coaching off' : P.coach + ' coaching');
    else if (m === 'match') bits.push('Match', 'rated');
    else if (m === 'local') bits.push('Pass &amp; play', cfg.localCoach === 'off' ? 'no coach' : cfg.localCoach + ' coaching');
    else bits.push('Online');
    if (m !== 'local') bits.push(m === 'online' ? 'host plays ' + cfg.colour : 'you play ' + cfg.colour);
    if (cfg.swap) bits.push('swap rule');
    return bits.join(' &middot; ');
  }
  function playSub(m) {
    var cfg = P.cfg, tc = m === 'match' && cfg.tc === 'none' ? '3+2' : cfg.tc, clk = tc === 'none' ? 'no clock' : tc === 'custom' ? tcLabel(tcOf(cfg)) : tc;
    var bits = [cfg.size + '&times;' + cfg.size, clk];
    if (m === 'coach' || m === 'match') bits.unshift('vs ' + esc(botName(cfg.level)));
    if (m === 'coach' || m === 'match') bits.push(esc((LEVELS[cfg.level] || LEVELS[2]).desc));
    return bits.join(' &middot; ');
  }
  function renderSetup() {
    if (!root) return;
    view = 'setup'; playing(false);
    var cfg = P.cfg, m = cfg.mode, net = netOk();
    if (m === 'online' && !net) m = cfg.mode = 'coach';
    var bot = m === 'coach' || m === 'match', live = m === 'online' ? null : loadLive();
    var again = P.played > 0 && sameCfg(P.last, Object.assign({}, cfg, { tc: m === 'match' && cfg.tc === 'none' ? '3+2' : cfg.tc }));
    var html = '<div class="ar-setup">' +
      '<header class="ar-head"><div><h1>Arena</h1><p class="ar-muted ar-small" style="margin:4px 0 0">' + esc(greeting()) + '</p></div>' +
      '<div class="ar-rating" title="Your rating from rated Match games"><span>Match rating</span><b>' + P.rating + '</b>' + streakHTML() + '</div></header>';
    // hero: one button that starts right away
    html += '<section class="ar-hero"><div class="ar-hero-av" aria-hidden="true">' + (bot ? avatar(cfg.level, 64) : modeGlyph(m)) + '</div><div class="ar-hero-main">';
    if (live) {
      var lopp = live.cfg.mode === 'coach' ? 'vs ' + esc(botName(live.cfg.level)) : 'pass &amp; play';
      html += '<div class="ar-resume"><span>A game is waiting for you ' + lopp + ' &middot; ' + live.rec.size + '&times;' + live.rec.size + ' &middot; move ' + live.rec.moves.length + '</span>' +
        '<button type="button" class="ar-btn ar-btn-o ar-btn-sm" id="ar-resume">Continue</button><button type="button" class="ar-link ar-link-sm" id="ar-discard" title="Let this one go">Discard</button></div>';
    }
    if (m === 'online') {
      html += '<button type="button" class="ar-go ar-play" id="ar-host"><span class="ar-play-l">Create a room</span><span class="ar-play-s">' + playSub(m) + ' &middot; send the code to a friend</span></button>' +
        '<form class="ar-joinrow" id="ar-joinf"><label class="ar-sr" for="ar-code">Room code</label><input id="ar-code" maxlength="8" autocomplete="off" placeholder="Have a code? K7PQ2M" value="' + esc((lobby && lobby.code) || '') + '"><button class="ar-btn ar-btn-o">Join</button></form>' +
        (lobby && lobby.err ? '<div class="ar-err">' + esc(lobby.err) + '</div>' : '');
    } else {
      html += '<button type="button" class="ar-go ar-play" id="ar-start"><span class="ar-play-l">' + (again ? ['Play again', 'Run it back', 'Another one', 'Go again'][P.played % 4] : 'Play') + '</span><span class="ar-play-s">' + playSub(m) + '</span></button>';
    }
    html += '<p class="ar-sum"><span>' + modeLine(m) + '</span> <button type="button" class="ar-link ar-change" id="ar-change" aria-expanded="' + drawer + '">Change</button></p>' +
      '<p class="ar-keyhint">' + (m === 'online' ? '' : '<kbd>Enter</kbd> to start &middot; ') + '<kbd>?</kbd> shortcuts</p></div></section>';
    // the four ways to play, as small tiles
    html += '<div class="ar-modes" role="radiogroup" aria-label="Game type">' + Object.keys(MODES).map(function (k) {
      var M = MODES[k], dis = k === 'online' && !net;
      return '<button type="button" role="radio" aria-checked="' + (m === k) + '" class="ar-mode' + (m === k ? ' on' : '') + '" data-mode="' + k + '"' + (dis ? ' disabled' : '') + '><b>' + M.title + '</b><span>' + (dis ? 'Getting online play ready…' : M.text) + '</span></button>';
    }).join('') + '</div>';
    var games = loadGames().slice(0, 5);
    if (games.length) {
      html += '<section class="ar-recent"><h3>Recent games</h3>' + games.map(function (g, i) {
        var me = g.players && (g.players.red && g.players.red.kind === 'human' && g.mode !== 'local' ? 'red' : g.players.blue && g.players.blue.kind === 'human' && g.mode !== 'local' ? 'blue' : null);
        var opp = me ? g.players[me === 'red' ? 'blue' : 'red'] : null;
        /* the result as a sign: rating change in rated games (+18 / −12), otherwise just + or − */
        var won = g.result && me && g.result.winner === me, rd = typeof g.ratingDelta === 'number' ? g.ratingDelta : null;
        var sign = !g.result ? '<span class="ar-muted ar-rs" style="display:inline-block;min-width:2.6em">&middot;</span>'
          : !me ? '<span class="ar-rs" style="display:inline-block;min-width:2.6em">' + dot(g.result.winner === 'red' ? 1 : 2) + '</span>'
          : '<span style="display:inline-block;min-width:2.6em;font-variant-numeric:tabular-nums" class="ar-rs ' + (won ? 'ar-w' : 'ar-l') + '" title="' + (won ? 'Win' : 'Loss') + (rd !== null ? ', rating ' + (rd >= 0 ? '+' : '&minus;') + Math.abs(rd) : '') + '">' + (won ? '+' : '&minus;') + (rd !== null ? Math.abs(rd) : '') + '</span>';
        var how = g.result ? ({ connection: '', resign: ' &middot; resigned', timeout: ' &middot; on time' }[g.result.reason] || '') : ' &middot; still open';
        var who = opp ? esc(String(opp.name).replace(/ \(bot L\d\)$/, '')) : g.mode === 'local' ? (g.result ? CAP[g.result.winner === 'red' ? 1 : 2] + ' won &middot; pass &amp; play' : 'Pass &amp; play') : 'Game';
        return '<div class="ar-rg">' + sign + '<span>' + who + ' <span class="ar-muted">&middot; ' + g.size + '&times;' + g.size + how + ' &middot; ' + (g.moves ? g.moves.length : 0) + ' moves &middot; ' + ago(g.ended || g.started) + '</span></span>' +
          (window.DojoViews && window.DojoViews.review ? '<button class="ar-link" data-review="' + i + '">Review</button>' : '') + '</div>';
      }).join('') + '</section>';
    }
    html += '</div>';
    if (drawer) html += drawerHTML(m, bot, net);
    root.innerHTML = html;
    drawerAnim = false;
    var sc = function (id, fn) { var e = root.querySelector(id); if (e) e.onchange = fn; };
    sc('#ar-cmin', function () { P.cfg.customMin = +this.value || 5; savePrefs(); renderSetup(); });
    sc('#ar-cinc', function () { P.cfg.customInc = +this.value || 0; savePrefs(); renderSetup(); });
    sc('#ar-sound', function () { setSound(this.checked); });
    sc('#ar-chat', function () { P.chat = this.checked; savePrefs(); });
    sc('#ar-comm', function () { P.comm = this.checked; savePrefs(); });
    sc('#ar-same', function () { P.cfg.sameDevice = this.checked; savePrefs(); });
    sc('#ar-name', function () { P.cfg.name = this.value.trim().slice(0, 30) || 'Player'; savePrefs(); });
    var bt = function (id, fn) { var e = root.querySelector(id); if (e) e.onclick = fn; };
    bt('#ar-start', function () { startFromSetup(); });
    bt('#ar-dplay', function () { drawer = false; if (P.cfg.mode === 'online') renderSetup(); else startFromSetup(); });
    bt('#ar-resume', function () { resumeLive(); });
    bt('#ar-discard', function () { clearLive(); renderSetup(); });
    bt('#ar-change', function () { drawer = !drawer; drawerAnim = drawer; renderSetup(); if (drawer) focusDrawer(); });
    root.querySelectorAll('[data-close]').forEach(function (b) { b.onclick = function () { closeDrawer(); }; });
    bt('#ar-host', function () { hostOnline(); });
    var jf = root.querySelector('#ar-joinf');
    if (jf) jf.onsubmit = function (e) { e.preventDefault(); var c = root.querySelector('#ar-code').value; lobby = { code: c }; joinOnline(c); };
    root.querySelectorAll('[data-review]').forEach(function (b) { b.onclick = function () { var g = loadGames()[+b.getAttribute('data-review')]; if (g) api.show('review', { game: g }); }; });
  }
  function closeDrawer() { if (!drawer) return; drawer = false; renderSetup(); var c = root.querySelector('#ar-change'); if (c) { try { c.focus({ preventScroll: true }); } catch (e) { /* ignore */ } } }
  function focusDrawer() { var d = root.querySelector('.ar-drawer .on, .ar-drawer button'); if (d) { try { d.focus({ preventScroll: true }); } catch (e) { /* ignore */ } } }
  function modeGlyph(m) {
    var s = '<svg viewBox="0 0 64 64" width="64" height="64"><polygon class="ar-glyph-h" points="' + hexPts(32, 32, 28) + '"/>';
    if (m === 'local') s += '<circle cx="24" cy="32" r="8" class="ar-glyph-r"/><circle cx="40" cy="32" r="8" class="ar-glyph-b"/>';
    else s += '<circle cx="25" cy="27" r="7" class="ar-glyph-r"/><circle cx="39" cy="37" r="7" class="ar-glyph-b"/><path d="M29 31l6 2" class="ar-glyph-l"/>';
    return s + '</svg>';
  }
  function drawerHTML(m, bot, net) {
    var cfg = P.cfg;
    var h = '<div class="ar-scrim" data-close="1"></div><aside class="ar-drawer' + (drawerAnim ? ' ar-anim' : '') + '" role="dialog" aria-label="Game settings"><div class="ar-drawer-h"><h2>Game settings</h2><button type="button" class="ar-icon" data-close="1" aria-label="Close">' + ICON.close + '</button></div><div class="ar-drawer-b ar-opts">';
    h += optRow('Game', seg('mode', Object.keys(MODES).map(function (k) { return { v: k, label: MODES[k].title, dis: k === 'online' && !net }; }), m, 'ar-seg-wrap'));
    h += optRow('Board', seg('size', [5, 7, 9, 11].map(function (s) { return { v: s, label: s + '&times;' + s }; }), cfg.size), cfg.size === 5 ? 'Quick games, good for a first try.' : cfg.size === 11 ? 'The classic size. Games take a while.' : '');
    if (bot) h += optRow('Opponent', seg('level', [1, 2, 3, 4, 5].map(function (l) { return { v: l, label: esc(botName(l)) }; }), cfg.level, 'ar-seg-wrap') + personaCard(cfg.level));
    if (m !== 'local') h += optRow(m === 'online' ? 'Host plays' : 'You play', seg('colour', [{ v: 'red', label: dot(1) + ' Red' }, { v: 'blue', label: dot(2) + ' Blue' }, { v: 'random', label: 'Random' }], cfg.colour), cfg.colour === 'red' ? 'Red moves first and joins top to bottom.' : cfg.colour === 'blue' ? 'Blue moves second and joins left to right.' : '');
    if (m === 'coach' || m === 'local') { var cv = m === 'local' ? cfg.localCoach : P.coach; h += optRow('Coaching', seg('coach', COACH, cv), COACH_NOTE[cv]); }
    var tcs = TCS.map(function (t) { return { v: t.v, label: t.label, dis: m === 'match' && t.v === 'none' }; });
    h += optRow('Clock', seg('tc', tcs, m === 'match' && cfg.tc === 'none' ? '3+2' : cfg.tc), 'Minutes each, plus seconds added per move.');
    if (cfg.tc === 'custom') h += optRow('', '<div class="ar-custom"><label>Minutes <input type="number" min="0.5" max="90" step="0.5" id="ar-cmin" value="' + cfg.customMin + '"></label><label>Seconds per move <input type="number" min="0" max="60" id="ar-cinc" value="' + cfg.customInc + '"></label></div>');
    h += optRow('Swap rule', seg('swap', [{ v: 'off', label: 'Off' }, { v: 'on', label: 'On' }], cfg.swap ? 'on' : 'off'), 'The second player may take over the first stone.');
    if (m === 'online') h += optRow('Your name', '<input class="ar-in" id="ar-name" maxlength="30" value="' + esc(cfg.name) + '">') +
      optRow('', '<label class="ar-check"><input type="checkbox" id="ar-same"' + (cfg.sameDevice ? ' checked' : '') + '> Same-device test (two tabs, no internet)</label><p class="ar-note">Online games connect the two browsers directly, so each side can see the other\'s IP address.</p>');
    h += optRow('Sound', '<label class="ar-check"><input type="checkbox" id="ar-sound"' + (soundOn() ? ' checked' : '') + '> Moves, clock and results</label>');
    if (bot) h += optRow('Chat', '<label class="ar-check"><input type="checkbox" id="ar-chat"' + (P.chat ? ' checked' : '') + '> Let your opponent chat (they have opinions)</label>');
    if (window.HexCommentary) h += optRow('Commentary', '<label class="ar-check"><input type="checkbox" id="ar-comm"' + (P.comm ? ' checked' : '') + '> A live commentator calls the big moments</label>');
    h += '</div><div class="ar-drawer-f"><button type="button" class="ar-go" id="ar-dplay">' + (m === 'online' ? 'Done' : 'Play') + '</button><button type="button" class="ar-link" data-close="1">Close</button></div></aside>';
    return h;
  }
  function ago(t) { var s = (Date.now() - t) / 1000; return s < 90 ? 'just now' : s < 5400 ? Math.round(s / 60) + ' min ago' : s < 129600 ? Math.round(s / 3600) + ' h ago' : Math.round(s / 86400) + ' d ago'; }
  function playing(on) { try { document.body.classList.toggle('ar-playing', !!on); } catch (e) { /* no body */ } }
  function streakHTML() {
    if (P.streak < 2) return '';
    var k = Math.min(P.streak, 5), marks = '';
    for (var i = 0; i < k; i++) marks += '<svg viewBox="0 0 10 10" width="8" height="8" aria-hidden="true"><polygon points="' + hexPts(5, 5, 4.6) + '"/></svg>';
    return '<small class="ar-streak"><span class="ar-streak-m">' + marks + '</span>' + P.streak + ' wins in a row' + (P.streak >= 5 ? '. Unreal.' : '') + '</small>';
  }
  function personaCard(l) {
    var L = LEVELS[l] || LEVELS[2], p = persona(l), sizes = P.beaten[String(l)] || [];
    var won = sizes.length ? '<p class="ar-unlock">' + HEXTICK + 'You\'ve already beaten ' + esc(botName(l)) + ' on ' + sizes.slice().sort(function (a, b) { return a - b; }).map(function (z) { return z + '&times;' + z; }).join(', ') + '.</p>' : '';
    if (!p) return '<p class="ar-note">' + esc(L.name) + ', ' + L.desc + '. Plays at about ' + L.rating + '.</p>' + won;
    return '<div class="ar-persona"><div class="ar-av">' + avatar(l, 48) + '</div><div class="ar-persona-t"><p><b>' + esc(p.name) + '</b>' + (p.title ? ' <span class="ar-muted">' + esc(p.title) + '</span>' : '') + '</p>' +
      (p.blurb ? '<p class="ar-persona-b">' + esc(p.blurb) + '</p>' : '') + (p.bio ? '<p class="ar-persona-bio">' + esc(p.bio) + '</p>' : '') + '<p class="ar-note">' + L.desc.charAt(0).toUpperCase() + L.desc.slice(1) + '. Plays at about ' + L.rating + '.</p>' + won + '</div></div>';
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
      h += '<p class="ar-muted">Send this code to your friend. Then prepare to win.</p><div class="ar-code">' + esc(N.code) + '</div><div class="ar-linkrow"><input readonly id="ar-link" value="' + esc(N.link || '') + '"><button class="ar-btn ar-btn-o" id="ar-copy">Copy link</button><button class="ar-btn ar-btn-o" id="ar-copyc">Copy code</button></div>' +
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

  /* ---------- game screen: board on the left, everything else in one sidebar; on phones a slim action bar ---------- */
  function hasCoachPanel() { return G.mode === 'coach' || G.mode === 'local'; }
  function $(s) { return root ? root.querySelector(s) : null; }
  function hasReview() { return !!(window.DojoViews && window.DojoViews.review); }
  function openReview(ply) {
    if (!G || !G.over || !hasReview()) return;
    var n = G.rec.moves.length, p = typeof ply === 'number' ? Math.max(0, Math.min(n, ply)) : n;
    api.show('review', { game: G.rec, ply: p });
  }
  var ACT = {
    swap: function () { if (myTurn()) play('swap', 'human'); },
    undo: function () { undo(); },
    hint: function () { closeSheet(); hint(); },
    resign: function () { resign(); },
    'new': function () { newFromGame(); },
    again: function () { playAgain(); },
    next: function () { nextOpponent(); },
    review: function () { openReview(); },
    settings: function () { toSetup(true); },
    menu: function () { sheet = sheet ? null : 'menu'; renderSheet(true); },
    closesheet: function () { closeSheet(); },
    sound: function () { setSound(!soundOn()); renderMenu(); renderSheet(); },
    help: function () { closeSheet(); toggleHelp(); },
    share: function (b) {
      var link = shareLink(G.rec);
      try { navigator.clipboard.writeText(link).then(function () { if (!toast('Link copied')) b.textContent = 'Link copied'; }, function () { window.prompt('Copy this link', link); }); } catch (e) { window.prompt('Copy this link', link); }
    }
  };
  function closeSheet() { if (!sheet) return; sheet = null; renderSheet(); }
  function renderGame() {
    playing(true);
    var note = G.mode === 'online' ? 'online games' : G.mode === 'match' ? 'matches' : 'this game';
    root.innerHTML = '<div class="ar-game ar-m-' + G.mode + '">' +
      '<div class="ar-main">' +
      '<div class="ar-boardbox"><div id="ar-board"></div><svg class="ar-fx" id="ar-fx" aria-hidden="true"></svg></div>' +
      '<div class="ar-status" id="ar-status" aria-live="polite"></div>' +
      '</div><aside class="ar-side" id="ar-side">' +
      '<section class="ar-over" id="ar-over" aria-live="polite"></section>' +
      '<section class="ar-players" id="ar-players"><div id="ar-pb-top"></div><div class="ar-bubble" id="ar-bubble" role="status" aria-live="polite"></div><div class="ar-adv" id="ar-adv"></div><div id="ar-pb-bot"></div></section>' +
      '<section class="ar-comm" id="ar-comm" aria-label="Commentary"><ol class="ar-comm-l" id="ar-comm-l" aria-live="polite"></ol></section>' +
      '<nav class="ar-menu" id="ar-menu" aria-label="Game"></nav>' +
      (hasCoachPanel() ? '<section class="ar-panel ar-ins" id="ar-ins"></section>'
        : '<p class="ar-realnote ar-muted ar-small" id="ar-real">No help during ' + note + '. Just you. Afterwards, Review shows who was ahead and where it turned.</p>') +
      '<section class="ar-panel ar-mvp"><div class="ar-cardh"><h3>Moves</h3><span class="ar-muted ar-small ar-meta" id="ar-meta"></span></div><div class="ar-moves" id="ar-moves"></div></section>' +
      (G.mode === 'online' ? '<section class="ar-panel ar-chat"><div class="ar-cardh"><h3>Chat</h3><span class="ar-small" id="ar-netst"></span></div><div class="ar-chatlog" id="ar-chatlog"></div><form id="ar-chatf" class="ar-chatf"><input id="ar-chatin" maxlength="300" placeholder="Say hi (or gloat a little)" autocomplete="off"><button class="ar-btn ar-btn-o">Send</button></form><button class="ar-link" id="ar-resync">Resync the game</button></section>' : '') +
      '</aside><div class="ar-mbar" id="ar-mbar"></div><div id="ar-sheetbox"></div></div>';
    var gameEl = root.querySelector('.ar-game');
    gameEl.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-a]') : null;
      if (b && !b.disabled && ACT[b.getAttribute('data-a')]) { ACT[b.getAttribute('data-a')](b); return; }
      var mp = e.target.closest ? e.target.closest('[data-ply]') : null;
      if (mp && G && G.over) openReview(+mp.getAttribute('data-ply'));
    });
    gameEl.addEventListener('change', function (e) {
      var t = e.target, k = t.getAttribute && t.getAttribute('data-show');
      if (k) { P.show[k] = t.checked; savePrefs(); G.lastSig = null; renderAdv(); renderBoard(); return; }
      if (t.id === 'ar-gchat') { P.chat = t.checked; savePrefs(); }
      if (t.id === 'ar-gcomm') { P.comm = t.checked; savePrefs(); renderComm(); }
      if (t.id === 'ar-gsound') { setSound(t.checked); renderMenu(); }
    });
    var bh = root.querySelector('#ar-board');
    bh.addEventListener('click', function (e) {
      if (G && G.over) { // after the game, the board is a door into Review (a stone opens the moment it was played)
        if (Date.now() - (G.endedAt || 0) < 700) return;
        var st = e.target.closest ? e.target.closest('[data-i]') : null, ply = G.rec.moves.length;
        if (st) { var cell = cname(+st.getAttribute('data-i'), G.rec.size); for (var k = 0; k < G.rec.moves.length; k++) if (G.rec.moves[k].m === cell) { ply = k + 1; break; } }
        openReview(ply); return;
      }
      var t = e.target.closest ? e.target.closest('[data-c]') : null;
      if (!t || !myTurn()) return;
      var c = t.getAttribute('data-c'), p = pos();
      if (p.board[idxOf(c, G.rec.size)] !== 0) return;
      play(c, 'human');
    });
    bh.addEventListener('mouseleave', function () { hoverGhost(null); if (G && G.preview) { G.preview = null; renderBoard(); } });
    var hov = window.matchMedia && window.matchMedia('(hover: hover)').matches;
    if (hov) bh.addEventListener('mousemove', function (e) { var t = e.target.closest ? e.target.closest('[data-c]') : null; var c = t ? t.getAttribute('data-c') : null; if (c !== G.hovCell) { G.hovCell = c; hoverGhost(c); } });
    if (G.mode === 'online') {
      root.querySelector('#ar-chatf').onsubmit = function (e) { e.preventDefault(); var i = root.querySelector('#ar-chatin'); sendChat(i.value); i.value = ''; };
      root.querySelector('#ar-resync').onclick = function () { if (N && N.room) { try { N.room.send({ t: 'sync', game: G.rec }); N.status = 'Sent your board to your opponent'; } catch (e) { /* ignore */ } renderChat(); } };
    }
    G.lastSig = null; G.insBuilt = false; G.hovCell = null; G.amb = null;
  }
  function renderAll() {
    if (!G || view !== 'game' || !root || !root.querySelector('#ar-board')) return;
    renderBars(); renderAdv(); renderBoard(); renderStatus(); renderOver(); renderMenu(); renderMbar(); renderInsights(); renderMoves(); renderChat(); renderBubble(); renderComm(); renderSheet();
  }
  function renderActions() { renderMenu(); renderMbar(); }
  function barHTML(col) {
    var p = G.rec.players[NAME[col]], active = !G.over && toMove() === col, s = seatOf(col);
    var sub = s === 'bot' ? (LEVELS[G.level] || LEVELS[2]).desc : s === 'remote' ? 'online' : G.mode === 'local' ? (col === 1 ? 'top to bottom' : 'left to right') : (col === 1 ? 'Red, top to bottom' : 'Blue, left to right');
    var name = s === 'bot' ? botName(G.level) : p.name;
    var thinking = active && (s === 'bot' && G.botThinking) ? '<span class="ar-dots" aria-label="thinking"><i></i><i></i><i></i></span>' : '';
    var res = G.over && G.rec.result && G.rec.result.winner === NAME[col] ? '<span class="ar-won">won</span>' : '';
    var av = s === 'bot' ? avatar(G.level, 30) : '';
    var clk = '';
    if (G.clockOn) {
      var r = remaining(col), init = G.rec.clock.initialMs;
      clk = '<div class="ar-clock' + (active ? ' ar-run' : '') + (active && r < lowAt() ? ' ar-low' : '') + '" id="ar-clock-' + col + '">' + fmt(r) + '</div>' +
        '<i class="ar-cbar" aria-hidden="true"><b id="ar-cbar-' + col + '" class="' + NAME[col] + '" style="transform:scaleX(' + Math.max(0, Math.min(1, r / init)).toFixed(4) + ')"></b></i>';
    }
    return '<div class="ar-pr ' + NAME[col] + (active ? ' ar-active' : '') + (G.clockOn ? ' ar-hasclock' : '') + '">' + (av ? '<span class="ar-pav ' + NAME[col] + '">' + av + '</span>' : '<span class="ar-pdot">' + dot(col) + '</span>') +
      '<div class="ar-pn"><b>' + esc(name) + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + thinking + res + '</div>' + clk + '</div>';
  }
  function renderBars() {
    var v = viewer(), top = $('#ar-pb-top'), bot = $('#ar-pb-bot'); if (!top) return;
    var a = barHTML(3 - v), b = barHTML(v);
    if (top.__h !== a) { top.__h = a; top.innerHTML = a; }
    if (bot.__h !== b) { bot.__h = b; bot.innerHTML = b; }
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
    if (!el.firstChild) el.innerHTML = '<span class="ar-adv-l red"></span><div class="ar-advbar" title="Who is winning, by the board\'s verdict"><i class="ar-adv-r"></i></div><span class="ar-adv-l blue"></span><svg class="ar-spark" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true"></svg>';
    el.querySelector('.ar-adv-r').style.width = (e * 100).toFixed(1) + '%';
    if (typeof live !== 'number' && !G.over) {
      if (typeof G.advPrev === 'number' && Math.abs(e - G.advPrev) > 0.15 && G.advPly !== G.rec.moves.length) {
        var ab = el.querySelector('.ar-advbar'); ab.classList.remove('ar-swing'); void ab.offsetWidth; ab.classList.add('ar-swing');
      }
      if (G.advPly !== G.rec.moves.length || G.advPrev === undefined) { G.advPrev = e; G.advPly = G.rec.moves.length; }
    }
    el.querySelector('.ar-adv-l.red').textContent = pct(e);
    el.querySelector('.ar-adv-l.blue').textContent = pct(1 - e);
    var ks = Object.keys(G.evals).map(Number).sort(function (a, b) { return a - b; }), n = Math.max(G.rec.moves.length, 1);
    var pts = ks.map(function (k) { return (k / n * 100).toFixed(1) + ',' + (20 - G.evals[k] * 20).toFixed(1); });
    var sp = el.querySelector('.ar-spark');
    sp.style.display = fullCoach() && pts.length > 1 ? '' : 'none';
    sp.innerHTML = '<line x1="0" y1="10" x2="100" y2="10" class="ar-sp-mid"/>' + (pts.length > 1 ? '<polyline class="ar-sp-line" points="' + pts.join(' ') + '"/>' : '');
  }
  function boardOpts() {
    var g = G.rec, n = g.size, p = pos(), w = C.winner(p.board, n), mine = myTurn();
    var o = { cols: n, rows: n, board: p.board, edges: { top: 'red', bottom: 'red', left: 'blue', right: 'blue' }, cls: 'ar-b' + (G.over ? ' ar-done' + (hasReview() ? ' ar-toreview' : '') : '') + endCls(w),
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
    var E = G.endFx; if (!G.over || !E || E.fx) return '';
    var c = ' ar-dim-' + NAME[3 - E.colour];
    if (w) c += (E.phase === 'live' && !E.fx ? ' ar-cele' : ' ar-celed') + ' ar-cele-' + NAME[w] + (E.kind === 'lose' ? ' ar-quiet' : '');
    return c;
  }
  function renderBoard(force) {
    var host = root && root.querySelector('#ar-board'); if (!host || !G) return;
    var o = boardOpts(), sig = JSON.stringify([G.rec.moves.length, o.ghost, o.dots, o.heat, o.hint, o.clickable, o.path, G.over, o.cls]);
    if (!force && sig === G.lastSig) return;
    G.lastSig = sig;
    if (G.fresh >= 0) { o.fresh = G.fresh; G.fresh = -1; }
    host.innerHTML = '<div class="boardwrap">' + window.HexBoard.svg(o) + '</div>';
    var sv = host.querySelector('svg.board'); if (sv && G.over && hasReview()) sv.setAttribute('aria-label', 'Hex board. Select a stone to relive the game in Review.');
    syncFx();
    if (G.hovCell) hoverGhost(G.hovCell);
  }
  function renderStatus() {
    var el = root && root.querySelector('#ar-status'); if (!el || !G) return;
    var col = toMove(), s = seatOf(col), t;
    if (G.over) t = hasReview() ? '<span class="ar-muted ar-small">Tap any stone or move to relive it in Review.</span>' : '';
    else if (G.mode === 'online' && N && !N.open) t = '<span class="ar-warn">' + esc(N.status || 'Not connected') + '</span>';
    else if (s === 'bot') t = '<span class="ar-muted">' + esc(botName(G.level)) + ' is thinking' + (G.rec.moves.length > 6 && G.rec.moves.length % 5 === 0 ? ' hard…' : '…') + '</span>';
    else if (s === 'remote') t = '<span class="ar-muted">Waiting for ' + esc(G.rec.players[NAME[col]].name) + '…</span>';
    else t = '<b>' + (G.mode === 'local' ? CAP[col] + ' to move' : 'Your move') + '</b> <span class="ar-muted">&middot; ' + (col === 1 ? 'join top and bottom' : 'join left and right') + '</span>';
    if (!G.over && s === 'human' && G.rec.swap && G.rec.moves.length === 1) {
      var f = C.parseCell(G.rec.moves[0].m);
      t += '<div class="ar-swaprow"><button type="button" class="ar-btn ar-btn-p ar-btn-sm" data-a="swap" title="Shortcut: S">Swap</button><span class="ar-swapnote">or play a stone. Swapping makes Red\'s stone yours, mirrored to ' + C.cellName(f.r, f.c) + '.</span></div>';
    }
    if (G.flash) t += '<p class="ar-flash">' + G.flash + '</p>';
    if (el.__h !== t) { el.__h = t; el.innerHTML = t; }
  }
  function mbtn(a, label, o) {
    o = o || {};
    return '<button type="button" class="' + (o.cls || 'ar-link') + '" data-a="' + a + '"' + (o.dis ? ' disabled' : '') + (o.title ? ' title="' + o.title + '"' : '') + (o.aria ? ' aria-label="' + o.aria + '"' : '') + '>' + label + '</button>';
  }
  function resignLabel() { return canAbort() ? 'Abort' : armed(G.resignArm) ? 'Confirm resign' : 'Resign'; }
  function canNew() { return G.over || G.mode === 'coach' || G.mode === 'local' || canAbort(); }
  function renderMenu() {
    var el = $('#ar-menu'); if (!el || !G) return;
    var h = '<div class="ar-menu-a">';
    if (!G.over) {
      if (insightsOn()) h += mbtn('hint', 'Hint', { dis: !myTurn(), title: 'Shortcut: H or Space' });
      if (canUndo()) h += mbtn('undo', 'Take back', { dis: !G.rec.moves.length, title: 'Shortcut: U' });
      h += mbtn('resign', resignLabel(), { cls: 'ar-link ar-link-bad' + (armed(G.resignArm) ? ' ar-armed' : ''), title: canAbort() ? 'Nothing is recorded before your first move' : 'Press twice to resign' });
      if (canNew()) h += mbtn('new', 'New game', { title: 'Shortcut: N' });
    } else h += mbtn('new', 'New game', { title: 'Shortcut: N' });
    h += '</div><div class="ar-menu-i">' +
      mbtn('menu', ICON.gear, { cls: 'ar-icon', aria: 'Game settings', title: 'Game settings' }) +
      mbtn('sound', SPEAKER(soundOn()), { cls: 'ar-icon ar-snd', aria: soundOn() ? 'Sound on' : 'Sound off', title: 'Sound (M)' }) +
      mbtn('help', '?', { cls: 'ar-icon ar-qm', aria: 'Keyboard shortcuts', title: 'Keyboard shortcuts (?)' }) + '</div>';
    if (el.__h !== h) { el.__h = h; el.innerHTML = h; }
  }
  /* phones: a sticky slim bar under the board with the clock of the side to move and the main actions */
  function renderMbar() {
    var el = $('#ar-mbar'); if (!el || !G) return;
    var h = '';
    if (G.over) {
      var on = G.mode === 'online';
      h += mbtn('again', on ? (N && N.rematchAsked ? 'Accept rematch' : N && N.rematchMine ? 'Rematch offered' : 'Rematch') : 'Play again', { cls: 'ar-btn ar-btn-p', dis: on && (!N || !N.open || (N.rematchMine && !N.rematchAsked)) });
      if (hasReview()) h += mbtn('review', 'Review', { cls: 'ar-btn' });
      if (nextLevel()) h += mbtn('next', 'Next &uarr;', { cls: 'ar-btn', title: 'Play ' + botName(nextLevel()) });
    } else {
      if (G.clockOn) { var tm = toMove(); h += '<span class="ar-mclock ' + NAME[tm] + '" id="ar-mclock">' + dot(tm) + '<b>' + fmt(remaining(tm)) + '</b></span>'; }
      if (canNew()) h += mbtn('new', 'New');
      if (canUndo()) h += mbtn('undo', 'Undo', { dis: !G.rec.moves.length });
      h += mbtn('resign', canAbort() ? 'Abort' : armed(G.resignArm) ? 'Confirm' : 'Resign', { cls: 'ar-link ar-link-bad' + (armed(G.resignArm) ? ' ar-armed' : '') });
    }
    h += mbtn('menu', ICON.menu + '<span>Menu</span>', { cls: 'ar-link ar-mmenu', aria: 'Menu' });
    if (el.__h !== h) { el.__h = h; el.innerHTML = h; }
  }
  /* the game menu: actions (phones) and in-game settings; a side drawer on desktop, a bottom sheet on phones */
  function renderSheet(anim) {
    var box = $('#ar-sheetbox'); if (!box || !G) return;
    if (!sheet) { if (box.innerHTML) { box.innerHTML = ''; box.__h = null; } return; }
    var acts = '';
    if (G.over) {
      acts += mbtn('again', G.mode === 'online' ? 'Rematch' : 'Play again', { cls: 'ar-btn ar-btn-p' });
      if (nextLevel()) acts += mbtn('next', 'Next opponent: ' + esc(botName(nextLevel())) + ' &uarr;', { cls: 'ar-btn' });
      if (hasReview()) acts += mbtn('review', 'Review game', { cls: 'ar-btn' });
      acts += mbtn('share', 'Copy link', { cls: 'ar-btn' });
    } else {
      if (insightsOn()) acts += mbtn('hint', 'Hint', { cls: 'ar-btn', dis: !myTurn() });
      if (canUndo()) acts += mbtn('undo', 'Take back', { cls: 'ar-btn', dis: !G.rec.moves.length });
      if (canNew()) acts += mbtn('new', 'New game', { cls: 'ar-btn' });
      acts += mbtn('resign', resignLabel(), { cls: 'ar-btn ar-btn-bad' });
    }
    var set = '';
    if (hasCoachPanel()) set += '<div class="ar-sheet-row"><span>Coach</span>' + seg('coachlv', COACH, coachLevel(), 'ar-seg-s') + '</div>';
    if (insightsOn()) set += '<label class="ar-check"><input type="checkbox" data-show="adv"' + (P.show.adv ? ' checked' : '') + '> Advantage bar</label><label class="ar-check"><input type="checkbox" data-show="heat"' + (P.show.heat ? ' checked' : '') + '> Heat map of candidate moves</label>';
    if (hasBot()) set += '<label class="ar-check"><input type="checkbox" id="ar-gchat"' + (P.chat ? ' checked' : '') + '> Opponent chat</label>';
    if (window.HexCommentary) set += '<label class="ar-check"><input type="checkbox" id="ar-gcomm"' + (P.comm ? ' checked' : '') + '> Commentary</label>';
    set += '<label class="ar-check"><input type="checkbox" id="ar-gsound"' + (soundOn() ? ' checked' : '') + '> Sound</label>';
    var h = '<div class="ar-scrim" data-a="closesheet"></div><aside class="ar-drawer ar-gsheet' + (anim ? ' ar-anim' : '') + '" role="dialog" aria-label="Game menu"><div class="ar-drawer-h"><h2>Game</h2>' + mbtn('closesheet', ICON.close, { cls: 'ar-icon', aria: 'Close' }) + '</div>' +
      '<div class="ar-drawer-b"><div class="ar-sheet-acts">' + acts + '</div><div class="ar-sheet-set">' + set + '</div>' +
      '<p class="ar-sheet-foot">' + mbtn('settings', 'Change game settings') + mbtn('help', 'Keyboard shortcuts') + '</p></div></aside>';
    if (box.__h === h) return;
    box.__h = h; box.innerHTML = h;
    box.querySelectorAll('.ar-seg[data-key="coachlv"] button').forEach(function (b) { b.onclick = function () { setCoach(b.getAttribute('data-v')); }; });
    if (anim) { var f = box.querySelector('.ar-drawer .ar-btn, .ar-drawer button'); if (f) { try { f.focus({ preventScroll: true }); } catch (e) { /* ignore */ } } }
  }
  function toggleHelp(force) {
    helpOpen = typeof force === 'boolean' ? force : !helpOpen;
    var old = root && root.querySelector('.ar-help'); if (old) old.remove();
    if (!helpOpen || !root) return;
    var rows = view === 'game'
      ? [['H / Space', 'Hint (when coaching is on)'], ['U', 'Take back'], ['S', 'Swap, when offered'], ['N', 'New game'], ['R / Enter', 'Play again, after the game'], ['&larr; &rarr;', 'Review the finished game'], ['M', 'Sound on or off'], ['Esc', 'Close menus']]
      : [['Enter / Space', 'Play with these settings'], ['C', 'Change settings'], ['Esc', 'Close the settings']];
    var d = document.createElement('div'); d.className = 'ar-help'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Keyboard shortcuts');
    d.innerHTML = '<div class="ar-help-c"><div class="ar-drawer-h"><h2>Shortcuts</h2><button type="button" class="ar-icon" data-hclose="1" aria-label="Close">' + ICON.close + '</button></div><dl>' + rows.map(function (r) { return '<dt><kbd>' + r[0] + '</kbd></dt><dd>' + r[1] + '</dd>'; }).join('') + '</dl></div>';
    d.addEventListener('click', function (e) { if (e.target === d || (e.target.closest && e.target.closest('[data-hclose]'))) toggleHelp(false); });
    root.appendChild(d);
  }
  function setCoach(v) {
    setCoachLevel(v);
    G.hint = null; G.preview = null; G.lastSig = null;
    if (v !== 'off' && G && !G.over && seatOf(toMove()) === 'human' && (G.thinkPly !== G.rec.moves.length || !G.think)) startThink();
    renderAll();
  }
  function renderOver() {
    var el = root && root.querySelector('#ar-over'); if (!el || !G) return;
    if (!G.over || !G.rec.result || !G.revealed) { if (el.innerHTML) el.innerHTML = ''; el.className = 'ar-over'; el.__sig = null; return; }
    var r = G.rec.result, wc = r.winner === 'red' ? 1 : 2, youLose = G.mode !== 'local' && wc !== G.human;
    var E = G.endFx || endStory(wc, r.reason), nl = nextLevel();
    var sig = JSON.stringify([G.rec.id, r, G.mode === 'online' && N ? [N.rematchAsked, N.rematchMine, N.open] : 0, canUndo(), G.ratingDelta, nl]);
    if (el.__sig === sig && el.innerHTML) return;
    el.__sig = sig;
    var first = !G.cardShown; G.cardShown = true;
    var d = G.ratingDelta, hasRd = d !== null && d !== undefined;
    var rd = hasRd ? ' <span class="ar-rd ' + (d >= 0 ? 'up' : 'down') + '">Rating <b class="ar-rnum">' + P.rating + '</b> ' + (d >= 0 ? '+' : '&minus;') + Math.abs(d) + '</span>' : '';
    var again;
    if (G.mode === 'online') again = N && N.rematchAsked ? mbtn('again', 'Accept rematch', { cls: 'ar-btn ar-btn-p' }) : N && N.rematchMine ? mbtn('again', 'Rematch offered&hellip;', { cls: 'ar-btn', dis: true }) : mbtn('again', 'Rematch', { cls: 'ar-btn ar-btn-p', dis: !(N && N.open) });
    else again = mbtn('again', 'Play again <kbd>Enter</kbd>', { cls: 'ar-btn ar-btn-p', title: 'Same settings (Enter or R)' });
    var quote = E.line ? '<div class="ar-quote">' + (hasBot() ? '<span class="ar-qav">' + avatar(G.level, 26) + '</span>' : '') + '<p><q>' + esc(E.line) + '</q> <span class="ar-muted">&mdash; ' + esc(botName(G.level)) + '</span></p></div>' : '';
    var extras = (E.unlock ? '<p class="ar-unlock">' + HEXTICK + esc(E.unlock) + '</p>' : '') + (E.streak && !E.unlock ? '<p class="ar-unlock ar-unlock-s">' + esc(E.streak) + '</p>' : '');
    el.className = 'ar-over on ' + (youLose ? 'lose' : 'win') + ' ' + r.winner + ' ar-r-' + r.reason + (first ? ' ar-enter' : '');
    el.innerHTML = '<div class="ar-over-t"><span class="ar-over-bar ' + r.winner + '"></span>' + esc(E.head) + '</div><p class="ar-over-s">' + esc(E.sub) + rd + '</p>' + quote + extras +
      '<div class="ar-over-a">' + again +
      (nl ? mbtn('next', 'Next opponent: ' + esc(botName(nl)) + ' &uarr;', { cls: 'ar-btn ar-btn-o', title: LEVELS[nl].desc + ' strength' }) : '') +
      (hasReview() ? mbtn('review', youLose && G.mode !== 'online' ? 'Review: where it turned' : 'Review game', { cls: 'ar-btn', title: 'Or press the arrow keys' }) : '') + '</div>' +
      '<div class="ar-row ar-over-l">' + mbtn('settings', 'Change settings') + (G.mode === 'coach' && canUndo() ? mbtn('undo', 'Take back') : '') + mbtn('share', 'Copy link') + '</div>';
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
    box.style.display = G.over ? 'none' : '';
    if (G.over) return;
    if (!G.insBuilt) {
      box.innerHTML = '<div class="ar-ins-h"><h3>Coach</h3>' + seg('coachlv', COACH, coachLevel(), 'ar-seg-s') + '</div>' +
        '<div class="ar-prog"><i id="ar-think-prog"></i></div>' +
        '<div class="ar-ins-b"><p class="ar-fb" id="ar-fb"></p><div class="ar-best" id="ar-best"></div><p class="ar-opp" id="ar-opp"></p>' +
        '<details class="ar-moreins" id="ar-moreins"><summary>More</summary><div id="ar-alt"></div></details><p class="ar-off" id="ar-off"></p></div>';
      box.addEventListener('click', function (e) {
        var sb = e.target.closest('.ar-seg[data-key="coachlv"] button');
        if (sb) { setCoach(sb.getAttribute('data-v')); return; }
        var r = e.target.closest('[data-pv]'); if (r) { G.preview = G.preview ? null : r.getAttribute('data-pv').split(','); renderBoard(); }
      });
      box.addEventListener('mouseover', function (e) { var r = e.target.closest('[data-pv]'); if (r && window.matchMedia('(hover: hover)').matches) { var pv = r.getAttribute('data-pv').split(','); if (!G.preview || G.preview.join() !== pv.join()) { G.preview = pv; renderBoard(); } } });
      box.addEventListener('mouseout', function (e) { var r = e.target.closest('[data-pv]'); if (r && !r.contains(e.relatedTarget) && G.preview && window.matchMedia('(hover: hover)').matches) { G.preview = null; renderBoard(); } });
      G.insBuilt = true;
    }
    var lv = coachLevel(), on = lv !== 'off', full = lv === 'full';
    box.querySelectorAll('.ar-seg[data-key="coachlv"] button').forEach(function (b) { var v = b.getAttribute('data-v') === lv; b.classList.toggle('on', v); b.setAttribute('aria-pressed', String(v)); });
    box.classList.toggle('ar-coach-off', !on);
    var set = function (id, show, html) { var e = box.querySelector(id); e.style.display = show ? '' : 'none'; if (show && e.__h !== html) { e.__h = html; e.innerHTML = html; } };
    set('#ar-off', !on, COACH_NOTE.off + ' Review shows every mistake once the game is over.');
    var ply = G.rec.moves.length, col = toMove(), T = G.thinkPly === ply ? G.think : null, humanTurn = seatOf(col) === 'human' && !G.over;
    var fb = G.fb, fbHtml = '';
    if (fb && fb.cls === 'pending') fbHtml = '<span class="ar-spin"></span> ' + esc(fb.text);
    else if (fb && fb.cls && GRADE[fb.cls]) fbHtml = (fb.brilliant ? HEXTICK : '') + '<span class="ar-g ar-g-' + fb.cls + '">' + (fb.brilliant ? 'Brilliant' : GRADE[fb.cls][0]) + '</span> &mdash; ' + esc(fb.text);
    else if (fb) fbHtml = '<span class="ar-muted">' + esc(fb.text) + '</span>';
    set('#ar-fb', on && !!fbHtml, fbHtml);
    if (on && fb && fb.anim && !fb.animDone) {
      fb.animDone = true; var fe = box.querySelector('#ar-fb');
      fe.classList.remove('ar-fl', 'ar-shake'); void fe.offsetWidth; fe.classList.add(fb.anim);
    }
    var b0 = T && T.best && T.best[0], bestHtml;
    if (!humanTurn) bestHtml = '<p class="ar-muted">' + (seatOf(col) === 'bot' ? esc(botName(G.level)) + ' is pondering your last move.' : 'Waiting for your turn.') + '</p>';
    else if (!b0) bestHtml = '<p class="ar-muted">Studying the board…</p>';
    else {
      var pv = (b0.pv && b0.pv.length ? b0.pv : [b0.cell]).slice(0, 6);
      bestHtml = '<div class="ar-bestline" data-pv="' + esc(pv.join(',')) + '" title="Hover or tap to see the line on the board"><p><span class="ar-lbl">Best</span> ' + lineFor(b0) + '</p>' +
        '<span class="ar-wc" title="' + (G.mode === 'local' ? CAP[col] : 'Your') + ' winning chance with this move">' + pct(b0.winrate) + '</span></div>';
    }
    set('#ar-best', on && !!bestHtml, bestHtml);
    var t0 = T && T.threats && T.threats[0], oc = 3 - col;
    set('#ar-opp', on && full && humanTurn && !!t0, t0 ? dot(oc) + ' ' + CAP[oc] + ' wants <b class="ar-cellname">' + esc(t0.cell) + '</b>' + (b0 && b0.cell === t0.cell ? ' too, so take it first.' : '. Don\'t let them have it.') : '');
    var alt = '';
    if (humanTurn && T) {
      var bl = (T.best || []).slice(1, 3);
      if (bl.length) alt += '<h4>Also good</h4><ul class="ar-alts">' + bl.map(function (b) { return '<li data-pv="' + esc((b.pv && b.pv.length ? b.pv : [b.cell]).slice(0, 6).join(',')) + '"><span>' + lineFor(b) + '</span><span class="ar-wc">' + pct(b.winrate) + '</span></li>'; }).join('') + '</ul>';
      var tl = (T.threats || []).slice(0, 3);
      if (tl.length) alt += '<h4>' + CAP[oc] + '\'s ideas</h4><ul class="ar-alts">' + tl.map(function (t) { return '<li><span>' + lineFor({ cell: t.cell, why: String(t.why || '').replace(/^(Red|Blue) /, '') }) + '</span></li>'; }).join('') + '</ul>';
      if (T.plan) alt += '<h4>Plan</h4><p>' + esc(T.plan) + '</p>';
      if (b0 && b0.pv && b0.pv.length > 1) alt += '<p class="ar-small ar-muted">Main line: ' + b0.pv.slice(0, 6).map(function (c, k) { return '<span class="ar-pvm ' + NAME[k % 2 ? oc : col] + '">' + esc(c) + '</span>'; }).join(' ') + '</p>';
    }
    if (hasBot() && G.botNote) alt += '<h4>' + esc(botName(G.level)) + '\'s last move</h4><p>' + G.botNote + '</p>';
    if (T && T.sims) alt += '<p class="ar-tiny ar-muted">The coach weighed ' + T.sims.toLocaleString() + ' possible games' + (realEngine() ? '' : ' (a quick look)') + '.</p>';
    box.querySelector('#ar-moreins').style.display = on && full && alt ? '' : 'none';
    var altEl = box.querySelector('#ar-alt'); if (altEl.__h !== alt) { altEl.__h = alt; altEl.innerHTML = alt; }
    box.querySelector('.ar-prog').style.visibility = on && humanTurn ? '' : 'hidden';
  }
  function renderMoves() {
    var el = root && root.querySelector('#ar-moves'); if (!el || !G) return;
    var mv = G.rec.moves, h = '', over = G.over && hasReview();
    for (var i = 0; i < mv.length; i += 2) {
      h += '<li><span class="ar-mn">' + (i / 2 + 1) + '</span>' + mcell(i) + (mv[i + 1] ? mcell(i + 1) : '<span></span>') + '</li>';
    }
    h = h ? '<ol>' + h + '</ol>' : '<span class="ar-muted ar-small">The board is all yours.</span>';
    if (el.__h !== h) { el.__h = h; el.innerHTML = h; el.scrollTop = el.scrollHeight; }
    el.classList.toggle('ar-moves-rv', over);
    var meta = root.querySelector('#ar-meta');
    if (meta) meta.innerHTML = over ? '<button type="button" class="ar-link ar-revhint" data-a="review" title="Or click any move">Review &rsaquo;</button>' : esc(G.rec.size + '×' + G.rec.size + (G.rec.swap ? ' · swap' : '') + ' · ' + tcLabel(G.rec.clock));
    function mcell(k) {
      var g = insightsOn() ? G.grades[k + 1] : null, mark = g && GRADE[g] ? GRADE[g][1] : '', tag = over ? 'button type="button"' : 'span';
      return '<' + tag + ' class="ar-mc ' + (k % 2 ? 'blue' : 'red') + (k === mv.length - 1 ? ' ar-last' : '') + '"' + (over ? ' data-ply="' + (k + 1) + '" title="Review from move ' + (k + 1) + '"' : '') + '>' + esc(mv[k].m) + (mark ? '<i class="ar-gi ar-g-' + g + '" title="' + GRADE[g][0] + '">' + mark + '</i>' : '') + '</' + (over ? 'button' : 'span') + '>';
    }
  }
  function renderChat() {
    if (!G || G.mode !== 'online' || !root) return;
    var log = root.querySelector('#ar-chatlog'), st = root.querySelector('#ar-netst'); if (!log) return;
    log.innerHTML = N && N.chat.length ? N.chat.map(function (c) { return '<div class="ar-cm' + (c.me ? ' me' : '') + '">' + esc(c.text) + '</div>'; }).join('') : '<span class="ar-muted ar-small">Messages stay between the two of you. Trash talk welcome.</span>';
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
    G.flash = 'Picking up from move ' + test.moves.length + ' of your game. You play ' + CAP[tm] + '. Show them how it should have gone.';
    renderStatus();
  }

  /* ---------- keys ---------- */
  function onKey(e) {
    if (!root || !root.classList.contains('on') || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target && e.target.tagName; if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || (e.target && e.target.isContentEditable)) return;
    if (document.querySelector('dialog[open]')) return;
    var k = e.key, kl = k.toLowerCase(), onBtn = t === 'BUTTON' || t === 'SUMMARY' || t === 'A';
    if (k === 'Escape') {
      if (helpOpen) { toggleHelp(false); return; }
      if (view === 'game' && sheet) { closeSheet(); return; }
      if (view === 'setup' && drawer) { closeDrawer(); return; }
      return;
    }
    if (k === '?') { e.preventDefault(); toggleHelp(); return; }
    if (helpOpen) return;
    if (view === 'game' && G) {
      if (sheet) return;
      if (G.over) {
        if ((k === 'Enter' && !onBtn) || kl === 'r') { e.preventDefault(); playAgain(); }
        else if (k === 'ArrowLeft') { e.preventDefault(); openReview(G.rec.moves.length - 1); }
        else if (k === 'ArrowRight') { e.preventDefault(); openReview(G.rec.moves.length); }
        else if (kl === 'n') newFromGame();
        else if (kl === 'm') ACT.sound();
        return;
      }
      if ((k === ' ' && !onBtn) || kl === 'h') { e.preventDefault(); hint(); }
      else if (kl === 'u') undo();
      else if (kl === 's' && myTurn() && G.rec.swap && G.rec.moves.length === 1) play('swap', 'human');
      else if (kl === 'n' && canNew()) newFromGame();
      else if (kl === 'm') ACT.sound();
    } else if (view === 'setup') {
      if (drawer) { if (k === 'Enter' && !onBtn) { e.preventDefault(); var dp = root.querySelector('#ar-dplay'); if (dp) dp.click(); } return; }
      if ((k === 'Enter' || k === ' ') && !onBtn) { var b = root.querySelector('#ar-start'); if (b) { e.preventDefault(); b.click(); } }
      else if (kl === 'c') { var c = root.querySelector('#ar-change'); if (c) c.click(); }
    }
  }

  /* ---------- view registration ---------- */
  var bound = false;
  function bindOnce() {
    if (bound) return; bound = true;
    document.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('resize', function () { if (G && view === 'game') syncFx(); });
    ticker = setInterval(tick, 100);
  }
  function setupClicks() {
    root.addEventListener('click', function (e) {
      if (view !== 'setup') return;
      var md = e.target.closest('[data-mode]');
      if (md && !md.disabled) { P.cfg.mode = md.getAttribute('data-mode'); lobby = null; savePrefs(); renderSetup(); var pb = root.querySelector('#ar-start, #ar-host'); if (pb) { try { pb.focus({ preventScroll: true }); } catch (er) { /* ignore */ } } return; }
      var sb = e.target.closest('.ar-seg button');
      if (sb && !sb.disabled) {
        var key = sb.parentNode.getAttribute('data-key'), v = sb.getAttribute('data-v');
        if (key === 'coach') { if (P.cfg.mode === 'local') P.cfg.localCoach = v; else P.coach = v; }
        else P.cfg[key] = key === 'size' || key === 'level' ? +v : key === 'swap' ? v === 'on' : v;
        if (key === 'mode') lobby = null;
        savePrefs(); renderSetup();
        var same = root.querySelector('.ar-seg[data-key="' + key + '"] button[data-v="' + v + '"]'); if (same) { try { same.focus({ preventScroll: true }); } catch (er) { /* ignore */ } }
      }
    });
  }
  function enterArg(arg) {
    if (arg && arg.position) { startFromPosition(arg); return true; }
    if (arg && arg.config && typeof arg.config === 'object') {
      var okk = LASTKEYS.concat(['localCoach', 'name']); Object.keys(arg.config).forEach(function (k) { if (okk.indexOf(k) >= 0) P.cfg[k] = arg.config[k]; });
      if (P.cfg.mode === 'online' && !netOk()) P.cfg.mode = 'coach'; savePrefs();
    }
    if (arg && arg.rematch) {
      if (G && !G.over && view === 'game' && !arg.config) return false;
      if (G && G.over && !arg.config) { playAgain(); return true; }
      if (G && !G.over) saveLive();
      if (P.cfg.mode === 'online') { toSetup(); return true; }
      startFromSetup(); return true;
    }
    if (arg && arg.setup) { if (!G || G.over || view !== 'game' || G.mode === 'coach' || G.mode === 'local') { toSetup(); return true; } }
    return false;
  }
  window.DojoViews = window.DojoViews || {};
  window.DojoViews.arena = {
    init: function (sec, a, arg) {
      api = a; root = sec; root.classList.add('ar-root'); P = loadPrefs(); bindOnce(); setupClicks();
      if (enterArg(arg)) return;
      var j = window.HexNet && window.HexNet.parseJoinHash ? window.HexNet.parseJoinHash(location.hash) : null;
      if (j && j.code) { try { history.replaceState(null, '', location.pathname + location.search + '#arena'); } catch (e) { /* file:// */ } }
      if (j && j.code && netOk()) { P.cfg.mode = 'online'; lobby = { code: j.code }; renderSetup(); joinOnline(j.code, j.transport); return; }
      renderSetup();
    },
    refresh: function (sec, a, arg) {
      api = a; root = sec;
      if (enterArg(arg)) return;
      if (G && view === 'game') {
        var wasPaused = G.paused && G.mode === 'coach' && !G.over;
        if (G.paused && G.mode === 'coach') { G.paused = false; G.turnT0 = now(); }
        if (wasPaused && G.clockOn) G.flash = 'The clock was paused while you were away.';
        G.amb = null; renderGame(); renderAll();
        if (G.over) { G.revealed = true; G.cardShown = true; renderOver(); renderMbar(); }
        else if (seatOf(toMove()) === 'human') { if (wantThink() && (!G.think || !G.thinkDone)) startThink(); ambient(true); }
        else if (seatOf(toMove()) === 'bot' && !G.botThinking) botTurn();
      } else if (view === 'lobby') renderLobby(); else renderSetup();
    },
    leave: function () {
      playing(false); toggleHelp(false); sheet = null;
      if (G) { fxCall('cancel'); G.amb = null; }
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
