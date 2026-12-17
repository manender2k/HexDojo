/* HexFx: game-feel effects for the board (victory, defeat, small moments, idle life).
   Depends on HexBoard (board.js) for geometry; HexCore is optional (cell names).
   Everything is drawn on one overlay (an SVG plus a canvas for shards) that sits over the host's svg.board,
   uses the board's own viewBox, never takes pointer events, and follows the board when it is re-rendered.

   HexFx.victory(host, { size, winPath:[idx], winner:1|2, mover, moves, last, flawless, comeback }) -> Promise
   HexFx.defeat(host,  { size, winPath:[idx], winner:1|2, loserStones:[idx], moves, last })        -> Promise
   HexFx.moment(host,  { kind:'brilliant'|'comeback'|'turn'|'swap', cell, colour, size })          -> Promise
   HexFx.ambient(host, { on, toMove:1|2, last })                                                    -> void
   HexFx.cancel(host)                                                                                -> void
   (cell / last accept a board index or a cell name such as "c3"; colour accepts 1|2|'red'|'blue') */
(function () {
  'use strict';
  var noop = function () {}, done = function () { return Promise.resolve(); };
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    var stub = { victory: done, defeat: done, moment: done, ambient: noop, cancel: noop, reduced: function () { return true; } };
    if (typeof module !== 'undefined' && module.exports) module.exports = stub;
    return;
  }
  var NS = 'http://www.w3.org/2000/svg', uid = 0;
  var G = (window.HexBoard && window.HexBoard.geom) || { S: 30, W: Math.sqrt(3) * 30, x: function (c, r) { return Math.sqrt(3) * 15 + Math.sqrt(3) * 30 * (c + r / 2); }, y: function (c, r) { return 30 + 45 * r; } };
  var S = G.S, W = G.W;
  var now = function () { return (window.performance && performance.now) ? performance.now() : Date.now(); };
  function reduced() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }

  /* ---------- small helpers ---------- */
  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function rgb(s, fb) {
    s = String(s || '').trim(); var m;
    if ((m = /^#([0-9a-f]{3})$/i.exec(s))) return [0, 1, 2].map(function (i) { return parseInt(m[1][i] + m[1][i], 16); });
    if ((m = /^#([0-9a-f]{6})/i.exec(s))) return [0, 2, 4].map(function (i) { return parseInt(m[1].substr(i, 2), 16); });
    if ((m = /rgba?\(([^)]+)\)/i.exec(s))) return m[1].split(/[ ,/]+/).slice(0, 3).map(Number);
    return fb ? rgb(fb) : [128, 128, 128];
  }
  var css = function (c, a) { return a === undefined ? 'rgb(' + c.map(Math.round).join(',') + ')' : 'rgba(' + c.map(Math.round).join(',') + ',' + a + ')'; };
  var mix = function (a, b, t) { return [0, 1, 2].map(function (i) { return a[i] + (b[i] - a[i]) * t; }); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  function colourNum(c) { return c === 2 || c === 'blue' ? 2 : c === 1 || c === 'red' ? 1 : 0; }
  function cellIdx(cell, n) {
    if (cell === undefined || cell === null || cell === '') return -1;
    if (typeof cell === 'number') return cell;
    if (typeof cell === 'object' && cell.m) cell = cell.m;
    var m = /^([a-z])(\d{1,2})$/.exec(String(cell).trim().toLowerCase()); if (!m || !n) return -1;
    var c = 'abcdefghijklmnopqrstuvwxyz'.indexOf(m[1]), r = parseInt(m[2], 10) - 1;
    return c < n && r < n ? r * n + c : -1;
  }
  var cxy = function (i, n) { var c = i % n, r = (i - c) / n; return [G.x(c, r), G.y(c, r)]; };
  function lastMove(o, n) {
    if (o.last !== undefined && o.last !== null) return cellIdx(o.last, n);
    var mv = o.moves || [];
    for (var k = mv.length - 1; k >= 0; k--) { var m = mv[k] && mv[k].m !== undefined ? mv[k].m : mv[k]; if (m && m !== 'swap' && m !== 'resign') return cellIdx(m, n); }
    return -1;
  }
  function hexPts(x, y, R) {
    var p = [];
    for (var k = 0; k < 6; k++) { var a = (-90 + 60 * k) * Math.PI / 180; p.push((x + R * Math.cos(a)).toFixed(1) + ',' + (y + R * Math.sin(a)).toFixed(1)); }
    return p.join(' ');
  }
  // Web Animations with a graceful fallback (jump to the end state)
  function anim(st, node, frames, o, keep) {
    if (!node) return null;
    if (node.animate) {
      try {
        var a = node.animate(frames, { duration: o.duration, delay: o.delay || 0, easing: o.easing || 'cubic-bezier(.2,.7,.2,1)', fill: o.fill || 'both', iterations: o.iterations || 1 });
        if (keep) st.stoneAnims.push(a);
        return a;
      } catch (e) { /* fall through */ }
    }
    var last = frames[frames.length - 1]; for (var k in last) if (k !== 'offset') try { node.style[k] = last[k]; } catch (e2) { /* ignore */ }
    return null;
  }

  /* ---------- per-board state and the overlay ---------- */
  function state(host, create) {
    var st = host && host.__hexfx;
    if (st && st.alive) return st;
    if (!create || !host || !host.parentNode) return null;
    st = host.__hexfx = { host: host, alive: true, id: ++uid, timers: [], tasks: [], raf: 0, stoneAnims: [], shards: [], painters: [], fire: [], busy: 0, persist: null, amb: null, resolvers: [], board: null, n: 0 };
    var layer = st.layer = document.createElement('div');
    layer.className = 'fx-layer'; layer.setAttribute('aria-hidden', 'true');
    st.svg = el('svg', { 'class': 'fx-svg', focusable: 'false' }, null);
    layer.appendChild(st.svg);
    st.defs = el('defs', {}, st.svg);
    var g1 = el('radialGradient', { id: 'fx-lit-' + st.id, cx: '38%', cy: '34%', r: '70%' }, st.defs);
    el('stop', { offset: '0', 'stop-color': '#fff', 'stop-opacity': '.62' }, g1);
    el('stop', { offset: '.45', 'stop-color': '#fff', 'stop-opacity': '.16' }, g1);
    el('stop', { offset: '1', 'stop-color': '#fff', 'stop-opacity': '0' }, g1);
    st.vigGrad = el('radialGradient', { id: 'fx-vig-' + st.id, gradientUnits: 'userSpaceOnUse' }, st.defs);
    st.vigStops = [el('stop', { offset: '0', 'stop-opacity': '0' }, st.vigGrad), el('stop', { offset: '.55', 'stop-opacity': '0' }, st.vigGrad), el('stop', { offset: '1', 'stop-opacity': '1' }, st.vigGrad)];
    st.gAmb = el('g', { 'class': 'fx-amb' }, st.svg);
    st.gMain = el('g', { 'class': 'fx-main' }, st.svg);
    st.gMo = el('g', { 'class': 'fx-mo' }, st.svg);
    st.cv = document.createElement('canvas'); st.cv.className = 'fx-cv';
    layer.appendChild(st.cv);
    host.parentNode.insertBefore(layer, host.nextSibling);
    st.sched = function () { if (st.syncQ) return; st.syncQ = true; (window.requestAnimationFrame || setTimeout)(function () { st.syncQ = false; if (st.alive) sync(st); }); };
    if (window.MutationObserver) { st.mo = new MutationObserver(function () { if (st.alive) sync(st); }); st.mo.observe(host, { childList: true, subtree: true }); }
    if (window.ResizeObserver) { st.ro = new ResizeObserver(st.sched); st.ro.observe(host); }
    window.addEventListener('resize', st.sched);
    st.onVis = function () { layer.classList.toggle('fx-paused', document.hidden); };
    document.addEventListener('visibilitychange', st.onVis); st.onVis();
    sync(st);
    return st;
  }
  function boardOf(host) { return host.querySelector('svg.board'); }
  function readColours(st) {
    var cs = getComputedStyle(st.host), t = function (n, fb) { return rgb(cs.getPropertyValue(n), fb); };
    var bg = t('--bg', '#f5f2eb'), dark = (bg[0] * 0.3 + bg[1] * 0.59 + bg[2] * 0.11) < 110;
    st.col = { 1: t('--red', '#c8382c'), 2: t('--blue', '#2a5fb0'), gold: t('--gold', '#9a7420'), ink: t('--ink', '#23211d'), bg: bg,
      grey: t('--cell-line', '#9b937f'), cell: t('--cell', '#fbf8f1'), dark: dark };
    st.col.light = dark ? [255, 236, 190] : [255, 246, 220];
  }
  function sync(st) {
    var host = st.host;
    if (!host.isConnected || !st.layer.isConnected) { destroy(st); return; }
    var b = boardOf(host);
    if (!b) { st.layer.style.display = 'none'; return; }
    st.layer.style.display = '';
    var changed = b !== st.board;
    if (changed) {
      st.board = b; readColours(st);
      var vb = (b.getAttribute('viewBox') || '0 0 100 100').split(/[ ,]+/).map(Number);
      st.vb = vb; st.svg.setAttribute('viewBox', vb.join(' '));
      st.svg.setAttribute('preserveAspectRatio', b.getAttribute('preserveAspectRatio') || 'xMidYMid meet');
      if (!st.n) st.n = Math.round(Math.sqrt(b.querySelectorAll('.cell').length)) || 0;
    }
    // position the layer over the board svg, relative to the layer's containing block
    var r = b.getBoundingClientRect(), op = st.layer.offsetParent, L, T;
    if (!op || (op === document.body && getComputedStyle(op).position === 'static')) { L = r.left + window.pageXOffset; T = r.top + window.pageYOffset; }
    else { var pr = op.getBoundingClientRect(); L = r.left - pr.left - op.clientLeft + op.scrollLeft; T = r.top - pr.top - op.clientTop + op.scrollTop; }
    var s = st.layer.style; s.left = L + 'px'; s.top = T + 'px'; s.width = r.width + 'px'; s.height = r.height + 'px';
    canvasMap(st, r);
    if (changed) {
      if (st.persist && !st.persist(b)) clearPersist(st);
      if (st.amb) drawAmbient(st);
    }
  }
  // the shard canvas is fixed to the viewport (so shards can fly past the board without creating scrollbars)
  function canvasMap(st, r) {
    r = r || (st.board && st.board.getBoundingClientRect()); if (!r || !st.vb) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1), vw = window.innerWidth || 800, vh = window.innerHeight || 600;
    if (st.cv.width !== Math.round(vw * dpr) || st.cv.height !== Math.round(vh * dpr)) { st.cv.width = Math.round(vw * dpr); st.cv.height = Math.round(vh * dpr); }
    var vb = st.vb, k = Math.min(r.width / vb[2], r.height / vb[3]) || 1, cr = st.cv.getBoundingClientRect(); // (cr is 0,0 unless an ancestor is transformed)
    st.map = [dpr * k, dpr * (r.left - cr.left + (r.width - vb[2] * k) / 2 - vb[0] * k), dpr * (r.top - cr.top + (r.height - vb[3] * k) / 2 - vb[1] * k)];
    // everything on the canvas is clipped to the board (plus a small margin), so nothing paints over a sidebar
    var M = 12; st.clip = [dpr * (r.left - cr.left - M), dpr * (r.top - cr.top - M), dpr * (r.width + 2 * M), dpr * (r.height + 2 * M)]; st.dpr = dpr;
  }
  function clearPersist(st) {
    st.persist = null;
    while (st.gMain.firstChild) st.gMain.removeChild(st.gMain.firstChild);
  }
  function destroy(st) {
    if (!st || !st.alive) return;
    st.alive = false;
    st.timers.forEach(clearTimeout); st.timers = [];
    if (st.raf) (window.cancelAnimationFrame || clearTimeout)(st.raf);
    st.stoneAnims.forEach(function (a) { try { a.cancel(); } catch (e) { /* ignore */ } }); st.stoneAnims = [];
    if (st.restore) st.restore.forEach(function (f) { try { f(); } catch (e) { /* ignore */ } });
    if (st.mo) st.mo.disconnect(); if (st.ro) st.ro.disconnect();
    window.removeEventListener('resize', st.sched); document.removeEventListener('visibilitychange', st.onVis);
    if (st.layer.parentNode) st.layer.parentNode.removeChild(st.layer);
    st.resolvers.forEach(function (f) { f(); }); st.resolvers = [];
    if (st.host.__hexfx === st) st.host.__hexfx = null;
  }
  function idleCheck(st) { if (st.alive && !st.busy && !st.persist && !st.amb && !st.tasks.length && !st.shards.length && !st.painters.length && !st.fire.length) destroy(st); }
  function later(st, ms, f) { var id = setTimeout(function () { st.timers = st.timers.filter(function (x) { return x !== id; }); if (st.alive) f(); }, ms); st.timers.push(id); return id; }
  // one rAF loop per board: runs tasks (fn(t) -> true while alive), then one canvas pass (painters, fire, shards)
  function kick(st) { if (!st.raf) st.raf = (window.requestAnimationFrame || setTimeout)(function loop(t) { tick(st, t || now()); }); }
  function addTask(st, fn) { st.tasks.push(fn); kick(st); }
  function addPainter(st, fn) { st.painters.push(fn); kick(st); }
  function tick(st, t) {
    st.raf = 0; if (!st.alive) return;
    if (!st.host.isConnected) { destroy(st); return; }
    st.tasks = st.tasks.filter(function (f) { try { return f(t); } catch (e) { return false; } });
    drawCanvas(st, t);
    if (st.tasks.length || st.shards.length || st.painters.length || st.fire.length || st.cvDirty) kick(st);
    else idleCheck(st);
  }
  // a timed effect that keeps the overlay alive until it ends; returns a Promise resolved at `ms`
  function effect(st, ms) {
    st.busy++;
    return new Promise(function (res) {
      var fin = function () { if (fin.d) return; fin.d = true; st.busy = Math.max(0, st.busy - 1); st.resolvers = st.resolvers.filter(function (x) { return x !== fin; }); res(); later(st, 60, function () { idleCheck(st); }); };
      st.resolvers.push(fin);
      later(st, ms, fin);
    });
  }

  /* ---------- the canvas pass (viewBox units, clipped to the board) ---------- */
  function drawCanvas(st, t) {
    var need = st.painters.length || st.shards.length || st.fire.length;
    if (!need && !st.cvDirty) return;
    canvasMap(st); if (!st.map) return;
    var ctx = st.ctx || (st.ctx = st.cv.getContext && st.cv.getContext('2d'));
    if (!ctx) { st.shards = []; st.painters = []; st.fire = []; return; }
    var dt = Math.min(0.05, ((t - (st.lastT || t)) / 1000)) || 0.016; st.lastT = t;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, st.cv.width, st.cv.height);
    if (!need) { st.cvDirty = false; st.lastT = 0; return; }
    st.cvDirty = true;
    ctx.save();
    if (st.clip) { ctx.beginPath(); ctx.rect(st.clip[0], st.clip[1], st.clip[2], st.clip[3]); ctx.clip(); }
    var m = st.map; ctx.setTransform(m[0], 0, 0, m[0], m[1], m[2]);
    st.painters = st.painters.filter(function (f) {
      ctx.save(); var alive = false;
      try { alive = f(t, ctx, dt); } catch (e) { if (window.console) console.error(e); }
      ctx.restore(); return alive;
    });
    drawFire(st, ctx, t, dt);
    drawShards(st, ctx, t, dt);
    ctx.restore();
  }

  /* ---------- shards (canvas, in viewBox units) ---------- */
  function burst(st, x, y, count, o) {
    if (reduced() || !st.cv.getContext) return;
    var t0 = now() + (o.delay || 0);
    for (var i = 0; i < count; i++) {
      var a = (o.angle !== undefined ? o.angle : -Math.PI / 2) + (Math.random() - 0.5) * (o.spread || Math.PI * 2);
      var v = (o.speed || 160) * (0.35 + Math.random() * 0.65);
      var c = Math.random() < (o.gold || 0.3) ? st.col.gold : Math.random() < 0.12 ? st.col.light : o.colour;
      st.shards.push({ x: x + (Math.random() - 0.5) * 8, y: y + (Math.random() - 0.5) * 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.lift || 30),
        t0: t0 + Math.random() * (o.jitter || 80), life: (o.life || 1900) * (0.7 + Math.random() * 0.55), r: (o.size || 3.2) * (0.6 + Math.random() * 0.7),
        rot: Math.random() * 6.3, vr: (Math.random() - 0.5) * 7, ph: Math.random() * 6.3, vp: 3 + Math.random() * 6, c: css(c), lt: Date.now() });
    }
    kick(st);
  }
  function drawShards(st, ctx, t, dt) {
    if (!st.shards.length) return;
    var drag = Math.exp(-2.4 * dt);
    st.shards = st.shards.filter(function (p) {
      var a = t - p.t0; if (a < 0) return true; if (a > p.life) return false;
      p.vx *= drag; p.vy = p.vy * drag + 62 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.ph += p.vp * dt;
      var f = a / p.life, al = f < 0.08 ? f / 0.08 : f > 0.5 ? Math.pow((1 - f) / 0.5, 1.4) : 1;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, 0.25 + 0.75 * Math.abs(Math.cos(p.ph)));
      ctx.globalAlpha = al * 0.92; ctx.fillStyle = p.c; ctx.beginPath();
      for (var k = 0; k < 6; k++) { var an = k * Math.PI / 3; if (k) ctx.lineTo(p.r * Math.cos(an), p.r * Math.sin(an)); else ctx.moveTo(p.r, 0); }
      ctx.closePath(); ctx.fill(); ctx.restore();
      return true;
    });
  }

  /* ---------- fire and embers (canvas sprites) ---------- */
  var SPR = {};
  function sprite(c) {
    var key = c.map(Math.round).join(','); if (SPR[key]) return SPR[key];
    var cv = document.createElement('canvas'); cv.width = cv.height = 64;
    var x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, css(c, 1)); g.addColorStop(0.3, css(c, 0.7)); g.addColorStop(0.65, css(c, 0.18)); g.addColorStop(1, css(c, 0));
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return (SPR[key] = cv);
  }
  var FIRE = { core: [255, 250, 226], gold: [255, 206, 96], orange: [255, 138, 44], red: [196, 54, 26] };
  // p: { x, y, vx, vy, life(ms), r0, r1, kind:'fire'|'ember', delay }
  function flame(st, p) { p.t0 = now() + (p.delay || 0); p.ph = Math.random() * 6.3; st.fire.push(p); kick(st); }
  function drawFire(st, ctx, t, dt) {
    if (!st.fire.length) return;
    var dark = st.col.dark, born = [];
    ctx.save(); ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    st.fire = st.fire.filter(function (p) {
      var a = t - p.t0; if (a < 0) return true;
      if (a > p.life) { if (p.kind === 'fire' && Math.random() < 0.1) born.push(p); return false; }
      var f = a / p.life;
      if (p.kind === 'fire') {
        var drag = Math.exp(-2.3 * dt); p.vx *= drag; p.vy *= drag; p.x += p.vx * dt; p.y += p.vy * dt;
        var c = f < 0.1 ? FIRE.core : f < 0.38 ? FIRE.gold : f < 0.7 ? FIRE.orange : FIRE.red;
        var r = p.r0 + (p.r1 - p.r0) * Math.sqrt(f), al = (f < 0.08 ? f / 0.08 : 1) * Math.pow(1 - f, 1.2) * (dark ? 0.62 : 0.72);
        ctx.globalAlpha = al; ctx.drawImage(sprite(c), p.x - r, p.y - r, 2 * r, 2 * r);
      } else {
        var d2 = Math.exp(-1.2 * dt); p.vx *= d2; p.vy = p.vy * d2 - 14 * dt; p.x += (p.vx + Math.sin(a * 0.004 + p.ph) * 9) * dt; p.y += p.vy * dt;
        var er = p.r0 * (1 - f * 0.5), fl = (0.6 + 0.4 * Math.sin(a * 0.025 + p.ph)) * (f < 0.1 ? f / 0.1 : Math.pow(1 - f, 1.2));
        ctx.globalAlpha = fl * (dark ? 0.95 : 0.85); ctx.drawImage(sprite(f < 0.5 ? FIRE.gold : FIRE.orange), p.x - er * 2.2, p.y - er * 2.2, er * 4.4, er * 4.4);
      }
      return true;
    });
    ctx.restore();
    born.forEach(function (p) { flame(st, { x: p.x, y: p.y, vx: p.vx * 0.15, vy: p.vy * 0.15 - 10, life: 1200 + Math.random() * 1300, r0: 1.1 + Math.random() * 1.2, kind: 'ember' }); });
  }

  /* ---------- building blocks ---------- */
  // the board's edge lines of one side, merged into one path so round caps do not double up
  function edgePath(st, sides) {
    var b = st.board; if (!b) return '';
    var d = '', px = null, py = null;
    sides.forEach(function (side) {
      px = null;
      Array.prototype.forEach.call(b.querySelectorAll('.edge.e-' + side), function (ln) {
        var x1 = +ln.getAttribute('x1'), y1 = +ln.getAttribute('y1'), x2 = +ln.getAttribute('x2'), y2 = +ln.getAttribute('y2');
        if (px !== null && Math.abs(px - x1) < 0.6 && Math.abs(py - y1) < 0.6) d += 'L' + x2 + ' ' + y2;
        else d += 'M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2;
        px = x2; py = y2;
      });
    });
    return d;
  }
  var sidesOf = function (c) { return c === 1 ? ['top', 'bottom'] : ['left', 'right']; };
  function edgeGlow(st, parent, colour, o) {
    var d = edgePath(st, o.sides || sidesOf(colour)); if (!d) return null;
    var g = el('g', { 'class': 'fx-edge' }, parent);
    var wide = el('path', { d: d, fill: 'none', stroke: css(st.col[colour]), 'stroke-width': o.wide || 16, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0 }, g);
    var thin = el('path', { d: d, fill: 'none', stroke: css(o.gold === false ? mix(st.col[colour], st.col.light, 0.45) : st.col.gold), 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0 }, g);
    var pk = o.peak || 0.34, rest = o.rest === undefined ? pk * 0.55 : o.rest;
    anim(st, wide, [{ opacity: 0 }, { opacity: pk, offset: 0.35 }, { opacity: rest }], { duration: o.duration || 1200, delay: o.delay, easing: 'ease-out' });
    anim(st, thin, [{ opacity: 0 }, { opacity: o.thinPeak || 0.9, offset: 0.35 }, { opacity: o.thinRest === undefined ? 0.5 : o.thinRest }], { duration: o.duration || 1200, delay: o.delay, easing: 'ease-out' });
    return g;
  }
  // the chain as a list of points: start-edge anchor, stone centres, end-edge anchor
  function chainPoints(path, n, colour) {
    var pts = path.map(function (i) { return cxy(i, n); });
    var a = path[0], z = path[path.length - 1], ca = a % n, ra = (a - ca) / n, cz = z % n, rz = (z - cz) / n;
    var off = function (i, c, r, toStart) {
      var p = cxy(i, n);
      if (colour === 1) return [p[0], p[1] + ((toStart ? r === 0 : r !== n - 1) ? -S * 0.9 : S * 0.9)];
      return [p[0] + ((toStart ? c === 0 : c !== n - 1) ? -W * 0.55 : W * 0.55), p[1]];
    };
    return [off(a, ca, ra, true)].concat(pts, [off(z, cz, rz, false)]);
  }
  function polyLen(p) { var L = [0]; for (var i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return L; }
  function pointAt(p, L, d) {
    for (var i = 1; i < p.length; i++) if (L[i] >= d) { var f = (d - L[i - 1]) / ((L[i] - L[i - 1]) || 1); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * f, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * f]; }
    return p[p.length - 1];
  }
  var dOf = function (p) { return p.map(function (q, i) { return (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join(''); };
  // light one stone: a flash, an expanding halo, then a lasting inner light
  function lightStone(st, parent, i, colour, o) {
    var p = cxy(i, st.n), g = el('g', { 'class': 'fx-lit' }, parent), R = S * 0.68;
    var glow = el('circle', { cx: p[0], cy: p[1], r: R, fill: 'url(#fx-lit-' + st.id + ')', opacity: 0 }, g);
    anim(st, glow, [{ opacity: 0 }, { opacity: st.col.dark ? 0.7 : 1, offset: 0.3 }, { opacity: (o.rest === undefined ? 0.6 : o.rest) * (st.col.dark ? 0.7 : 1) }], { duration: 700, delay: o.delay });
    if (o.quiet) return g;
    var flash = el('circle', { cx: p[0], cy: p[1], r: R, fill: css(st.col.light), opacity: 0 }, g);
    anim(st, flash, [{ opacity: 0, transform: 'scale(.8)' }, { opacity: (o.flash || 0.62) * (st.col.dark ? 0.6 : 1), transform: 'scale(1.06)', offset: 0.22 }, { opacity: 0, transform: 'scale(1)' }], { duration: 520, delay: o.delay });
    var halo = el('circle', { cx: p[0], cy: p[1], r: R, fill: 'none', stroke: css(o.gold ? st.col.gold : mix(st.col[colour], st.col.light, 0.25)), 'stroke-width': 3, opacity: 0 }, g);
    anim(st, halo, [{ opacity: 0, transform: 'scale(1)' }, { opacity: 0.85, transform: 'scale(1.12)', offset: 0.15 }, { opacity: 0, transform: 'scale(1.75)' }], { duration: 760, delay: o.delay, easing: 'cubic-bezier(.2,.6,.3,1)' });
    return g;
  }
  function ripple(st, parent, x, y, o) {
    var R0 = S * 0.8, far = 0, vb = st.vb;
    [[vb[0], vb[1]], [vb[0] + vb[2], vb[1]], [vb[0], vb[1] + vb[3]], [vb[0] + vb[2], vb[1] + vb[3]]].forEach(function (q) { far = Math.max(far, Math.hypot(q[0] - x, q[1] - y)); });
    var k = (o.reach || 1) * far / R0;
    var c = el('circle', { cx: x, cy: y, r: R0, fill: o.fill ? css(o.fill, 0.06) : 'none', stroke: css(o.colour), 'stroke-width': o.width || 2.5, 'vector-effect': 'non-scaling-stroke', opacity: 0 }, parent);
    anim(st, c, [{ opacity: 0, transform: 'scale(1)' }, { opacity: o.peak || 0.6, transform: 'scale(' + (1 + (k - 1) * 0.08) + ')', offset: 0.08 }, { opacity: 0, transform: 'scale(' + k + ')' }],
      { duration: o.duration || 1100, delay: o.delay, easing: 'cubic-bezier(.15,.55,.3,1)' });
    return c;
  }
  // board exhale: the board and the overlay swell together by ~1% and settle
  function exhale(st, delay, amt) {
    if (reduced()) return;
    var kf = [{ transform: 'scale(1)' }, { transform: 'scale(' + (1 + (amt || 0.01)) + ')', offset: 0.4 }, { transform: 'scale(1)' }], o = { duration: 760, delay: delay, easing: 'cubic-bezier(.3,.1,.3,1)', fill: 'none' };
    later(st, delay, function () { var b = st.board, w = b && b.parentNode && /\bboardwrap\b/.test(b.parentNode.className) ? b.parentNode : b; if (w && w.animate) { anim(st, w, kf, { duration: o.duration, easing: o.easing, fill: 'none' }, true); anim(st, st.svg, kf, { duration: o.duration, easing: o.easing, fill: 'none' }); } });
  }
  function boardCentre(st) { var n = st.n || 7; return [(G.x(0, 0) + G.x(n - 1, n - 1)) / 2, (G.y(0, 0) + G.y(n - 1, n - 1)) / 2]; }
  function prep(st, o) {
    st.n = o.size || st.n || (st.board ? Math.round(Math.sqrt(st.board.querySelectorAll('.cell').length)) : 7);
    sync(st);
  }
  function stoneEl(b, i) { return b ? b.querySelector('.stone[data-i="' + i + '"]') : null; }
  function companions(s) { var out = [], n = s && s.nextElementSibling; while (n && !/\bstone\b/.test(n.getAttribute('class') || '') && /\b(ring|num)\b/.test(n.getAttribute('class') || '')) { out.push(n); n = n.nextElementSibling; } return out; }

  /* ---------- the dragon (victory) ----------
     The winning chain wakes from its tail end to the winning stone, a serpentine body grows along it,
     a head forms on the winning stone, rears and breathes golden fire, then everything settles into a
     softly lit scale chain (SVG) that persists until the next game. Canvas parts are in viewBox units. */
  var DGOLD = [236, 182, 62], DDARK = [24, 14, 8], HORN = [248, 233, 196];
  // head shapes (local units: x forward from the neck, negative y = top of the head)
  var HD = {
    head: 'M-6,7 C-8,0 -6,-8 2,-10 C8,-13 14,-11.5 17.5,-8 L27,-6 C31,-5.5 33,-3 32.5,-1 L18,0.5 C14,1.5 10,3 7,4.5 C3,7 -2,9 -6,7 Z',
    jaw: 'M6,2 L28,1.2 C30,1.5 30,3.6 28,4 L12,6.6 C9,7.1 6,6.2 4,5 Z',
    horn1: 'M6,-10 C0,-14 -8,-17 -18,-24 C-10,-15.5 -3,-11 1,-7 Z',
    horn2: 'M2,-9 C-4,-11 -11,-12.5 -20,-15 C-12,-10 -5,-7.6 -1,-6 Z',
    mane: 'M-2,-8 L-12,-14 L-6,-5 Z M-5,-3 L-16,-7 L-8,1 Z M-6,3 L-16,3 L-8,7 Z',
    beard: 'M10,6 L7,13 L13,7 Z M15,5.5 L13.5,11 L18,5 Z',
    brow: 'M8.5,-9.2 Q13,-11.6 17.5,-8.2',
    teeth: 'M19.5,0.4 L20.6,2.8 L21.8,0.2 Z M24.5,-0.1 L25.5,2.3 L26.6,-0.3 Z'
  };
  var P2D = {};
  function p2d(k) { if (!P2D[k] && window.Path2D) P2D[k] = new Path2D(HD[k]); return P2D[k]; }
  var ease = { out: function (x) { return 1 - Math.pow(1 - clamp(x, 0, 1), 3); }, inOut: function (x) { x = clamp(x, 0, 1); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; },
    back: function (x) { x = clamp(x, 0, 1); var c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); } };
  function angLerp(a, b, f) { var d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + d * f; }

  // a smooth spine through the points (Catmull-Rom), sampled about every `step` units
  function spineOf(pts, step) {
    var out = [], n = pts.length, i, j;
    if (n === 1) return [{ x: pts[0][0], y: pts[0][1], s: 0, tx: 1, ty: 0 }];
    for (i = 0; i < n - 1; i++) {
      var p1 = pts[i], p2 = pts[i + 1], p0 = pts[i - 1] || [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]], p3 = pts[i + 2] || [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]];
      var m = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / (step || 3)));
      for (j = 0; j < m; j++) {
        var t = j / m, t2 = t * t, t3 = t2 * t, q = [0, 1].map(function (k) { return 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3); });
        out.push({ x: q[0], y: q[1] });
      }
    }
    out.push({ x: pts[n - 1][0], y: pts[n - 1][1] });
    var s = 0;
    out.forEach(function (p, k) {
      if (k) s += Math.hypot(p.x - out[k - 1].x, p.y - out[k - 1].y); p.s = s;
      var a = out[Math.max(0, k - 1)], b = out[Math.min(out.length - 1, k + 1)], d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      p.tx = (b.x - a.x) / d; p.ty = (b.y - a.y) / d;
    });
    return out;
  }
  function spineAt(sp, s) {
    s = clamp(s, 0, sp[sp.length - 1].s);
    for (var i = 1; i < sp.length; i++) if (sp[i].s >= s) {
      var a = sp[i - 1], b = sp[i], f = (s - a.s) / ((b.s - a.s) || 1);
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, s: s, tx: a.tx + (b.tx - a.tx) * f, ty: a.ty + (b.ty - a.ty) * f };
    }
    return sp[sp.length - 1];
  }
  // body width along u (0 = tail tip, 1 = neck), as a fraction of the widest point
  function widthAt(u) {
    var w = 0.09 + 0.91 * Math.pow(Math.sin(Math.min(1, Math.max(0, u) / 0.68) * Math.PI / 2), 0.85);
    return u > 0.86 ? w * (1 - (u - 0.86) * 1.1) : w;
  }
  // the body outline for the window [s0, s1] of a spine; u is measured from uBase over Ltot
  function bodyGeom(sp, s0, s1, D, t) {
    var pts = [spineAt(sp, s0)], i;
    for (i = 0; i < sp.length; i++) if (sp[i].s > s0 + 0.5 && sp[i].s < s1 - 0.5) pts.push(sp[i]);
    pts.push(spineAt(sp, s1));
    var g = { c: [], l: [], r: [], w: [], t: [], u: [] }, amp = D.amp || 0;
    pts.forEach(function (p) {
      var len = Math.hypot(p.tx, p.ty) || 1, tx = p.tx / len, ty = p.ty / len, nx = -ty, ny = tx;
      var u = (p.s - D.uBase) / D.Ltot, env = Math.min(1, u * 5) * (1 - 0.8 * clamp(u, 0, 1));
      var off = amp * env * Math.sin(p.s * 0.105 - t * 0.0046);
      var x = p.x + nx * off, y = p.y + ny * off, w = widthAt(u) * D.W / 2;
      g.c.push([x, y]); g.t.push([tx, ty]); g.w.push(w); g.u.push(u);
      g.l.push([x + nx * w, y + ny * w]); g.r.push([x - nx * w, y - ny * w]);
    });
    return g;
  }
  function polyline(ctx, a, move) { a.forEach(function (q, k) { if (!k && move !== false) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }); }
  function dragonPalette(st, colour, gold) {
    var dark = st.col.dark, win = st.col[colour] || st.col[1];
    var base = gold ? mix(DGOLD, [255, 236, 170], 0.12) : mix(win, DGOLD, 0.26);
    if (dark) base = mix(base, st.col.light, 0.1);
    return { base: base, shade: mix(base, DDARK, gold ? 0.55 : 0.5), belly: mix(DGOLD, [255, 246, 214], gold ? 0.6 : 0.42),
      spine: gold ? mix(DGOLD, [150, 86, 18], 0.35) : mix(win, DGOLD, 0.55), horn: HORN, aura: gold ? DGOLD : mix(win, DGOLD, 0.55), dark: dark };
  }
  // draws a dragon body (+ head) on the canvas. D: { sp, s0, s1, uBase, Ltot, W, amp, pal, back:+1|-1, alpha, cap, head }
  function paintDragon(ctx, D, t) {
    var g = bodyGeom(D.sp, D.s0, D.s1, D, t), pal = D.pal, B = D.back, n = g.c.length, i, k;
    if (n < 2) return g;
    ctx.globalAlpha = D.alpha;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // aura
    ctx.save(); ctx.globalAlpha = D.alpha * (pal.dark ? 0.32 : 0.22); ctx.strokeStyle = css(pal.aura); ctx.lineWidth = D.W + (pal.dark ? 10 : 7);
    if (pal.dark) ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath(); polyline(ctx, g.c); ctx.stroke(); ctx.restore();
    // dorsal spines on the back edge (drawn first so their bases tuck under the body)
    ctx.fillStyle = css(pal.spine); ctx.strokeStyle = css(pal.shade, 0.7); ctx.lineWidth = 0.6;
    ctx.beginPath();
    var next = 6;
    for (i = 1; i < n - 1; i++) {
      var sd = D.s0 + (D.s1 - D.s0) * i / (n - 1);
      if (sd < next || g.u[i] > 0.97) continue; next = sd + 8.5;
      var w = g.w[i], tx = g.t[i][0], ty = g.t[i][1], bx = -ty * B, by = tx * B, c = g.c[i], h = 2.2 + w * 0.75;
      var ex = c[0] + bx * w * 0.8, ey = c[1] + by * w * 0.8;
      ctx.moveTo(ex + tx * (1.6 + w * 0.25), ey + ty * (1.6 + w * 0.25));
      ctx.lineTo(ex + bx * h - tx * (2 + w * 0.35), ey + by * h - ty * (2 + w * 0.35));
      ctx.lineTo(ex - tx * (2.2 + w * 0.3), ey - ty * (2.2 + w * 0.3)); ctx.closePath();
    }
    ctx.fill(); ctx.stroke();
    // body
    ctx.beginPath(); polyline(ctx, g.l); polyline(ctx, g.r.slice().reverse(), false); ctx.closePath();
    var gr = ctx.createLinearGradient(g.c[0][0], g.c[0][1], g.c[n - 1][0], g.c[n - 1][1]);
    gr.addColorStop(0, css(mix(pal.base, pal.shade, 0.25))); gr.addColorStop(1, css(mix(pal.base, [255, 240, 200], 0.12)));
    ctx.fillStyle = gr; ctx.fill();
    // belly plates on the side away from the back
    var belly = [], inner = [];
    for (i = 0; i < n; i++) { var c2 = g.c[i], nx = g.t[i][1] * B, ny = -g.t[i][0] * B, ww = g.w[i]; belly.push([c2[0] + nx * ww * 0.95, c2[1] + ny * ww * 0.95]); inner.push([c2[0] + nx * ww * 0.3, c2[1] + ny * ww * 0.3]); }
    ctx.beginPath(); polyline(ctx, belly); polyline(ctx, inner.slice().reverse(), false); ctx.closePath();
    ctx.fillStyle = css(pal.belly, 0.85); ctx.fill();
    ctx.beginPath(); next = 3;
    for (i = 1; i < n - 1; i++) { var s3 = D.s0 + (D.s1 - D.s0) * i / (n - 1); if (s3 < next) continue; next = s3 + 4; ctx.moveTo(belly[i][0], belly[i][1]); ctx.lineTo(inner[i][0], inner[i][1]); }
    ctx.strokeStyle = css(mix(pal.belly, pal.shade, 0.5), 0.55); ctx.lineWidth = 0.7; ctx.stroke();
    // scales: small arcs opening toward the head, in staggered rows
    ctx.beginPath(); next = 4; var row = 0;
    for (i = 1; i < n - 1; i++) {
      var s4 = D.s0 + (D.s1 - D.s0) * i / (n - 1); if (s4 < next || g.w[i] < 2.2) continue; next = s4 + 5.2; row++;
      var a = Math.atan2(g.t[i][1], g.t[i][0]), wr = g.w[i], r = Math.max(1, wr * 0.26), nx2 = -g.t[i][1] * B, ny2 = g.t[i][0] * B;
      for (k = (row % 2 ? -0.5 : 0); k <= 0.55; k += 0.5) {
        var lat = (k * 0.6 + 0.12) * wr, cx = g.c[i][0] + nx2 * lat, cy = g.c[i][1] + ny2 * lat;
        ctx.moveTo(cx + Math.cos(a + Math.PI / 2) * r, cy + Math.sin(a + Math.PI / 2) * r);
        ctx.arc(cx, cy, r, a + Math.PI / 2, a + Math.PI * 1.5);
      }
    }
    ctx.strokeStyle = css(pal.shade, 0.5); ctx.lineWidth = 0.65; ctx.stroke();
    // a gold sheen line along the back and the outline
    ctx.beginPath();
    for (i = 0; i < n; i++) { var c5 = g.c[i], bx5 = -g.t[i][1] * B, by5 = g.t[i][0] * B, w5 = g.w[i] * 0.55; if (i) ctx.lineTo(c5[0] + bx5 * w5, c5[1] + by5 * w5); else ctx.moveTo(c5[0] + bx5 * w5, c5[1] + by5 * w5); }
    ctx.strokeStyle = css(mix(DGOLD, [255, 250, 230], 0.4), 0.55); ctx.lineWidth = 0.9; ctx.stroke();
    ctx.beginPath(); polyline(ctx, g.l); ctx.moveTo(g.r[0][0], g.r[0][1]); polyline(ctx, g.r, false);
    ctx.strokeStyle = css(pal.shade, 0.9); ctx.lineWidth = 1.1; ctx.stroke();
    // tail tuft
    tailTuft(ctx, g, pal);
    if (D.cap) {
      var e = g.c[n - 1], ew = g.w[n - 1];
      ctx.beginPath(); ctx.arc(e[0], e[1], ew, 0, Math.PI * 2); ctx.fillStyle = css(pal.base); ctx.fill(); ctx.strokeStyle = css(pal.shade, 0.8); ctx.stroke();
      ctx.save(); ctx.globalCompositeOperation = pal.dark ? 'lighter' : 'source-over'; ctx.globalAlpha = D.alpha * 0.9;
      var R = ew * 2.6 + 6; ctx.drawImage(sprite(FIRE.gold), e[0] - R, e[1] - R, 2 * R, 2 * R); ctx.restore();
    }
    if (D.head) paintHead(ctx, D.head, pal, t, D.alpha);
    return g;
  }
  function tailTuft(ctx, g, pal) {
    var c = g.c[0], tx = g.t[0][0], ty = g.t[0][1], nx = -ty, ny = tx, L = 9;
    ctx.beginPath();
    ctx.moveTo(c[0] + nx * 1.5, c[1] + ny * 1.5);
    ctx.quadraticCurveTo(c[0] - tx * L * 0.5 + nx * 5, c[1] - ty * L * 0.5 + ny * 5, c[0] - tx * L, c[1] - ty * L);
    ctx.quadraticCurveTo(c[0] - tx * L * 0.5 - nx * 5, c[1] - ty * L * 0.5 - ny * 5, c[0] - nx * 1.5, c[1] - ny * 1.5);
    ctx.closePath(); ctx.fillStyle = css(pal.spine); ctx.fill(); ctx.strokeStyle = css(pal.shade, 0.8); ctx.lineWidth = 0.7; ctx.stroke();
  }
  // h: { x, y, a, sc, B, jaw, alpha, blink, pearl }
  function paintHead(ctx, h, pal, t, alpha) {
    if (!h || h.sc <= 0.01 || !window.Path2D) return;
    ctx.save();
    ctx.globalAlpha = alpha * (h.alpha === undefined ? 1 : h.alpha);
    ctx.translate(h.x, h.y); ctx.rotate(h.a); ctx.scale(h.sc, h.sc * h.B);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // soft shadow under a reared head
    if (h.lift) { ctx.save(); ctx.globalAlpha *= 0.18 * h.lift; ctx.translate(2 + 3 * h.lift, 4 + 4 * h.lift); ctx.fillStyle = '#000'; ctx.fill(p2d('head')); ctx.restore(); }
    ctx.fillStyle = css(pal.horn); ctx.strokeStyle = css(pal.shade, 0.8); ctx.lineWidth = 0.7;
    ctx.fill(p2d('horn2')); ctx.stroke(p2d('horn2'));
    ctx.fillStyle = css(pal.spine); ctx.fill(p2d('mane')); ctx.stroke(p2d('mane'));
    // lower jaw (opens around its hinge)
    ctx.save(); ctx.translate(6, 3); ctx.rotate(h.jaw || 0); ctx.translate(-6, -3);
    ctx.fillStyle = css(pal.belly); ctx.fill(p2d('jaw')); ctx.stroke(p2d('jaw'));
    ctx.fillStyle = css(pal.spine); ctx.fill(p2d('beard'));
    ctx.restore();
    if (h.jaw > 0.05) { ctx.fillStyle = 'rgba(70,14,6,.85)'; ctx.beginPath(); ctx.moveTo(8, 2.5); ctx.lineTo(30, 0.5); ctx.lineTo(28, 1.5 + 22 * Math.sin(h.jaw)); ctx.closePath(); ctx.fill(); }
    var hg = ctx.createLinearGradient(0, -12, 0, 8);
    hg.addColorStop(0, css(mix(pal.base, [255, 244, 210], 0.18))); hg.addColorStop(1, css(mix(pal.base, pal.shade, 0.25)));
    ctx.fillStyle = hg; ctx.fill(p2d('head'));
    if (h.jaw > 0.05) { ctx.fillStyle = '#fffaf0'; ctx.fill(p2d('teeth')); }
    ctx.strokeStyle = css(pal.shade, 0.95); ctx.lineWidth = 1; ctx.stroke(p2d('head'));
    ctx.fillStyle = css(pal.horn); ctx.fill(p2d('horn1')); ctx.strokeStyle = css(pal.shade, 0.8); ctx.lineWidth = 0.7; ctx.stroke(p2d('horn1'));
    ctx.strokeStyle = css(pal.shade, 0.9); ctx.lineWidth = 1.2; ctx.stroke(p2d('brow'));
    // nostril and eye
    ctx.fillStyle = css(pal.shade); ctx.beginPath(); ctx.ellipse(28.3, -3.8, 1.1, 0.7, -0.3, 0, Math.PI * 2); ctx.fill();
    var ex = 13, ey = -6, open = 1 - (h.blink || 0);
    ctx.fillStyle = '#ffd23a'; ctx.beginPath(); ctx.ellipse(ex, ey, 3.3, 2.3 * open + 0.15, -0.12, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = css(pal.shade); ctx.lineWidth = 0.6; ctx.stroke();
    if (open > 0.3) {
      ctx.fillStyle = '#1a0c04'; ctx.beginPath(); ctx.ellipse(ex + 0.4, ey, 0.75, 2.0 * open, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex + 1.3, ey - 1, 0.75, 0, Math.PI * 2); ctx.fill();
    }
    // whiskers flowing back from the snout
    ctx.strokeStyle = css(mix(DGOLD, [255, 248, 220], 0.35)); ctx.lineWidth = 1;
    [[29, -2.5, -0.55, 0], [24, 1.5, 0.75, 1.7]].forEach(function (wk) {
      ctx.beginPath(); ctx.moveTo(wk[0], wk[1]);
      for (var k = 1; k <= 14; k++) ctx.lineTo(wk[0] - k * 2.9, wk[1] + k * wk[2] + Math.sin(t * 0.0055 + k * 0.5 + wk[3]) * k * 0.32);
      ctx.stroke();
    });
    ctx.restore();
    if (h.pearl) {
      var pa = t * 0.0024, pc = headPoint(h, 12, -2), pr = 21 * h.sc, px = pc[0] + Math.cos(pa) * pr, py = pc[1] + Math.sin(pa) * pr * 0.8;
      ctx.save(); ctx.globalAlpha = alpha * 0.85; ctx.globalCompositeOperation = pal.dark ? 'lighter' : 'source-over';
      ctx.drawImage(sprite([255, 236, 190]), px - 9, py - 9, 18, 18); ctx.globalAlpha = alpha;
      var pg = ctx.createRadialGradient(px - 1.2, py - 1.2, 0.3, px, py, 3.6);
      pg.addColorStop(0, '#fff'); pg.addColorStop(0.6, '#f6e9ff'); pg.addColorStop(1, '#d9c4a0');
      ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = css(mix(DGOLD, DDARK, 0.25)); ctx.lineWidth = 0.9; ctx.stroke(); ctx.restore();
    }
  }
  function headPoint(h, lx, ly) {
    var c = Math.cos(h.a), s = Math.sin(h.a), y = ly * h.B;
    return [h.x + h.sc * (c * lx - s * y), h.y + h.sc * (s * lx + c * y)];
  }
  // which side of the body is the back: the side the head's top points to at its final heading
  function backSign(sp, a, B) {
    var e = sp[sp.length - 1], ux = Math.sin(a) * B, uy = -Math.cos(a) * B;   // head "up" in world space
    return (ux * -e.ty + uy * e.tx) >= 0 ? 1 : -1;
  }
  function headB(a) { return Math.cos(a) >= -0.05 ? 1 : -1; }
  function fireBreath(st, mouth, a, o) {
    var k = o.big ? 1.4 : 1, cnt = Math.round((o.big ? 8 : 5) * (o.n || 1));
    for (var i = 0; i < cnt; i++) {
      var an = a + (Math.random() - 0.5) * 0.5, v = (230 + Math.random() * 110) * k * (o.v || 1);
      flame(st, { x: mouth[0], y: mouth[1], vx: Math.cos(an) * v, vy: Math.sin(an) * v, life: (560 + Math.random() * 300) * (o.big ? 1.15 : 1) * (o.life || 1), r0: 2.4 * (o.r || 1), r1: (15 + Math.random() * 9) * k * (o.r || 1), kind: 'fire' });
    }
    if (Math.random() < (o.big ? 0.5 : 0.3)) { var ae = a + (Math.random() - 0.5) * 0.7, ve = 90 + Math.random() * 120; flame(st, { x: mouth[0], y: mouth[1], vx: Math.cos(ae) * ve, vy: Math.sin(ae) * ve, life: 1200 + Math.random() * 1200, r0: 1 + Math.random() * 1.3, kind: 'ember' }); }
  }

  function victory(host, o) {
    o = o || {};
    var st = state(host, true); if (!st) return done();
    cancelMain(st); prep(st, o);
    var n = st.n, colour = colourNum(o.winner) || 1, path = (o.winPath || []).filter(function (i) { return i >= 0 && i < n * n; });
    var gm = st.gMain, red = reduced(), pal = dragonPalette(st, colour, !!o.flawless), canv = !!(st.cv.getContext && window.Path2D);
    if (!path.length) return coilVictory(st, o, colour, pal, red || !canv);
    var fin = lastMove(o, n), f = path.indexOf(fin); if (f < 0) f = path.length - 1;
    var pts = chainPoints(path, n, colour);   // pts[k+1] is stone path[k]
    // the longer side of the chain becomes the body (tail on its edge); the rest is lit by the fire
    var flip = f < path.length - 1 - f, bodyPts, restPts, bodyStones, restStones;
    if (!flip) { bodyPts = pts.slice(0, f + 2); restPts = pts.slice(f + 1); bodyStones = path.slice(0, f + 1); restStones = path.slice(f + 1); }
    else { bodyPts = pts.slice(f + 1).reverse(); restPts = pts.slice(0, f + 2).reverse(); bodyStones = path.slice(f).reverse(); restStones = path.slice(0, f).reverse(); }
    var sp = spineOf(bodyPts, 3), L = sp[sp.length - 1].s, end = sp[sp.length - 1], hc = [end.x, end.y];
    // where the head ends up facing: along the rest of the chain, or along the home edge if the chain ends here
    var fireA;
    if (restPts.length > 2) fireA = Math.atan2(restPts[1][1] - hc[1], restPts[1][0] - hc[0]);
    else {
      var out = [restPts[restPts.length - 1][0] - hc[0], restPts[restPts.length - 1][1] - hc[1]], bc = boardCentre(st), ol = Math.hypot(out[0], out[1]) || 1;
      var along = colour === 1 ? [hc[0] <= bc[0] ? 1 : -1, 0] : [0, hc[1] <= bc[1] ? 1 : -1];
      fireA = Math.atan2(out[1] / ol * 0.5 + along[1], out[0] / ol * 0.5 + along[0]);
    }
    var a0 = Math.atan2(end.ty, end.tx), HB = headB(fireA), back = backSign(sp, fireA, HB), Wd = S * 0.62, hs = S / 30 * 1.3;
    var data = { sp: sp, L: L, W: Wd, pal: pal, back: back, head: { x: hc[0], y: hc[1], a: fireA, sc: hs, B: HB, jaw: 0 }, pearl: !!o.flawless, colour: colour, stones: path };
    if (red || !canv) {
      settleDragon(st, data, 0);
      path.forEach(function (i) { lightStone(st, gm, i, colour, { quiet: true, delay: 0, rest: 0.55 }); });
      edgeGlow(st, gm, colour, { duration: 600 });
      persistVictory(st, colour, path);
      return effect(st, 650);
    }
    var Tg = clamp(L * 2.6, 550, 1000), t0 = now(), tHead = 150 + Tg, tRear = tHead + 260, tBreath = tHead + 520;
    var Db = clamp((o.comeback ? 1050 : 820), 500, 2560 - tBreath), tSettle = Math.max(2380, tBreath + Db - 120), END = 3000;
    var woke = {}, lastFire = 0, mouthA = fireA;
    edgeGlow(st, gm, colour, { duration: Tg + 900, delay: 120, peak: 0.26, rest: 0.16 });
    // stones on the body light up as the body reaches them
    var bodyS = bodyStones.map(function (i) { var c = cxy(i, n), best = 0, bd = 1e9; sp.forEach(function (p) { var d = Math.hypot(p.x - c[0], p.y - c[1]); if (d < bd) { bd = d; best = p.s; } }); return best; });
    addPainter(st, function (t, ctx) {
      var e = t - t0; if (e > END + 200) return false;
      var grow = ease.inOut((e - 150) / Tg), gL = Math.max(0.01, grow * L);
      if (e < 150) return true;
      bodyStones.forEach(function (i, k) {
        if (woke[k] || gL < bodyS[k] - 1) return; woke[k] = true;
        var last = k === bodyStones.length - 1;
        lightStone(st, gm, i, colour, { gold: true, flash: last ? 0.95 : 0.5, rest: 0.55 });
        var c = cxy(i, n); burst(st, c[0], c[1], last ? 16 : 3, { colour: pal.base, speed: last ? 140 : 60, life: 1300, size: 2.4, gold: 0.6 });
        if (last) ripple(st, gm, c[0], c[1], { colour: st.col.gold, width: 3, peak: 0.7, duration: 1100 });
      });
      // the head: forms, rears back, then lunges and breathes
      var hf = (e - tHead) / 320, rear = ease.inOut((e - tRear) / 260), lunge = ease.out((e - tBreath) / 160), breathing = e >= tBreath && e < tBreath + Db;
      var closeJaw = ease.inOut((e - tBreath - Db) / 250), aH = angLerp(a0, fireA, ease.inOut((e - tHead) / 520));
      var head = null;
      if (hf > 0) {
        var sc = hs * ease.back(hf) * (1 + 0.16 * rear * (1 - 0.6 * closeJaw)), pull = -5 * rear + 7 * lunge * (1 - closeJaw);
        var tg = bodyGeom(sp, L - 1, L, { uBase: 0, Ltot: L, W: Wd, amp: 3.2 }, t).c, tip = tg[tg.length - 1];
        head = { x: tip[0] + Math.cos(aH) * pull, y: tip[1] + Math.sin(aH) * pull, a: aH + (breathing ? Math.sin(e * 0.018) * 0.05 : 0), sc: sc, B: HB,
          jaw: 0.42 * rear * (1 - closeJaw) + (breathing ? 0.06 * Math.sin(e * 0.03) : 0), lift: rear * (1 - closeJaw), pearl: data.pearl && hf > 0.6,
          blink: (e > tSettle - 400 && e < tSettle - 250) ? 1 : 0, alpha: clamp(hf * 2, 0, 1) };
        mouthA = head.a;
      }
      if (breathing && t - lastFire > 15) {
        lastFire = t;
        var mouth = headPoint(head, 30, 1.5), ramp = clamp((e - tBreath) / 140, 0, 1) * clamp((tBreath + Db - e) / 160, 0, 1);
        if (Math.random() < 0.35 + 0.65 * ramp) fireBreath(st, mouth, mouthA, { big: !!o.comeback });
      }
      var alpha = 1 - ease.inOut((e - tSettle) / (END - tSettle));
      paintDragon(ctx, { sp: sp, s0: 0, s1: gL, uBase: 0, Ltot: L, W: Wd, amp: 3.2 * (1 - ease.inOut((e - tSettle + 300) / 600)), pal: pal, back: back, alpha: alpha, cap: hf <= 0.3, head: head }, t);
      return true;
    });
    // the breath: ripple, board exhale, the rest of the chain catches fire stone by stone
    later(st, tBreath, function () {
      ripple(st, gm, hc[0], hc[1], { colour: st.col.gold, width: 3, peak: o.comeback ? 0.9 : 0.65, duration: 1200, fill: o.comeback ? st.col.gold : null });
      edgeGlow(st, gm, colour, { duration: 1200, peak: o.comeback ? 0.5 : 0.4, rest: 0.18, thinPeak: 1, thinRest: 0.55 });
      var reach = o.comeback ? 340 : 260;
      restStones.forEach(function (i) {
        var c = cxy(i, n), d = Math.hypot(c[0] - hc[0], c[1] - hc[1]);
        later(st, 90 + d / reach * 1000, function () { lightStone(st, gm, i, colour, { gold: true, flash: 0.7, rest: 0.55 }); flame(st, { x: c[0], y: c[1], vx: 0, vy: -30, life: 700, r0: 4, r1: 14, kind: 'fire' }); });
      });
    });
    exhale(st, tBreath + 60, o.comeback ? 0.014 : 0.01);
    later(st, tSettle - 80, function () { settleDragon(st, data, 700); });
    persistVictory(st, colour, path);
    return effect(st, END);
  }
  // no chain (resignation / time): a small dragon spirals in around the board and coils at the centre
  function coilVictory(st, o, colour, pal, still) {
    var gm = st.gMain, c = boardCentre(st), vb = st.vb || [0, 0, 400, 300], R0 = Math.min(Math.max(vb[2], vb[3]) * 0.62, 340), r1 = S * 0.8, turns = 2.1, pts = [], K = 140;
    var rot = -Math.PI * 0.75;
    for (var k = 0; k <= K; k++) { var f = k / K, th = rot + f * turns * Math.PI * 2, r = R0 - (R0 - r1) * Math.pow(f, 0.5); pts.push([c[0] + Math.cos(th) * r, c[1] + Math.sin(th) * r * 0.82]); }
    var sp = spineOf(pts, 3), Ltot = sp[sp.length - 1].s, Lb = Math.min(310, Ltot * 0.3), Wd = S * 0.44, hs = S / 30 * 0.85, end = sp[sp.length - 1];
    var aEnd = Math.atan2(end.ty, end.tx), fireA = aEnd - 0.9, HB = headB(fireA), back = backSign(sp, fireA, HB);
    var data = { sp: sp, s0: Ltot - Lb, L: Ltot, W: Wd, pal: pal, back: back, head: { x: end.x, y: end.y, a: fireA, sc: hs, B: HB, jaw: 0 }, pearl: !!o.flawless, colour: colour, stones: [], Lb: Lb };
    edgeGlow(st, gm, colour, { duration: 1400, peak: 0.4 });
    if (still) { settleDragon(st, data, 0); persistVictory(st, colour, []); return effect(st, 650); }
    var t0 = now(), tIn = 1750, tRear = 150 + tIn, tBreath = tRear + 250, Db = 520, tSettle = 2400, END = 3000, lastFire = 0;
    addPainter(st, function (t, ctx) {
      var e = t - t0; if (e > END + 200) return false;
      var h = Lb + (Ltot - Lb) * ease.out((e - 150) / tIn), s0 = Math.max(0, h - Lb), p = spineAt(sp, h);
      var aMove = Math.atan2(p.ty, p.tx), rear = ease.inOut((e - tRear) / 260), breathing = e >= tBreath && e < tBreath + Db, closeJaw = ease.inOut((e - tBreath - Db) / 220);
      var tg = bodyGeom(sp, h - 1, h, { uBase: s0, Ltot: Lb, W: Wd, amp: 2.6 }, t).c, tip = tg[tg.length - 1];
      var head = { x: tip[0], y: tip[1], a: angLerp(aMove, fireA, rear), sc: hs * (1 + 0.15 * rear * (1 - closeJaw)), B: HB, jaw: 0.4 * rear * (1 - closeJaw), lift: rear * (1 - closeJaw), pearl: data.pearl, alpha: clamp((e - 150) / 200, 0, 1) };
      if (breathing && t - lastFire > 18) { lastFire = t; fireBreath(st, headPoint(head, 30, 1.5), head.a, { big: !!o.comeback, v: 0.6, r: 0.8 }); }
      var alpha = (1 - ease.inOut((e - tSettle) / (END - tSettle))) * clamp((e - 120) / 160, 0, 1);
      paintDragon(ctx, { sp: sp, s0: s0, s1: h, uBase: h - Lb, Ltot: Lb, W: Wd, amp: 2.6 * (1 - ease.inOut((e - tSettle + 300) / 600)), pal: pal, back: back, alpha: alpha, head: head }, t);
      return true;
    });
    later(st, tBreath, function () { ripple(st, gm, c[0], c[1], { colour: st.col.gold, duration: 1300, peak: 0.5 }); exhale(st, 0); });
    later(st, tSettle - 80, function () { settleDragon(st, data, 700); });
    persistVictory(st, colour, []);
    return effect(st, END);
  }
  // the settled state (SVG, persists): a softly lit scale chain, a faint head and a slow eye glint
  function settleDragon(st, D, fadeMs) {
    var gm = st.gMain, pal = D.pal, s0 = D.s0 || 0, s1 = D.L, Lt = D.Lb || D.L;
    var g = bodyGeom(D.sp, s0, s1, { uBase: s0, Ltot: Lt, W: D.W, amp: 0 }, 0);
    var grp = el('g', { 'class': 'fx-dragon-rest', opacity: fadeMs ? 0 : 1 }, gm);
    var outline = dOf(g.l) + dOf(g.r.slice().reverse()).replace(/^M/, 'L') + 'Z';
    el('path', { d: dOf(g.c), fill: 'none', stroke: css(pal.aura), 'stroke-width': D.W + 7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: pal.dark ? 0.22 : 0.16 }, grp);
    el('path', { d: outline, fill: css(pal.base), 'fill-opacity': pal.dark ? 0.42 : 0.36, stroke: css(mix(DGOLD, pal.base, 0.3)), 'stroke-width': 1.2, 'stroke-opacity': 0.85, 'stroke-linejoin': 'round' }, grp);
    // the scale chain: a row of small gold scales along the spine
    var sc = '', next = 3;
    for (var i = 1; i < g.c.length - 1; i++) {
      var s = s0 + (s1 - s0) * i / (g.c.length - 1); if (s < next || g.w[i] < 2) continue; next = s + 6;
      var a = Math.atan2(g.t[i][1], g.t[i][0]), r = Math.max(1.2, g.w[i] * 0.38), cx = g.c[i][0], cy = g.c[i][1];
      var p1 = [cx + Math.cos(a + Math.PI / 2) * r, cy + Math.sin(a + Math.PI / 2) * r], p2 = [cx + Math.cos(a - Math.PI / 2) * r, cy + Math.sin(a - Math.PI / 2) * r];
      sc += 'M' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1) + 'A' + r.toFixed(1) + ' ' + r.toFixed(1) + ' 0 0 1 ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }
    el('path', { d: sc, fill: 'none', stroke: css(mix(DGOLD, [255, 248, 222], pal.dark ? 0.2 : 0)), 'stroke-width': 1.3, 'stroke-linecap': 'round', opacity: 0.9 }, grp);
    // the head, faint, with the eye
    var h = D.head, tr = 'translate(' + h.x.toFixed(1) + ' ' + h.y.toFixed(1) + ') rotate(' + (h.a * 180 / Math.PI).toFixed(1) + ') scale(' + h.sc.toFixed(3) + ' ' + (h.sc * h.B).toFixed(3) + ')';
    var hg = el('g', { transform: tr }, grp), line = css(mix(DGOLD, pal.base, 0.3));
    ['horn2', 'mane', 'jaw', 'head', 'horn1'].forEach(function (k) {
      el('path', { d: HD[k], fill: css(k.indexOf('horn') === 0 ? pal.horn : pal.base), 'fill-opacity': k.indexOf('horn') === 0 ? 0.6 : pal.dark ? 0.5 : 0.44, stroke: line, 'stroke-width': 0.9, 'stroke-opacity': 0.9, 'stroke-linejoin': 'round' }, hg);
    });
    el('ellipse', { cx: 13, cy: -6, rx: 3.1, ry: 2.1, fill: '#ffd23a', opacity: 0.85 }, hg);
    el('ellipse', { cx: 13.4, cy: -6, rx: 0.7, ry: 1.8, fill: '#1a0c04', opacity: 0.8 }, hg);
    var ep = headPoint(h, 14.3, -7);
    var star = el('path', { 'class': 'fx-eye-glint', d: 'M' + ep[0] + ' ' + (ep[1] - 6) + 'L' + (ep[0] + 1.2) + ' ' + (ep[1] - 1.2) + 'L' + (ep[0] + 6) + ' ' + ep[1] + 'L' + (ep[0] + 1.2) + ' ' + (ep[1] + 1.2) + 'L' + ep[0] + ' ' + (ep[1] + 6) + 'L' + (ep[0] - 1.2) + ' ' + (ep[1] + 1.2) + 'L' + (ep[0] - 6) + ' ' + ep[1] + 'L' + (ep[0] - 1.2) + ' ' + (ep[1] - 1.2) + 'Z', fill: '#fff', opacity: 0 }, grp);
    if (D.pearl) { var pp = headPoint(h, 12, -2); el('circle', { cx: (pp[0] + 18 * h.sc).toFixed(1), cy: (pp[1] - 8 * h.sc).toFixed(1), r: 3.2, fill: '#fbf4ff', stroke: css(DGOLD), 'stroke-width': 0.8, opacity: 0.85 }, grp); }
    if (fadeMs) anim(st, grp, [{ opacity: 0 }, { opacity: 1 }], { duration: fadeMs, easing: 'ease-in-out', fill: 'forwards' });
    if (!reduced()) anim(st, star, [{ opacity: 0, transform: 'scale(.2) rotate(0deg)' }, { opacity: 0, transform: 'scale(.2) rotate(0deg)', offset: 0.8 }, { opacity: 0.95, transform: 'scale(1) rotate(45deg)', offset: 0.86 }, { opacity: 0, transform: 'scale(.3) rotate(90deg)', offset: 0.93 }, { opacity: 0 }],
      { duration: 5200, delay: fadeMs + 600, iterations: Infinity, easing: 'linear', fill: 'none' });
    return grp;
  }
  // after a victory the lit chain stays (quietly) while the same position is on screen
  function persistVictory(st, colour, path) {
    st.persist = function (b) {
      for (var k = 0; k < path.length; k++) { var s = stoneEl(b, path[k]); if (!s || !/\b(red|blue)\b/.test(s.getAttribute('class')) || (colour === 1) !== /\bred\b/.test(s.getAttribute('class'))) return false; }
      return true;
    };
  }

  /* ---------- defeat ---------- */
  function defeat(host, o) {
    o = o || {};
    var st = state(host, true); if (!st) return done();
    cancelMain(st); prep(st, o);
    var n = st.n, colour = colourNum(o.winner) || 2, loser = 3 - colour, red = reduced(), gm = st.gMain, b = st.board;
    var path = (o.winPath || []).filter(function (i) { return i >= 0 && i < n * n; });
    var fin = lastMove(o, n), fc = fin >= 0 ? cxy(fin, n) : path.length ? cxy(path[Math.floor(path.length / 2)], n) : boardCentre(st);
    var losers = o.loserStones && o.loserStones.length ? o.loserStones.slice() : Array.prototype.map.call(b ? b.querySelectorAll('.stone.' + (loser === 1 ? 'red' : 'blue') + '[data-i]') : [], function (s) { return +s.getAttribute('data-i'); });
    losers.sort(function (a, z) { var pa = cxy(a, n), pz = cxy(z, n); return Math.hypot(pa[0] - fc[0], pa[1] - fc[1]) - Math.hypot(pz[0] - fc[0], pz[1] - fc[1]); });
    var neutral = st.col.dark ? [92, 88, 80] : [150, 144, 132], ash = css(mix(st.col[loser], neutral, 0.72));
    // 1. their chain lights in their colour (quietly, no gold)
    var T = path.length ? (red ? 0 : clamp(path.length * 85, 450, 850)) : 0;
    if (path.length) {
      var pts = chainPoints(path, n, colour), L = polyLen(pts), len = L[L.length - 1];
      var th = el('path', { d: dOf(pts), fill: 'none', stroke: css(mix(st.col[colour], st.col.light, 0.3)), 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': len + ' ' + (len + 1), opacity: 0.75 }, gm);
      anim(st, th, red ? [{ opacity: 0, strokeDashoffset: 0 }, { opacity: 0.75, strokeDashoffset: 0 }] : [{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: red ? 400 : T, easing: 'cubic-bezier(.4,0,.4,1)' });
      path.forEach(function (i, k) { lightStone(st, gm, i, colour, { quiet: red, delay: red ? 0 : T * L[k + 1] / len, flash: 0.45, rest: 0.5 }); });
      edgeGlow(st, gm, colour, { duration: T + 700, gold: false, peak: 0.26, rest: 0.14, thinPeak: 0.6, thinRest: 0.35 });
    }
    // 2. a slow vignette, 3. one soft ripple
    var vig = vignette(st, gm), D = red ? 0 : clamp(losers.length * 70, 500, 1000);
    anim(st, vig, [{ opacity: 0 }, { opacity: 1 }], { duration: red ? 500 : 1900, delay: red ? 0 : T * 0.6, easing: 'ease-in-out' });
    if (!red) ripple(st, gm, fc[0], fc[1], { colour: st.col.dark ? st.col.light : st.col.ink, width: 1.5, peak: 0.28, duration: 1700, delay: T + 60, reach: 0.85 });
    // 4. the losing stones settle one by one: colour drains, they sink a little into the board
    st.restore = [];
    var settle = function (bd, animate) {
      losers.forEach(function (i, k) {
        var s = stoneEl(bd, i); if (!s) return;
        s.style.transformBox = 'fill-box'; s.style.transformOrigin = '50% 60%';
        var kf = [{ fill: css(st.col[loser]), transform: 'translate(0,0) scale(1)' }, { fill: ash, transform: 'translate(0px,1.8px) scale(.95,.9)' }];
        var parts = companions(s);
        if (animate) {
          var dl = T + 120 + (losers.length > 1 ? D * k / (losers.length - 1) : 0);
          anim(st, s, kf, { duration: 750, delay: dl, easing: 'cubic-bezier(.3,.1,.2,1)', fill: 'forwards' }, true);
          parts.forEach(function (p) { p.style.transformBox = 'fill-box'; p.style.transformOrigin = '50% 60%'; anim(st, p, [{ opacity: 0.6, transform: 'none' }, { opacity: 0.2, transform: 'translate(0px,1.8px) scale(.95,.9)' }], { duration: 750, delay: dl, fill: 'forwards' }, true); });
        } else {
          s.style.fill = ash; s.style.transform = 'translate(0px,1.8px) scale(.95,.9)';
          parts.forEach(function (p) { p.style.opacity = 0.2; });
        }
      });
    };
    settle(b, true);
    st.persist = function (bd) {
      for (var k = 0; k < losers.length; k++) if (!stoneEl(bd, losers[k])) return false;
      settle(bd, false); vignette(st, gm).setAttribute('opacity', 1);
      return true;
    };
    return effect(st, T + 120 + D + 750);
  }
  function vignette(st, parent) {
    var b = st.board, old = parent.querySelector('.fx-vig'); if (old) old.parentNode.removeChild(old);
    var g = el('g', { 'class': 'fx-vig', opacity: 0 }, parent), c = boardCentre(st), far = 0;
    Array.prototype.forEach.call(b ? b.querySelectorAll('.cell') : [], function (p) { el('polygon', { points: p.getAttribute('points'), fill: 'url(#fx-vig-' + st.id + ')' }, g); });
    Array.prototype.forEach.call(b ? b.querySelectorAll('.cell') : [], function (p) { var q = (p.getAttribute('points') || '0,0').split(' ')[0].split(','); far = Math.max(far, Math.hypot(q[0] - c[0], q[1] - c[1])); });
    st.vigGrad.setAttribute('cx', c[0]); st.vigGrad.setAttribute('cy', c[1]); st.vigGrad.setAttribute('r', far || 200);
    var vc = st.col.dark ? css([0, 0, 0]) : css(st.col.ink), a = st.col.dark ? 0.5 : 0.2;
    st.vigStops.forEach(function (s, k) { s.setAttribute('stop-color', vc); s.setAttribute('stop-opacity', k === 2 ? a : k === 1 ? a * 0.15 : 0); });
    return g;
  }

  /* ---------- moments ---------- */
  function moment(host, o) {
    o = o || {};
    var st = state(host, true); if (!st) return done();
    prep(st, o);
    var n = st.n, red = reduced(), g = st.gMo, kind = o.kind, cell = cellIdx(o.cell, n), colour = colourNum(o.colour);
    var p = cell >= 0 ? cxy(cell, n) : boardCentre(st), grp = el('g', { 'class': 'fx-moment fx-' + kind }, g), ms = 1200;
    var gone = function () { later(st, ms + 80, function () { if (grp.parentNode) grp.parentNode.removeChild(grp); }); };
    if (kind === 'brilliant') {
      var gold = css(st.col.gold);
      [0, 140].forEach(function (dl, k) {
        var h = el('polygon', { points: hexPts(p[0], p[1], S * 0.98), fill: k ? 'none' : css(st.col.gold, 0.1), stroke: gold, 'stroke-width': k ? 1.4 : 2.6, 'stroke-linejoin': 'round', opacity: 0 }, grp);
        anim(st, h, red ? [{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }] : [{ opacity: 0, transform: 'scale(.7) rotate(-8deg)' }, { opacity: 1, transform: 'scale(1.06) rotate(0deg)', offset: 0.32 }, { opacity: 0, transform: 'scale(' + (k ? 1.55 : 1.3) + ') rotate(4deg)' }], { duration: 1100, delay: dl });
      });
      if (!red) for (var k = 0; k < 6; k++) {
        var a = (-90 + 60 * k) * Math.PI / 180, sx = p[0] + S * Math.cos(a), sy = p[1] + S * Math.sin(a);
        var sp = el('circle', { cx: sx, cy: sy, r: 1.9, fill: gold, opacity: 0 }, grp);
        anim(st, sp, [{ opacity: 0, transform: 'translate(0px,0px)' }, { opacity: 1, offset: 0.3 }, { opacity: 0, transform: 'translate(' + (Math.cos(a) * 14).toFixed(1) + 'px,' + (Math.sin(a) * 14).toFixed(1) + 'px)' }], { duration: 900, delay: 220, easing: 'cubic-bezier(.2,.7,.3,1)' });
      }
      if (!red) dragonFlick(st, p, colour);
      ms = 1300;
    } else if (kind === 'comeback') {
      var cc = colour || 1;
      ripple(st, grp, p[0], p[1], { colour: st.col.gold, width: 2.5, peak: 0.6, duration: 1200, reach: 0.8 });
      if (!red) ripple(st, grp, p[0], p[1], { colour: mix(st.col[cc], st.col.light, 0.2), width: 1.5, peak: 0.45, duration: 1300, delay: 120, reach: 0.7 });
      edgeGlow(st, grp, cc, { duration: 1300, peak: 0.35, rest: 0, thinPeak: 0.85, thinRest: 0 });
      ms = 1450;
    } else if (kind === 'turn') {
      var tc = colour || 1;
      edgeGlow(st, grp, tc, { duration: 1300, peak: red ? 0.18 : 0.3, rest: 0, gold: false, thinPeak: 0.55, thinRest: 0, wide: 14 });
    } else if (kind === 'swap') {
      ms = swapFx(st, grp, o, red);
    } else { grp.parentNode.removeChild(grp); return done(); }
    gone();
    return effect(st, ms);
  }
  // a tiny gold dragon flicks once round the cell and puffs a wisp of flame
  function dragonFlick(st, p, colour) {
    if (!st.cv.getContext || !window.Path2D) return;
    var R = S * 1.12, pts = [], K = 48, a0 = -Math.PI * 0.85, turn = Math.PI * 2.3;
    for (var k = 0; k <= K; k++) { var a = a0 + turn * k / K; pts.push([p[0] + Math.cos(a) * R, p[1] + Math.sin(a) * R]); }
    var sp = spineOf(pts, 2.5), Lt = sp[sp.length - 1].s, Lb = Lt * 0.32, pal = dragonPalette(st, colour || 1, !colour), t0 = now(), T = 950, puffed = false;
    var endA = Math.atan2(sp[sp.length - 1].ty, sp[sp.length - 1].tx), HB = headB(endA), back = backSign(sp, endA, HB);
    addPainter(st, function (t, ctx) {
      var e = t - t0, f = ease.inOut(e / T); if (e > T + 260) return false;
      var h = Lb + (Lt - Lb) * f, q = spineAt(sp, h), ha = Math.atan2(q.ty, q.tx);
      var head = { x: q.x, y: q.y, a: ha, sc: S / 30 * 0.36, B: HB, jaw: e > T - 120 ? 0.4 : 0 };
      if (!puffed && e > T - 120) { puffed = true; for (var i = 0; i < 6; i++) flame(st, { x: headPoint(head, 30, 1)[0], y: headPoint(head, 30, 1)[1], vx: Math.cos(ha + (Math.random() - 0.5) * 0.5) * 120, vy: Math.sin(ha + (Math.random() - 0.5) * 0.5) * 120, life: 450, r0: 1.4, r1: 6, kind: 'fire', delay: i * 25 }); }
      var al = clamp(e / 150, 0, 1) * (1 - clamp((e - T) / 260, 0, 1));
      paintDragon(ctx, { sp: sp, s0: h - Lb, s1: h, uBase: h - Lb, Ltot: Lb, W: 6.5, amp: 1.2, pal: pal, back: back, alpha: al, head: head }, t);
      return true;
    });
  }
  // the first stone turns over across the long diagonal and lands, blue, on its mirrored cell
  function swapFx(st, grp, o, red) {
    var n = st.n, b = st.board, a = cellIdx(o.cell, n); if (a < 0) return 0;
    var c = a % n, r = (a - c) / n, m = c * n + r;
    if (b && stoneEl(b, a) && !stoneEl(b, m)) { var t = a; a = m; m = t; c = a % n; r = (a - c) / n; } // caller passed the destination
    var src = cxy(a, n), dst = cxy(m, n), R = S * 0.68, ms = red ? 500 : 1050;
    var dest = stoneEl(b, m), hide = dest ? [dest].concat(companions(dest)) : [];
    var old = stoneEl(b, a), oldParts = old ? [old].concat(companions(old)) : [];
    if (red) {
      hide.forEach(function (h) { anim(st, h, [{ opacity: 0 }, { opacity: 1 }], { duration: 500 }, true); });
      oldParts.forEach(function (h) { anim(st, h, [{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards' }, true); });
      return ms;
    }
    hide.forEach(function (h) { anim(st, h, [{ opacity: 0 }, { opacity: 0, offset: 0.9 }, { opacity: 1 }], { duration: ms, easing: 'linear' }, true); });
    oldParts.forEach(function (h) { anim(st, h, [{ opacity: 0 }, { opacity: 0 }], { duration: 10, fill: 'forwards' }, true); });
    // squash perpendicular to the diagonal (which runs at 30 degrees on screen) to read as a flip
    var ang = Math.atan2(G.y(1, 1) - G.y(0, 0), G.x(1, 1) - G.x(0, 0)) * 180 / Math.PI + 90, dx = dst[0] - src[0], dy = dst[1] - src[1];
    var path = el('path', { d: 'M' + src[0] + ' ' + src[1] + 'L' + dst[0] + ' ' + dst[1], fill: 'none', stroke: css(st.col.gold), 'stroke-width': 1.6, 'stroke-dasharray': '3 5', opacity: 0 }, grp);
    anim(st, path, [{ opacity: 0 }, { opacity: 0.6, offset: 0.3 }, { opacity: 0 }], { duration: ms });
    var mover = el('g', {}, grp), line = css(rgb(getComputedStyle(st.host).getPropertyValue('--stone-line'), '#2a2722'));
    var redS = el('circle', { cx: src[0], cy: src[1], r: R, fill: css(st.col[1]), stroke: line, 'stroke-width': 1.2 }, mover);
    var bluS = el('g', { opacity: 0 }, mover);
    el('circle', { cx: src[0], cy: src[1], r: R, fill: css(st.col[2]), stroke: line, 'stroke-width': 1.2 }, bluS);
    el('circle', { cx: src[0], cy: src[1], r: S * 0.42, fill: 'none', stroke: '#fff', 'stroke-width': 2, opacity: 0.6 }, bluS);
    mover.style.transformBox = 'view-box'; mover.style.transformOrigin = src[0] + 'px ' + src[1] + 'px';
    var tf = function (f, k) { return 'translate(' + (dx * f).toFixed(1) + 'px,' + (dy * f).toFixed(1) + 'px) rotate(' + ang + 'deg) scale(' + k + ',1) rotate(' + (-ang) + 'deg)'; };
    anim(st, mover, [{ transform: tf(0, 1), offset: 0 }, { transform: tf(0.25, 0.55), offset: 0.25 }, { transform: tf(0.5, 0.04), offset: 0.5 }, { transform: tf(0.75, 0.55), offset: 0.75 }, { transform: tf(1, 1), offset: 0.92 }, { transform: tf(1, 1), opacity: 1, offset: 0.93 }, { transform: tf(1, 1), opacity: 0 }],
      { duration: ms, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'forwards' });
    anim(st, redS, [{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.51 }, { opacity: 0 }], { duration: ms, easing: 'linear' });
    anim(st, bluS, [{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1, offset: 0.51 }, { opacity: 1 }], { duration: ms, easing: 'linear' });
    later(st, ms * 0.9, function () { ripple(st, grp, dst[0], dst[1], { colour: st.col[2], width: 1.6, peak: 0.45, duration: 700, reach: 0.18 }); });
    return ms + 300;
  }

  /* ---------- ambient life ---------- */
  function ambient(host, o) {
    o = o || {};
    var st = state(host, !!o.on); if (!st) return;
    if (!o.on || reduced()) { st.amb = null; clearAmb(st); idleCheck(st); return; }
    if (o.size) st.n = o.size;
    st.amb = { toMove: colourNum(o.toMove || o.colour), last: o.last };
    sync(st); drawAmbient(st);
  }
  function clearAmb(st) { while (st.gAmb.firstChild) st.gAmb.removeChild(st.gAmb.firstChild); }
  function drawAmbient(st) {
    clearAmb(st); var b = st.board; if (!b || !st.amb) return;
    var g = st.gAmb, tm = st.amb.toMove;
    [1, 2].forEach(function (c) {
      if (tm && tm !== c) return;
      var d = edgePath(st, sidesOf(c)); if (!d) return;
      el('path', { 'class': 'fx-breathe', d: d, fill: 'none', stroke: css(st.col[c]), 'stroke-width': 13, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', style: 'animation-delay:' + (c === 2 ? '-2.1s' : '0s') }, g);
    });
    // the last stone: a faint highlight that slowly travels round its rim
    var li = st.amb.last !== undefined && st.amb.last !== null ? cellIdx(st.amb.last, st.n) : -1, x, y;
    if (li >= 0) { var p = cxy(li, st.n); x = p[0]; y = p[1]; }
    else { var lr = b.querySelector('.last'); if (lr) { x = +lr.getAttribute('cx'); y = +lr.getAttribute('cy'); } }
    if (x === undefined) return;
    var R = S * 0.68 - 2.2, circ = 2 * Math.PI * R;
    var sh = el('g', { 'class': 'fx-shimmer' }, g);
    el('circle', { cx: x, cy: y, r: R, fill: 'none', stroke: css(st.col.light), 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-dasharray': (circ * 0.16).toFixed(1) + ' ' + circ.toFixed(1) }, sh);
    el('circle', { cx: x, cy: y, r: R, fill: 'none', stroke: css(st.col.light), 'stroke-width': 1.2, 'stroke-linecap': 'round', 'stroke-dasharray': (circ * 0.06).toFixed(1) + ' ' + circ.toFixed(1), 'stroke-dashoffset': (-circ * 0.5).toFixed(1), opacity: 0.6 }, sh);
  }

  /* ---------- cancel ---------- */
  function cancelMain(st) {
    st.timers.forEach(clearTimeout); st.timers = [];
    st.tasks = []; st.shards = []; st.painters = []; st.fire = [];
    if (st.ctx) { st.ctx.setTransform(1, 0, 0, 1, 0, 0); st.ctx.clearRect(0, 0, st.cv.width, st.cv.height); }
    st.stoneAnims.forEach(function (a) { try { a.cancel(); } catch (e) { /* ignore */ } }); st.stoneAnims = [];
    if (st.board) Array.prototype.forEach.call(st.board.querySelectorAll('.stone, .ring, .num'), function (s) { if (s.style && (s.style.fill || s.style.transform || s.style.opacity)) { s.style.fill = ''; s.style.transform = ''; s.style.opacity = ''; } });
    clearPersist(st);
    while (st.gMo.firstChild) st.gMo.removeChild(st.gMo.firstChild);
    var rs = st.resolvers; st.resolvers = []; st.busy = 0; rs.forEach(function (f) { f(); });
  }
  function cancel(host) {
    var st = state(host, false); if (!st) return;
    cancelMain(st);
    if (st.board) Array.prototype.forEach.call(st.board.querySelectorAll('.stone, .ring, .num'), function (s) { s.style.transformBox = ''; s.style.transformOrigin = ''; });
    st.amb = null; destroy(st);
  }

  window.HexFx = { victory: victory, defeat: defeat, moment: moment, ambient: ambient, cancel: cancel, reduced: reduced };
})();
