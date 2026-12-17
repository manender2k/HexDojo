/* =====================================================================================================
 * commentary.js -> window.HexCommentary  (live match commentary for the Arena; contract in docs/CONTRACTS.md,
 * research notes in docs/COMMENTARY.md)
 *
 * Two voices, like a TV booth:
 *   'pbp'    the play-by-play caller: says what just happened (bridges, cuts, ladders, edges, swings)
 *   'colour' the opponent character's aside (HexPersona.remark), only in games against a character
 *
 * The module never runs a search of its own. It reads:
 *   - the board after each move (cheap structure checks: bridges, intrusions, edge templates, ladders,
 *     one-move-to-connect threats via HexCore.instantWin),
 *   - the win chances the Arena already has (evalRed from the opponent's move or the coach's study),
 *   - the coach's grade of the player's move, when coaching is on.
 *
 * Excitement ("heat", 0..1) follows the sports-analytics idea that drama = how much the win chances move
 * (total variation of the win probability), plus closeness and how late the game is. Heat picks the tone.
 * A priority + cooldown gate keeps it from talking on every move, and a memory of recent lines and kinds
 * keeps it from repeating itself.
 *
 * With `hide` on (a real game: no coaching), it never uses win chances or threats while the game is running
 * and never names a cell that was not played, so it cannot leak the best move. It only describes what is
 * already on the board.
 * ===================================================================================================== */
