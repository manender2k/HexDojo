/* Hex Dojo analysis engine.
 *
 * HexEngineCore (pure, no DOM): runs in the Web Worker, in Node (tests) and, as a fallback, on the page's main thread.
 *   - Search: MCTS + RAVE with bridge-saving playouts (as in HexCore.Search) plus a two-distance (Queenbee-style)
 *     evaluation used as a progressive-bias prior when a tree node is expanded, root must-play handling
 *     (instant win / single must-block / proven loss) and calibrated win probabilities.
 *   - think / bestMove / analyzeGame as described in docs/CONTRACTS.md.
 * HexEngine (page only): HexEngine.create() -> client that talks to a Worker built from #hex-worker-src,
 *   or runs HexEngineCore on the main thread in time slices if the worker cannot start.
 *
 * Bot levels (bestMove):
 *   1 beginner : 300 playouts, picks among the top 6 moves with strong randomness, misses a must-block 20% of the time
 *   2 casual   : 1500 playouts, picks among the top 3 (visit-weighted)
 *   3 club     : 0.8 s, top move (tiny randomness between near-equal moves)
 *   4 strong   : 1.8 s, top move
 *   5 max      : timeMs (default 4 s), top move
 *   A caller may pass timeMs to cap the time of levels 3-4 (e.g. when the clock runs low).
 *
 * Accuracy (analyzeGame): chess.com-style per-move accuracy from the win-probability loss in percent:
 *   acc = 103.1668 * exp(-0.04354 * lossPct) - 3.1669, clamped to 0..100; a side's accuracy is the mean over its moves.
 */
