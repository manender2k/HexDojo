/* Hex Dojo user interface. Depends on HexCore (core.js) and window.DOJO (data embedded by build_dojo.js). */
(function () {
  'use strict';
  var C = HexCore, D = window.DOJO;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var COL = { red: 1, blue: 2 }, NAME = [null, 'red', 'blue'], CAP = [null, 'Red', 'Blue'];
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
  function dot(col) { return '<span class="dot ' + NAME[col] + '"></span>'; }

  /* ---------- storage ---------- */
  var KEY = 'hexdojo.v1', mem = null;
  function load() {
    if (mem) return mem;
    try { mem = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { mem = null; }
    if (!mem || typeof mem !== 'object') mem = {};
    mem.drills = mem.drills || {}; mem.lessons = mem.lessons || {};
    mem.score = mem.score || 0; mem.streak = mem.streak || 0; mem.best = mem.best || 0; mem.tick = mem.tick || 0;
    return mem;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* private mode: keep in memory */ } }

  /* ---------- board drawing: see board.js ---------- */
  var boardSVG = HexBoard.svg, mountBoard = HexBoard.mount, specBoard = HexBoard.specBoard;

  /* ---------- puzzle widget (lessons and drills) ---------- */
  function PuzzleView(host, pz, onDone) {
    var st = { tries: 0, solved: false, gaveUp: false, ghost: [], fb: null, played: null };
    var me = COL[pz.toMove], opp = 3 - me;
    function isRight(cell) {
      if (pz.verify === 'solve') return pz.win.indexOf(cell) >= 0;
      return pz.answer.indexOf(cell) >= 0 || !!(pz.also && pz.also[cell]);
    }
    function finish(cell, gaveUp) {
      st.solved = true; st.gaveUp = gaveUp; st.ghost = []; st.played = cell;
      var pre = '';
      if (gaveUp) pre = 'The move is <span class="cellname">' + pz.answer.join('</span> or <span class="cellname">') + '</span>. ';
      else if (pz.answer.indexOf(cell) < 0) {
        if (pz.also && pz.also[cell]) pre = pz.also[cell] + ' ';
        else pre = '<span class="cellname">' + cell + '</span> also works (confirmed by exhaustive search). The model move is <span class="cellname">' + pz.answer[0] + '</span>. ';
      }
      st.fb = { cls: gaveUp ? '' : 'good', t: gaveUp ? 'Answer' : (st.tries === 0 ? 'Correct, first try' : 'Correct'), html: pre + pz.explain };
      render();
      if (onDone) onDone(!gaveUp && st.tries === 0, gaveUp, st.tries);
    }
    function click(cell) {
      if (st.solved) return;
      var B = specBoard(pz); if (B.board[B.ix(cell)] !== 0) return;
      if (isRight(cell)) return finish(cell, false);
      st.tries++;
      st.ghost = [{ cell: cell, colour: me, label: '?' }];
      var msg = pz.wrong && pz.wrong[cell];
      var rf = pz.refute && pz.refute[cell];
      if (rf) st.ghost.push({ cell: rf, colour: opp, label: '!' });
      if (!msg) {
        if (rf) msg = CAP[opp] + ' answers at <span class="cellname">' + rf + '</span> (shown dashed) and ' + (pz.failText || (CAP[me] + ' can no longer reach the goal, whatever follows')) + '.';
        else msg = pz.wrongDefault || 'That is not it.';
      }
      if (st.tries >= 2 && pz.hint) msg += ' <i>Hint: ' + pz.hint + '</i>';
      st.fb = { cls: 'bad', t: 'Not ' + cell, html: msg };
      render();
    }
    function choose(i) {
      if (st.solved) return;
      var ch = pz.choices[i];
      if (ch.correct) { st.solved = true; st.fb = { cls: 'good', t: st.tries === 0 ? 'Correct, first try' : 'Correct', html: ch.why + (pz.explain ? ' ' + pz.explain : '') }; render(); if (onDone) onDone(st.tries === 0, false, st.tries); }
      else { st.tries++; st.fb = { cls: 'bad', t: 'Not quite', html: ch.why }; render(); }
    }
    function render() {
      host.innerHTML = '';
      var B = specBoard(pz), o = { cols: B.cols, rows: B.rows, board: B.board, edges: B.edges, clickable: !st.solved && !pz.choices,
        marks: Object.assign({}, pz.marks), shade: Object.assign({}, pz.shade), links: (pz.links || []).slice(), ghost: st.ghost.slice(), scale: pz.scale };
      if (pz.lastMove) o.last = B.ix(pz.lastMove);
      if (st.solved && !pz.choices) {
        var cell = st.played && pz.answer.indexOf(st.played) >= 0 ? st.played : (st.gaveUp || !st.played ? pz.answer[0] : st.played);
        B.board[B.ix(cell)] = me; o.last = B.ix(cell);
        var af = pz.after;
        if (af && pz.answer.indexOf(cell) >= 0) {
          (af.red || []).forEach(function (s) { o.ghost.push({ cell: s, colour: 1 }); }); (af.blue || []).forEach(function (s) { o.ghost.push({ cell: s, colour: 2 }); });
          Object.assign(o.marks, af.marks || {}); Object.assign(o.shade, af.shade || {}); o.links = o.links.concat(af.links || []);
        }
      }
      var p = el('div', 'prompt', '<span class="tomove">' + dot(me) + CAP[me] + ' to move.</span> ' + pz.prompt);
      host.appendChild(p);
      var bh = el('div'); host.appendChild(bh); mountBoard(bh, o, pz.choices ? null : click);
      if (pz.choices) {
        var row = el('div', 'row'); row.style.marginTop = '8px';
        pz.choices.forEach(function (ch, i) { var bt = el('button', 'btn', esc(ch.label)); bt.disabled = st.solved; bt.onclick = function () { choose(i); }; row.appendChild(bt); });
        host.appendChild(row);
      }
      if (pz.legend) host.appendChild(el('div', 'small muted', pz.legend));
      if (st.fb) host.appendChild(el('div', 'fb ' + st.fb.cls, '<b class="t">' + st.fb.t + '</b>' + st.fb.html));
      var foot = el('div', 'row'); foot.style.marginTop = '10px';
      if (!st.solved && !pz.choices) { var g = el('button', 'btn', 'Show answer'); g.onclick = function () { st.tries++; finish(null, true); }; foot.appendChild(g); }
      if (st.solved) { var again = el('button', 'btn', 'Try again'); again.onclick = function () { st = { tries: 0, solved: false, gaveUp: false, ghost: [], fb: null, played: null }; onDone = null; render(); }; foot.appendChild(again); }
      if (pz.source) foot.appendChild(el('span', 'small muted', 'Checked: ' + esc(pz.checked || '') + ' &middot; Source: ' + esc(pz.source)));
      host.appendChild(foot);
    }
    render();
  }

  /* ---------- tabs ---------- */
  /* Tabs come from the nav buttons the build writes. A module can own a tab by registering
     window.DojoViews[tab] = { init(sectionEl, api), refresh(sectionEl, api), leave() }  (see docs/CONTRACTS.md). */
  var tabs = [], inited = {}, current = null;
  window.DojoViews = window.DojoViews || {};
  function show(tab, arg) {
    if (current && current !== tab && window.DojoViews[current] && window.DojoViews[current].leave) window.DojoViews[current].leave();
    tabs.forEach(function (t) {
      $('#tab-' + t).classList.toggle('on', t === tab);
      $('nav.tabs button[data-tab="' + t + '"]').setAttribute('aria-selected', t === tab ? 'true' : 'false');
    });
    var V = window.DojoViews[tab], sec = $('#tab-' + tab);
    if (V) { if (!inited[tab]) { inited[tab] = true; V.init(sec, API, arg); } else if (V.refresh) V.refresh(sec, API, arg); }
    else if (!inited[tab]) { inited[tab] = true; INIT[tab](); } else if (REFRESH[tab]) REFRESH[tab]();
    current = tab;
    try { history.replaceState(null, '', '#' + tab); } catch (e) { /* file:// may refuse; harmless */ }
    window.scrollTo(0, 0);
  }
  var INIT = {}, REFRESH = {};
  var API = { show: function (t, a) { show(t, a); }, load: function () { return load(); }, save: function () { save(); }, el: el, esc: esc, data: D };

  /* ---------- LEARN ---------- */
  var curLesson = 0;
  INIT.learn = function () { renderLearn(); };
  REFRESH.learn = function () { renderLearn(); };
  function renderLearn() {
    var m = load(), host = $('#tab-learn'), L = D.lessons;
    var doneN = L.filter(function (x) { return m.lessons[x.id]; }).length;
    var solved = D.drills.filter(function (d) { return m.drills[d.id] && m.drills[d.id].solved; }).length;
    host.innerHTML = '<div class="card"><h2>Your session plan</h2><p class="muted small">Twenty focused minutes beat two unfocused hours. Work left to right; each block feeds the next.</p>' +
      '<div class="plan"><button data-go="learn"><b>1. One lesson</b><span>' + doneN + ' of ' + L.length + ' done</span></button>' +
      '<button data-go="drills"><b>2. Five drills</b><span>' + solved + ' of ' + D.drills.length + ' solved; misses return</span></button>' +
      '<button data-go="replay"><b>3. Guess the expert</b><span>' + (D.games.length ? D.games.length + ' annotated games' : 'games not loaded yet') + '</span></button>' +
      '<button data-go="play"><b>4. One game</b><span>ask the seven questions each move</span></button></div></div>' +
      '<div class="grid" style="margin-top:14px"><div class="card" id="lesson"></div><div class="card"><h3>Lessons</h3><div class="list" id="lessonlist"></div></div></div>';
    host.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { var g = b.getAttribute('data-go'); if (g === 'learn') $('#lesson').scrollIntoView({ behavior: 'smooth' }); else show(g); }; });
    var list = $('#lessonlist');
    L.forEach(function (ls, i) {
      var b = el('button', (i === curLesson ? 'on ' : '') + (m.lessons[ls.id] ? 'done' : ''), '<span class="n">' + (m.lessons[ls.id] ? '&#10003;' : i + 1) + '</span><span>' + esc(ls.title) + '</span>');
      b.onclick = function () { curLesson = i; renderLearn(); $('#lesson').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
      list.appendChild(b);
    });
    var ls = L[curLesson], box = $('#lesson');
    box.innerHTML = '<div class="row" style="justify-content:space-between"><h2>' + (curLesson + 1) + '. ' + esc(ls.title) + '</h2><span class="pill">Lesson ' + (curLesson + 1) + ' of ' + L.length + '</span></div>' +
      '<div>' + ls.body + '</div><h3 style="margin-top:10px">Try it</h3><div id="lessonpz"></div><div id="lessonnext"></div>';
    PuzzleView($('#lessonpz'), ls.puzzle, function () {
      m.lessons[ls.id] = true; save();
      var nx = $('#lessonnext');
      nx.innerHTML = '<div class="fb"><b class="t">Take away</b>' + ls.takeaway + '</div>';
      var row = el('div', 'row'); row.style.marginTop = '10px';
      if (curLesson < L.length - 1) { var b = el('button', 'btn primary', 'Next lesson'); b.onclick = function () { curLesson++; renderLearn(); window.scrollTo(0, 0); }; row.appendChild(b); }
      var d = el('button', 'btn', 'Practise in Drills'); d.onclick = function () { show('drills'); }; row.appendChild(d);
      nx.appendChild(row);
    });
  }

  /* ---------- DRILLS ---------- */
  var curDrill = null, drillDone = false, INTERVAL = [4, 10, 25, 60];
  function drec(id) { var m = load(); if (!m.drills[id]) m.drills[id] = { solved: false, seen: 0, misses: 0, box: 0, due: 0 }; return m.drills[id]; }
  /* Spaced repetition: missed drills are due again two drills later; solved ones move up a box and return later each time. */
  function pickNext(exclude) {
    var m = load(), due = [], fresh = [], rest = [];
    D.drills.forEach(function (d, i) {
      if (i === exclude) return;
      var r = m.drills[d.id];
      if (!r || !r.seen) fresh.push(i);
      else if (r.due <= m.tick) due.push(i);
      else rest.push(i);
    });
    var by = function (a, z) { return drec(D.drills[a].id).due - drec(D.drills[z].id).due; };
    var missedDue = due.filter(function (i) { return !drec(D.drills[i].id).solved || drec(D.drills[i].id).box === 0; }).sort(by);
    if (missedDue.length) return missedDue[0];
    if (fresh.length) return fresh[0];
    if (due.length) return due.sort(by)[0];
    if (rest.length) return rest.sort(by)[0];
    return exclude || 0;
  }
  INIT.drills = function () { curDrill = pickNext(-1); renderDrills(); };
  function renderDrills() {
    var m = load(), host = $('#tab-drills'), d = D.drills[curDrill];
    var solved = D.drills.filter(function (x) { return m.drills[x.id] && m.drills[x.id].solved; }).length;
    host.innerHTML = '<div class="grid"><div class="card"><div class="row" style="justify-content:space-between"><h2>Drill ' + (curDrill + 1) + ': ' + esc(d.title) + '</h2><span class="pill">' + esc(d.tier) + '</span></div><div id="drillpz"></div><div class="row" style="margin-top:12px"><button class="btn primary" id="nextdrill">Next drill</button><span class="small muted" id="whynext"></span></div></div>' +
      '<div><div class="card"><div class="stats"><div><b>' + m.score + '</b><span>score</span></div><div><b>' + m.streak + '</b><span>streak</span></div><div><b>' + m.best + '</b><span>best streak</span></div><div><b>' + solved + '/' + D.drills.length + '</b><span>solved</span></div></div>' +
      '<div class="bar" style="margin-top:10px"><i style="width:' + Math.round(100 * solved / D.drills.length) + '%"></i></div>' +
      '<p class="small muted" style="margin-bottom:0">First try +10, second +5, later +2. A missed drill comes back after two others; solved drills return at growing intervals.</p></div>' +
      '<div class="card"><h3>All drills</h3><div id="chips"></div><div class="row" style="margin-top:12px"><button class="btn danger" id="resetdrills">Reset progress</button></div></div></div></div>';
    var chips = $('#chips'), lastTier = null, box = null;
    D.drills.forEach(function (x, i) {
      if (x.tier !== lastTier) { chips.appendChild(el('div', 'tier', esc(x.tier))); box = el('div', 'chips'); chips.appendChild(box); lastTier = x.tier; }
      var r = m.drills[x.id], cls = '';
      if (r && r.seen) cls = !r.solved ? 'missed' : (r.box === 0 ? 'solved due' : 'solved');
      var b = el('button', cls + (i === curDrill ? ' on' : ''), String(i + 1)); b.title = x.title;
      b.onclick = function () { curDrill = i; renderDrills(); };
      box.appendChild(b);
    });
    drillDone = false;
    PuzzleView($('#drillpz'), d, function (first, gaveUp, tries) {
      var r = drec(d.id); r.seen++; m.tick++;
      if (gaveUp) { r.misses++; r.box = 0; r.due = m.tick + 2; m.streak = 0; }
      else {
        r.solved = true;
        if (first) { m.score += 10; m.streak++; m.best = Math.max(m.best, m.streak); r.due = m.tick + INTERVAL[Math.min(r.box, 3)]; r.box = Math.min(r.box + 1, 4); }
        else { m.score += tries === 1 ? 5 : 2; m.streak = 0; r.misses++; r.box = 0; r.due = m.tick + 2; }
      }
      save(); drillDone = true;
      var keep = host.querySelector('#drillpz'), nextBtn = $('#nextdrill');
      $('#whynext').textContent = first ? 'Streak ' + m.streak + '. This one returns later for review.' : 'This one will come back after two more drills.';
      host.querySelector('.stats').innerHTML = '<div><b>' + m.score + '</b><span>score</span></div><div><b>' + m.streak + '</b><span>streak</span></div><div><b>' + m.best + '</b><span>best streak</span></div><div><b>' + D.drills.filter(function (x) { return m.drills[x.id] && m.drills[x.id].solved; }).length + '/' + D.drills.length + '</b><span>solved</span></div>';
      if (keep && nextBtn) nextBtn.focus();
    });
    $('#nextdrill').onclick = function () { curDrill = pickNext(curDrill); renderDrills(); window.scrollTo(0, 0); };
    $('#resetdrills').onclick = function () {
      if (!window.confirm('Reset score, streak and all drill and lesson progress?')) return;
      mem = { drills: {}, lessons: {}, score: 0, streak: 0, best: 0, tick: 0 }; save(); curDrill = 0; renderDrills();
    };
  }

  /* ---------- REPLAY ---------- */
  var rp = { g: 0, k: 0, guess: false, timer: null, speed: 1200, fb: null, ghost: [], hits: 0, total: 0 };
  INIT.replay = function () { renderReplay(); };
  function stopAuto() { if (rp.timer) { clearInterval(rp.timer); rp.timer = null; } }
  function renderReplay() {
    var host = $('#tab-replay');
    if (!D.games.length) {
      stopAuto();
      host.innerHTML = '<div class="card"><h2>Expert games</h2><p>No expert games are bundled yet. Your own finished games live in the <b>Review</b> tab, where you can step through them with full analysis.</p><p><button class="btn primary" onclick="HexDojo.show(\'review\')">Open Review</button></p></div>';
      return;
    }
    var G = D.games[rp.g], g = G.game, n = g.size, total = g.moves.length;
    rp.k = Math.max(0, Math.min(rp.k, total));
    var pos = C.positionAt(g, rp.k), numbers = {}, lastIdx = null;
    pos.placed.forEach(function (p) { var q = C.parseCell(p.cell); numbers[q.r * n + q.c] = p.num; });
    if (pos.last) { var lp = C.parseCell(pos.last); lastIdx = lp.r * n + lp.c; }
    var over = rp.k === total, w = C.winner(pos.board, n), path = w ? C.winPath(pos.board, n, w) : null;
    var notes = (G.notes && G.notes.notes) || {}, cur = rp.k > 0 ? g.moves[rp.k - 1] : null;
    var note = rp.k === 0 ? (G.notes && G.notes.intro) || 'Start position. Press Next, or switch on guessing and predict each move before you see it.' : (notes[String(rp.k)] || (cur && cur.note) || '');
    var nextMv = rp.k < total ? g.moves[rp.k] : null, nextCol = rp.k % 2 === 0 ? 1 : 2;
    var title = (G.notes && G.notes.title) || (g.red + ' vs ' + g.blue);
    var html = '<div class="grid"><div class="card"><div class="row" style="justify-content:space-between"><h2>' + esc(title) + '</h2><span class="pill">' + n + 'x' + n + (g.swap ? ', swap rule' : ', no swap') + '</span></div>' +
      '<div class="row small"><span class="pill red">Red: ' + esc(g.red || 'Red') + '</span><span class="pill blue">Blue: ' + esc(g.blue || 'Blue') + '</span>' + (g.result ? '<span class="pill">Result: ' + esc(g.result) + ' wins</span>' : '<span class="pill">in progress</span>') + '</div>' +
      '<div id="rpboard" style="margin-top:8px"></div>' +
      '<div class="row" style="margin-top:8px;justify-content:center"><button class="btn" id="rpfirst" title="First">&#9198;</button><button class="btn" id="rpprev">&#9664; Prev</button><button class="btn primary" id="rpnext">Next &#9654;</button><button class="btn" id="rplast" title="Last">&#9197;</button><button class="btn' + (rp.timer ? ' on' : '') + '" id="rpauto">' + (rp.timer ? 'Pause' : 'Autoplay') + '</button>' +
      '<select id="rpspeed" title="Autoplay speed"><option value="2200">slow</option><option value="1200">normal</option><option value="500">fast</option></select></div></div>' +
      '<div><div class="card"><div class="row" style="justify-content:space-between"><h3>Move ' + rp.k + ' of ' + total + (cur ? ': ' + dot(rp.k % 2 === 1 ? 1 : 2) + ' <span class="cellname">' + esc(cur.m) + '</span>' : '') + '</h3>' +
      '<label class="row small"><input type="checkbox" id="rpguess"' + (rp.guess ? ' checked' : '') + '> Guess the next move</label></div>' +
      (rp.guess ? '<div class="fb' + (rp.fb ? ' ' + rp.fb.cls : '') + '">' + (rp.fb ? rp.fb.html : '') + (over ? ' End of game.' : ' Now predict move ' + (rp.k + 1) + ' for ' + dot(nextCol) + ' <b>' + CAP[nextCol] + '</b>: click a cell' + (g.swap && rp.k === 1 ? ' or press Swap' : '') + '.') + ' <span class="muted">Matched ' + rp.hits + ' of ' + rp.total + '.</span></div>' : '') +
      (g.swap && rp.k === 1 && rp.guess ? '<div class="row" style="margin-top:8px"><button class="btn" id="rpswap">Guess: Swap</button></div>' : '') +
      '<div class="note" style="margin-top:10px">' + (note ? esc(note) : '<span class="muted">No comment for this move.</span>') + '</div>' +
      (w && over ? '<div class="status win" style="margin-top:8px">' + CAP[w] + ' has connected and wins.</div>' : '') + '</div>' +
      '<div class="card"><h3>Moves</h3><div class="moves" id="rpmoves"></div></div>' +
      '<div class="card"><h3>Games</h3><div class="list" id="rpgames"></div></div></div></div>';
    host.innerHTML = html;
    mountBoard($('#rpboard'), { cols: n, rows: n, board: pos.board, edges: { top: 'red', bottom: 'red', left: 'blue', right: 'blue' }, numbers: numbers, last: lastIdx, path: over ? path : null, clickable: rp.guess && !over, ghost: rp.ghost },
      rp.guess && !over ? function (cell) { var q = C.parseCell(cell); if (pos.board[q.r * n + q.c] === 0) guess(cell); } : null);
    $('#rpspeed').value = String(rp.speed);
    var mv = $('#rpmoves');
    g.moves.forEach(function (x, i) {
      var b = el('button', (i % 2 === 0 ? 'red' : 'blue') + (i + 1 === rp.k ? ' on' : '') + (rp.guess && i >= rp.k ? ' hid' : ''), (i + 1) + '.' + esc(x.m));
      b.onclick = function () { go(i + 1); }; mv.appendChild(b);
    });
    var gl = $('#rpgames');
    D.games.forEach(function (x, i) {
      var b = el('button', i === rp.g ? 'on' : '', '<span class="n">' + (i + 1) + '</span><span>' + esc((x.notes && x.notes.title) || (x.game.red + ' vs ' + x.game.blue)) + '<br><span class="small muted">' + x.game.size + 'x' + x.game.size + ', ' + x.game.moves.length + ' moves</span></span>');
      b.onclick = function () { stopAuto(); rp.g = i; rp.k = 0; rp.fb = null; rp.ghost = []; rp.hits = 0; rp.total = 0; renderReplay(); }; gl.appendChild(b);
    });
    function go(k) { rp.k = k; rp.fb = null; rp.ghost = []; renderReplay(); }
    function guess(cell) {
      var real = nextMv.m; rp.total++;
      if (cell === real) { rp.hits++; rp.fb = { cls: 'good', html: '<b>Matched the expert:</b> <span class="cellname">' + esc(real) + '</span>.' }; rp.ghost = []; }
      else {
        rp.fb = { cls: 'bad', html: 'You chose <span class="cellname">' + esc(cell) + '</span>; the expert played <span class="cellname">' + esc(real) + '</span>. Read the comment and ask what the expert saw.' };
        rp.ghost = cell === 'swap' || real === 'swap' ? [] : [{ cell: cell, colour: nextCol, label: '?' }];
      }
      rp.k++; renderReplay();
    }
    $('#rpfirst').onclick = function () { stopAuto(); go(0); };
    $('#rpprev').onclick = function () { stopAuto(); go(rp.k - 1); };
    $('#rpnext').onclick = function () { stopAuto(); go(rp.k + 1); };
    $('#rplast').onclick = function () { stopAuto(); go(total); };
    $('#rpspeed').onchange = function () { rp.speed = +this.value; if (rp.timer) { stopAuto(); startAuto(); } };
    $('#rpguess').onchange = function () { rp.guess = this.checked; rp.fb = null; rp.ghost = []; rp.hits = 0; rp.total = 0; stopAuto(); renderReplay(); };
    if ($('#rpswap')) $('#rpswap').onclick = function () { guess('swap'); };
    function startAuto() { rp.timer = setInterval(function () { if (rp.k >= D.games[rp.g].game.moves.length || !$('#tab-replay').classList.contains('on')) { stopAuto(); renderReplay(); return; } rp.k++; rp.fb = null; rp.ghost = []; renderReplay(); }, rp.speed); }
    $('#rpauto').onclick = function () { if (rp.timer) stopAuto(); else { if (rp.k >= total) rp.k = 0; rp.guess = false; startAuto(); } renderReplay(); };
  }

  /* ---------- search runner: Web Worker from an inline Blob, with a time-sliced fallback ---------- */
  var Runner = (function () {
    var worker = null, jobId = 0, cb = {}, mode = 'worker', timer = null;
    var glue = 'var __chunk=400;onmessage=function(e){var j=e.data,s=new HexCore.Search(Int8Array.from(j.board),j.n,j.toMove),done=0;' +
      'while(done<j.sims){var k=Math.min(__chunk,j.sims-done);s.run(k);done+=k;if(done%2000<__chunk)postMessage({id:j.id,progress:done/j.sims});}' +
      'postMessage({id:j.id,result:s.result().slice(0,12)});};';
    function spawn() {
      try {
        var src = document.getElementById('core-js').textContent + '\n' + glue;
        var url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
        worker = new Worker(url);
        worker.onmessage = function (e) { var m = e.data, c = cb[m.id]; if (!c) return; if (m.result) { delete cb[m.id]; c.done(m.result); } else if (c.progress) c.progress(m.progress); };
        worker.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); mode = 'slice'; worker = null; var pend = cb; cb = {}; for (var id in pend) sliced(pend[id].job, pend[id].progress, pend[id].done); };
      } catch (err) { mode = 'slice'; worker = null; }
    }
    function sliced(job, progress, done) {
      var s = new C.Search(Int8Array.from(job.board), job.n, job.toMove), n = 0, id = job.id;
      (function step() {
        if (id !== jobId) return;
        var t0 = Date.now();
        while (n < job.sims && Date.now() - t0 < 25) { var k = Math.min(100, job.sims - n); s.run(k); n += k; }
        if (progress) progress(n / job.sims);
        if (n >= job.sims) done(s.result().slice(0, 12)); else timer = setTimeout(step, 0);
      })();
    }
    return {
      mode: function () { return mode; },
      cancel: function () { jobId++; cb = {}; if (timer) clearTimeout(timer); if (worker) { worker.terminate(); worker = null; } },
      run: function (board, n, toMove, sims, progress, done) {
        this.cancel();
        var job = { id: jobId, board: Array.prototype.slice.call(board), n: n, toMove: toMove, sims: sims };
        if (mode === 'worker' && !worker) spawn();
        if (mode === 'worker' && worker) { cb[job.id] = { job: job, progress: progress, done: done }; worker.postMessage(job); }
        else sliced(job, progress, done);
      }
    };
  })();

  /* ---------- PLAY ---------- */
  var LEVELS = [{ name: 'Beginner', sims: 300 }, { name: 'Club', sims: 2500 }, { name: 'Strong', sims: 12000 }, { name: 'Expert', sims: 40000 }];
  var FAIR = { 5: ['a3', 'b2', 'e3', 'd4'], 7: ['a3', 'b2', 'g5', 'f6', 'a5'], 9: ['a3', 'b2', 'i7', 'h8', 'c2'], 11: ['a3', 'c2', 'i10', 'k9', 'a10', 'k2'] };
  var pl = { g: null, human: 1, level: 1, thinking: false, hint: null, msg: '', est: null, progress: 0 };
  INIT.play = function () {
    $('#tab-play').innerHTML = '<div class="grid"><div class="card"><div class="status" id="plstatus"></div><div class="bar" style="margin:6px 0 8px"><i id="plbar"></i></div><div id="plboard"></div>' +
      '<div class="row" style="margin-top:10px;justify-content:center"><button class="btn" id="plundo">Undo</button><button class="btn" id="plhint">Hint</button><button class="btn" id="plswap" style="display:none">Swap</button><button class="btn primary" id="plnew">New game</button></div>' +
      '<div class="small muted" id="plinfo" style="margin-top:8px;text-align:center"></div></div>' +
      '<div><div class="card"><h3>Game settings</h3><div class="row">' +
      '<label class="f">Board<select id="plsize"><option value="5">5 x 5</option><option value="7" selected>7 x 7</option><option value="9">9 x 9</option><option value="11">11 x 11</option></select></label>' +
      '<label class="f">You play<select id="plcol"><option value="1">Red (moves first)</option><option value="2">Blue (second)</option></select></label>' +
      '<label class="f">Swap rule<select id="plswaprule"><option value="0">off</option><option value="1">on</option></select></label>' +
      '<label class="f">Bot level<select id="pllevel">' + LEVELS.map(function (l, i) { return '<option value="' + i + '"' + (i === 1 ? ' selected' : '') + '>' + l.name + ' (' + l.sims.toLocaleString() + ' simulations)</option>'; }).join('') + '</select></label></div>' +
      '<p class="small muted" style="margin-bottom:0">Changes apply when you press New game. <span class="r">Red</span> links top and bottom; <span class="b">Blue</span> links left and right. With the swap rule on, Blue may answer the first move by swapping: the red stone is replaced by a blue stone on the mirrored cell.</p></div>' +
      '<div class="card"><h3>Coach at the board</h3><p class="small" id="plcoach"></p><ol class="small" style="padding-left:18px;margin:0"><li>Anything forced?</li><li>My weakest link, their weakest link?</li><li>Ladders and escapes?</li></ol><div class="row" style="margin-top:8px"><button class="btn" id="plcard">Open the coach card</button></div></div></div></div>';
    $('#plnew').onclick = newGame; $('#plundo').onclick = undo; $('#plhint').onclick = hint; $('#plswap').onclick = function () { humanMove('swap'); };
    $('#plcard').onclick = openCoach;
    newGame();
  };
  function plPos() { return C.positionAt(pl.g); }
  function newGame() {
    Runner.cancel(); pl.token = (pl.token || 0) + 1;
    pl.g = { size: +$('#plsize').value, swap: $('#plswaprule').value === '1', moves: [] };
    pl.human = +$('#plcol').value; pl.level = +$('#pllevel').value; pl.thinking = false; pl.hint = null; pl.est = null; pl.msg = ''; pl.progress = 0;
    renderPlay(); if (plPos().toMove !== pl.human) botMove();
  }
  function renderPlay() {
    var g = pl.g, n = g.size, pos = plPos(), w = C.winner(pos.board, n), numbers = {}, lastIdx = null;
    pos.placed.forEach(function (p) { var q = C.parseCell(p.cell); numbers[q.r * n + q.c] = p.num; });
    if (pos.last) { var lp = C.parseCell(pos.last); lastIdx = lp.r * n + lp.c; }
    var myTurn = !w && !pl.thinking && pos.toMove === pl.human;
    mountBoard($('#plboard'), { cols: n, rows: n, board: pos.board, edges: { top: 'red', bottom: 'red', left: 'blue', right: 'blue' }, numbers: numbers, last: lastIdx, path: w ? C.winPath(pos.board, n, w) : null, hint: myTurn ? pl.hint : null, clickable: myTurn }, myTurn ? humanMove : null);
    var s = $('#plstatus'); s.className = 'status' + (w ? ' win' : '');
    if (w) s.innerHTML = dot(w) + ' ' + CAP[w] + ' wins' + (w === pl.human ? '. Well played: the winning chain is ringed in gold.' : '. Replay it with Undo and find where a link broke.');
    else if (pl.thinking) s.innerHTML = dot(pos.toMove) + ' Bot is thinking...';
    else s.innerHTML = dot(pos.toMove) + ' Your move (' + CAP[pl.human] + ', ' + (pl.human === 1 ? 'top to bottom' : 'left to right') + ')';
    $('#plbar').style.width = (pl.thinking ? Math.round(pl.progress * 100) : 0) + '%';
    $('#plswap').style.display = myTurn && g.swap && g.moves.length === 1 ? '' : 'none';
    $('#plundo').disabled = !g.moves.some(function (x, i) { return (i % 2 === 0 ? 1 : 2) === pl.human; });
    $('#plhint').disabled = !myTurn;
    $('#plinfo').innerHTML = (pl.msg || '') + (g.moves.length ? ' Moves: ' + g.moves.map(function (x, i) { return (i + 1) + '.' + x.m; }).join(' ') : '');
    $('#plcoach').innerHTML = pl.est !== null ? 'The bot rates its own winning chances at about <b>' + Math.round(pl.est * 100) + '%</b> after its last move. Treat it as a rough signal: above 70% means one of your links is in trouble.' : 'Before each move, run the first three questions of the checklist:';
  }
  function humanMove(mv) {
    if (pl.thinking) return;
    var pos = plPos(); if (pos.toMove !== pl.human) return;
    var why = C.illegalReason(pl.g, mv); if (why) { pl.msg = why; renderPlay(); return; }
    pl.g.moves.push({ m: mv, by: NAME[pl.human] }); pl.hint = null; pl.msg = mv === 'swap' ? 'You swapped: the first stone is now yours, mirrored.' : '';
    renderPlay();
    if (!C.winner(plPos().board, pl.g.size)) botMove();
  }
  function botPlay(mv, est, msg) { pl.g.moves.push({ m: mv, by: NAME[3 - pl.human] }); pl.thinking = false; pl.est = est; pl.msg = msg || ''; renderPlay(); }
  function botMove() {
    var g = pl.g, n = g.size, pos = plPos(), bot = pos.toMove, sims = LEVELS[pl.level].sims;
    pl.thinking = true; pl.progress = 0; pl.hint = null; renderPlay();
    var tok = pl.token, later = function (fn) { setTimeout(function () { if (tok === pl.token) fn(); }, 250); };
    if (g.moves.length === 0) {
      // opening: centre without swap; a modest edge-side stone when the opponent may swap
      var mv = C.cellName((n - 1) / 2, (n - 1) / 2);
      if (g.swap) { var f = FAIR[n]; mv = f[Math.floor(Math.random() * f.length)]; }
      return later(function () { botPlay(mv, null, g.swap ? 'The bot opens modestly because you may swap.' : 'Without the swap rule the bot takes the centre.'); });
    }
    var win = C.instantWin(pos.board, n, bot);
    if (win >= 0) return later(function () { botPlay(C.cellName(win % n, (win - win % n) / n), 1, ''); });
    var block = C.instantWin(pos.board, n, 3 - bot);
    if (block >= 0) return later(function () { botPlay(C.cellName(block % n, (block - block % n) / n), null, ''); });
    Runner.run(pos.board, n, bot, sims, function (p) { pl.progress = p; var bar = $('#plbar'); if (bar) bar.style.width = Math.round(p * 100) + '%'; }, function (res) {
      var best = res[0];
      if (g.swap && g.moves.length === 1 && best.winrate < 0.5) return botPlay('swap', 1 - best.winrate, 'The bot swapped: it judged your opening too strong. Your stone is now blue on the mirrored cell, and you still play Red.');
      if (pl.level === 0 && res.length > 2 && Math.random() < 0.3) best = res[1 + Math.floor(Math.random() * 2)]; // the beginner bot sometimes slips
      botPlay(best.cell, best.winrate, '');
    });
  }
  function undo() {
    Runner.cancel(); pl.token = (pl.token || 0) + 1; pl.thinking = false; pl.hint = null; pl.est = null; pl.msg = '';
    var g = pl.g;
    while (g.moves.length && (g.moves.length % 2 === 1 ? 1 : 2) !== pl.human) g.moves.pop(); // drop bot replies
    if (g.moves.length) g.moves.pop(); // drop my last move
    renderPlay(); if (plPos().toMove !== pl.human) botMove();
  }
  function hint() {
    var g = pl.g, n = g.size, pos = plPos(); if (pos.toMove !== pl.human || pl.thinking) return;
    var win = C.instantWin(pos.board, n, pl.human);
    if (win >= 0) { pl.hint = win; pl.msg = 'Hint: one move finishes the game.'; return renderPlay(); }
    var block = C.instantWin(pos.board, n, 3 - pl.human);
    if (block >= 0) { pl.hint = block; pl.msg = 'Hint: this is forced; the opponent wins there next move.'; return renderPlay(); }
    pl.msg = 'Coach is reading the position...'; $('#plhint').disabled = true; $('#plinfo').textContent = pl.msg;
    var mine = g.moves.length;
    Runner.run(pos.board, n, pl.human, Math.max(8000, LEVELS[pl.level].sims), function (p) { var bar = $('#plbar'); if (bar) bar.style.width = Math.round(p * 100) + '%'; }, function (res) {
      if (pl.g !== g || g.moves.length !== mine) return;
      pl.hint = res[0].idx;
      pl.msg = 'Hint: <b>' + res[0].cell + '</b> (dashed ring), about ' + Math.round(res[0].winrate * 100) + '% for you in the simulations.' + (res[1] ? ' Second choice: ' + res[1].cell + '.' : '') + ' Before you play it, name the link it builds or breaks.';
      renderPlay();
    });
  }

  /* ---------- COACH CARD ---------- */
  function coachHTML() {
    var K = D.coach, h = '<h3>Seven questions before every move</h3><p class="small muted">Run them in order and stop at the first one that produces a move.</p><ol class="seven">';
    K.seven.forEach(function (q) { h += '<li>' + q[0] + '<small>' + q[1] + '</small></li>'; });
    h += '</ol><h3 style="margin-top:16px">Cheat sheet: think in links, not stones</h3><div class="sheet">';
    K.sheet.forEach(function (bx) { h += '<div class="box"><h4>' + bx[0] + '</h4><ul>' + bx[1].map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></div>'; });
    h += '</div><h3 style="margin-top:16px">Patterns to know by sight</h3><div class="minis">';
    K.minis.forEach(function (mn) { var B = specBoard(mn); h += '<figure>' + boardSVG({ cols: B.cols, rows: B.rows, board: B.board, edges: B.edges, marks: mn.marks, shade: mn.shade, links: mn.links, coords: false, scale: 0.8 }) + '<figcaption>' + mn.caption + '</figcaption></figure>'; });
    h += '</div><h3 style="margin-top:16px">Edge templates: how much room a lone stone needs</h3><table class="t"><tr><th>Row from your edge</th><th>Free edge cells needed</th><th>Name</th></tr>';
    K.widths.forEach(function (x) { h += '<tr><td>' + x[0] + '</td><td>' + x[1] + '</td><td>' + x[2] + '</td></tr>'; });
    return h + '</table>';
  }
  INIT.coach = function () { $('#tab-coach').innerHTML = '<div class="card">' + coachHTML() + '</div>'; };
  function openCoach() {
    var d = $('#coachdlg'); $('#coachbody').innerHTML = coachHTML();
    if (d.showModal) d.showModal(); else show('coach');
  }

  /* ---------- boot ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('nav.tabs button').forEach(function (b) { tabs.push(b.getAttribute('data-tab')); b.onclick = function () { show(b.getAttribute('data-tab')); }; });
    $('#fab').onclick = openCoach;
    $('#coachclose').onclick = function () { $('#coachdlg').close(); };
    $('#coachdlg').addEventListener('click', function (e) { if (e.target === this) this.close(); });
    window.addEventListener('hashchange', function () {
      var h = (location.hash || '').slice(1);
      if (h.indexOf('join=') === 0) { location.reload(); return; }   /* the Arena reads #join= on load */
      if (tabs.indexOf(h) >= 0 && h !== current) show(h);
    });
    var start = (location.hash || '').slice(1);
    show(tabs.indexOf(start) >= 0 ? start : (tabs.indexOf('arena') >= 0 ? 'arena' : 'learn'));
  });
  window.HexDojo = { boardSVG: boardSVG, Runner: Runner, show: show, api: API };
})();
