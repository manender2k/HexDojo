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
    st = host.__hexfx = { host: host, alive: true, id: ++uid, timers: [], tasks: [], raf: 0, stoneAnims: [], shards: [], busy: 0, persist: null, amb: null, resolvers: [], board: null, n: 0 };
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
  function idleCheck(st) { if (st.alive && !st.busy && !st.persist && !st.amb && !st.tasks.length && !st.shards.length) destroy(st); }
  function later(st, ms, f) { var id = setTimeout(function () { st.timers = st.timers.filter(function (x) { return x !== id; }); if (st.alive) f(); }, ms); st.timers.push(id); return id; }
  // one rAF loop per board: runs tasks (fn(t) -> true while alive) and the shard canvas
  function addTask(st, fn) { st.tasks.push(fn); if (!st.raf) st.raf = (window.requestAnimationFrame || setTimeout)(function loop(t) { tick(st, t || now()); }); }
  function tick(st, t) {
    st.raf = 0; if (!st.alive) return;
    if (!st.host.isConnected) { destroy(st); return; }
    st.tasks = st.tasks.filter(function (f) { try { return f(t); } catch (e) { return false; } });
    drawShards(st, t);
    if (st.tasks.length || st.shards.length) st.raf = (window.requestAnimationFrame || setTimeout)(function (t2) { tick(st, t2 || now()); });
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
    addTask(st, function () { return false; });
  }
  function drawShards(st, t) {
    if (!st.shards.length) return;
    canvasMap(st); if (!st.map) return;
    var ctx = st.ctx || (st.ctx = st.cv.getContext('2d')); if (!ctx) { st.shards = []; return; }
    var m = st.map, dt = Math.min(0.05, ((t - (st.lastT || t)) / 1000)) || 0.016; st.lastT = t;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, st.cv.width, st.cv.height);
    ctx.setTransform(m[0], 0, 0, m[0], m[1], m[2]);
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
    if (!st.shards.length) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, st.cv.width, st.cv.height); st.lastT = 0; }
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

  /* ---------- victory ---------- */
  function victory(host, o) {
    o = o || {};
    var st = state(host, true); if (!st) return done();
    cancelMain(st); prep(st, o);
    var n = st.n, colour = colourNum(o.winner) || 1, path = (o.winPath || []).filter(function (i) { return i >= 0 && i < n * n; });
    var gm = st.gMain, red = reduced(), col = st.col[colour];
    if (!path.length) {
      // no chain (resign / time): a warm glow on the winner's edges and one soft wave
      var cc = boardCentre(st);
      edgeGlow(st, gm, colour, { duration: 1400, peak: 0.4 });
      if (!red) { ripple(st, gm, cc[0], cc[1], { colour: st.col.gold, duration: 1300, peak: 0.5 }); burst(st, cc[0], cc[1], 26, { colour: col, speed: 150, life: 1900 }); exhale(st, 500); }
      persistVictory(st, colour, []);
      return effect(st, red ? 600 : 1700);
    }
    var fin = lastMove(o, n), f = path.indexOf(fin); if (f < 0) f = path.length - 1;
    var pts = chainPoints(path, n, colour);   // pts[k+1] is stone path[k]
    var gThread = el('g', { 'class': 'fx-thread' }, gm);
    var full = dOf(pts);
    var under = el('path', { d: full, fill: 'none', stroke: css(mix(col, st.col.light, 0.2)), 'stroke-width': 9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0 }, gThread);
    if (red) {
      anim(st, under, [{ opacity: 0 }, { opacity: 0.22 }], { duration: 450 });
      var th = el('path', { d: full, fill: 'none', stroke: css(st.col.gold), 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0 }, gThread);
      anim(st, th, [{ opacity: 0 }, { opacity: 0.85 }], { duration: 450 });
      path.forEach(function (i) { lightStone(st, gm, i, colour, { quiet: true, delay: 0 }); });
      edgeGlow(st, gm, colour, { duration: 600 });
      persistVictory(st, colour, path);
      return effect(st, 650);
    }
    // two halves travel from each edge and meet on the winning stone
    var A = pts.slice(0, f + 2), B = pts.slice(f + 1).reverse();
    var LA = polyLen(A), LB = polyLen(B), la = LA[LA.length - 1], lb = LB[LB.length - 1], lmax = Math.max(la, lb, 1);
    var steps = Math.max(f + 1, path.length - f), T = clamp(steps * 150, 700, 1350), t0 = now() + 120;
    var parts = [{ p: A, L: LA, len: la, start: T * (1 - la / lmax), stones: path.slice(0, f + 1) }, { p: B, L: LB, len: lb, start: T * (1 - lb / lmax), stones: path.slice(f).reverse() }];
    edgeGlow(st, gm, colour, { duration: T + 900, delay: 120, peak: 0.3, rest: 0.2 });
    parts.forEach(function (pt, pi) {
      if (pt.len < 1) return;
      pt.el = el('path', { d: dOf(pt.p), fill: 'none', stroke: css(st.col.gold), 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': pt.len + ' ' + (pt.len + 1), 'stroke-dashoffset': pt.len }, gThread);
      pt.spark = el('g', { 'class': 'fx-spark', opacity: 0 }, gThread);
      el('circle', { r: 9, fill: css(st.col.light), opacity: 0.35 }, pt.spark);
      el('circle', { r: 3.6, fill: css(st.col.light) }, pt.spark);
      pt.lit = {};
      pt.stones.forEach(function (i, j) { if (pi === 1 && j === pt.stones.length - 1) return; pt.lit[j] = false; });
    });
    anim(st, under, [{ opacity: 0 }, { opacity: 0.2 }], { duration: T, delay: 120, easing: 'linear' });
    // the final stone lights once both halves arrive
    addTask(st, function (t) {
      var el2 = t - t0, alive = false;
      parts.forEach(function (pt, pi) {
        if (!pt.el) return;
        var a = (el2 - pt.start) / (T - pt.start || 1); if (a < 0) { alive = true; return; }
        a = Math.min(1, a); var e = a * (0.55 + 0.45 * a), d = e * pt.len;
        pt.el.setAttribute('stroke-dashoffset', (pt.len - d).toFixed(1));
        var q = pointAt(pt.p, pt.L, d); pt.spark.setAttribute('transform', 'translate(' + q[0].toFixed(1) + ' ' + q[1].toFixed(1) + ')');
        pt.spark.setAttribute('opacity', a >= 1 ? 0 : Math.min(1, a * 6).toFixed(2));
        pt.stones.forEach(function (i, j) {
          if (pt.lit[j] !== false || d < pt.L[j + 1] - 2) return;
          pt.lit[j] = true; lightStone(st, gm, i, colour, {});
          var c = cxy(i, n); burst(st, c[0], c[1], 3, { colour: col, speed: 60, life: 1300, size: 2.4, gold: 0.5 });
        });
        if (a < 1) alive = true;
      });
      return alive;
    });
    // the connection beat
    var beat = T + 120, fc = cxy(path[f], n);
    later(st, beat, function () {
      lightStone(st, gm, path[f], colour, { gold: true, flash: 0.95 });
      ripple(st, gm, fc[0], fc[1], { colour: st.col.gold, width: 3, peak: 0.75, duration: 1150 });
      ripple(st, gm, fc[0], fc[1], { colour: mix(col, st.col.light, 0.2), width: 1.6, peak: 0.5, duration: 1350, delay: 90, reach: 0.9 });
      edgeGlow(st, gm, colour, { duration: 1100, peak: 0.42, rest: 0.18, thinPeak: 1, thinRest: 0.55 });
      burst(st, fc[0], fc[1], 46, { colour: col, speed: 230, lift: 55, life: 2300, size: 3.4, gold: 0.32 });
    });
    if (o.flawless) later(st, beat + 260, function () { sweep(st, gThread, pts, 900); path.forEach(function (i, k) { glint(st, gm, i, 260 + k * 900 / path.length); }); });
    if (o.comeback) later(st, beat + 380, function () {
      ripple(st, gm, fc[0], fc[1], { colour: mix(st.col.gold, st.col.light, 0.35), width: 4, peak: 0.95, duration: 1250, fill: st.col.gold });
      edgeGlow(st, gm, colour, { duration: 1000, peak: 0.55, rest: 0.2, thinPeak: 1, thinRest: 0.6 });
      burst(st, fc[0], fc[1], 30, { colour: st.col.gold, speed: 270, lift: 70, life: 2200, size: 3, gold: 0.6 });
    });
    exhale(st, beat + 420, o.comeback ? 0.014 : 0.01);
    persistVictory(st, colour, path);
    return effect(st, beat + 1300 + (o.flawless || o.comeback ? 250 : 0));
  }
  function sweep(st, parent, pts, ms) {
    var L = polyLen(pts), len = L[L.length - 1], seg = Math.min(70, len * 0.3);
    var p = el('path', { d: dOf(pts), fill: 'none', stroke: css(mix(st.col.gold, st.col.light, 0.55)), 'stroke-width': 4.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': seg + ' ' + (len + seg), opacity: 0.95 }, parent);
    anim(st, p, [{ strokeDashoffset: seg, opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.85 }, { strokeDashoffset: -len, opacity: 0 }], { duration: ms, easing: 'cubic-bezier(.45,.05,.4,1)', fill: 'forwards' });
  }
  function glint(st, parent, i, delay) {
    var c = cxy(i, st.n), g = el('path', { d: 'M' + c[0] + ' ' + (c[1] - 9) + 'L' + (c[0] + 2) + ' ' + (c[1] - 2) + 'L' + (c[0] + 9) + ' ' + c[1] + 'L' + (c[0] + 2) + ' ' + (c[1] + 2) + 'L' + c[0] + ' ' + (c[1] + 9) + 'L' + (c[0] - 2) + ' ' + (c[1] + 2) + 'L' + (c[0] - 9) + ' ' + c[1] + 'L' + (c[0] - 2) + ' ' + (c[1] - 2) + 'Z', fill: css(st.col.light), opacity: 0 }, parent);
    anim(st, g, [{ opacity: 0, transform: 'scale(.2) rotate(0deg)' }, { opacity: 0.95, transform: 'scale(1) rotate(45deg)', offset: 0.4 }, { opacity: 0, transform: 'scale(.3) rotate(90deg)' }], { duration: 620, delay: delay, fill: 'forwards' });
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
    st.tasks = []; st.shards = [];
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