var HexEngineCore = (function () {
  'use strict';
  var Core = (typeof HexCore !== 'undefined') ? HexCore : (typeof require === 'function' ? require('./core.js') : null);
  var NB = Core.NB, cellName = Core.cellName, parseCell = Core.parseCell;
  var INF = 999;
  var COL = ['', 'Red', 'Blue'];
  var now = (typeof performance !== 'undefined' && performance.now) ? function () { return performance.now(); } : function () { return Date.now(); };

  /* ---------------- geometry + workspaces (cached per board size) ---------------- */
  var GEO = {};
  function geo(n) {
    if (GEO[n]) return GEO[n];
    var N = n * n, nb = new Int16Array(N * 6).fill(-1), i, k;
    var edge = [null, [new Uint8Array(N), new Uint8Array(N)], [new Uint8Array(N), new Uint8Array(N)]];
    for (i = 0; i < N; i++) {
      var c = i % n, r = (i - c) / n;
      for (k = 0; k < 6; k++) {
        var cc = c + NB[k][0], rr = r + NB[k][1];
        if (cc >= 0 && rr >= 0 && cc < n && rr < n) nb[i * 6 + k] = rr * n + cc;
      }
      if (r === 0) edge[1][0][i] = 1; if (r === n - 1) edge[1][1][i] = 1;
      if (c === 0) edge[2][0][i] = 1; if (c === n - 1) edge[2][1][i] = 1;
    }
    var g = GEO[n] = {
      n: n, N: N, nb: nb, edge: edge,
      gid: new Int32Array(N), gq: new Int32Array(N), libS: new Int32Array(N + 1), libE: new Int32Array(N + 1), libs: new Int32Array(N * 7),
      gEdge: [new Uint8Array(N), new Uint8Array(N)], mark: new Int32Array(N), markId: 1,
      q: new Int32Array(N + 2), cnt: new Uint8Array(N),
      dA: new Int16Array(N), dB: new Int16Array(N), potR: new Int16Array(N), potB: new Int16Array(N), dq: new Int32Array(2 * N + 4), dd: new Int16Array(N)
    };
    return g;
  }
  function edgeDist(n, idx, col, side) {
    var c = idx % n, r = (idx - c) / n;
    if (col === 1) return side ? n - 1 - r : r;
    return side ? n - 1 - c : c;
  }
  function bumpMark(g) { if (++g.markId > 1e9) { g.mark.fill(0); g.markId = 1; } return g.markId; }

  /* groups of colour col: gid per cell (-1 otherwise), liberties per group, edge contact per group */
  function groups(g, b, col) {
    var N = g.N, n = g.n, gid = g.gid, gq = g.gq, nb = g.nb, ng = 0, lp = 0, i, k;
    gid.fill(-1);
    var e0 = g.edge[col][0], e1 = g.edge[col][1];
    for (i = 0; i < N; i++) {
      if (b[i] !== col || gid[i] >= 0) continue;
      var qh = 0, qt = 0, t0 = 0, t1 = 0; gq[qt++] = i; gid[i] = ng;
      var m = bumpMark(g); g.libS[ng] = lp;
      while (qh < qt) {
        var u = gq[qh++]; if (e0[u]) t0 = 1; if (e1[u]) t1 = 1;
        for (k = 0; k < 6; k++) {
          var v = nb[u * 6 + k]; if (v < 0) continue;
          if (b[v] === col) { if (gid[v] < 0) { gid[v] = ng; gq[qt++] = v; } }
          else if (b[v] === 0 && g.mark[v] !== m) { g.mark[v] = m; g.libs[lp++] = v; }
        }
      }
      g.libE[ng] = lp; g.gEdge[0][ng] = t0; g.gEdge[1][ng] = t1; ng++;
    }
    g.ng = ng; void n;
    return ng;
  }
  /* two-distance from edge `side` of colour col (groups(g,b,col) must have been called), written into d */
  function twoDist(g, b, col, side, d) {
    var N = g.N, nb = g.nb, q = g.q, cnt = g.cnt, gid = g.gid, libs = g.libs, i, k, qt = 0, qh = 0;
    var edge = g.edge[col][side];
    d.fill(INF); cnt.fill(0);
    for (i = 0; i < N; i++) if (b[i] === 0 && edge[i]) { d[i] = 1; q[qt++] = i; }
    for (var gg = 0; gg < g.ng; gg++) if (g.gEdge[side][gg]) for (i = g.libS[gg]; i < g.libE[gg]; i++) { var lb = libs[i]; if (d[lb] === INF) { d[lb] = 1; q[qt++] = lb; } }
    while (qh < qt) {
      var u = q[qh++], du = d[u], m = bumpMark(g); g.mark[u] = m;
      for (k = 0; k < 6; k++) {
        var v = nb[u * 6 + k]; if (v < 0) continue;
        var bv = b[v], x;
        if (bv === 0) {
          if (g.mark[v] !== m) { g.mark[v] = m; if (d[v] === INF && ++cnt[v] >= 2) { d[v] = du + 1; q[qt++] = v; } }
        } else if (bv === col) {
          var G = gid[v];
          for (var j = g.libS[G]; j < g.libE[G]; j++) {
            x = libs[j];
            if (g.mark[x] !== m) { g.mark[x] = m; if (d[x] === INF && ++cnt[x] >= 2) { d[x] = du + 1; q[qt++] = x; } }
          }
        }
      }
    }
  }
  /* potentials for colour col into pot (Int16Array); returns {min, mob} */
  function potentials(g, b, col, pot) {
    groups(g, b, col);
    twoDist(g, b, col, 0, g.dA); twoDist(g, b, col, 1, g.dB);
    var min = INF, mob = 0, dA = g.dA, dB = g.dB;
    for (var i = 0; i < g.N; i++) {
      if (b[i] !== 0) { pot[i] = INF; continue; }
      var p = dA[i] + dB[i]; if (p > INF) p = INF; pot[i] = p;
      if (p < min) { min = p; mob = 1; } else if (p === min) mob++;
    }
    return { min: min, mob: mob };
  }
  /* stones still needed by col: 0-1 BFS, own stones free, empty cost 1 */
  function need(g, b, col) {
    var N = g.N, nb = g.nb, dq = g.dq, dd = g.dd, head = N + 2, tail = N + 2, i, k;
    var e0 = g.edge[col][0], e1 = g.edge[col][1];
    dd.fill(INF);
    for (i = 0; i < N; i++) if (e0[i] && b[i] !== 3 - col) {
      var w = b[i] === col ? 0 : 1; dd[i] = w;
      if (w === 0) dq[--head] = i; else dq[tail++] = i;
    }
    var best = INF;
    while (head < tail) {
      var u = dq[head++];
      if (e1[u]) { if (dd[u] < best) best = dd[u]; }
      for (k = 0; k < 6; k++) {
        var v = nb[u * 6 + k]; if (v < 0 || b[v] === 3 - col) continue;
        var nd = dd[u] + (b[v] === col ? 0 : 1);
        if (nd < dd[v]) { dd[v] = nd; if (b[v] === col) dq[--head] = v; else dq[tail++] = v; }
      }
    }
    return best;
  }
  /* fast connectivity test with workspace */
  function connectedF(g, b, col) {
    var N = g.N, nb = g.nb, q = g.q, qt = 0, e0 = g.edge[col][0], e1 = g.edge[col][1], m = bumpMark(g), i, k;
    for (i = 0; i < N; i++) if (e0[i] && b[i] === col) { g.mark[i] = m; q[qt++] = i; }
    for (var h = 0; h < qt; h++) {
      var u = q[h]; if (e1[u]) return true;
      for (k = 0; k < 6; k++) { var v = nb[u * 6 + k]; if (v >= 0 && b[v] === col && g.mark[v] !== m) { g.mark[v] = m; q[qt++] = v; } }
    }
    return false;
  }
  function winnerF(g, b) { return connectedF(g, b, 1) ? 1 : connectedF(g, b, 2) ? 2 : 0; }
  /* every cell where col connects immediately */
  function winsOf(g, b, col) {
    var out = [];
    for (var i = 0; i < g.N; i++) {
      if (b[i] !== 0) continue;
      // quick filter: must touch an own stone or the own edge
      var ok = g.edge[col][0][i] || g.edge[col][1][i];
      for (var k = 0; k < 6 && !ok; k++) { var v = g.nb[i * 6 + k]; if (v >= 0 && b[v] === col) ok = 1; }
      if (!ok) continue;
      b[i] = col; if (connectedF(g, b, col)) out.push(i); b[i] = 0;
    }
    return out;
  }

  /* ---------------- MCTS with RAVE + two-distance prior ---------------- */
  var PT = new Float32Array(32);
  (function () { for (var i = 0; i < 32; i++) PT[i] = Math.pow(0.5, i); })();
  var PARAM = { K: 500, C: 0.06, PB: 0.8, EXP: 1 };
  function mkNode(move, p) { return { m: move, N: 0, W: 0, rN: 0, rW: 0, p: p, ch: null }; }

  function Search(board0, n, toMove, opt) {
    opt = opt || {};
    var g = geo(n), N2 = n * n, nb = g.nb;
    var b = new Int8Array(N2), owner = new Int8Array(N2), order = new Int32Array(N2);
    var potR = new Int16Array(N2), potB = new Int16Array(N2);
    var seen = new Uint8Array(N2), stack = new Int32Array(N2);
    var root = mkNode(-1, 1), K = PARAM.K, C = PARAM.C, PB = opt.noPrior ? 0 : PARAM.PB, EXP = PARAM.EXP;
    var restrict = opt.restrict || null;
    var pathNodes = new Array(N2 + 2), pathPlayers = new Int8Array(N2 + 2);
    this.root = root; this.sims = 0; this.n = n; this.toMove = toMove;

    function expand(node, player, isRoot) {
      var kids = [], i;
      var usePrior = PB > 0;
      if (usePrior) {
        var er = potentials(g, b, 1, potR), eb = potentials(g, b, 2, potB);
        for (i = 0; i < N2; i++) {
          if (b[i] !== 0) continue;
          if (isRoot && restrict && restrict.indexOf(i) < 0) continue;
          var dr = potR[i] - er.min, db = potB[i] - eb.min;
          if (dr > 31) dr = 31; if (db > 31) db = 31;
          var pr = PT[dr], pb = PT[db];
          kids.push(mkNode(i, 0.6 * (pr > pb ? pr : pb) + 0.4 * (pr + pb) * 0.5));
        }
      } else {
        for (i = 0; i < N2; i++) if (b[i] === 0 && !(isRoot && restrict && restrict.indexOf(i) < 0)) kids.push(mkNode(i, 0));
      }
      node.ch = kids; void player;
    }
    function redConnected() {
      seen.fill(0); var sp = 0, i;
      for (i = 0; i < n; i++) if (b[i] === 1) { seen[i] = 1; stack[sp++] = i; }
      while (sp) {
        var idx = stack[--sp];
        if (idx >= N2 - n) return true;
        for (var k = 0; k < 6; k++) { var j = nb[idx * 6 + k]; if (j >= 0 && !seen[j] && b[j] === 1) { seen[j] = 1; stack[sp++] = j; } }
      }
      return false;
    }
    this.run = function (sims) {
      for (var s = 0; s < sims; s++) {
        b.set(board0); owner.fill(0);
        var node = root, player = toMove, depth = 0, last = -1, i;
        pathNodes[0] = root;
        for (;;) {
          if (node.ch === null) {
            if (node === root || node.N >= EXP) expand(node, player, node === root);
            else break;
          }
          var kids = node.ch; if (kids.length === 0) break;
          var best = null, bestV = -1e9, lg = Math.log(node.N + 2);
          for (i = 0; i < kids.length; i++) {
            var ch = kids[i], cn = ch.N, q = cn ? ch.W / cn : 0.5, v;
            if (ch.rN) {
              var beta = Math.sqrt(K / (3 * cn + K)), qr = ch.rW / ch.rN;
              v = (1 - beta) * q + beta * qr;
            } else v = q;
            v += PB * ch.p / (cn + 1) + C * Math.sqrt(lg / (cn + 1));
            if (v > bestV) { bestV = v; best = ch; }
          }
          b[best.m] = player; owner[best.m] = player; last = best.m;
          pathPlayers[depth] = player; depth++; pathNodes[depth] = best;
          player = 3 - player;
          node = best;
        }
        // playout with bridge saving
        var m = 0;
        for (i = 0; i < N2; i++) if (b[i] === 0) order[m++] = i;
        for (i = m - 1; i > 0; i--) { var jj = (Math.random() * (i + 1)) | 0; var t = order[i]; order[i] = order[jj]; order[jj] = t; }
        var ptr = 0, remaining = m;
        while (remaining > 0) {
          var mv = -1;
          if (last >= 0) {
            var base = last * 6, start = (Math.random() * 6) | 0;
            for (var k = 0; k < 6 && mv < 0; k++) {
              var i0 = (start + k) % 6;
              var a0 = nb[base + i0], a1 = nb[base + (i0 + 1) % 6], a2 = nb[base + (i0 + 2) % 6];
              if (a0 < 0 || a1 < 0 || a2 < 0) continue;
              if (b[a0] === player && b[a2] === player && b[a1] === 0) mv = a1;
            }
          }
          if (mv < 0) { while (b[order[ptr]] !== 0) ptr++; mv = order[ptr++]; }
          b[mv] = player; owner[mv] = player; last = mv; player = 3 - player; remaining--;
        }
        var win = redConnected() ? 1 : 2;
        root.N++;
        for (i = 0; i < depth; i++) {
          var p = pathPlayers[i], parent = pathNodes[i], child = pathNodes[i + 1];
          child.N++; if (win === p) child.W++;
          var ks = parent.ch;
          for (var x = 0; x < ks.length; x++) { var kc = ks[x]; if (owner[kc.m] === p) { kc.rN++; if (win === p) kc.rW++; } }
        }
        if (depth === 0 && root.ch) { // root unexpanded-leaf case cannot happen; keep RAVE fresh for root anyway
        }
      }
      this.sims += sims;
    };
    function pvFrom(node) {
      var pv = [], cur = node;
      while (cur && pv.length < 8) {
        pv.push(cur.m);
        if (!cur.ch || !cur.ch.length) break;
        var bst = null; for (var i = 0; i < cur.ch.length; i++) if (!bst || cur.ch[i].N > bst.N) bst = cur.ch[i];
        if (!bst || bst.N < 3) break; cur = bst;
      }
      return pv;
    }
    this.ranked = function () {
      if (!root.ch) return [];
      return root.ch.slice().sort(function (a, c) { return c.N - a.N || c.p - a.p; }).map(function (k) {
        var wr = k.N ? k.W / k.N : (k.rN ? k.rW / k.rN : 0.5);
        return { idx: k.m, visits: k.N, raw: wr, node: k };
      });
    };
    this.pv = function (entry) { return pvFrom(entry.node); };
    /* mover's raw value: visit-weighted mix of the top child */
    this.value = function () {
      if (!root.ch || !root.ch.length) return 0.5;
      var bst = null; for (var i = 0; i < root.ch.length; i++) if (!bst || root.ch[i].N > bst.N) bst = root.ch[i];
      return bst.N ? bst.W / bst.N : 0.5;
    };
  }

  /* ---------------- calibration ---------------- */
  function sig(z) { return 1 / (1 + Math.exp(-z)); }
  function logit(p) { p = p < 0.004 ? 0.004 : p > 0.996 ? 0.996 : p; return Math.log(p / (1 - p)); }
  var CAL = { a: 1.25, b: 0.12 };
  /* raw MCTS winrate for the mover + two-distance race (opponent's min potential minus mover's) -> probability */
  function calibrate(raw, race) {
    if (raw >= 0.999) return 0.999; if (raw <= 0.001) return 0.001;
    var r = race > 6 ? 6 : race < -6 ? -6 : race;
    return sig(CAL.a * logit(raw) + CAL.b * r);
  }

  /* ---------------- position context ---------------- */
  function context(b, n) {
    var g = geo(n);
    var potR = new Int16Array(n * n), potB = new Int16Array(n * n);
    var er = potentials(g, b, 1, potR), eb = potentials(g, b, 2, potB);
    var ctx = {
      n: n, g: g, pot: [null, potR, potB], min: [0, er.min, eb.min], mob: [0, er.mob, eb.mob],
      need: [0, need(g, b, 1), need(g, b, 2)], wins: [null, winsOf(g, b, 1), winsOf(g, b, 2)], weak: [0, -1, -1], weakGain: [0, 0, 0]
    };
    for (var col = 1; col <= 2; col++) weakLink(b, ctx, col);
    return ctx;
  }
  /* the empty cell on col's best routes whose loss hurts col most */
  function weakLink(b, ctx, col) {
    var g = ctx.g, n = ctx.n, pot = ctx.pot[col], cand = [], i, tmp = new Int16Array(n * n);
    if (ctx.min[col] >= INF) return;
    for (i = 0; i < n * n; i++) if (b[i] === 0 && pot[i] <= ctx.min[col] + 1) cand.push(i);
    cand.sort(function (x, y) { return pot[x] - pot[y]; });
    if (cand.length > 14) cand.length = 14;
    var best = -1, gain = 0;
    for (i = 0; i < cand.length; i++) {
      b[cand[i]] = 3 - col; var e = potentials(g, b, col, tmp); b[cand[i]] = 0;
      var d = Math.min(e.min, 60) - ctx.min[col];
      if (d > gain) { gain = d; best = cand[i]; }
    }
    ctx.weak[col] = best; ctx.weakGain[col] = gain;
  }

  /* local edge-template solver: is the stone at idx (colour col) connected to edge `side` inside a small region
     even if the opponent moves first? Covers bridge-to-edge (row 2) and ziggurat-type templates (row 3). */
  function edgeTemplate(b, n, idx, col, side) {
    var dist = edgeDist(n, idx, col, side);
    if (dist < 1 || dist > 2) return false;
    var c = idx % n, r = (idx - c) / n, along = col === 1 ? c : r, reg = [], i;
    for (i = 0; i < n * n; i++) {
      var ci = i % n, ri = (i - ci) / n, d = edgeDist(n, i, col, side), al = col === 1 ? ci : ri;
      if (d > dist || i === idx) continue;
      if (al < along - dist - 1 || al > along + dist + 1) continue;
      if (b[i] === 3 - col) continue;
      reg.push(i);
    }
    var inReg = new Uint8Array(n * n); for (i = 0; i < reg.length; i++) inReg[reg[i]] = 1; inReg[idx] = 1;
    var g = geo(n), e = g.edge[col][side], nb = g.nb;
    var seen = new Int32Array(n * n), sid = 0, st = new Int32Array(n * n);
    function reach(pass) {
      sid++; var sp = 0; st[sp++] = idx; seen[idx] = sid;
      while (sp) {
        var u = st[--sp]; if (e[u]) return true;
        for (var k = 0; k < 6; k++) { var v = nb[u * 6 + k]; if (v < 0 || seen[v] === sid || !inReg[v]) continue; if (b[v] === col || (pass && b[v] === 0)) { seen[v] = sid; st[sp++] = v; } }
      }
      return false;
    }
    var budget = 60000;
    function completions() {
      var c2 = 0;
      for (var y = 0; y < reg.length && c2 < 2; y++) { var z = reg[y]; if (b[z] !== 0) continue; b[z] = col; if (reach(false)) c2++; b[z] = 0; budget--; }
      return c2;
    }
    function safe() { return reach(false) || completions() >= 2; }
    function proven(depth) {
      if (safe()) return true;
      if (!reach(true) || depth <= 0 || budget <= 0) return false;
      for (var a = 0; a < reg.length; a++) {
        var x = reg[a]; if (b[x] !== 0) continue;
        b[x] = 3 - col; var ok = false;
        if (!reach(true)) ok = false;
        else if (safe()) ok = true;
        else {
          // defender: try cells near the intrusion first, nearer the edge first
          var ds = reg.filter(function (y) { return b[y] === 0; }).sort(function (p, q) { return hexDist(n, p, x) - hexDist(n, q, x) || edgeDist(n, p, col, side) - edgeDist(n, q, col, side); });
          for (var dI = 0; dI < ds.length && !ok && budget > 0; dI++) { var y = ds[dI]; b[y] = col; budget--; ok = proven(depth - 2); b[y] = 0; }
        }
        b[x] = 0; if (!ok) return false;
      }
      return true;
    }
    return proven(2 * dist);
  }

  /* ---------------- tags + explanations ---------------- */
  function hexDist(n, a, bIdx) {
    var ac = a % n, ar = (a - ac) / n, bc = bIdx % n, br = (bIdx - bc) / n;
    var dc = bc - ac, dr = br - ar;
    return (Math.abs(dc) + Math.abs(dr) + Math.abs(dc + dr)) / 2;
  }
  function cn(n, i) { return cellName(i % n, (i - (i % n)) / n); }
  function edgeName(col, side) { return col === 1 ? (side ? 'bottom' : 'top') : (side ? 'right' : 'left'); }

  /* tags for colour P playing idx on board b (b is restored), with ctx = context(b) */
  function tagsFor(b, n, P, idx, ctx) {
    var g = geo(n), Q = 3 - P, nb = g.nb, tags = [], info = { bridgeTo: -1, edge: '', afterNeed: 0, oppNeedAfter: 0 }, k;
    if (b[idx] !== 0) return { tags: tags, info: info };
    var add = function (t) { if (tags.indexOf(t) < 0) tags.push(t); };
    b[idx] = P;
    var wins = connectedF(g, b, P);
    if (wins) add('win');
    if (ctx.wins[Q].indexOf(idx) >= 0) add('stop-win');
    if (!wins && winsOf(g, b, P).length) add('forcing');
    for (k = 0; k < 6; k++) {
      var n0 = nb[idx * 6 + k], n1 = nb[idx * 6 + (k + 1) % 6], n2 = nb[idx * 6 + (k + 2) % 6];
      if (n0 < 0 || n1 < 0) continue;
      // bridge partner of idx through n0, n1
      var nc = (idx % n) + NB[k][0] + NB[(k + 1) % 6][0], nr = ((idx - idx % n) / n) + NB[k][1] + NB[(k + 1) % 6][1];
      if (nc >= 0 && nr >= 0 && nc < n && nr < n) {
        var pIdx = nr * n + nc;
        if (b[pIdx] === P && b[n0] === 0 && b[n1] === 0) { add('bridge'); if (info.bridgeTo < 0) info.bridgeTo = pIdx; }
      }
      if (n2 < 0) continue;
      if (b[n0] === P && b[n2] === P && b[n1] === Q) add('save-bridge');
      if (b[n0] === Q && b[n2] === Q && b[n1] === 0) add('intrusion');
    }
    for (var side = 0; side < 2; side++) {
      var d = edgeDist(n, idx, P, side);
      if ((d === 1 || d === 2) && edgeTemplate(b, n, idx, P, side)) { add('edge-template'); info.edge = edgeName(P, side); }
      if (d === 1) { // ladder: pushing along the second row with an enemy stone in front on the edge row
        var sameRowOwn = false, enemyFront = false;
        for (k = 0; k < 6; k++) {
          var v = nb[idx * 6 + k]; if (v < 0) continue;
          var dv = edgeDist(n, v, P, side);
          if (dv === 1 && b[v] === P) sameRowOwn = true;
          if (dv === 0 && b[v] === Q) enemyFront = true;
        }
        if (sameRowOwn && enemyFront) add('ladder');
      }
      // blocking the opponent's ladder on its edge row
      if (edgeDist(n, idx, Q, side) === 0) {
        var oppSecond = false, ownEdge = false;
        for (k = 0; k < 6; k++) { var w = nb[idx * 6 + k]; if (w < 0) continue; if (b[w] === Q && edgeDist(n, w, Q, side) === 1) oppSecond = true; if (b[w] === P && edgeDist(n, w, Q, side) === 0) ownEdge = true; }
        if (oppSecond && ownEdge) add('ladder');
      }
    }
    // escape: a template-connected stone near the edge ahead of an own ladder
    if (tags.indexOf('edge-template') >= 0) {
      for (var j = 0; j < n * n; j++) {
        if (b[j] !== P || j === idx || hexDist(n, idx, j) > 4) continue;
        for (var s2 = 0; s2 < 2; s2++) if (edgeDist(n, j, P, s2) === 1) {
          for (k = 0; k < 6; k++) { var z = nb[j * 6 + k]; if (z >= 0 && b[z] === Q && edgeDist(n, z, P, s2) === 0) { add('escape'); break; } }
        }
      }
    }
    // race after the move
    var tmp = new Int16Array(n * n);
    var oppAfter = potentials(g, b, Q, tmp).min, ownAfter = potentials(g, b, P, tmp).min;
    info.afterNeed = need(g, b, P); info.oppNeedAfter = need(g, b, Q);
    info.ownGain = ctx.min[P] - Math.min(ownAfter, 60); info.oppLoss = Math.min(oppAfter, 60) - ctx.min[Q];
    b[idx] = 0;
    var onOppRoute = ctx.pot[Q][idx] <= ctx.min[Q];
    if (onOppRoute || info.oppLoss > 0 || info.oppNeedAfter > ctx.need[Q]) {
      var nearOpp = false;
      for (k = 0; k < 6; k++) { var u2 = nb[idx * 6 + k]; if (u2 >= 0 && b[u2] === Q) nearOpp = true; }
      add(nearOpp ? 'block' : 'distant-block');
    }
    if (idx === ctx.weak[Q] || idx === ctx.weak[P]) add('weakest-link');
    info.weakOwn = idx === ctx.weak[P]; info.weakOpp = idx === ctx.weak[Q];
    var mid = (n - 1) / 2, cc = idx % n, rr = (idx - cc) / n;
    var cd = (Math.abs(cc - mid) + Math.abs(rr - mid) + Math.abs(cc + rr - 2 * mid)) / 2;
    if (cd <= Math.max(1, n / 6)) add('centre');
    if (cc + rr === n - 1 && cd > Math.max(1, n / 6)) add('short-diagonal');
    return { tags: tags, info: info };
  }

  function pct(p) { return Math.round(p * 100) + '%'; }
  /* short sentence from tags (P = mover, wr = mover's win chance or null) */
  /* Sentences read like a coach talking: short, specific, no parentheses, no numbers (the UI shows the win chance).
     Second person (third = false) is a verb phrase about the move itself ("Bridges to d4 and reaches the top edge.");
     third person names the player ("Red bridges to d4 and reaches the top edge.") and never says "you"/"your". */
  function whyText(n, P, idx, tg, wr, third) {
    var t = tg.tags, info = tg.info, opp = COL[3 - P], parts = [], own = third ? 'its' : 'your', alt = idx % 2;
    var has = function (x) { return t.indexOf(x) >= 0; };
    var add = function (s) { if (parts.length < 2) parts.push(s); };
    if (has('win')) return third ? COL[P] + ' completes the chain and wins.' : 'Completes the chain and wins.';
    if (has('stop-win')) add(alt ? 'stops ' + opp + ' connecting next move' : 'shuts the door before ' + opp + ' connects');
    if (has('save-bridge')) add('answers the intrusion and keeps the bridge');
    if (has('forcing')) add('threatens to connect, so ' + opp + ' has to answer');
    if (has('escape')) add('escapes the ladder through an edge template');
    if (has('bridge') && info.bridgeTo >= 0) add('bridges to ' + cn(n, info.bridgeTo));
    if (has('edge-template') && !has('escape')) add(parts.length ? 'reaches the ' + info.edge + ' edge' : 'links safely to the ' + info.edge + ' edge');
    if (has('ladder')) add('keeps the ladder moving along the edge');
    if (has('weakest-link')) add(info.weakOpp ? 'hits ' + opp + "'s weakest point" : 'shores up ' + own + ' weakest point');
    if (has('intrusion')) add('pokes into ' + opp + "'s bridge to gain a move");
    if (has('distant-block')) add(alt ? 'blocks ' + opp + "'s shortest path from a distance" : 'gets in ' + opp + "'s way early, with room to spare");
    else if (has('block')) add(alt ? 'stands in ' + opp + "'s way" : 'cuts across ' + opp + "'s shortest route");
    if (has('centre')) {
      if (!parts.length) parts.push('takes the centre and keeps ' + opp + ' from settling');
      else add('holds the centre');
    }
    if (has('short-diagonal')) add('sits on the short diagonal, the strongest line on the board');
    if (!parts.length) parts.push(info.ownGain > 0 ? 'shortens ' + own + ' path to both edges' : 'keeps options open and waits for a target');
    var s = parts.join(' and ');
    return (third ? COL[P] + ' ' + s : s.charAt(0).toUpperCase() + s.slice(1)) + '.';
  }
  function planText(n, P, ctx, evalMover) {
    var Q = 3 - P, me = COL[P], op = COL[Q], nm = ctx.need[P], no = ctx.need[Q], s;
    if (ctx.wins[P].length) return me + ' can connect right now at ' + cn(n, ctx.wins[P][0]) + '.';
    if (ctx.wins[Q].length >= 2) return op + ' has two ways through. ' + me + ' can only delay, so look for forcing moves.';
    if (ctx.wins[Q].length === 1) return me + ' must block at ' + cn(n, ctx.wins[Q][0]) + ', or ' + op + ' connects there next move.';
    var race = nm < INF && no < INF;
    if (ctx.min[P] < ctx.min[Q] || (ctx.min[P] === ctx.min[Q] && evalMover >= 0.5)) {
      s = me + ' is ahead' + (race ? ', about ' + nm + ' stones from connecting against ' + no + ' for ' + op : '') + '. Stay solid with bridges and edge links';
      s += ctx.weak[P] >= 0 ? ', and watch the weak point at ' + cn(n, ctx.weak[P]) + '.' : '.';
    } else {
      s = op + ' is ahead' + (race ? ', ' + no + ' stones from connecting against ' + nm : '') + '. Block from a distance';
      s += ctx.weak[Q] >= 0 ? ' and go after the weak link at ' + cn(n, ctx.weak[Q]) + '.' : ' and build threats elsewhere.';
    }
    return s;
  }

  /* ---------------- job helpers ---------------- */
  function CancelError() { var e = new Error('cancelled'); e.cancelled = true; return e; }
  function toBoard(a, n) { var b = new Int8Array(n * n); for (var i = 0; i < n * n; i++) b[i] = a[i] === 1 ? 1 : a[i] === 2 ? 2 : 0; return b; }
  function defaultCtl() {
    return { cancelled: false, slice: 1e9, yield: function () { return Promise.resolve(); } };
  }
  async function runFor(S, budget, ctl, tick) {
    var t0 = now(), deadline = budget.timeMs ? t0 + budget.timeMs : Infinity, target = budget.sims || Infinity;
    if (!budget.timeMs && !budget.sims) deadline = t0 + 1000;
    var chunk = 16, lastY = t0, lastT = t0;
    while (S.sims < target && now() < deadline) {
      var c0 = now(); S.run(Math.min(chunk, target - S.sims)); var dt = now() - c0;
      if (dt < 4 && chunk < 4096) chunk *= 2; else if (dt > 15 && chunk > 4) chunk = chunk >> 1;
      var t = now();
      if (ctl) {
        if (t - lastY >= ctl.slice) { await ctl.yield(); lastY = now(); }
        if (ctl.cancelled) throw CancelError();
      }
      if (tick && t - lastT >= 250) { lastT = t; tick(); }
    }
  }
  /* search a position; returns everything the API layers need */
  async function searchPos(b, n, P, budget, ctl, opts) {
    opts = opts || {};
    var g = geo(n), w = winnerF(g, b), t0 = now();
    if (w) return { terminal: true, evalRed: w === 1 ? 1 : 0, moverWr: w === P ? 1 : 0, ranked: [], sims: 0, ctx: null };
    var ctx = opts.ctx || context(b, n), Q = 3 - P;
    var race = ctx.min[Q] - ctx.min[P];
    if (ctx.wins[P].length) {
      return { exact: true, evalRed: P === 1 ? 1 : 0, moverWr: 1, ctx: ctx, sims: 0,
        ranked: ctx.wins[P].map(function (i) { return { idx: i, visits: 0, wr: 1, pv: [i] }; }) };
    }
    var restrict = null, lost = ctx.wins[Q].length >= 2;
    if (ctx.wins[Q].length === 1) restrict = ctx.wins[Q].slice();
    var S = new Search(b, n, P, { restrict: restrict, noPrior: opts.noPrior });
    var mk = function () {
      var raw = S.value(), mw = lost ? 0 : calibrate(raw, race);
      var rk = S.ranked().map(function (e) { return { idx: e.idx, visits: e.visits, wr: lost ? 0 : calibrate(e.raw, race), pv: S.pv(e) }; });
      return { evalRed: P === 1 ? mw : 1 - mw, moverWr: mw, ranked: rk, ctx: ctx, sims: S.sims, forced: !!restrict, lost: lost, exact: lost, ms: now() - t0 };
    };
    await runFor(S, budget, ctl, opts.onTick ? function () { opts.onTick(mk()); } : null);
    return mk();
  }
  function moveEntry(b, n, P, e, ctx, withPv) {
    var tg = tagsFor(b, n, P, e.idx, ctx);
    var o = { cell: cn(n, e.idx), winrate: round3(e.wr), visits: e.visits, tags: tg.tags, why: whyText(n, P, e.idx, tg, e.wr) };
    if (withPv) o.pv = (e.pv || [e.idx]).map(function (i) { return cn(n, i); });
    return o;
  }
  function round3(x) { return Math.round(x * 1000) / 1000; }
  function stonesOn(b) { var c = 0; for (var i = 0; i < b.length; i++) if (b[i]) c++; return c; }

  /* ---------------- think ---------------- */
  async function think(a, onProgress, ctl) {
    ctl = ctl || defaultCtl();
    var n = a.size, b = toBoard(a.board, n), P = a.toMove === 2 ? 2 : 1, Q = 3 - P, t0 = now();
    var multiPV = a.multiPV || 5, g = geo(n);
    var w = winnerF(g, b);
    if (w) return { toMove: P, evalRed: w === 1 ? 1 : 0, best: [], threats: [], plan: COL[w] + ' has connected: the game is over.', sims: 0, ms: 0 };
    var ctx = context(b, n);
    var budgetMain, budgetThreat;
    if (a.sims) { budgetMain = { sims: Math.max(50, Math.round(a.sims * 0.7)) }; budgetThreat = { sims: Math.max(30, Math.round(a.sims * 0.3)) }; }
    else { var T = a.timeMs || 1500; budgetMain = { timeMs: T * 0.7 }; budgetThreat = { timeMs: T * 0.3 }; }
    var tagCache = {};
    var entries = function (res, mover, k, withPv, third) {
      var out = [];
      for (var i = 0; i < res.ranked.length && out.length < k; i++) {
        var e = res.ranked[i], key = mover + ':' + e.idx;
        if (!tagCache[key]) tagCache[key] = tagsFor(b, n, mover, e.idx, ctx);
        var tg = tagCache[key];
        var o = { cell: cn(n, e.idx), winrate: round3(e.wr), visits: e.visits, tags: tg.tags, why: whyText(n, mover, e.idx, tg, e.wr, third) };
        if (withPv) o.pv = (e.pv || [e.idx]).map(function (x) { return cn(n, x); });
        out.push(o);
      }
      return out;
    };
    var swapOK = a.swapAvailable && P === 2 && stonesOn(b) === 1;
    var withSwap = function (best, moverWr) {
      if (!swapOK) return best;
      var sw = { cell: 'swap', winrate: round3(1 - moverWr), visits: 0, pv: ['swap'], tags: [], why: moverWr < 0.5 ? "Takes over Red's opening stone, which is too strong to leave." : "Possible, but Red's opening stone is weak enough to play against." };
      best = best.slice(); var pos = 0; while (pos < best.length && best[pos].winrate >= sw.winrate) pos++; best.splice(pos, 0, sw);
      if (best.length > multiPV) best.length = multiPV;
      return best;
    };
    var main = await searchPos(b, n, P, budgetMain, ctl, { ctx: ctx, onTick: onProgress ? function (r) {
      var em = r.moverWr;
      onProgress({ toMove: P, evalRed: round3(r.evalRed), best: withSwap(entries(r, P, multiPV, true), em), threats: [], plan: planText(n, P, ctx, em), sims: r.sims, ms: Math.round(now() - t0), partial: true });
    } : null });
    var thr = await searchPos(b, n, Q, budgetThreat, ctl, { ctx: ctx });
    var moverWr = main.moverWr;
    if (swapOK) moverWr = Math.max(moverWr, 1 - moverWr);
    var evalRed = main.exact ? main.evalRed : (P === 1 ? moverWr : 1 - moverWr);
    var res = {
      toMove: P, evalRed: round3(evalRed), best: withSwap(entries(main, P, multiPV, true), main.moverWr),
      threats: entries(thr, Q, Math.min(multiPV, 3), false, true), plan: planText(n, P, ctx, moverWr),
      sims: (main.sims || 0) + (thr.sims || 0), ms: Math.round(now() - t0)
    };
    if (main.exact) res.evalRed = main.evalRed;
    return res;
  }

  /* ---------------- bestMove ---------------- */
  var LEVELS = {
    1: { sims: 300, pick: 6, temp: 1.0, blunderBlock: 0.2 },
    2: { sims: 1500, pick: 3, temp: 2.0, blunderBlock: 0 },
    3: { timeMs: 800, pick: 2, temp: 6.0, blunderBlock: 0 },
    4: { timeMs: 1800, pick: 1, temp: 0, blunderBlock: 0 },
    5: { timeMs: 4000, pick: 1, temp: 0, blunderBlock: 0 }
  };
  function pickRanked(ranked, L) {
    var cand = ranked.slice(0, Math.max(1, L.pick));
    if (cand.length === 1 || !L.temp) return cand[0];
    var top = cand[0].visits || 1, ws = [], sum = 0, i;
    for (i = 0; i < cand.length; i++) {
      var w = Math.pow(Math.max(cand[i].visits, 1) / top, L.temp);
      if (cand[i].wr < cand[0].wr - 0.25) w = 0; // never pick something clearly losing
      ws.push(w); sum += w;
    }
    var x = Math.random() * sum;
    for (i = 0; i < cand.length; i++) { x -= ws[i]; if (x <= 0) return cand[i]; }
    return cand[0];
  }
  async function bestMove(a, ctl) {
    ctl = ctl || defaultCtl();
    var n = a.size, b = toBoard(a.board, n), P = a.toMove === 2 ? 2 : 1, lvl = Math.max(1, Math.min(5, a.level || 3));
    var L = {}; for (var k in LEVELS[lvl]) L[k] = LEVELS[lvl][k];
    if (lvl === 5 && a.timeMs) L.timeMs = a.timeMs;
    else if (L.timeMs && a.timeMs) L.timeMs = Math.min(L.timeMs, a.timeMs);
    var budget = L.timeMs ? { timeMs: L.timeMs } : { sims: L.sims };
    var stones = stonesOn(b), g = geo(n), mid = (n - 1) >> 1;
    if (winnerF(g, b)) throw new Error('The game is already over.');
    // opening book-lite
    if (stones === 0 && P === 1) {
      if (!a.swapAvailable) {
        var c0 = mid, r0 = mid;
        if (lvl <= 2 && n > 5) { var off = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]][(Math.random() * 7) | 0]; c0 += off[0]; r0 += off[1]; }
        var ci = r0 * n + c0;
        return { cell: cn(n, ci), evalRed: 0.6, why: 'Opens in the centre, the most flexible point on the board.' };
      }
      // with swap: choose a fair-ish edge opening by short searches (value closest to 50%)
      var cands = [], rows = [1, 2, Math.floor(n / 2), n - 3, n - 2];
      rows.forEach(function (r) { if (r > 0 && r < n - 1) { var i = r * n; if (cands.indexOf(i) < 0) cands.push(i); } });
      if (n >= 3) cands.push(1, n - 2);
      var per = Math.max(60, Math.min(250, (L.timeMs || 600) / cands.length)), scored = [];
      for (var ci2 = 0; ci2 < cands.length; ci2++) {
        b[cands[ci2]] = 1;
        var r1 = await searchPos(b, n, 2, lvl <= 2 ? { sims: 300 } : { timeMs: per }, ctl);
        b[cands[ci2]] = 0;
        scored.push({ idx: cands[ci2], evalRed: r1.evalRed, d: Math.abs(r1.evalRed - 0.52) });
      }
      scored.sort(function (x, y) { return x.d - y.d; });
      var choice = scored[Math.random() < 0.6 ? 0 : Math.min(1, scored.length - 1)];
      return { cell: cn(n, choice.idx), evalRed: round3(choice.evalRed), why: 'A quiet edge opening, close to fair, so a swap gains Blue little.' };
    }
    var res = await searchPos(b, n, P, budget, ctl);
    var ctx = res.ctx;
    if (a.swapAvailable && P === 2 && stones === 1) {
      var swapV = 1 - res.moverWr + (lvl === 1 ? (Math.random() - 0.5) * 0.2 : 0);
      if (swapV > res.moverWr + 0.01) return { cell: 'swap', evalRed: round3(1 - swapV), why: "Swaps: Red's opening stone is strong, so Blue takes it over." };
    }
    var pickE;
    if (ctx && ctx.wins[P].length) pickE = res.ranked[0];
    else if (ctx && ctx.wins[3 - P].length === 1 && L.blunderBlock && Math.random() < L.blunderBlock) {
      // beginner sometimes overlooks the block: play its own idea from an unrestricted short search
      var free = new Search(b, n, P, {}); free.run(200);
      var fr = free.ranked(); pickE = { idx: fr[0].idx, wr: 0.2 };
    } else pickE = pickRanked(res.ranked, L);
    var tg = tagsFor(b, n, P, pickE.idx, ctx);
    var evalRed = res.exact && pickE === res.ranked[0] ? res.evalRed : (P === 1 ? res.moverWr : 1 - res.moverWr);
    return { cell: cn(n, pickE.idx), evalRed: round3(evalRed), why: whyText(n, P, pickE.idx, tg, null, true) };
  }

  /* ---------------- analyzeGame ---------------- */
  var CLASSES = ['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder', 'forced', 'swap'];
  function accOf(loss) { var a = 103.1668 * Math.exp(-0.04354 * loss * 100) - 3.1669; return a < 0 ? 0 : a > 100 ? 100 : a; }
  function classify(loss) { return loss < 0.02 ? 'excellent' : loss < 0.05 ? 'good' : loss < 0.10 ? 'inaccuracy' : loss < 0.20 ? 'mistake' : 'blunder'; }
  async function analyzeGame(game, opts, ctl) {
    opts = opts || {}; ctl = ctl || defaultCtl();
    var n = game.size, moves = game.moves || [], NM = moves.length, per = opts.timePerMoveMs || 600;
    var onP = typeof opts.onProgress === 'function' ? opts.onProgress : null;
    var pos = [], evals = [], i;
    var totalW = 0, doneW = 0;
    for (i = 0; i <= NM; i++) { var ps = Core.positionAt(game, i); pos.push(ps); totalW += 1; }
    for (i = 0; i <= NM; i++) {
      var p = pos[i], b = new Int8Array(p.board), r;
      var swapOK = game.swap && i === 1 && !(moves[0] && moves[0].m === 'swap');
      r = await searchPos(b, n, p.toMove, { timeMs: per }, ctl);
      if (swapOK && !r.terminal && !r.exact) {
        var mw = Math.max(r.moverWr, 1 - r.moverWr); r.swapWr = 1 - r.moverWr; r.moverWr = mw; r.evalRed = p.toMove === 1 ? mw : 1 - mw;
      }
      if (game.swap && i === 0 && !r.terminal) { r.evalRed = 0.5; r.moverWr = 0.5; }
      r.b = b; r.P = p.toMove; pos[i].res = r; evals.push(round3(r.evalRed));
      doneW++;
      if (onP) onP(doneW / totalW, { evals: evals.slice(), ply: i });
    }
    var out = [], acc = { red: [], blue: [] }, counts = { red: {}, blue: {} };
    CLASSES.forEach(function (c) { counts.red[c] = 0; counts.blue[c] = 0; });
    for (i = 1; i <= NM; i++) {
      var before = pos[i - 1].res, after = pos[i].res, P = before.P, by = P === 1 ? 'red' : 'blue', mvS = String(moves[i - 1].m).toLowerCase();
      var mvBefore = P === 1 ? before.evalRed : 1 - before.evalRed, mvAfter = P === 1 ? after.evalRed : 1 - after.evalRed;
      var bestE = before.ranked && before.ranked[0], bestCell = bestE ? cn(n, bestE.idx) : null, bestWr = mvBefore;
      if (before.swapWr != null && before.swapWr > (bestE ? bestE.wr : 0)) { bestCell = 'swap'; }
      var loss = Math.max(0, mvBefore - mvAfter), cls;
      var ctxB = before.ctx, bb = before.b, playedIdx = -1;
      if (mvS !== 'swap') { var pc = parseCell(mvS); playedIdx = pc.r * n + pc.c; }
      if (mvS === 'swap') cls = 'swap';
      else if (before.forced && ctxB && ctxB.wins[3 - P].length === 1 && playedIdx === ctxB.wins[3 - P][0]) { cls = 'forced'; loss = 0; }
      else if (bestCell === mvS || (before.exact && before.moverWr === 1 && mvAfter >= 0.999)) { cls = 'best'; loss = 0; }
      else if (game.swap && i === 1) cls = loss < 0.02 ? 'excellent' : loss < 0.2 ? 'good' : 'blunder'; // opening under the swap rule: only flag real blunders
      else cls = classify(loss);
      if (before.terminal) cls = cls === 'swap' ? cls : 'best';
      var tgP = ctxB && playedIdx >= 0 ? tagsFor(bb, n, P, playedIdx, ctxB) : null;
      var bestWhy = '';
      if (bestCell === 'swap') bestWhy = "Blue swaps and takes over Red's strong opening stone.";
      else if (bestE && ctxB) bestWhy = whyText(n, P, bestE.idx, tagsFor(bb, n, P, bestE.idx, ctxB), bestE.wr, true);
      var why;
      var reply = after.ranked && after.ranked[0] ? cn(n, after.ranked[0].idx) : null;
      if (cls === 'swap') why = loss >= 0.1 ? 'The swap gave away about ' + pct(loss) + ': the opening stone was not strong enough to take.' : "Swapped Red's opening stone.";
      else if (cls === 'forced') why = 'Forced: the only way to stop ' + COL[3 - P] + ' connecting at ' + mvS + '.';
      else if (cls === 'best' || cls === 'excellent') why = (cls === 'best' ? 'The engine agrees. ' : 'As good as the top choice. ') + (tgP ? whyText(n, P, playedIdx, tgP, null, true) : '');
      else if (cls === 'good') why = (tgP ? whyText(n, P, playedIdx, tgP, null, true) : 'A sound move.') + (bestCell ? ' ' + bestCell + ' was a touch better.' : '');
      else {
        why = COL[P] + "'s chances fall from " + pct(mvBefore) + ' to ' + pct(mvAfter) + '.';
        if (reply && !after.terminal) why += ' ' + COL[3 - P] + ' answers at ' + reply + '.';
        if (bestCell) why += ' Better was ' + bestCell + '.';
      }
      out.push({ ply: i, m: mvS, by: by, evalBefore: round3(before.evalRed), evalAfter: round3(after.evalRed), best: bestCell,
        bestWinrate: round3(bestWr), playedWinrate: round3(mvAfter), loss: round3(loss), cls: cls, why: why.trim(), bestWhy: bestWhy, tags: tgP ? tgP.tags : [] });
      counts[by][cls]++;
      acc[by].push(cls === 'forced' || cls === 'best' ? 100 : accOf(loss));
    }
    var mean = function (xs) { if (!xs.length) return null; var s = 0; for (var j = 0; j < xs.length; j++) s += xs[j]; return Math.round(s / xs.length * 10) / 10; };
    var turning = { red: null, blue: null };
    [1, 2].forEach(function (col) {
      var key = col === 1 ? 'red' : 'blue', vs = evals.map(function (e) { return col === 1 ? e : 1 - e; });
      if (vs[vs.length - 1] >= 0.5) return;
      var k = vs.length - 1; while (k > 1 && vs[k - 1] < 0.5) k--;
      turning[key] = k >= 1 ? k : null;
    });
    var accuracy = { red: mean(acc.red), blue: mean(acc.blue) };
    var summary = summarize(game, evals, out, turning, accuracy);
    return { evals: evals, moves: out, turning: turning, accuracy: accuracy, counts: counts, summary: summary };
  }
  function summarize(game, evals, mv, turning, acc) {
    var last = evals[evals.length - 1], w = game.result && game.result.winner ? game.result.winner : (last >= 0.5 ? 'red' : 'blue');
    var W = w === 'red' ? 'Red' : 'Blue', Lz = w === 'red' ? 'Blue' : 'Red', lk = w === 'red' ? 'blue' : 'red';
    var s = W + (game.result ? ' won.' : ' is ahead.');
    if (acc.red != null || acc.blue != null) s += ' Accuracy: Red ' + (acc.red == null ? '-' : acc.red) + ', Blue ' + (acc.blue == null ? '-' : acc.blue) + '.';
    var t = turning[lk];
    if (t) { var m = mv[t - 1]; s += ' ' + Lz + "'s game turned at move " + t + ', ' + m.m + (m.by === lk ? ', ' + (m.cls === 'inaccuracy' ? 'an ' : 'a ') + m.cls : ', a strong move by ' + W) + '.'; }
    var worst = null; mv.forEach(function (x) { if (!worst || x.loss > worst.loss) worst = x; });
    if (worst && worst.loss >= 0.1) s += ' The biggest swing was move ' + worst.ply + ', ' + worst.m + ' by ' + (worst.by === 'red' ? 'Red' : 'Blue') + ', which cost ' + pct(worst.loss) + (worst.best ? '; ' + worst.best + ' was better' : '') + '.';
    else s += ' No big blunders: a clean game.';
    return s;
  }

  /* ---------------- dispatcher (used by worker + main-thread fallback) ---------------- */
  function run(cmd, args, onProgress, ctl) {
    if (cmd === 'think') return think(args, onProgress, ctl);
    if (cmd === 'bestMove') return bestMove(args, ctl);
    if (cmd === 'analyzeGame') return analyzeGame(args.game, Object.assign({}, args.opts || {}, { onProgress: onProgress ? function (f, part) { onProgress({ fraction: f, partial: part }); } : null }), ctl);
    return Promise.reject(new Error('unknown command ' + cmd));
  }

  return {
    Search: Search, context: context, tagsFor: function (board, n, P, cell) {
      var b = toBoard(board, n), p = typeof cell === 'string' ? parseCell(cell) : null, idx = p ? p.r * n + p.c : cell;
      var ctx = context(b, n), tg = tagsFor(b, n, P, idx, ctx); return { tags: tg.tags, why: whyText(n, P, idx, tg, null) };
    },
    edgeTemplate: edgeTemplate, potentials: function (board, n, col) { var b = toBoard(board, n); var pot = new Int16Array(n * n); var e = potentials(geo(n), b, col, pot); return { min: e.min, mob: e.mob, pot: pot }; },
    need: function (board, n, col) { return need(geo(n), toBoard(board, n), col); },
    think: think, bestMove: bestMove, analyzeGame: analyzeGame, run: run, searchPos: searchPos, PARAM: PARAM, CAL: CAL, LEVELS: LEVELS, accuracyOf: accOf
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = HexEngineCore;

/* ---------------- worker side ---------------- */
if (typeof window === 'undefined' && typeof self !== 'undefined' && typeof self.postMessage === 'function' && typeof module === 'undefined') {
  (function () {
    var jobs = {};
    var yieldFn = function () { return new Promise(function (r) { setTimeout(r, 0); }); };
    self.onmessage = function (e) {
      var msg = e.data || {}, id = msg.id;
      if (msg.cmd === 'cancel') { if (jobs[id]) jobs[id].cancelled = true; return; }
      var ctl = { cancelled: false, slice: 100, yield: yieldFn }; jobs[id] = ctl;
      HexEngineCore.run(msg.cmd, msg.args || {}, function (p) { self.postMessage({ id: id, type: 'progress', data: p }); }, ctl).then(function (data) {
        delete jobs[id]; self.postMessage({ id: id, type: 'done', data: data });
      }, function (err) {
        delete jobs[id]; self.postMessage({ id: id, type: 'error', error: { message: String(err && err.message || err), cancelled: !!(err && err.cancelled) } });
      });
    };
    self.postMessage({ type: 'ready' });
  })();
}

/* ---------------- page client ---------------- */
if (typeof window !== 'undefined') {
  (function () {
    var seq = 0;
    function cancelErr() { var e = new Error('cancelled'); e.cancelled = true; return e; }
    function Client() {
      this.job = null; this.tail = Promise.resolve(); this.mode = 'worker'; this.worker = null;
      var self2 = this;
      try {
        var el = document.getElementById('hex-worker-src');
        if (!el || typeof Worker === 'undefined' || typeof Blob === 'undefined') throw new Error('no worker');
        var url = URL.createObjectURL(new Blob([el.textContent], { type: 'text/javascript' }));
        this.worker = new Worker(url);
        this.worker.onmessage = function (e) { self2._onMsg(e.data || {}); };
        this.worker.onerror = function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); self2._fallback(); };
      } catch (err) { this._fallback(); }
    }
    Client.prototype._fallback = function () {
      if (this.mode === 'local') return;
      this.mode = 'local';
      if (this.worker) { try { this.worker.terminate(); } catch (e) { /* ignore */ } this.worker = null; }
      if (this.job) { var j = this.job; this._dispatch(j); }
    };
    Client.prototype._onMsg = function (m) {
      if (m.type === 'ready') return;
      var j = this.job; if (!j || m.id !== j.id) return;
      if (m.type === 'progress') { if (j.onProgress) try { j.onProgress(m.data); } catch (e) { /* UI error */ } return; }
      this.job = null;
      if (m.type === 'done') j.resolve(m.data);
      else { var er = new Error(m.error && m.error.message || 'engine error'); er.cancelled = !!(m.error && m.error.cancelled); j.reject(er); }
    };
    Client.prototype._dispatch = function (j) {
      var self2 = this;
      if (this.mode === 'worker' && this.worker) { this.worker.postMessage({ id: j.id, cmd: j.cmd, args: j.args }); return; }
      j.ctl = { cancelled: false, slice: 12, yield: function () { return new Promise(function (r) { setTimeout(r, 0); }); } };
      var ctl = j.ctl;
      setTimeout(function () {
        if (ctl.cancelled) return;
        HexEngineCore.run(j.cmd, j.args, function (p) { if (self2.job === j && j.onProgress) try { j.onProgress(p); } catch (e) { /* UI error */ } }, ctl).then(function (d) {
          if (self2.job === j) { self2.job = null; j.resolve(d); }
        }, function (err) { if (self2.job === j) { self2.job = null; j.reject(err); } });
      }, 0);
    };
    Client.prototype._start = function (cmd, args, onProgress, queue) {
      var self2 = this;
      if (!queue) this.cancel();
      var begin = function () {
        return new Promise(function (resolve, reject) {
          var j = { id: ++seq, cmd: cmd, args: args, onProgress: onProgress, resolve: resolve, reject: reject };
          self2.job = j; self2._dispatch(j);
        });
      };
      var p = queue ? this.tail.then(begin, begin) : begin();
      this.tail = p.catch(function () {});
      return p;
    };
    Client.prototype.think = function (a, onProgress) { a = a || {}; return this._start('think', plain(a), onProgress, a.queue); };
    Client.prototype.bestMove = function (a) { a = a || {}; return this._start('bestMove', plain(a), null, a.queue); };
    Client.prototype.analyzeGame = function (game, opts) {
      opts = opts || {}; var cb = opts.onProgress, o = {};
      for (var k in opts) if (typeof opts[k] !== 'function') o[k] = opts[k];
      return this._start('analyzeGame', { game: JSON.parse(JSON.stringify(game)), opts: o }, cb ? function (p) { cb(p.fraction, p.partial); } : null, opts.queue);
    };
    Client.prototype.cancel = function () {
      var j = this.job; if (!j) return;
      this.job = null;
      if (this.mode === 'worker' && this.worker) this.worker.postMessage({ id: j.id, cmd: 'cancel' });
      if (j.ctl) j.ctl.cancelled = true;
      j.reject(cancelErr());
    };
    Client.prototype.terminate = function () { this.cancel(); if (this.worker) { this.worker.terminate(); this.worker = null; } this.mode = 'dead'; };
    function plain(a) { var o = {}; for (var k in a) if (typeof a[k] !== 'function') o[k] = a[k] && a[k].length !== undefined && typeof a[k] !== 'string' ? Array.prototype.slice.call(a[k]) : a[k]; return o; }
    window.HexEngine = { create: function () { return new Client(); }, core: HexEngineCore };
  })();
}