(function () {
  'use strict';
  var W = typeof window !== 'undefined' ? window : null;

  /* priority: >= 6 always speaks (subject to one line per call); lower ones pass a cooldown and a chance */
  var PRI = { end: 10, doubleThreat: 8, nearWin: 7, comeback: 7, gift: 7, blunder: 6, brilliant: 7, swap: 6, opening: 6, lowtime: 6,
    decisive: 6, cut: 5, ladder: 4, poke: 4, edge: 3, tense: 3, save: 2, bridge: 2, lull: 1 };
  var CHANCE = { cut: 0.8, ladder: 0.75, poke: 0.6, edge: 0.5, tense: 0.6, save: 0.35, bridge: 0.35, lull: 1 };
  var KIND_GAP = { brilliant: 8, gift: 5, blunder: 5, comeback: 3, bridge: 6, edge: 8, poke: 5, save: 6, cut: 4, ladder: 8, tense: 8, nearWin: 3, decisive: 99, lull: 8 };
  var COOLDOWN = 2, LULL_AFTER = 7, MEMORY = 14;

  /* ---------- line bank: {you: [...], they: [...]} -- "you" when the player moved, "they" with {name}.
     slots: {name} mover, {opp} the other side, {cell} the stone just played, {edge} top/bottom/left/right,
     {lead} a soft word for how far ahead, {n} board size ---------- */
  var T = {
    opening: {
      calm: {
        you: ['And we\'re off. {cell} to start.', 'First stone, {cell}. The board is listening.', 'You open at {cell}. Confident.'],
        they: ['{name} opens at {cell}. Polite. For now.', '{name} starts at {cell}. Let\'s see where it goes.', '{cell} from {name}. The game is on.']
      }
    },
    swap: {
      calm: {
        you: ['You swap! That opening stone now works for you.', 'Swapped. You liked it, you took it.', 'The swap! Somebody did their homework.'],
        they: ['{name} swaps. Bold. That stone changes sides.', '{name} takes the opening stone. Cheeky.', 'Swap from {name}. Same stone, new owner.']
      }
    },
    bridge: {
      calm: {
        you: ['{cell} makes a bridge. Two ways through, one stone.', 'A neat bridge from you at {cell}.', 'You link up with a bridge. Tidy work.'],
        they: ['{name} builds a bridge at {cell}.', 'Bridge from {name}. Two roads, one stone.', '{cell}: {name} keeps it linked with a bridge.']
      },
      hot: {
        you: ['Bridge at {cell}! The chain stretches.', 'Another bridge, and the line grows. Lovely.'],
        they: ['{name} bridges again. The chain is getting long.', 'Bridge at {cell}! {name} won\'t sit still.']
      }
    },
    poke: {
      calm: {
        you: ['You poke into the bridge at {cell}. Answer that, {opp}.', 'A little knock on {opp}\'s bridge. Rude. Good.', '{cell} tests the bridge. Your move asks a question.'],
        they: ['{name} pokes {opps} bridge at {cell}. One reply fixes it.', 'An intrusion from {name}. The bridge wants an answer.', '{name} knocks on {opps} bridge. Politely. Ish.']
      }
    },
    save: {
      calm: {
        you: ['You answer the intrusion. Bridge intact.', 'Textbook reply. The bridge stands.', 'Calm hands. The link holds.'],
        they: ['{name} patches the bridge. No harm done.', '{name} answers the poke. Still linked.', 'Repaired. {name} keeps it together.']
      }
    },
    cut: {
      calm: {
        you: ['Snip! You cut right through {opp}\'s bridge.', '{cell} cuts the link. That bridge is history.', 'You walked straight through the gap. Ouch for {opp}.'],
        they: ['{name} cuts through at {cell}. That link is gone.', 'The bridge falls. {name} slips through.', 'Cut! {name} splits the chain at {cell}.']
      },
      hot: {
        you: ['A clean cut at {cell}! The whole shape wobbles.', 'Right through the middle! {opp} did not see that coming.'],
        they: ['{name} cuts at {cell}! Plot twist.', 'Through the gap goes {name}! The board just changed.']
      }
    },
    edge: {
      calm: {
        you: ['{cell} on the second row. The {edge} edge is practically yours.', 'You reach the {edge} edge template. Hard to stop now.', 'Second row at {cell}. The {edge} edge says hello.'],
        they: ['{name} reaches the {edge} edge at {cell}. That side is sealed.', '{name} on the second row. The {edge} edge is spoken for.', 'Edge template for {name} at the {edge}.']
      }
    },
    ladder: {
      calm: {
        you: ['A ladder along the {edge}. Where does it end?', 'You\'re walking a ladder on the {edge}. An escape stone would be nice.', 'Ladder time on the {edge}. Long road, this one.'],
        they: ['{name} runs a ladder along the {edge}.', 'Ladder on the {edge}! {name} is looking for a way out.', '{name} is stuck on the {edge} ladder. Keep pushing.']
      }
    },
    nearWin: {
      calm: {
        you: ['One stone from connecting. Can {opp} find the block?', 'You are a single stone away. The pressure is on {opp}.', 'You threaten to connect. Your opponent has one job now.'],
        they: ['{name} is one stone from connecting. Eyes open.', 'Careful: {name} threatens to finish it next move.', '{name} is knocking on the far edge.']
      },
      hot: {
        you: ['One move away! The whole Arena leans in.', 'You\'re on the doorstep! Can {opp} hold?'],
        they: ['{name} is one stone away! This is the moment.', 'Danger! {name} is at the door.']
      }
    },
    doubleThreat: {
      calm: {
        you: ['Two ways to connect. {opp} can only block one. Delicious.', 'A double threat! That\'s checkmate, Hex style.', 'Two doors, one doorman. You\'re through.'],
        they: ['{name} has two ways in. That\'s a lot of doors.', 'Double threat from {name}. Ouch.', '{name} found two roads. Only one can be closed.']
      }
    },
    comeback: {
      calm: {
        you: ['And the game swings your way. What a turnaround.', 'You\'ve flipped it! {opp} was comfortable a moment ago.', 'Momentum shift. You\'re in front now.'],
        they: ['The game tilts towards {name}. Still plenty to play.', '{name} claws back in. Nothing\'s settled.', 'A swing for {name}. The plot thickens.']
      },
      hot: {
        you: ['What a comeback! The board just turned over.', 'From behind to in front! Pure nerve.'],
        they: ['Huge swing! {name} is right back in it.', 'The tide turns for {name}! Hold on tight.']
      }
    },
    decisive: {
      calm: {
        you: ['You\'re {lead} in front now. Bring it home.', 'This looks like your game. Stay tidy.', 'Your path is {lead} ahead. Just finish the job.'],
        they: ['{name} is {lead} ahead. Time for something special from {opp}.', '{name} is pulling away. One clever cut changes that.', 'Uphill now for {opp}. Good climbers love a hill.']
      }
    },
    tense: {
      calm: {
        any: ['Dead level, late in the game. Every stone counts.', 'Neither side gives an inch. Lovely tension.', 'It\'s anyone\'s game. Breathe.', 'Balanced on a knife edge.']
      }
    },
    brilliant: {
      calm: {
        you: ['Oh, that\'s brilliant! {cell}, the only move that really sings.', '{cell}! Take a bow. That\'s the move of the game.', 'What a find at {cell}. The crowd goes mild. Then wild.'],
        they: ['A beauty from {name} at {cell}.', '{cell}! {name} found a gem there.', 'Brilliant move by {name}.']
      }
    },
    blunder: {
      calm: {
        you: ['Ooh, {cell} opens a door for {opp}. Plot twist.', 'A wobble at {cell}. Champions bounce back.', 'That one hands {opp} a chance. Nothing a good cut can\'t fix.'],
        they: ['{name} wobbles at {cell}. Not their finest.', 'A slip from {name}! A chance for {opp}.', 'Ooh, {name} leaves a gap.']
      }
    },
    gift: {
      calm: {
        you: ['A slip! That one hands {opp} a chance.', 'Oof, the chances swing towards {opp}.'],
        they: ['{name} slips! The door swings open for {opp}.', 'That\'s a gift from {name}. Unwrap it.', '{name} wobbles. That is a moment for {opp}.']
      }
    },
    lowtime: {
      calm: {
        you: ['Your clock is getting thin. Simple shapes, quick hands.', 'Time check: you\'re running low. Trust your bridges.'],
        they: ['{name} is short on time now.', '{name}\'s clock is ticking down. Squeeze.']
      }
    },
    lull: {
      calm: {
        any: ['Fun fact: Hex can never end in a draw. Someone always connects.',
          'Hex was invented twice: Piet Hein in 1942, John Nash in 1948.',
          'John Nash proved the first player can always win. Nobody has written the recipe for big boards.',
          'In Denmark this game first appeared as Polygon, in a newspaper puzzle column.',
          'At Princeton, students reportedly called this game Nash.',
          'A bridge is two stones with two shared gaps. Cut one, they fill the other.',
          'The second row is closer to the edge than it looks. Templates do the rest.',
          'Quiet moves now. The kind that win games later.']
      }
    },
    end: {
      calm: {
        you: ['Connected! {opp} never stood a chance.', 'And that\'s the game. Edge to edge, all yours.', 'You join the edges. Take a bow.'],
        they: ['{name} connects. A lesson with {opps} name on it.', '{name} gets there first. Rematch energy.', 'Game to {name}. They\'ll be telling that story for weeks.']
      }
    }
  };
  var END_EXTRA = {
    comeback: { you: 'From behind, too. What a comeback.', they: 'You had them worried for a while.', neutral: 'And from behind, too.' },
    resign: { you: '{opp} tips the king. Well, the stone.', they: 'A graceful bow. That one is filed under lessons.' },
    timeout: { you: '{opp}\'s flag falls. The clock picks a side.', they: 'The clock had the last word.' },
    quick: { you: 'Over in {plies} moves. Ruthless.', they: '' }
  };
  var INTERJECT = ['Oh!', 'Wow.', 'Here we go!', 'Oh my.', 'Look at that!'];

  /* perspective map: what the opponent character says about a pbp kind, given who moved */
  function remarkKind(kind, byChar) {
    switch (kind) {
      case 'opening': return 'opening';
      case 'swap': return 'swap';
      case 'bridge': case 'edge': case 'ladder': return byChar ? kind : 'yours';
      case 'cut': case 'poke': return byChar ? 'cut' : 'yours';
      case 'nearWin': case 'doubleThreat': return byChar ? 'nearWin' : 'danger';
      case 'comeback': case 'decisive': return byChar ? 'ahead' : 'behind';
      case 'gift': case 'blunder': return byChar ? 'gift' : null;
      case 'brilliant': return byChar ? null : 'brilliant';
      case 'tense': return 'tense';
      case 'lowtime': return 'lowtime';
      case 'lull': return 'lull';
      default: return null;
    }
  }

  function soften(p) { // how far ahead, in words, from the leader's win chance 0.5..1
    return p >= 0.93 ? 'miles' : p >= 0.82 ? 'well' : p >= 0.68 ? 'comfortably' : 'a little';
  }
  var EDGE_NAME = { top: 'top', bottom: 'bottom', left: 'left', right: 'right' };

  function create(o) {
    o = o || {};
    var C = o.core || (W && W.HexCore) || null;
    var persona = o.persona !== undefined ? o.persona : (W && W.HexPersona) || null;
    var rnd = typeof o.random === 'function' ? o.random : Math.random;
    var n = +o.size || 7, mode = o.mode || 'coach', human = o.human || 0, level = o.level || 0;
    var names = o.names || { 1: 'Red', 2: 'Blue' };
    var hideOpt = o.hide;
    var S = {
      lastSpoke: (+o.startPly || 0) - 2, lastKind: {}, recent: [], evals: {}, tv: 0, leader: 0, maxFor: { 1: 0.5, 2: 0.5 },
      decisiveSaid: false, ladder: { 1: 0, 2: 0 }, threat: { 1: 0, 2: 0 }, lastColour: -9, over: false, plies: +o.startPly || 0, heat: 0.2, lastSwing: 0, log: []
    };

    function hidden() { try { return typeof hideOpt === 'function' ? !!hideOpt() : !!hideOpt; } catch (e) { return true; } }
    function nameOf(col) { return names[col] || (col === 1 ? 'Red' : 'Blue'); }
    function isYou(col) { return human && col === human; }
    function charCol() { return level && human ? 3 - human : 0; }
    function oppLabel(col) { var other = 3 - col; return isYou(other) ? 'you' : nameOf(other); }
    function oppPoss(col) { var other = 3 - col; return isYou(other) ? 'your' : nameOf(other) + '\'s'; }

    function heatNow(ply) {
      var e = lastEval(), close = e === null ? 0.5 : 1 - Math.abs(e - 0.5) * 2;
      var prog = Math.min(1, ply / Math.max(1, n * n * 0.45));
      var h = 0.12 + Math.min(0.45, Math.abs(S.lastSwing) * 2.2) + close * 0.18 * prog + prog * 0.2;
      return Math.max(0, Math.min(1, h));
    }
    function lastEval() { var best = -1; for (var k in S.evals) if (+k > best) best = +k; return best >= 0 ? S.evals[best] : null; }

    function fill(s, ctx) {
      return s.replace(/\{(name|opp|opps|cell|edge|lead|n|plies)\}/g, function (_, k) {
        var v = ctx[k]; return v === undefined || v === null ? '' : String(v);
      }).replace(/\s+/g, ' ').trim();
    }
    function choose(pool) {
      if (!pool || !pool.length) return null;
      var fresh = pool.filter(function (s) { return S.recent.indexOf(s) < 0; }), line;
      if (fresh.length) line = fresh[Math.floor(rnd() * fresh.length) % fresh.length];
      else line = pool.slice().sort(function (a, b) { return S.recent.lastIndexOf(a) - S.recent.lastIndexOf(b); })[0]; // least recently used
      var at = S.recent.indexOf(line); if (at >= 0) S.recent.splice(at, 1);
      S.recent.push(line); if (S.recent.length > MEMORY) S.recent.shift();
      return line;
    }
    function bank(kind, by, heat) {
      var K = T[kind]; if (!K) return null;
      var tier = heat >= 0.55 && K.hot ? K.hot : K.calm;
      if (tier.any) return tier.any;
      return isYou(by) ? tier.you : tier.they;
    }

    /* one candidate event -> lines (pbp, maybe a colour remark), or [] if the gate says no */
    function emit(cands, ply) {
      if (!cands.length) return [];
      cands.sort(function (a, b) { return PRI[b.kind] - PRI[a.kind]; });
      for (var i = 0; i < cands.length; i++) {
        var c = cands[i], pr = PRI[c.kind] || 1;
        var gap = KIND_GAP[c.kind] || 0, lastK = S.lastKind[c.kind];
        if (lastK !== undefined && ply - lastK < gap) continue;
        if (S.lastSpoke === ply && pr < 8) continue; // one call per move, except the truly decisive
        if (pr < 6) {
          if (ply - S.lastSpoke < COOLDOWN) continue;
          var ch = (CHANCE[c.kind] || 0.5) + S.heat * 0.2;
          if (rnd() >= ch) continue;
        }
        var out = speak(c, ply);
        if (out.length) return out;
      }
      return [];
    }
    function speak(c, ply) {
      var heat = S.heat = Math.max(S.heat, c.heat || 0);
      var pool = bank(c.kind, c.by, heat); if (!pool) return [];
      var ctx = { name: c.by ? nameOf(c.by) : '', opp: c.by ? oppLabel(c.by) : '', opps: c.by ? oppPoss(c.by) : '', cell: c.cell, edge: c.edge, lead: c.lead, n: n, plies: c.plies };
      var usable = pool.filter(function (s) { return (s.indexOf('{cell}') < 0 || ctx.cell) && (s.indexOf('{edge}') < 0 || ctx.edge) && (s.indexOf('{lead}') < 0 || ctx.lead); });
      var raw = choose(usable); if (!raw) return [];
      var text = fill(raw, ctx);
      if (c.extra) text += ' ' + fill(c.extra, ctx);
      if (heat >= 0.7 && PRI[c.kind] >= 6 && c.kind !== 'end' && !/^(oh|ooh|oof|wow|what|danger|snip|huge|one move|a double)/i.test(text) && text.slice(0, 14).indexOf('!') < 0 && rnd() < 0.5) text = INTERJECT[Math.floor(rnd() * INTERJECT.length) % INTERJECT.length] + ' ' + text;
      text = text.charAt(0).toUpperCase() + text.slice(1);
      var lines = [{ voice: 'pbp', text: text, kind: c.kind, heat: heat, ply: ply }];
      S.lastSpoke = ply; S.lastKind[c.kind] = ply;
      if (c.kind === 'decisive') S.decisiveSaid = true;
      // the opponent's colour remark: big moments, or now and then, never two plies running
      var cc = charCol();
      if (cc && persona && persona.remark && c.kind !== 'end' && ply - S.lastColour >= 3 &&
          (PRI[c.kind] >= 6 || rnd() < 0.3)) {
        var rk = remarkKind(c.kind, c.by === cc);
        var r = rk ? persona.remark(level, rk, { name: o.playerName || 'friend', move: c.cell }) : null;
        if (r) { lines.push({ voice: 'colour', text: String(r), kind: rk, heat: heat, ply: ply, who: nameOf(cc), level: level }); S.lastColour = ply; }
      }
      lines.forEach(function (l) { S.log.push(l); }); if (S.log.length > 40) S.log.splice(0, S.log.length - 40);
      return lines;
    }

    /* ---------- board reading (all cheap) ---------- */
    function at(b, c, r) { return c < 0 || r < 0 || c >= n || r >= n ? -1 : b[r * n + c]; }
    function bridgesOf(b, c, r, col) {
      var made = 0, poke = null, cut = false, save = false;
      C.bridgeLinks(c, r, n, n).forEach(function (l) {
        var t = at(b, l.to[0], l.to[1]), v1 = at(b, l.via[0][0], l.via[0][1]), v2 = at(b, l.via[1][0], l.via[1][1]);
        if (t === col && v1 === 0 && v2 === 0) made++;
      });
      // is this stone sitting in the gap of a bridge? (look at pairs of neighbours that form a bridge through this cell)
      var nb = C.neighbours(c, r, n, n);
      for (var i = 0; i < nb.length; i++) {
        var a = nb[i]; if (at(b, a[0], a[1]) !== 3 - col && at(b, a[0], a[1]) !== col) continue;
        var own = at(b, a[0], a[1]);
        C.bridgeLinks(a[0], a[1], n, n).forEach(function (l) {
          var vi = (l.via[0][0] === c && l.via[0][1] === r) ? 0 : (l.via[1][0] === c && l.via[1][1] === r) ? 1 : -1;
          if (vi < 0 || at(b, l.to[0], l.to[1]) !== own) return;
          var other = at(b, l.via[1 - vi][0], l.via[1 - vi][1]);
          if (own === 3 - col) { if (other === 0) poke = true; else if (other === col) cut = true; }
          else if (own === col && other === 3 - col) save = true;
        });
      }
      return { made: made, poke: !!poke, cut: cut, save: save };
    }
    function edgeInfo(c, r, col) { // second row from the mover's own edge, with both edge cells free
      if (n < 5) return null;
      if (col === 1) {
        if (r === 1 && at(B, c, 0) === 0 && at(B, c + 1, 0) === 0) return 'top';
        if (r === n - 2 && at(B, c, n - 1) === 0 && at(B, c - 1, n - 1) === 0) return 'bottom';
      } else {
        if (c === 1 && at(B, 0, r) === 0 && at(B, 0, r + 1) === 0) return 'left';
        if (c === n - 2 && at(B, n - 1, r) === 0 && at(B, n - 1, r - 1) === 0) return 'right';
      }
      return null;
    }
    function ladderEdge(c, r, col) { // a 2nd-row stone next to an own 2nd-row stone, with an enemy stone on the edge row beside it
      var e = null;
      if (col === 1 && (r === 1 || r === n - 2)) e = r === 1 ? 'top' : 'bottom';
      if (col === 2 && (c === 1 || c === n - 2)) e = c === 1 ? 'left' : 'right';
      if (!e) return null;
      var nb = C.neighbours(c, r, n, n), ownBeside = false, blockBeside = false;
      nb.forEach(function (q) {
        var v = at(B, q[0], q[1]);
        var sameRow = col === 1 ? q[1] === r : q[0] === c;
        var edgeRow = col === 1 ? (e === 'top' ? q[1] === 0 : q[1] === n - 1) : (e === 'left' ? q[0] === 0 : q[0] === n - 1);
        if (sameRow && v === col) ownBeside = true;
        if (edgeRow && v === 3 - col) blockBeside = true;
      });
      return ownBeside && blockBeside ? e : null;
    }
    function winsFor(b, col) { // how many cells connect at once for col (0, 1 or 2 = "two or more")
      var arr = Array.prototype.slice.call(b), k = 0;
      for (var i = 0; i < arr.length && k < 2; i++) {
        if (arr[i] !== 0) continue;
        arr[i] = col; if (C.connected(arr, n, col)) k++; arr[i] = 0;
      }
      return k;
    }

    var B = null;
    /* ---------- public session API ---------- */
    function move(ev) {
      try {
        if (!C || S.over || !ev) return [];
        var ply = +ev.ply || 0, by = ev.by === 2 || ev.by === 'blue' ? 2 : 1, mv = ev.move;
        S.plies = ply; B = ev.board;
        S.heat = heatNow(ply);
        var cands = [];
        if (mv === 'swap') return emit([{ kind: 'swap', by: by, heat: S.heat }], ply);
        var p = C.parseCell(String(mv || '')); if (!p || !B) return [];
        if (ply === 1) cands.push({ kind: 'opening', by: by, cell: mv });
        var br = bridgesOf(B, p.c, p.r, by);
        if (br.cut) cands.push({ kind: 'cut', by: by, cell: mv, heat: Math.min(1, S.heat + 0.2) });
        else if (br.poke) cands.push({ kind: 'poke', by: by, cell: mv });
        else if (br.save) cands.push({ kind: 'save', by: by, cell: mv });
        if (br.made) cands.push({ kind: 'bridge', by: by, cell: mv });
        var le = ladderEdge(p.c, p.r, by);
        S.ladder[by] = le ? S.ladder[by] + 1 : 0;
        if (le && S.ladder[by] >= 2) cands.push({ kind: 'ladder', by: by, cell: mv, edge: EDGE_NAME[le] });
        else { var ed = edgeInfo(p.c, p.r, by); if (ed && ply > 2) cands.push({ kind: 'edge', by: by, cell: mv, edge: EDGE_NAME[ed] }); }
        if (!hidden() && !C.winner(B, n)) {
          var w = winsFor(B, by), was = S.threat[by]; S.threat[by] = w;
          if (w <= was) w = 0; // only a NEW threat is news
          if (w >= 2) cands.push({ kind: 'doubleThreat', by: by, cell: mv, heat: 0.9 });
          else if (w === 1) cands.push({ kind: 'nearWin', by: by, cell: mv, heat: Math.max(S.heat, 0.6) });
        }
        var out = emit(cands, ply);
        if (!out.length && ply - S.lastSpoke >= LULL_AFTER && ply > 3) out = emit([{ kind: 'lull', by: 0 }], ply);
        return out;
      } catch (e) { return []; }
    }
    /* the win chance for Red after `ply` moves, whenever the Arena learns it */
    function evalAt(ply, evalRed) {
      try {
        if (typeof evalRed !== 'number' || !isFinite(evalRed) || S.over) return [];
        ply = +ply || 0;
        var prevPly = -1; for (var k in S.evals) if (+k < ply && +k > prevPly) prevPly = +k;
        var prev = prevPly >= 0 ? S.evals[prevPly] : null;
        S.evals[ply] = evalRed;
        S.maxFor[1] = Math.max(S.maxFor[1], evalRed); S.maxFor[2] = Math.max(S.maxFor[2], 1 - evalRed);
        if (prev !== null) { S.tv += Math.abs(evalRed - prev); S.lastSwing = evalRed - prev; }
        var lead = evalRed > 0.62 ? 1 : evalRed < 0.38 ? 2 : 0, oldLead = S.leader;
        if (lead) S.leader = lead;
        if (hidden()) return [];
        S.heat = heatNow(ply);
        var mover = ply % 2 === 1 ? 1 : 2, gain = prev === null ? 0 : (mover === 1 ? evalRed - prev : prev - evalRed);
        var cands = [], dist = Math.max(evalRed, 1 - evalRed);
        // the opponent character slipped (the player's own slips come through grade(), gently)
        if (prev !== null && gain < -0.22 && !isYou(mover) && ply > 2) cands.push({ kind: 'gift', by: mover, heat: Math.min(1, S.heat + 0.25) });
        if (lead && oldLead && lead !== oldLead) cands.push({ kind: 'comeback', by: lead, heat: Math.min(1, S.heat + 0.3) });
        if (!S.decisiveSaid && dist > 0.86 && ply >= 4) { cands.push({ kind: 'decisive', by: evalRed > 0.5 ? 1 : 2, lead: soften(dist) }); }
        if (Math.abs(evalRed - 0.5) < 0.08 && ply >= n + 2) cands.push({ kind: 'tense', by: 0 });
        return emit(cands, ply);
      } catch (e) { return []; }
    }
    /* the coach's verdict on a move (only exists when coaching is on) */
    function grade(ply, cls, info) {
      try {
        if (hidden() || S.over) return [];
        info = info || {};
        var by = info.by || (ply % 2 === 1 ? 1 : 2);
        if (info.brilliant) return emit([{ kind: 'brilliant', by: by, cell: info.move, heat: Math.min(1, S.heat + 0.35) }], ply);
        if (cls === 'blunder') return emit([{ kind: 'blunder', by: by, cell: info.move, heat: Math.min(1, S.heat + 0.25) }], ply);
        return [];
      } catch (e) { return []; }
    }
    function event(name, ctx) {
      try {
        ctx = ctx || {};
        var ply = typeof ctx.ply === 'number' ? ctx.ply : S.plies;
        if (name === 'lowtime') { if (S.over) return []; return emit([{ kind: 'lowtime', by: ctx.col === 2 ? 2 : 1, heat: Math.max(S.heat, 0.5) }], ply); }
        if (name === 'end') {
          if (S.over) return [];
          S.over = true;
          var w = ctx.winner === 2 || ctx.winner === 'blue' ? 2 : 1, side = isYou(w) ? 'you' : 'they';
          var extra = '';
          if (ctx.reason === 'resign' || ctx.reason === 'timeout') extra = END_EXTRA[ctx.reason][side];
          else if (S.maxFor[3 - w] > 0.75) extra = END_EXTRA.comeback[human ? side : 'neutral'];
          else if (ply && ply <= n * 2 && side === 'you') extra = END_EXTRA.quick.you;
          var c = { kind: 'end', by: w, heat: 1, extra: extra, plies: ply };
          var out = speak(c, ply);
          return out;
        }
        return [];
      } catch (e) { return []; }
    }
    function undo(ply) {
      Object.keys(S.evals).forEach(function (k) { if (+k > ply) delete S.evals[k]; });
      S.lastSpoke = Math.min(S.lastSpoke, ply); S.ladder = { 1: 0, 2: 0 }; S.threat = { 1: 0, 2: 0 }; S.over = false; S.plies = ply;
      for (var k in S.lastKind) if (S.lastKind[k] > ply) delete S.lastKind[k];
    }
    return {
      move: move, eval: evalAt, grade: grade, event: event, undo: undo,
      heat: function () { return S.heat; },
      excitement: function () { return S.tv; },          // total variation of the win chance so far (Vecer et al.)
      log: function () { return S.log.slice(); },
      setNames: function (nm) { if (nm) names = nm; }
    };
  }

  var HexCommentary = { create: create, kinds: function () { return Object.keys(T); }, _bank: T, _remarkKind: remarkKind, _soften: soften };
  if (typeof module !== 'undefined' && module.exports) module.exports = HexCommentary;
  if (W) W.HexCommentary = HexCommentary;
})();
