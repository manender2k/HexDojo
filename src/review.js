/* Hex Dojo Review tab: chess.com-style post-game analysis.
   Registers window.DojoViews.review (see docs/CONTRACTS.md). Uses HexEngine.analyzeGame when present,
   otherwise a built-in fallback that runs HexCore.Search on the main thread in time slices. */
(function () {
  'use strict';
  var C = HexCore;
  var GKEY = 'hexdojo.games.v1', AKEY = 'hexdojo.analysis.v1', PKEY = 'hexdojo.review.prefs';
  var EDGES = { top: 'red', bottom: 'red', left: 'blue', right: 'blue' };
  var NAME = [null, 'red', 'blue'], CAP = [null, 'Red', 'Blue'];
  var CLS = {
    best: { i: '!', t: 'Best', p: 'best' }, excellent: { i: '', t: 'Excellent', p: 'excellent' }, good: { i: '', t: 'Good', p: 'good' },
    inaccuracy: { i: '?!', t: 'Inaccuracy', p: 'inaccuracies' }, mistake: { i: '?', t: 'Mistake', p: 'mistakes' }, blunder: { i: '??', t: 'Blunder', p: 'blunders' },
    forced: { i: '', t: 'Forced', p: 'forced' }, swap: { i: '', t: 'Swap', p: 'swap' }
  };
  var ORDER = ['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder', 'forced', 'swap'];
  var BAD = { inaccuracy: 1, mistake: 1, blunder: 1 };
  var GH = 170; function gw() { return window.innerWidth < 600 ? 480 : 900; } // advantage graph viewBox width: narrower on phones so it stays tall enough
  var DEPTH = { quick: { t: 'Quick', ms: 200 }, normal: { t: 'Normal', ms: 550 }, deep: { t: 'Deep', ms: 1500 } };

  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var pct = function (v) { return Math.round(v * 100) + '%'; };
  var cn = function (s) { return '<span class="cellname">' + esc(s) + '</span>'; };
  var dot = function (col) { return '<span class="dot ' + NAME[col] + '"></span>'; };
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function moverOf(ply) { return ply % 2 === 1 ? 1 : 2; } // ply is 1-based
  function ixOf(n, cell) { var p = C.parseCell(cell); return p ? p.r * n + p.c : -1; }
  function nm(n, i) { return C.cellName(i % n, (i - i % n) / n); }

  var S = { sec: null, api: null, view: 'list', game: null, an: null, ply: 0, depth: 'normal', job: null, prog: 0, partial: null,
    only: false, auto: null, showBest: true, numbers: true, msg: '', shareLink: '', pasteErr: '' };
  var prefs = lsGet(PKEY, {}); if (prefs.depth && DEPTH[prefs.depth]) S.depth = prefs.depth;
  if (prefs.numbers === false) S.numbers = false;

  /* ---------- records ---------- */
  function normRecord(g) {
    var r = Object.assign({}, g);
    r.size = +r.size; r.swap = !!r.swap;
    r.moves = (g.moves || []).map(function (x, i) { var o = typeof x === 'string' ? { m: x } : Object.assign({}, x); o.m = String(o.m).toLowerCase(); o.by = i % 2 === 0 ? 'red' : 'blue'; return o; });
    r.players = r.players || { red: { name: 'Red', kind: 'human' }, blue: { name: 'Blue', kind: 'human' } };
    if (!r.result) { var p = C.positionAt(r), w = C.winner(p.board, r.size); if (w) r.result = { winner: NAME[w], reason: 'connection' }; }
    if (!r.id) r.id = 'g_' + hash(r.size + '|' + r.moves.map(function (x) { return x.m; }).join(','));
    return r;
  }
  function fromMoves(size, swap, list, idPrefix) {
    var g = { size: size, swap: swap, moves: [] };
    for (var i = 0; i < list.length; i++) {
      var why = C.illegalReason(g, list[i]);
      if (why) throw new Error('Move ' + (i + 1) + ' (' + list[i] + '): ' + why);
      g.moves.push({ m: list[i], by: i % 2 ? 'blue' : 'red' });
    }
    g.id = idPrefix + hash(size + '|' + (swap ? 1 : 0) + '|' + list.join(','));
    g.mode = idPrefix === 'share_' ? 'shared' : 'pasted';
    g.players = { red: { name: 'Red', kind: 'human' }, blue: { name: 'Blue', kind: 'human' } };
    return normRecord(g);
  }
  function encodeShare(rec) {
    var o = { s: rec.size, w: rec.swap ? 1 : 0, m: rec.moves.map(function (x) { return x.m; }).join(',') };
    return btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decodeShare(code) {
    var b = String(code).replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '=';
    var o = JSON.parse(atob(b));
    if (!o || !(o.s >= 3 && o.s <= 19)) throw new Error('Bad board size');
    return fromMoves(+o.s, !!o.w, o.m ? String(o.m).split(',') : [], 'share_');
  }
  function parsePaste(text, sizeSel, swapChk) {
    var toks = String(text).toLowerCase().replace(/\d+\.\s*/g, ' ').split(/[\s,;]+/).filter(Boolean);
    toks = toks.filter(function (t) { return t === 'swap' || /^[a-z]\d{1,2}$/.test(t); });
    if (!toks.length) throw new Error('No moves found. Write cells like e5 d6 swap c3.');
    var size = +sizeSel;
    if (!size) { size = 5; toks.forEach(function (t) { if (t !== 'swap') { var p = C.parseCell(t); size = Math.max(size, p.c + 1, p.r + 1); } }); }
    return fromMoves(size, swapChk || toks.indexOf('swap') >= 0, toks, 'paste_');
  }
  function savedGames() { var a = lsGet(GKEY, []); return Array.isArray(a) ? a.filter(function (g) { return g && g.size && Array.isArray(g.moves); }) : []; }
  function expertGames() {
    var D = window.DOJO || {}; return (D.games || []).map(function (x, i) {
      var g = x.game, t = (x.notes && x.notes.title) || (g.red + ' vs ' + g.blue);
      return normRecord({ id: 'expert_' + i + '_' + hash(g.moves.map(function (m) { return m.m; }).join(',')), size: g.size, swap: g.swap, moves: g.moves, mode: 'expert', title: t,
        players: { red: { name: g.red || 'Red', kind: 'human' }, blue: { name: g.blue || 'Blue', kind: 'human' } },
        result: g.result ? { winner: g.result, reason: 'connection' } : null });
    });
  }
  /* which colour(s) the user played: 1, 2, or 0 when unknown/both */
  function meOf(rec) {
    var p = rec.players || {}, rh = p.red && p.red.kind === 'human', bh = p.blue && p.blue.kind === 'human';
    if (rec.mode === 'online') { if (p.red && p.red.kind === 'remote') return 2; if (p.blue && p.blue.kind === 'remote') return 1; }
    if (rh && !bh) return 1; if (bh && !rh) return 2; return 0;
  }
  function pname(rec, col) { var p = rec.players && rec.players[NAME[col]]; return (p && p.name) || CAP[col]; }

  /* ---------- analysis cache ---------- */
  function ckey(rec) { return rec.id + '|' + hash(rec.size + '|' + rec.moves.map(function (x) { return x.m; }).join(',')); }
  function getCache(rec) { var a = lsGet(AKEY, []), k = ckey(rec); for (var i = 0; i < a.length; i++) if (a[i].k === k) return a[i].an; return null; }
  function putCache(rec, an) {
    var a = lsGet(AKEY, []), k = ckey(rec); if (!Array.isArray(a)) a = [];
    a = a.filter(function (x) { return x.k !== k; }); a.unshift({ k: k, id: rec.id, at: Date.now(), an: an });
    a = a.slice(0, 30);
    while (a.length && !lsSet(AKEY, a)) a.pop();
  }

  /* ---------- move descriptions (fallback "why") ---------- */
  function describe(board, n, me, cell) {
    if (cell === 'swap') return 'takes over the strong opening stone';
    var i = ixOf(n, cell); if (i < 0) return '';
    var p = C.parseCell(cell), opp = 3 - me;
    if (board[i] === 0) {
      board[i] = me; var w = C.connected(board, n, me); board[i] = 0;
      if (w) return 'connects and wins on the spot';
      if (C.instantWin(board, n, opp) === i) return 'stops an immediate winning threat';
    }
    var br = C.bridgeLinks(p.c, p.r, n, n);
    for (var k = 0; k < br.length; k++) {
      var t = br[k].to, v = br[k].via;
      if (board[t[1] * n + t[0]] === me && board[v[0][1] * n + v[0][0]] === 0 && board[v[1][1] * n + v[1][0]] === 0) return 'forms a bridge with ' + C.cellName(t[0], t[1]) + ', a link that cannot be cut';
    }
    var nb = C.neighbours(p.c, p.r, n, n), mine = null, theirs = null;
    nb.forEach(function (q) { var v = board[q[1] * n + q[0]]; if (v === me && !mine) mine = C.cellName(q[0], q[1]); if (v === opp && !theirs) theirs = C.cellName(q[0], q[1]); });
    var edgeDist = me === 1 ? Math.min(p.r, n - 1 - p.r) : Math.min(p.c, n - 1 - p.c);
    if (theirs && mine) return 'blocks ' + theirs + ' while staying connected to ' + mine;
    if (theirs) return 'blocks the opponent stone at ' + theirs;
    if (edgeDist === 1 && !mine) return 'sits on row 2, where an edge template links it to your edge';
    if (mine) return 'extends the chain from ' + mine;
    var mid = (n - 1) / 2; if (Math.abs(p.c - mid) + Math.abs(p.r - mid) <= 1.5) return 'claims the centre, which helps both directions';
    return 'keeps the most winning chances in the search';
  }

  /* ---------- fallback analyser (HexCore.Search, time-sliced) ---------- */
  function fallbackAnalyze(rec, ms, onProgress, done) {
    var n = rec.size, N = rec.moves.length, raw = [], k = 0, dead = false, timer = null;
    function next() { timer = setTimeout(step, 0); }
    function step() {
      if (dead) return;
      if (k > N) { done(buildFromRaw(rec, raw)); return; }
      var pos = C.positionAt(rec, k), w = C.winner(pos.board, n), tm = pos.toMove;
      if (w) { raw[k] = { terminal: w }; k++; onProgress(k / (N + 1), null); return next(); }
      var threat = C.instantWin(pos.board, n, 3 - tm), win = C.instantWin(pos.board, n, tm);
      if (win >= 0) { raw[k] = { toMove: tm, ev: 1, list: [{ cell: nm(n, win), winrate: 1, visits: 1 }], threat: threat, board: pos.board }; k++; onProgress(k / (N + 1), null); return next(); }
      var s = new C.Search(pos.board, n, tm), spent = 0;
      (function slice() {
        if (dead) return;
        var t1 = Date.now();
        while (Date.now() - t1 < 28) s.run(40);
        spent += Date.now() - t1;
        onProgress((k + Math.min(1, spent / ms)) / (N + 1), null);
        if (spent < ms) { timer = setTimeout(slice, 0); return; }
        var list = s.result();
        var played = k < N ? rec.moves[k].m : null, pe = null;
        for (var i = 0; i < list.length; i++) if (list[i].cell === played) { pe = list[i]; break; }
        raw[k] = { toMove: tm, ev: list.length ? list[0].winrate : 0.5, list: list.slice(0, 4).map(function (x) { return { cell: x.cell, winrate: x.winrate, visits: x.visits }; }),
          played: pe, threat: threat, board: pos.board };
        k++;
        var pe2 = raw.map(function (r) { return r.terminal ? (r.terminal === 1 ? 1 : 0) : (r.toMove === 1 ? r.ev : 1 - r.ev); });
        onProgress(k / (N + 1), { evals: pe2 });
        next();
      })();
    }
    next();
    return { cancel: function () { dead = true; clearTimeout(timer); } };
  }
  function classify(loss) { return loss < 0.02 ? 'excellent' : loss < 0.05 ? 'good' : loss < 0.10 ? 'inaccuracy' : loss < 0.20 ? 'mistake' : 'blunder'; }
  function buildFromRaw(rec, raw) {
    var n = rec.size, N = rec.moves.length, evals = [], moves = [];
    for (var k = 0; k <= N; k++) {
      var r = raw[k];
      evals[k] = r.terminal ? (r.terminal === 1 ? 1 : 0) : (r.toMove === 1 ? r.ev : 1 - r.ev);
    }
    for (var p = 1; p <= N; p++) {
      var b = raw[p - 1], mv = rec.moves[p - 1].m, me = moverOf(p), f = function (e) { return me === 1 ? e : 1 - e; };
      var best = b.list && b.list[0] ? b.list[0].cell : mv, bestWr = b.list && b.list[0] ? b.list[0].winrate : f(evals[p - 1]);
      var after = f(evals[p]), loss = Math.max(0, bestWr - after), cls, why, bestWhy = describe(b.board, n, me, best);
      if (mv === best) { loss = 0; cls = 'best'; }
      else cls = classify(loss);
      if (mv === 'swap') { cls = 'swap'; loss = 0; }
      else if (p === 1 && rec.swap) { cls = 'good'; loss = 0; }
      else if (b.threat >= 0 && ixOf(n, mv) === b.threat) { cls = 'forced'; loss = 0; }
      var d = describe(b.board, n, me, mv);
      if (cls === 'swap') why = 'Swapped: the opening stone was strong enough to take over.';
      else if (p === 1 && rec.swap) why = 'Opening move. With the swap rule on, aim for a balanced stone the opponent will not want to take over.';
      else if (cls === 'forced') why = 'Forced: the opponent threatened to connect here next move.';
      else if (cls === 'best') why = 'The engine\'s top choice: it ' + d + '.';
      else if (!BAD[cls]) why = 'Solid. It ' + d + '. The engine slightly preferred ' + best + '.';
      else why = 'This gave away ' + Math.round(loss * 100) + '% winning chances. It ' + d + ', but ' + best + ' was stronger.';
      moves.push({ ply: p, m: mv, by: NAME[me], evalBefore: evals[p - 1], evalAfter: evals[p], best: best, bestWinrate: bestWr, playedWinrate: after,
        loss: loss, cls: cls, why: why, bestWhy: best + ' ' + bestWhy + '.', alts: (b.list || []).slice(0, 3) });
    }
    return { evals: evals, moves: moves, engine: 'fallback' };
  }

  /* ---------- summary numbers (filled in when the engine leaves them out) ---------- */
  function moveAcc(loss) { return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss * 100) - 3.1669)); }
  function turningFor(evals, side) {
    var start = null;
    for (var p = evals.length - 1; p >= 1; p--) { var v = side === 1 ? evals[p] : 1 - evals[p]; if (v < 0.5) start = p; else break; }
    if (start === null) return null;
    var v0 = side === 1 ? evals[evals.length - 1] : 1 - evals[evals.length - 1];
    return v0 < 0.4 ? start : null;
  }
  function finalize(res, rec) {
    var an = { evals: res.evals.slice(), moves: res.moves.map(function (m, i) {
      var o = Object.assign({}, m); o.ply = o.ply || i + 1; o.m = o.m || rec.moves[i].m; o.by = o.by || NAME[moverOf(o.ply)];
      if (o.loss == null) { var me = moverOf(o.ply), f = function (e) { return me === 1 ? e : 1 - e; }; o.loss = Math.max(0, f(an0(res, i)) - f(res.evals[i + 1])); }
      if (!o.cls) o.cls = o.m === o.best ? 'best' : classify(o.loss);
      if (o.playedWinrate == null && o['played Winrate'] != null) o.playedWinrate = o['played Winrate'];
      return o;
    }), engine: res.engine || 'HexEngine', summary: res.summary || '' };
    function an0(r, i) { return r.evals[i]; }
    an.turning = res.turning || { red: turningFor(an.evals, 1), blue: turningFor(an.evals, 2) };
    var acc = { red: [], blue: [] }, counts = { red: {}, blue: {} };
    an.moves.forEach(function (m) { acc[m.by].push(m.cls === 'forced' || m.cls === 'swap' ? 100 : moveAcc(m.loss)); counts[m.by][m.cls] = (counts[m.by][m.cls] || 0) + 1; });
    var mean = function (a) { return a.length ? a.reduce(function (s, x) { return s + x; }, 0) / a.length : 100; };
    an.accuracy = res.accuracy || { red: Math.round(mean(acc.red) * 10) / 10, blue: Math.round(mean(acc.blue) * 10) / 10 };
    an.counts = res.counts || counts;
    if (!an.summary) an.summary = autoSummary(rec, an);
    return an;
  }
  function biggest(an, side) { var b = null; an.moves.forEach(function (m) { if ((!side || m.by === side) && (!b || m.loss > b.loss)) b = m; }); return b; }
  function autoSummary(rec, an) {
    var w = rec.result && rec.result.winner, s = '';
    if (w) s += CAP[w === 'red' ? 1 : 2] + ' won ' + (rec.result.reason === 'resign' ? 'by resignation' : rec.result.reason === 'timeout' ? 'on time' : 'by connection') + ' after ' + rec.moves.length + ' moves. ';
    else s += 'Unfinished game of ' + rec.moves.length + ' moves; the engine favours ' + (an.evals[an.evals.length - 1] >= 0.5 ? 'Red' : 'Blue') + '. ';
    s += 'Accuracy: Red ' + an.accuracy.red + ', Blue ' + an.accuracy.blue + '. ';
    var b = biggest(an);
    if (b && b.loss >= 0.1) s += 'The biggest swing was move ' + b.ply + ' (' + b.m + ' by ' + CAP[b.by === 'red' ? 1 : 2] + '), which gave away ' + Math.round(b.loss * 100) + '%.';
    else s += 'No big blunders: the game was decided by small edges.';
    return s;
  }
  function keyMoments(an) {
    var c = an.moves.filter(function (m) { return m.loss >= 0.05 && m.cls !== 'forced' && m.cls !== 'swap'; }).sort(function (a, b) { return b.loss - a.loss; }).slice(0, 5);
    return c.sort(function (a, b) { return a.ply - b.ply; });
  }

  /* ---------- engine job ---------- */
  var eng = null;
  function cancelJob() { if (S.job) { try { S.job.cancel(); } catch (e) { /* ignore */ } S.job = null; } }
  function startAnalysis() {
    cancelJob();
    var rec = S.game, ms = DEPTH[S.depth].ms, tok = { cancel: function () {} };
    S.job = tok; S.prog = 0; S.partial = null; S.msg = '';
    var onProg = function (f, partial) {
      if (S.job !== tok) return; S.prog = f;
      if (partial && partial.evals) S.partial = partial.evals;
      paintProgress(); if (partial && partial.evals) paintGraph();
      if (!S.an) { var sb = $('#rv-head .rv-sub'); if (sb) sb.innerHTML = sb.innerHTML.replace(/\(\d+%\)/, '(' + Math.round(f * 100) + '%)'); }
    };
    var ok = function (res) {
      if (S.job !== tok) return;
      if (!res || !res.evals || !res.moves || res.moves.length !== rec.moves.length) return fallback();
      S.job = null;
      var an = finalize(res, rec); an.depth = S.depth; an.at = Date.now();
      S.an = an; putCache(rec, an); renderGame();
    };
    function fallback() {
      if (S.job !== tok) return;
      var h = fallbackAnalyze(rec, ms, onProg, ok); tok.cancel = h.cancel;
    }
    paintProgress(); paintHead(); paintInfo();
    if (window.HexEngine && typeof HexEngine.create === 'function') {
      try {
        if (!eng) eng = HexEngine.create();
        tok.cancel = function () { try { eng.cancel(); } catch (e) { /* ignore */ } };
        Promise.resolve(eng.analyzeGame(rec, { timePerMoveMs: ms, onProgress: onProg })).then(ok, function (err) {
          if (S.job !== tok) return; if (window.console) console.warn('HexEngine.analyzeGame failed, using fallback', err); fallback();
        });
        return;
      } catch (e) { if (window.console) console.warn('HexEngine unavailable, using fallback', e); }
    }
    fallback();
  }

  /* ---------- navigation ---------- */
  function stopAuto() { if (S.auto) { clearInterval(S.auto); S.auto = null; } var b = $('#rv-auto'); if (b) { b.textContent = 'Autoplay'; b.classList.remove('on'); } }
  function go(p) {
    if (!S.game) return;
    p = Math.max(0, Math.min(S.game.moves.length, p));
    if (p === S.ply && $('#rv-board') && $('#rv-board').innerHTML) return;
    S.ply = p; paintPly();
  }
  function onKey(e) {
    if (!S.sec || !S.sec.classList.contains('on') || S.view !== 'game') return;
    var t = e.target && e.target.tagName; if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
    var k = e.key;
    if (k === 'ArrowLeft') { stopAuto(); go(S.ply - 1); }
    else if (k === 'ArrowRight') { stopAuto(); go(S.ply + 1); }
    else if (k === 'Home') { stopAuto(); go(0); }
    else if (k === 'End') { stopAuto(); go(S.game.moves.length); }
    else return;
    e.preventDefault();
  }

  /* ---------- painting: list screen ---------- */
  function fmtDate(t) { try { return new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
  function resultFor(rec) {
    var w = rec.result && rec.result.winner; if (!w) return { t: 'Unfinished', c: '' };
    var me = meOf(rec), wc = w === 'red' ? 1 : 2;
    if (me) return wc === me ? { t: 'Won', c: 'win' } : { t: 'Lost', c: 'loss' };
    return { t: CAP[wc] + ' won', c: '' };
  }
  function gameRow(rec, i, list) {
    var me = meOf(rec), an = getCache(rec), res = resultFor(rec);
    var opp = me ? pname(rec, 3 - me) : pname(rec, 1) + ' vs ' + pname(rec, 2);
    var acc = an ? (me ? '<span class="rv-acc-chip" title="Your accuracy">' + Math.round(an.accuracy[NAME[me]]) + '</span>' : '<span class="rv-acc-chip" title="Accuracy, Red / Blue">' + Math.round(an.accuracy.red) + ' / ' + Math.round(an.accuracy.blue) + '</span>') : '<span class="rv-acc-chip none">not analysed</span>';
    return '<button class="rv-game" data-list="' + list + '" data-i="' + i + '">' +
      '<span class="rv-res ' + res.c + '">' + esc(res.t) + '</span>' +
      '<span class="rv-gmain"><b>' + esc(rec.title || ((me ? 'vs ' : '') + opp)) + '</b><span class="small muted">' +
      esc([rec.started ? fmtDate(rec.started) : '', rec.mode || '', rec.size + 'x' + rec.size, rec.moves.length + ' moves'].filter(Boolean).join(' · ')) + (me ? ' · you: ' + dot(me) : '') + '</span></span>' + acc + '</button>';
  }
  function renderList() {
    S.view = 'list'; stopAuto();
    var sv = savedGames().map(normRecord), ex = expertGames();
    S.lists = { saved: sv, expert: ex };
    var h = '<div class="rv-listgrid"><div><h2 class="rv-pagetitle">Game review</h2>' +
      '<p class="muted rv-lede">Pick a game to see where it was won and lost, move by move.</p>' +
      (sv.length ? '<div class="rv-games">' + sv.map(function (g, i) { return gameRow(g, i, 'saved'); }).join('') + '</div>' :
        '<div class="rv-empty"><p>No games yet. Every game you finish lands here with a full move-by-move report: where you started losing, the better move, and how the advantage swung.</p>' +
        (window.DojoViews.arena ? '<p><button class="btn primary" data-a="arena">Play a game</button></p>' : '') + '</div>') + '</div>' +
      '<div><div class="card"><h3>Analyse any game</h3><p class="small muted">Paste moves separated by spaces, for example <code>e5 swap c3 d4</code>. Move numbers are ignored.</p>' +
      '<textarea id="rv-paste" class="rv-paste" rows="3" placeholder="e5 swap c3 d4 ..."></textarea>' +
      '<div class="row" style="margin-top:6px"><label class="f">Board<select id="rv-psize"><option value="0">auto</option>' + [5, 7, 9, 11, 13, 19].map(function (s) { return '<option value="' + s + '">' + s + ' x ' + s + '</option>'; }).join('') + '</select></label>' +
      '<label class="row small"><input type="checkbox" id="rv-pswap"> swap rule</label><button class="btn primary" data-a="paste">Analyse</button></div>' +
      (S.pasteErr ? '<div class="fb bad">' + esc(S.pasteErr) + '</div>' : '') +
      '<p class="small muted" style="margin-bottom:0">Got a review link? Open it in this browser and it lands here directly.</p></div>' +
      (ex.length ? '<div class="rv-expert"><h3>Expert games</h3><div class="rv-games">' + ex.map(function (g, i) { return gameRow(g, i, 'expert'); }).join('') + '</div></div>' : '') +
      '</div></div>';
    S.sec.innerHTML = h;
    S.sec.querySelectorAll('.rv-game').forEach(function (b) { b.onclick = function () { openGame(S.lists[b.getAttribute('data-list')][+b.getAttribute('data-i')]); }; });
    var pb = $('[data-a="paste"]', S.sec);
    pb.onclick = function () {
      try { S.pasteErr = ''; openGame(parsePaste($('#rv-paste').value, $('#rv-psize').value, $('#rv-pswap').checked)); }
      catch (e) { var txt = $('#rv-paste').value; S.pasteErr = e.message; renderList(); $('#rv-paste').value = txt; }
    };
    var ab = $('[data-a="arena"]', S.sec); if (ab) ab.onclick = function () { S.api.show('arena', { rematch: true }); };
  }

  /* ---------- painting: game screen ---------- */
  /* ply (optional): open positioned at that ply (0 = start, N = final). Analysis starts at once when there is none cached;
     the board, moves and graph are usable meanwhile. */
  function openGame(rec, ply) {
    cancelJob(); stopAuto();
    S.game = normRecord(rec); S.an = getCache(S.game); S.shareLink = ''; S.msg = ''; S.only = false;
    var N = S.game.moves.length; S.ply = typeof ply === 'number' && isFinite(ply) ? Math.max(0, Math.min(N, Math.round(ply))) : N;
    renderGame();
    if (!S.an) startAnalysis();
    if (typeof ply === 'number') setTimeout(function () { var bc = $('.rv-boardcard'); if (bc && S.view === 'game' && bc.getBoundingClientRect().top > window.innerHeight * 0.6) bc.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 60);
    var code = encodeShare(S.game);
    setTimeout(function () { try { if (S.view === 'game' && S.sec.classList.contains('on')) history.replaceState(null, '', '#review=' + code); } catch (e) { /* file:// */ } }, 0);
  }
  function renderGame() {
    S.view = 'game';
    var rec = S.game, me = meOf(rec), res = resultFor(rec);
    var title = rec.title || (pname(rec, 1) + ' vs ' + pname(rec, 2));
    var reason = rec.result && rec.result.reason ? { connection: 'by connection', resign: 'by resignation', timeout: 'on time' }[rec.result.reason] || '' : '';
    var meta = [dot(1) + ' ' + esc(pname(rec, 1)) + (me === 1 ? ' (you)' : '') + ' &nbsp;vs&nbsp; ' + dot(2) + ' ' + esc(pname(rec, 2)) + (me === 2 ? ' (you)' : ''),
      rec.size + 'x' + rec.size + (rec.swap ? ', swap' : ''), '<span class="rv-res ' + res.c + '">' + esc(res.t) + (reason && res.t !== 'Unfinished' ? ' ' + reason : '') + '</span>'];
    S.sec.innerHTML = '<div class="rv-top"><button class="btn ghost rv-back" data-a="back">&lsaquo; All games</button>' +
      '<div class="rv-topline"><div class="rv-title"><h2>' + esc(title) + '</h2><p class="small muted">' + meta.join(' &middot; ') + '</p></div>' +
      '<div class="rv-tools"><label class="rv-depth small muted">Depth <select id="rv-depth" title="Analysis depth">' + Object.keys(DEPTH).map(function (d) { return '<option value="' + d + '"' + (d === S.depth ? ' selected' : '') + '>' + DEPTH[d].t + '</option>'; }).join('') + '</select></label>' +
      '<button class="btn ghost small" data-a="analyse">' + (S.an ? 'Re-analyse' : 'Analyse') + '</button><button class="btn ghost small" data-a="share">Share</button>' +
      (window.DojoViews.arena ? '<button class="btn small rv-again" data-a="again" title="Start a new game with the same settings">Play again</button>' : '') + '</div></div>' +
      '<div id="rv-prog"></div><div id="rv-sharebox"></div></div>' +
      '<section class="rv-report" id="rv-head"></section>' +
      '<section class="rv-graphwrap" id="rv-graphcard"><div class="rv-h"><h3>Advantage</h3><span class="small muted" id="rv-gcap"></span></div><div id="rv-graph" class="rv-graph"></div><div id="rv-tlabels" class="rv-tlabels"></div></section>' +
      '<div class="rv-grid"><div class="rv-boardcard">' +
      '<div class="rv-boardrow"><div class="rv-evalbar" id="rv-evalbar" title="Winning chances"><i></i><span></span></div><div id="rv-board" class="rv-board"></div></div>' +
      '<div class="rv-nav"><button class="btn" data-a="first" title="First (Home)">&laquo;</button><button class="btn" data-a="prev" title="Previous (&larr;)">&lsaquo;</button>' +
      '<span class="rv-plyno" id="rv-plyno"></span><button class="btn" data-a="next" title="Next (&rarr;)">&rsaquo;</button><button class="btn" data-a="last" title="Last (End)">&raquo;</button>' +
      '<button class="btn ghost" id="rv-auto" data-a="auto">Autoplay</button></div>' +
      '<div id="rv-info" class="rv-info"></div>' +
      '<div class="rv-toggles small"><label><input type="checkbox" id="rv-tbest"' + (S.showBest ? ' checked' : '') + '> Show better move</label><label><input type="checkbox" id="rv-tnum"' + (S.numbers ? ' checked' : '') + '> Move numbers</label></div></div>' +
      '<div class="rv-side"><div class="rv-movescard"><div class="rv-h"><h3>Moves</h3><label class="small muted"><input type="checkbox" id="rv-only"' + (S.only ? ' checked' : '') + '> Only ' + (me ? 'my ' : '') + 'mistakes</label></div><div id="rv-moves" class="rv-moves"></div></div>' +
      '<div class="rv-momentscard" id="rv-moments"></div></div></div>';
    var A = function (a, f) { var b = $('[data-a="' + a + '"]', S.sec); if (b) b.onclick = f; };
    A('back', function () { cancelJob(); renderList(); try { history.replaceState(null, '', '#review'); } catch (e) { /* ignore */ } });
    A('analyse', startAnalysis); A('share', doShare);
    A('again', function () { stopAuto(); cancelJob(); S.api.show('arena', { rematch: true }); });
    A('first', function () { stopAuto(); go(0); }); A('prev', function () { stopAuto(); go(S.ply - 1); });
    A('next', function () { stopAuto(); go(S.ply + 1); }); A('last', function () { stopAuto(); go(rec.moves.length); });
    A('auto', function () {
      if (S.auto) return stopAuto();
      if (S.ply >= rec.moves.length) go(0);
      S.auto = setInterval(function () { if (!S.sec.classList.contains('on') || S.ply >= rec.moves.length) return stopAuto(); go(S.ply + 1); }, 900);
      this.textContent = 'Pause'; this.classList.add('on');
    });
    $('#rv-depth').onchange = function () { S.depth = this.value; prefs.depth = S.depth; lsSet(PKEY, prefs); };
    $('#rv-tbest').onchange = function () { S.showBest = this.checked; paintBoard(); };
    $('#rv-tnum').onchange = function () { S.numbers = this.checked; prefs.numbers = S.numbers; lsSet(PKEY, prefs); paintBoard(); };
    $('#rv-only').onchange = function () { S.only = this.checked; paintMoves(); };
    bindGraph();
    paintProgress(); paintHead(); paintMoves(); paintMoments(); paintPly();
  }
  function paintPly() { paintBoard(); paintGraph(); paintInfo(); markMove(); var p = $('#rv-plyno'); if (p) p.textContent = S.ply + ' / ' + S.game.moves.length; }

  function paintProgress() {
    var h = $('#rv-prog'); if (!h) return;
    if (S.job) h.innerHTML = '<div class="rv-progrow"><span class="small muted">Analysing (' + DEPTH[S.depth].t.toLowerCase() + ')… ' + Math.round(S.prog * 100) + '%</span>' +
      '<div class="bar rv-bar"><i style="width:' + Math.round(S.prog * 100) + '%"></i></div><button class="btn ghost small" id="rv-cancel">Cancel</button></div>';
    else h.innerHTML = S.msg ? '<div class="fb bad">' + esc(S.msg) + '</div>' : '';
    var c = $('#rv-cancel'); if (c) c.onclick = function () { cancelJob(); S.partial = null; S.msg = 'Analysis cancelled.'; renderGame(); };
  }

  function curEvals() { return S.an ? S.an.evals : (S.partial || []); }
  function graphSVG() {
    var N = S.game.moves.length, ev = curEvals(), W = gw(), H = GH, px = 6, an = S.an;
    var X = function (p) { return px + (N ? p / N : 0) * (W - 2 * px); }, Y = function (v) { return 6 + (1 - v) * (H - 12); }, f = function (x) { return x.toFixed(1); };
    var mid = Y(0.5), pts = [];
    for (var i = 0; i < ev.length && i <= N; i++) { if (ev[i] == null) break; pts.push([X(i), Y(Math.max(0, Math.min(1, ev[i])))]); }
    var o = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="rv-gsvg" role="img" aria-label="Advantage graph: chance that Red wins after each move">' +
      '<defs><clipPath id="rv-ct"><rect x="0" y="0" width="' + W + '" height="' + f(mid) + '"/></clipPath><clipPath id="rv-cb"><rect x="0" y="' + f(mid) + '" width="' + W + '" height="' + f(H - mid) + '"/></clipPath></defs>' +
      '<rect class="rv-g-bg" x="0" y="0" width="' + W + '" height="' + H + '" rx="8"/>';
    if (pts.length) {
      var line = pts.map(function (p, j) { return (j ? 'L' : 'M') + f(p[0]) + ',' + f(p[1]); }).join(' ');
      var area = 'M' + f(pts[0][0]) + ',' + f(mid) + ' ' + pts.map(function (p) { return 'L' + f(p[0]) + ',' + f(p[1]); }).join(' ') + ' L' + f(pts[pts.length - 1][0]) + ',' + f(mid) + ' Z';
      o += '<path class="rv-g-red" d="' + area + '" clip-path="url(#rv-ct)"/><path class="rv-g-blue" d="' + area + '" clip-path="url(#rv-cb)"/>';
      o += '<line class="rv-g-mid" x1="0" x2="' + W + '" y1="' + f(mid) + '" y2="' + f(mid) + '"/>';
      if (an) ['red', 'blue'].forEach(function (s) { var t = an.turning && an.turning[s]; var cc = t != null && an.moves[t - 1] ? culprit(an, s, t) : null; t = cc ? cc.ply : null; if (t != null) o += '<line class="rv-g-turn ' + s + '" x1="' + f(X(t)) + '" x2="' + f(X(t)) + '" y1="0" y2="' + H + '"/><path class="rv-g-tri ' + s + '" d="M' + f(X(t) - 6) + ',0 L' + f(X(t) + 6) + ',0 L' + f(X(t)) + ',9 Z"/>'; });
      o += '<path class="rv-g-line" d="' + line + '"/>';
      if (an) an.moves.forEach(function (m) { if (BAD[m.cls] && m.cls !== 'inaccuracy' || m.cls === 'inaccuracy' && N <= 40) o += '<circle class="rv-g-m rv-k-' + m.cls + '" cx="' + f(X(m.ply)) + '" cy="' + f(Y(an.evals[m.ply])) + '" r="' + (m.cls === 'blunder' ? 5.5 : 4.5) + '"><title>' + m.ply + '. ' + esc(m.m) + ': ' + CLS[m.cls].t + '</title></circle>'; });
    } else o += '<line class="rv-g-mid" x1="0" x2="' + W + '" y1="' + f(mid) + '" y2="' + f(mid) + '"/>';
    o += '<line class="rv-g-cur" x1="' + f(X(S.ply)) + '" x2="' + f(X(S.ply)) + '" y1="0" y2="' + H + '"/>';
    if (ev[S.ply] != null) o += '<circle class="rv-g-dot" cx="' + f(X(S.ply)) + '" cy="' + f(Y(ev[S.ply])) + '" r="5"/>';
    return o + '<text class="rv-g-lab" x="' + (W - 10) + '" y="18" text-anchor="end">Red</text><text class="rv-g-lab" x="' + (W - 10) + '" y="' + (H - 8) + '" text-anchor="end">Blue</text></svg>';
  }
  function paintGraph() {
    var g = $('#rv-graph'); if (!g) return;
    g.innerHTML = graphSVG();
    var ev = curEvals(), cap = $('#rv-gcap');
    if (cap) cap.textContent = ev[S.ply] != null ? 'Red ' + pct(ev[S.ply]) + ' · Blue ' + pct(1 - ev[S.ply]) : (S.job ? 'computing…' : 'not analysed');
    var tl = $('#rv-tlabels'); if (!tl) return;
    var an = S.an, h = '';
    if (an && an.turning) ['red', 'blue'].forEach(function (s) {
      var t = an.turning[s]; if (t == null || !an.moves[t - 1]) return;
      var c = culprit(an, s, t);
      if (!c) { h += '<span class="rv-tlab ' + s + '">' + esc(sideLabel(s)) + ' behind from the opening</span>'; return; }
      h +='<button class="rv-tlab ' + s + '" data-ply="' + c.ply + '">' + esc(sideLabel(s)) + ' started losing at move ' + c.ply + ' (' + esc(c.m) + ')</button>';
    });
    tl.innerHTML = h;
    tl.querySelectorAll('[data-ply]').forEach(function (b) { b.onclick = function () { stopAuto(); go(+b.getAttribute('data-ply')); }; });
  }
  function sideLabel(s) { var me = meOf(S.game), c = s === 'red' ? 1 : 2; return me === c ? 'You' : me ? 'Your opponent' : pname(S.game, c); }
  function bindGraph() {
    var g = $('#rv-graph'); if (!g) return;
    var down = false;
    var at = function (e) { var r = g.getBoundingClientRect(), N = S.game.moves.length, x = (e.clientX - r.left) / r.width; stopAuto(); go(Math.round(Math.max(0, Math.min(1, (x * gw() - 6) / (gw() - 12))) * N)); };
    g.addEventListener('pointerdown', function (e) { down = true; try { g.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } at(e); e.preventDefault(); });
    g.addEventListener('pointermove', function (e) { if (down) at(e); });
    var up = function () { down = false; };
    g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
  }

  function paintBoard() {
    var host = $('#rv-board'); if (!host) return;
    var rec = S.game, n = rec.size, k = S.ply, pos = C.positionAt(rec, k), numbers = {}, an = S.an;
    if (S.numbers) pos.placed.forEach(function (p) { numbers[ixOf(n, p.cell)] = p.num; });
    var w = C.winner(pos.board, n), mv = an && k > 0 ? an.moves[k - 1] : null;
    var o = { cols: n, rows: n, board: pos.board, edges: EDGES, numbers: numbers, last: pos.last ? ixOf(n, pos.last) : null, path: w ? C.winPath(pos.board, n, w) : null, ghost: [], shade: {} };
    if (mv && BAD[mv.cls] && pos.last) o.shade[pos.last] = mv.cls === 'inaccuracy' ? 'yellow' : 'orange';
    if (S.showBest && mv && mv.best && mv.best !== 'swap' && mv.best !== mv.m) {
      var bi = ixOf(n, mv.best);
      if (bi >= 0 && pos.board[bi] === 0) { o.ghost.push({ cell: mv.best, colour: moverOf(k), label: '' }); o.shade[mv.best] = 'green'; }
    }
    HexBoard.mount(host, o, null);
    var ev = curEvals()[k], bar = $('#rv-evalbar');
    if (bar) {
      var v = ev == null ? 0.5 : ev;
      bar.querySelector('i').style.height = (v * 100).toFixed(1) + '%';
      bar.querySelector('span').textContent = ev == null ? '' : (v >= 0.5 ? pct(v) : pct(1 - v));
      bar.className = 'rv-evalbar ' + (ev == null ? 'none' : v >= 0.5 ? 'redlead' : 'bluelead');
    }
  }

  function badge(cls) { return cls && CLS[cls] && CLS[cls].i ? '<span class="rv-b rv-t-' + cls + '" title="' + CLS[cls].t + '">' + CLS[cls].i + '</span>' : ''; }
  function practiseBtns(ply, label, cls) {
    if (!window.DojoViews.arena) return '';
    return '<button class="btn ' + (cls || 'small') + '" data-prac="' + ply + '">' + label + '</button>';
  }
  function bindPractise(root) {
    root.querySelectorAll('[data-prac]').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); stopAuto(); cancelJob(); S.api.show('arena', { position: S.game, ply: +b.getAttribute('data-prac') }); }; });
  }
  function paintInfo() {
    var h = $('#rv-info'); if (!h) return;
    var rec = S.game, k = S.ply, an = S.an, ev = curEvals()[k], out = '';
    if (k === 0) out = '<div class="rv-mvhead"><span>Start position. ' + dot(1) + ' Red to move.</span></div>' + (ev != null ? '<p class="small muted">Red ' + pct(ev) + ' to win.</p>' : '');
    else {
      var mvr = moverOf(k), m = rec.moves[k - 1].m, a = an && an.moves[k - 1];
      out = '<div class="rv-mvhead"><span>' + k + '. ' + dot(mvr) + ' ' + esc(pname(rec, mvr)) + ' played ' + cn(m) + badge(a && a.cls) + '</span>' +
        (a ? '<span class="rv-cls rv-t-' + a.cls + '">' + CLS[a.cls].t + (a.loss >= 0.02 ? ', −' + Math.round(a.loss * 100) + '%' : '') + '</span>' : '') + '</div>';
      if (a) {
        out += '<p class="rv-why">' + esc(a.why || '') + '</p>';
        if (a.best && a.best !== a.m && a.cls !== 'swap' && a.cls !== 'forced') out += '<p class="rv-bestline">Better was ' + cn(a.best) + (a.bestWinrate != null ? ' <span class="muted small">(' + pct(a.bestWinrate) + ' for ' + CAP[mvr] + ' instead of ' + pct(a.playedWinrate != null ? a.playedWinrate : 0) + ')</span>' : '') + (a.bestWhy ? '. ' + esc(a.bestWhy) : '') + '</p>';
        if (a.alts && a.alts.length > 1) out += '<p class="small muted">Engine candidates: ' + a.alts.map(function (x) { return esc(x.cell) + ' ' + pct(x.winrate); }).join(', ') + '</p>';
      } else if (S.job) out += '<p class="small muted">Analysing…</p>';
    }
    var over = C.winner(C.positionAt(rec, k).board, rec.size);
    var retry = k > 0 && an && an.moves[k - 1] && BAD[an.moves[k - 1].cls];
    out += '<div class="row rv-pracrow">' + (retry ? practiseBtns(k - 1, 'Retry this move') : '') + (!over ? practiseBtns(k, 'Practise from here', retry ? 'ghost small' : 'small') : '') + '</div>';
    h.innerHTML = out; bindPractise(h);
  }

  function paintHead() {
    var h = $('#rv-head'); if (!h) return;
    var rec = S.game, an = S.an, me = meOf(rec);
    if (!an) { h.innerHTML = quickHead(rec, me) + (S.job ? '' : '<button class="btn primary" data-a="analyse2">Analyse this game</button>'); var b = $('[data-a="analyse2"]', h); if (b) b.onclick = startAnalysis; return; }
    var acc = function (c) { var sd = NAME[c], nm2 = pname(rec, c); return '<div class="rv-accbox ' + sd + (me === c ? ' me' : '') + '"><span class="rv-accn">' + an.accuracy[sd].toFixed(1) + '</span><span class="small muted">' + dot(c) + ' ' + esc(me === c ? 'Your' : nm2 + (/s$/i.test(nm2) ? '’' : '’s')) + ' accuracy</span></div>'; };
    var line = function (c) {
      var cnt = an.counts[NAME[c]] || {}, parts = ['inaccuracy', 'mistake', 'blunder'].map(function (k) { var v = cnt[k] || 0; return '<span class="' + (v ? 'rv-t-' + k : 'muted') + '">' + v + ' ' + (v === 1 ? CLS[k].t.toLowerCase() : CLS[k].p) + '</span>'; });
      return '<span>' + dot(c) + ' ' + parts.join(', ') + '</span>';
    };
    h.innerHTML = verdict(rec, an, me) + '<div class="rv-accrow">' + acc(1) + acc(2) + '</div>' +
      '<p class="rv-countline small">' + line(1) + line(2) + '</p>';
    bindPractise(h);
    h.querySelectorAll('[data-ply]').forEach(function (b) { b.onclick = function () { stopAuto(); go(+b.getAttribute('data-ply')); var bc = $('.rv-boardcard'); if (bc) bc.scrollIntoView({ behavior: 'smooth', block: 'start' }); }; });
  }
  /* Before the engine finishes: say what is already known (result, length, time) so the first screen is useful at once. */
  function quickHead(rec, me) {
    var w = rec.result && rec.result.winner, N = rec.moves.length, s;
    var how = w ? ({ connection: 'by connection', resign: 'by resignation', timeout: 'on time' }[rec.result.reason] || '') : '';
    if (w && me) s = (NAME[me] === w ? 'You won' : 'You lost') + (how ? ' ' + how : '') + ' in ' + N + ' moves.';
    else if (w) s = esc(pname(rec, w === 'red' ? 1 : 2)) + ' won' + (how ? ' ' + how : '') + ' in ' + N + ' moves.';
    else s = 'Unfinished game, ' + N + ' moves.';
    var dur = rec.started && rec.ended && rec.ended > rec.started ? Math.round((rec.ended - rec.started) / 1000) : 0;
    var think = { red: 0, blue: 0 }; rec.moves.forEach(function (x) { if (x.ms) think[x.by] += x.ms; });
    var bits = [];
    if (dur) bits.push(Math.floor(dur / 60) + ' min ' + (dur % 60) + ' s played');
    if (me && think[NAME[me]]) bits.push('you thought ' + Math.round(think[NAME[me]] / 1000) + ' s in total');
    var sub = S.job ? 'The engine is checking every move now (' + Math.round(S.prog * 100) + '%). Step through the game meanwhile; the graph fills in as it goes.' : 'This game has not been analysed yet.';
    return '<p class="rv-lead">' + s + ' <span class="rv-sub">' + (bits.length ? esc(bits.join(', ')) + '. ' : '') + sub + '</span></p>';
  }
  function culprit(an, side, t) {
    /* Only ever blame the side's own moves: its worst move shortly before the turning point,
       else its last move before it; null when it had not moved yet (behind from the opening). */
    var best = null, last = null, tm = an.moves[t - 1];
    if (tm && tm.by === side && tm.m !== 'swap' && tm.loss >= 0.05) return tm;
    an.moves.forEach(function (m) {
      if (m.by !== side || m.m === 'swap' || m.ply > t) return;
      last = m;
      if (m.ply >= t - 4 && (!best || m.loss > best.loss)) best = m;
    });
    return best && best.loss >= 0.04 ? best : last;
  }
  function verdict(rec, an, me) {
    var w = rec.result && rec.result.winner, loser = w ? (w === 'red' ? 'blue' : 'red') : (an.evals[an.evals.length - 1] >= 0.5 ? 'blue' : 'red');
    var focus = me ? NAME[me] : loser, t = an.turning && an.turning[focus], who = me ? 'You' : pname(rec, focus === 'red' ? 1 : 2), s, sub = '', jump = null;
    if (t != null) {
      var c = culprit(an, focus, t); jump = c;
      if (!c) {
        s = who + (me ? ' were' : ' was') + ' behind from the opening.';
        sub = rec.swap ? 'Red\'s first move was strong enough that swapping it would have been the better choice.' : 'Without the swap rule the first player has a big edge; try a game with swap on.';
      } else {
        s = who + ' started losing at move ' + c.ply + ' (' + cn(c.m) + ').';
        if (c.best && c.best !== c.m && c.loss >= 0.02) sub = 'Better was ' + cn(c.best) + (c.bestWhy ? ': ' + esc(lcFirst(stripCell(c.bestWhy, c.best))) : '.');
        else sub = 'No single slip here: the opponent played well around this point.';
      }
    } else {
      var b = biggest(an, focus);
      if (b && b.loss < 0.05) b = null; jump = b;
      if (me && w === NAME[me]) { s = 'You won and never fell behind for good.'; sub = b ? 'Your biggest slip was move ' + b.ply + ' (' + cn(b.m) + '); ' + cn(b.best) + ' was stronger.' : 'A clean game.'; }
      else { s = 'No single move decided this game.'; sub = b ? 'The largest slip was move ' + b.ply + ' (' + cn(b.m) + ' by ' + esc(CAP[b.by === 'red' ? 1 : 2]) + ').' : ''; }
    }
    var links = jump ? '<button class="btn ghost small" data-ply="' + jump.ply + '">Show on board</button>' + (t != null ? practiseBtns(jump.ply - 1, 'Practise this moment', 'ghost small') : '') : '';
    return '<p class="rv-lead">' + s + (sub ? ' <span class="rv-sub">' + sub + '</span>' : '') + '</p>' + (links ? '<div class="row tight rv-vrow">' + links + '</div>' : '');
  }

  function paintMoves() {
    var h = $('#rv-moves'); if (!h) return;
    var rec = S.game, an = S.an, me = meOf(rec), N = rec.moves.length, out = '';
    var item = function (p) {
      var a = an && an.moves[p - 1], c = a ? a.cls : '';
      return '<button class="rv-mv ' + NAME[moverOf(p)] + (c ? ' rv-t-' + c : '') + '" data-ply="' + p + '"><span class="rv-mvn">' + p + '.</span>' + esc(rec.moves[p - 1].m) + badge(c) + '</button>';
    };
    if (S.only) {
      var list = [];
      for (var p = 1; p <= N; p++) { var a = an && an.moves[p - 1]; if (a && BAD[a.cls] && (!me || moverOf(p) === me)) list.push(p); }
      out = list.length ? '<div class="rv-mvflat">' + list.map(item).join('') + '</div>' : '<p class="small muted">' + (an ? 'No inaccuracies, mistakes or blunders. Nice.' : 'Analyse the game first.') + '</p>';
    } else {
      out = '<div class="rv-mvgrid">';
      for (var q = 1; q <= N; q += 2) out += '<span class="rv-mvno">' + ((q + 1) / 2) + '</span>' + item(q) + (q + 1 <= N ? item(q + 1) : '<span></span>');
      out += '</div>';
    }
    h.innerHTML = out;
    h.querySelectorAll('[data-ply]').forEach(function (b) { b.onclick = function () { stopAuto(); go(+b.getAttribute('data-ply')); }; });
    markMove();
  }
  function markMove() {
    var h = $('#rv-moves'); if (!h) return;
    h.querySelectorAll('.rv-mv.on').forEach(function (b) { b.classList.remove('on'); });
    var b = h.querySelector('[data-ply="' + S.ply + '"]');
    if (b) { b.classList.add('on'); var r = b.getBoundingClientRect(), hr = h.getBoundingClientRect(); if (r.top < hr.top || r.bottom > hr.bottom) h.scrollTop += r.top - hr.top - hr.height / 2; }
  }

  function paintMoments() {
    var h = $('#rv-moments'); if (!h) return;
    var an = S.an;
    if (!an) { h.innerHTML = ''; return; }
    var km = keyMoments(an);
    if (!km.length) { h.innerHTML = '<h3>Key moments</h3><p class="small muted">No big swings in this game.</p>'; return; }
    h.innerHTML = '<h3>Key moments</h3><ol class="rv-moments">' + km.map(function (m) {
      return '<li class="rv-moment" data-ply="' + m.ply + '" tabindex="0" role="button">' +
        '<span class="rv-mply">' + m.ply + '.</span><span class="rv-mtext"><span>' + dot(moverOf(m.ply)) + ' ' + cn(m.m) + badge(m.cls) + ' <span class="muted">' + esc(sideLabel(m.by)) + ', −' + Math.round(m.loss * 100) + '%</span></span>' +
        (m.best && m.best !== m.m ? '<span class="small muted">Better: ' + cn(m.best) + (m.bestWhy ? ', ' + esc(lcFirst(stripCell(m.bestWhy, m.best))) : '') + '</span>' : '') + '</span>' +
        practiseBtns(m.ply - 1, 'Practise', 'ghost small') + '</li>';
    }).join('') + '</ol>';
    h.querySelectorAll('.rv-moment').forEach(function (b) {
      var j = function () { stopAuto(); go(+b.getAttribute('data-ply')); var bc = $('.rv-boardcard'); if (bc && window.innerWidth < 860) bc.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
      b.onclick = j; b.onkeydown = function (e) { if (e.key === 'Enter') j(); };
    });
    bindPractise(h);
  }
  function stripCell(s, cell) { s = String(s); return s.indexOf(cell + ' ') === 0 ? 'it ' + s.slice(cell.length + 1) : s; }
  function lcFirst(s) { return s.charAt(0).toLowerCase() + s.slice(1); }

  function doShare() {
    var link = location.href.split('#')[0] + '#review=' + encodeShare(S.game), box = $('#rv-sharebox');
    var show = function (msg) { box.innerHTML = '<div class="rv-share"><span class="small">' + msg + '</span><input readonly class="rv-link" value="' + esc(link) + '"></div>'; var i = $('.rv-link', box); i.onclick = function () { i.select(); }; i.select(); };
    var toast = function (m) { if (window.HexDojo && HexDojo.toast) HexDojo.toast(m); };
    if (navigator.share && window.matchMedia && window.matchMedia('(pointer: coarse)').matches) { navigator.share({ title: 'Hex game review', url: link }).catch(function () { /* cancelled */ }); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(function () { toast('Review link copied'); show('Link copied. Anyone who opens it sees this game in Review.'); }, function () { show('Copy this link:'); });
    else show('Copy this link:');
  }

  /* ---------- share link boot ---------- */
  var pending = null;
  function readHash() {
    var h = location.hash || '';
    if (h.indexOf('#review=') !== 0) return null;
    try {
      var g = decodeShare(h.slice(8)), sig = function (r) { return r.size + '|' + r.moves.map(function (x) { return typeof x === 'string' ? x : x.m; }).join(','); };
      var mine = savedGames().concat(expertGames()).filter(function (r) { return sig(r) === sig(g); })[0];
      return mine ? normRecord(mine) : g;
    } catch (e) { if (window.console) console.warn('Bad review link', e); return null; }
  }
  pending = readHash();
  document.addEventListener('DOMContentLoaded', function () {
    if (pending && window.HexDojo && window.HexDojo.show) { var g = pending; pending = null; window.HexDojo.show('review', { game: g }); }
  });
  window.addEventListener('hashchange', function () { var g = readHash(); if (g && window.HexDojo) window.HexDojo.show('review', { game: g }); });
  document.addEventListener('keydown', onKey);

  /* ---------- view registration ---------- */
  function enter(sec, api, arg) {
    S.sec = sec; S.api = api; sec.classList.add('rv-root');
    if (arg && arg.game) return openGame(arg.game, arg.ply);
    if (arg && typeof arg.ply === 'number' && S.view === 'game' && S.game) { renderGame(); if (!S.an && !S.job) startAnalysis(); return go(arg.ply); }
    if (arg && arg.list) { cancelJob(); return renderList(); }
    if (S.view === 'game' && S.game) { renderGame(); if (!S.an && !S.job) startAnalysis(); }
    else renderList();
  }
  window.DojoViews = window.DojoViews || {};
  window.DojoViews.review = {
    init: enter, refresh: enter,
    leave: function () { stopAuto(); cancelJob(); }
  };
  /* small test hook */
  window.HexReview = { encodeShare: encodeShare, decodeShare: decodeShare, parsePaste: parsePaste, fallbackAnalyze: fallbackAnalyze, finalize: finalize };
})();
