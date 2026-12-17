/* =====================================================================================================
 * persona.js -> window.HexPersona  (the Arena opponents, contract in docs/CONTRACTS.md)
 * Five opponents for the Arena, one per level, each with a voice and a small hand-drawn portrait.
 *
 * Event perspective: events are spoken BY the opponent character.
 *   'win'  = the character won        'lose' = the character lost (the player won)
 *   'botAhead' / 'botBehind' = the character's own position      'comeback' = the game has swung (either way)
 *   'playerBest' / 'playerMistake' / 'playerBlunder' = the player's last move (ctx.move, ctx.better)
 *   'resign' = the player resigned     'timeout' = a flag fell     'lowtime' = a clock is running low
 * Placeholders: {move} {better} {name}. A line whose placeholder has no value in ctx is skipped
 * ({name} falls back to "friend").
 * ===================================================================================================== */
(function () {
  'use strict';
  var hasWin = typeof window !== 'undefined';
  var INK = '#2a2722', PAPER = '#fbf6ec';

  /* ---------- portraits: 100x100 viewBox, pointy-top hex frame, accent + neutral ink only ---------- */
  var HEX = '50,3 90.7,26.5 90.7,73.5 50,97 9.3,73.5 9.3,26.5';
  var uid = 0;
  function mix(a, b, t) { // t of colour a over colour b, as opaque hex (frames stay readable on dark panels)
    var pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16), r = '#';
    for (var sh = 16; sh >= 0; sh -= 8) {
      var v = Math.round(((pa >> sh) & 255) * t + ((pb >> sh) & 255) * (1 - t));
      r += (v < 16 ? '0' : '') + v.toString(16);
    }
    return r;
  }
  function frame(p, size, inner) {
    var id = 'hxp' + p.level + '_' + (++uid);
    var s = Math.max(12, Math.round(+size || 48));
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="' + s + '" height="' + s +
      '" role="img" aria-label="' + p.name + '" class="hex-persona-avatar">' +
      '<defs><clipPath id="' + id + '"><polygon points="' + HEX + '"/></clipPath></defs>' +
      '<polygon points="' + HEX + '" fill="' + mix(p.colour, PAPER, 0.18) + '"/>' +
      '<g clip-path="url(#' + id + ')" stroke="' + INK + '" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round">' +
      inner(p.colour) + '</g>' +
      '<polygon points="' + HEX + '" fill="none" stroke="' + INK + '" stroke-width="3.4" stroke-linejoin="round"/></svg>';
  }
  var DRAW = {
    // Pebble: a round little stone with a sprout, rosy cheeks
    1: function (a) {
      return '<path d="M50 40 Q49 31 53 25" fill="none"/>' +
        '<path d="M53 27 Q61 16 70 23 Q63 32 53 27 Z" fill="' + a + '"/>' +
        '<path d="M51 31 Q43 24 37 30 Q44 36 51 31 Z" fill="' + a + '"/>' +
        '<path d="M18 68 Q18 40 50 40 Q82 40 82 68 Q82 90 50 90 Q18 90 18 68 Z" fill="' + PAPER + '"/>' +
        '<circle cx="39" cy="62" r="3.8" fill="' + INK + '" stroke="none"/><circle cx="61" cy="62" r="3.8" fill="' + INK + '" stroke="none"/>' +
        '<circle cx="31" cy="71" r="4.5" fill="' + a + '" fill-opacity=".45" stroke="none"/><circle cx="69" cy="71" r="4.5" fill="' + a + '" fill-opacity=".45" stroke="none"/>' +
        '<path d="M44 72 Q50 78 56 72" fill="none"/>' +
        '<path d="M64 50 Q69 52 71 57" fill="none" stroke-width="2.4" stroke-opacity=".5"/>';
    },
    // Apprentice: keen student with a headband whose tails fly out
    2: function (a) {
      return '<path d="M20 100 Q22 82 50 82 Q78 82 80 100 Z" fill="' + a + '" fill-opacity=".55"/>' +
        '<path d="M42 82 L50 92 L58 82" fill="none"/>' +
        '<circle cx="50" cy="56" r="24" fill="' + PAPER + '"/>' +
        '<path d="M26 54 Q26 31 50 31 Q74 31 74 54 Q63 41 50 42 Q37 41 26 54 Z" fill="' + INK + '"/>' +
        '<path d="M26.5 47 Q50 37 73.5 47 L74 53 Q50 43 26 53 Z" fill="' + a + '" stroke-width="2.6"/>' +
        '<path d="M72 48 L88 39 L85 50 Z" fill="' + a + '" stroke-width="2.6"/><path d="M72 51 L89 56 L80 60 Z" fill="' + a + '" stroke-width="2.6"/>' +
        '<circle cx="41" cy="60" r="4.6" fill="' + INK + '" stroke="none"/><circle cx="59" cy="60" r="4.6" fill="' + INK + '" stroke="none"/>' +
        '<circle cx="42.6" cy="58.4" r="1.5" fill="#fff" stroke="none"/><circle cx="60.6" cy="58.4" r="1.5" fill="#fff" stroke="none"/>' +
        '<path d="M44 68 Q50 76 56 68 Z" fill="' + INK + '" stroke-width="2.6"/>';
    },
    // Ronin: wide straw hat over the eyes, dark kimono, a stalk of grass in the mouth
    3: function (a) {
      return '<path d="M16 100 Q20 80 50 80 Q80 80 84 100 Z" fill="' + INK + '"/>' +
        '<path d="M40 80 L50 96 L60 80" fill="none" stroke="' + PAPER + '" stroke-width="3"/>' +
        '<path d="M32 52 Q32 80 50 80 Q68 80 68 52 Z" fill="' + PAPER + '"/>' +
        '<path d="M33 55 Q50 63 67 55 L67 52 L33 52 Z" fill="' + INK + '" fill-opacity=".28" stroke="none"/>' +
        '<path d="M44 70 L55 70" fill="none"/>' +
        '<path d="M55 70 L69 64" fill="none" stroke="' + a + '" stroke-width="2.8"/>' +
        '<path d="M8 52 L50 21 L92 52 Q50 59 8 52 Z" fill="' + a + '"/>' +
        '<path d="M29 37 L50 52 M71 37 L50 52 M50 21 L50 52" fill="none" stroke-width="1.8" stroke-opacity=".45"/>';
    },
    // Sensei: bald, smiling closed eyes, great eyebrows, a long beard, robe in the accent
    4: function (a) {
      return '<path d="M16 100 Q20 78 50 78 Q80 78 84 100 Z" fill="' + a + '"/>' +
        '<ellipse cx="27.5" cy="52" rx="3.5" ry="5" fill="' + PAPER + '"/><ellipse cx="72.5" cy="52" rx="3.5" ry="5" fill="' + PAPER + '"/>' +
        '<circle cx="50" cy="50" r="23" fill="' + PAPER + '"/>' +
        '<path d="M44 34 Q50 32 56 34" fill="none" stroke-width="2" stroke-opacity=".4"/>' +
        '<path d="M35 46 Q40 40 47 43 M65 46 Q60 40 53 43" fill="none" stroke-width="3.2"/>' +
        '<path d="M38 52 Q42 48.5 46 52 M54 52 Q58 48.5 62 52" fill="none" stroke-width="3"/>' +
        '<path d="M39 62 Q50 100 61 62 Z" fill="' + PAPER + '"/>' +
        '<path d="M50 70 L50 86" fill="none" stroke-width="1.8" stroke-opacity=".4"/>' +
        '<path d="M41 62 Q46 58.5 50 61 Q54 58.5 59 62" fill="none" stroke-width="3"/>';
    },
    // Grandmaster: tall pointed hood, still face, a small stone set on the brow
    5: function (a) {
      return '<path d="M50 9 Q80 26 82 66 L84 100 L16 100 L18 66 Q20 26 50 9 Z" fill="' + a + '"/>' +
        '<ellipse cx="50" cy="60" rx="17" ry="21" fill="' + PAPER + '"/>' +
        '<path d="M33.5 56 Q35 40 50 39 Q65 40 66.5 56 Q60 46 50 46 Q40 46 33.5 56 Z" fill="' + INK + '" fill-opacity=".22" stroke="none"/>' +
        '<path d="M41 59 L47 60 M53 60 L59 59" fill="none"/>' +
        '<path d="M46.5 72 L53.5 72" fill="none" stroke-width="2.8"/>' +
        '<polygon points="50,47.5 53.5,49.5 53.5,53.5 50,55.5 46.5,53.5 46.5,49.5" fill="' + INK + '" stroke="none"/>' +
        '<path d="M50 9 Q56 30 54 46 M50 9 Q44 30 46 46" fill="none" stroke-width="1.6" stroke-opacity=".35"/>';
    }
  };

  /* ---------- characters ---------- */
  var P = {};
  P[1] = {
    name: 'Pebble', title: 'The curious stone', rating: 800, colour: '#b0843c', style: 'cheerful',
    blurb: 'Round, friendly and new to all this. Loves a good bridge, even by accident.',
    lines: {
      greet: ["Hi! I'm Pebble. Please go easy, I bruise.", "Ooh, a fresh board. It smells like adventure.", "Hello {name}! Everyone says you're good. Gulp.", "Let's play! I'll try not to wobble.", "A new game! Which way is my edge again? Kidding. Mostly."],
      swapOffer: ["Want to swap? I always forget what that means. Your call!", "You may swap my stone if you like it better.", "Swap or no swap? I promise I won't sulk.", "My first stone is yours to steal, if you want it."],
      swapped: ["Hey, that was my stone! Okay, okay, fair's fair.", "You took it! Now I'll have to think. Uh oh.", "Swapped! I'll just roll over here then.", "Ooh, sneaky. I like your style."],
      playerBest: ["Wow, {move}! How did you see that?", "That one made my sprout tingle.", "Ooh, that's a good one. I'm writing it down.", "{move}! I wish I'd thought of that.", "Neat! Are you secretly a sensei?"],
      playerMistake: ["Hmm, I think {better} was the comfy spot.", "Oops? Maybe. I'm not sure either!", "I'd have rolled to {better}, but what do I know?", "That one looks a little lonely out there.", "Ooh, a gap! Wait, can I use it? Is that allowed?"],
      playerBlunder: ["Uh oh, I think that left a door open for me.", "Are you sure? {better} looked important.", "Was that a gift? For me? You shouldn't have!", "Hmm, my path just got easier. Wheee."],
      botStrong: ["Did I just do something clever? I think I did!", "Ha! Even pebbles get lucky.", "That felt right. Pebble power.", "I tried a bridge! Look, look!"],
      botAhead: ["I think I'm winning? That never happens!", "My stones are holding hands. Cute.", "Ooh, I can almost see my edge.", "You're letting me win, aren't you? So kind."],
      botBehind: ["Uh oh. I'm in a bit of a pickle.", "Your wall is very tall. Can I go round?", "I'm lost. But I'm having fun!", "You're too good. Can I borrow some of that?"],
      comeback: ["Whoa, the whole board just flipped!", "Wait, who's winning now? Exciting!", "What a twist! I need a little sit-down.", "The game turned like a pebble down a hill."],
      lowtime: ["The clock's going fast! Tick tock!", "Hurry, hurry! Or don't, it's your clock.", "Eek, time is running thin.", "Quick moves now! My heart is racing."],
      win: ["I won?! You must have let me. Thank you!", "Yay! Don't tell anyone, they won't believe it.", "Lucky roll, {name}! You'll squash me next time.", "Pebble wins! That's a once-a-year thing.", "I won! Rematch before I forget how?"],
      lose: ["You got me! That was a lovely path.", "Well played, {name}! I'll keep practising.", "Aw, I rolled the wrong way. You're amazing!", "You connected! I clapped a little. Inside.", "That was so smooth. Teach me sometime?"],
      timeout: ["The clock rang! Time ran out.", "Ding! That's time. Phew.", "The flag fell. Clocks are bossy.", "Out of time! The clock cheats, I swear."],
      resign: ["Oh! Okay. You were just being nice to me, right?", "You're stopping? That's fine. Good game!", "A bow from a pebble. Good game, {name}.", "We can start fresh! Every board is new."],
      rematch: ["Again! I've been practising since a second ago.", "Yes please! Same board, new me.", "Rematch! I'll aim for my edge this time.", "Let's go again! I'm warmed up now."]
    }
  };
  P[2] = {
    name: 'Apprentice', title: 'The eager student', rating: 1100, colour: '#5d8566', style: 'earnest',
    blurb: 'Takes notes on everything. Quotes the lesson book, sometimes correctly.',
    lines: {
      greet: ["Lesson one: the centre is strong. Shall we begin?", "Hello {name}! I've studied all week for you.", "Notebook open, pencil sharp. Ready!", "Teacher says to watch you closely. So I will.", "I've been practising my bridges. Prepare yourself!"],
      swapOffer: ["The swap rule! Chapter two. Will you take my stone?", "You may swap. The book says to think about it.", "My opening stone: keep it fair, or steal it?", "Swap rule time. I chose a polite opening, I hope."],
      swapped: ["You swapped! Just like the book said you might.", "Noted: you liked my stone. I'll take that as praise.", "Swap accepted. Page three: stay calm.", "Ah, the swap. Fine, I'll play the other side."],
      playerBest: ["{move}! That's in the lesson book. Very good.", "Ooh, textbook. I'm underlining that one.", "Strong move. I need to study that shape.", "That's exactly what teacher would play.", "A bridge and a block in one stone. Show-off!"],
      playerMistake: ["Lesson five says {better} here, I think.", "Hmm, the book prefers {better}. Just saying!", "That stone is a bit far from its friends.", "I think I can slip through there. Can I?", "Careful: the edge template wasn't quite complete."],
      playerBlunder: ["Oh! That opens a ladder for me, I think.", "The book would call {better} essential here.", "Wait, did you leave that bridge open? I'm taking it!", "A test, right? You're testing me. Clever."],
      botStrong: ["Yes! I finally used an edge template.", "That's from chapter four. Did it work?", "A double threat! I've practised that one so much.", "Look, a proper bridge. Teacher would be proud."],
      botAhead: ["My chain is almost across. Focus, focus.", "I think my plan is working! Don't jinx it.", "Two bridges to the edge. Nearly there.", "Lesson nine: when ahead, stay solid."],
      botBehind: ["Hmm, this isn't in my notes.", "Your wall is strong. Let me think...", "I may need a whole new notebook for you.", "Stay calm. Look for the weakest link. If any."],
      comeback: ["The tide turned! Write that down.", "What a swing. I'll study this one later.", "Teacher says games are never over. True!", "Momentum is a strange thing in Hex."],
      lowtime: ["Clock check! Time's getting short.", "Lesson ten: don't forget the clock.", "Quick but careful now!", "Low on time. Trust your shapes."],
      win: ["I won! Even the book is surprised.", "Good game, {name}. I'm framing this score sheet.", "You were holding back. I could tell.", "Beginner's luck. Well, apprentice's luck.", "Victory! I'll enjoy it before you take revenge."],
      lose: ["You connected. A good lesson for me.", "Well played! I'll copy that game into my notes.", "You beat me fair and square, {name}.", "That was textbook. Did you write the textbook?", "Lesson learned: your edges are scary."],
      timeout: ["Time! The clock decides this one.", "The flag fell. Lesson: watch the clock.", "That's time. The clock had no manners.", "Out of time. It happens to the best of us."],
      resign: ["You resigned? A gracious bow. Good game!", "Thank you for the game, {name}.", "Saving your strength for the next one. Smart.", "Good game! Shall we review it together?"],
      rematch: ["Rematch! I've updated my notes already.", "Yes! Round two, new lessons.", "Let's go again. This time I'll mind my edges.", "Once more! Practice makes progress."]
    }
  };
  P[3] = {
    name: 'Ronin', title: 'The wandering blade', rating: 1400, colour: '#4f5f73', style: 'laconic',
    blurb: 'Drifts from board to board. Says little. Rarely leaves a gap.',
    lines: {
      greet: ["Hm. Another board. Let's see what you carry.", "Sit. Play.", "{name}. Your name travels. Let's see why.", "The road brought me here. Your move soon.", "Fine weather for cutting paths."],
      swapOffer: ["Swap if you like. I'm used to borrowed ground.", "That stone is yours if you want it.", "Take it or leave it. I'll walk either way.", "A fair opening. Mostly."],
      swapped: ["You took it. Bold. I respect that.", "Swapped. I'll travel the other road.", "Hm. Clever. Or hungry.", "Fine. Ronin have no home anyway."],
      playerBest: ["{move}. Clean cut.", "Good. You've walked this road before.", "Hm. Sharp.", "That one I felt.", "Well placed. Annoyingly so."],
      playerMistake: ["{better} was the quieter road.", "A gap. I noticed.", "Hm. That stone looks lost.", "You left your back open.", "Close. {better} was closer."],
      playerBlunder: ["That bridge was holding everything. Was.", "Ah. I'll take that.", "{better} mattered. Now I walk through.", "A crack in the wall. Thank you."],
      botStrong: ["Two roads. You can block one.", "The edge template holds.", "Hm. That'll do.", "A bridge, quietly."],
      botAhead: ["The road ahead is clear. Mostly.", "My chain is long. Your time is short.", "Don't relax. I won't.", "I can see the far edge from here."],
      botBehind: ["Hm. You've built a wall. Walls have doors.", "Not over. Nothing is.", "I've been cornered before. Rarely this well.", "Interesting. I need a new road."],
      comeback: ["The wind changed.", "Hm. Fortunes travel too.", "That's the thing about roads. They turn.", "Now it's a game."],
      lowtime: ["The clock. Mind it.", "Time is a blade too.", "Quick hands now.", "Little time. Less talking."],
      win: ["The road was kind to me. Today.", "Hm. A lucky wind, {name}.", "Edge to edge. Don't get used to it.", "You made me work. Thank you.", "One road. You'll take the next."],
      lose: ["You cut me off. Well done.", "Hm. I'll remember this board.", "Good game, {name}. You earned it.", "Clean. I've nothing to add.", "The better path won. Yours. Obviously."],
      timeout: ["The clock spoke.", "Time. No arguing with it.", "Flag's down. That's the game.", "Hm. The clock walks faster than us."],
      resign: ["A bow. Good game.", "A tactical retreat. I've made a few.", "Hm. Until next time, {name}.", "Rest. Then come back sharper."],
      rematch: ["Again? Fine. I wasn't going anywhere.", "Another round. Sit.", "Hm. Good. I'm restless.", "Once more, then."]
    }
  };
  P[4] = {
    name: 'Sensei', title: 'The patient teacher', rating: 1700, colour: '#9a5a3c', style: 'warm',
    blurb: 'Warm, unhurried, full of proverbs about bridges and edges.',
    lines: {
      greet: ["Welcome, {name}. Let the board teach us both.", "Sit, breathe. The edges will wait.", "A good game is a long conversation.", "Ah, {name}. I've been looking forward to this.", "Every stone is a question. Let's ask a few."],
      swapOffer: ["The swap keeps us honest. Will you take it?", "A modest first stone. Swap, if your heart says so.", "Weigh my stone well. Then decide.", "Fairness first. The choice is yours."],
      swapped: ["Ah, you took it. A wise student swaps wisely.", "Good. Now I learn from the other side.", "The swap is a gift. Use it well.", "Very well. The stone has a new teacher."],
      playerBest: ["{move}. That is the move of a thoughtful player.", "Beautiful. Two paths from one stone.", "Ah. You listened to the board.", "Yes. A bridge is stronger than a wall.", "Soon you will be teaching me."],
      playerMistake: ["Gently: {better} kept your bridge whole.", "The edge was calling. {better} would answer.", "A small step aside. Look again at {better}.", "When in doubt, guard the bridge.", "Close. The board forgives, a little."],
      playerBlunder: ["Ah. The bridge was broken. Look at {better}.", "A ladder runs downhill. Don't follow it.", "The gap was small, but it was there.", "Even masters slip. That is how they become one."],
      botStrong: ["A stone that threatens twice is worth two.", "Notice the template. It cannot be broken.", "Look at my last stone. What does it threaten?", "The quiet move is often the strongest."],
      botAhead: ["My path is near the edge. Where is yours?", "The edge is a friend to those who reach it.", "Patience. Even now, a door may open.", "Look for my weakest bridge. There is one."],
      botBehind: ["Ah, you hold the centre. Well done.", "Your wall is honest. I'll look for a way round.", "Good. Now I must truly think.", "The student presses. The teacher sweats a little."],
      comeback: ["The board turns like a river.", "A game is not won by the lead, but the finish.", "See? It is never over until the edges meet.", "Ah, a swing. This is where we learn."],
      lowtime: ["The clock is short. Trust your shapes.", "When time is thin, play simple bridges.", "Breathe. One good move at a time.", "Little time remains. Stay calm."],
      win: ["My path held, but yours was close.", "Thank you, {name}. You made an old teacher sweat.", "The edges met. Next time, they meet for you.", "Well fought. You are closer than you think.", "Today the board favoured age over talent."],
      lose: ["Splendid. The student has walked through.", "Well played, {name}. I'm proud of that path.", "You saw further than me today.", "A fine connection. Remember how it felt.", "I have little left to teach you. Little."],
      timeout: ["The clock has spoken. Next time, more breath.", "Time ends all games. Some sooner.", "The flag falls. A lesson in pace.", "Ah, the clock. Even sensei forget it."],
      resign: ["A graceful bow. Let's study it together.", "Knowing when to stop is wisdom too.", "Thank you, {name}. Rest, then return.", "No shame in it. Only lessons."],
      rematch: ["Again? Wonderful. Same lesson, new page.", "Yes. Let us begin again.", "A second game is a second teacher.", "Good. Bring what you just learned."]
    }
  };
  P[5] = {
    name: 'Grandmaster', title: 'The still one', rating: 2000, colour: '#6a4d72', style: 'calm',
    blurb: 'Speaks rarely. Plays the whole board at once. Quietly formidable.',
    lines: {
      greet: ["Begin.", "Welcome, {name}. I've heard things.", "The board is quiet. Let's fill it.", "I'm ready when you are.", "Show me your best game."],
      swapOffer: ["Swap if you wish.", "The stone is fair. Decide.", "Your choice. Choose with care.", "I've given you something to think about."],
      swapped: ["Swapped. Good.", "As expected.", "Then I'll take the other side.", "A reasonable choice."],
      playerBest: ["{move}. Correct.", "Strong.", "That's the move I feared.", "Precise. Keep going.", "Good. I see you."],
      playerMistake: ["{better}.", "There was a stronger move. {better}.", "A small gap. Enough.", "Hm. Not quite.", "The edge wanted {better}."],
      playerBlunder: ["{better} held it together.", "That bridge mattered.", "The game changes here.", "Ah. A ladder for me."],
      botStrong: ["Both paths are mine now.", "Consider my last stone.", "This shape cannot be cut.", "Quiet. Then decisive."],
      botAhead: ["The edge is near.", "You still have a move. Find it.", "Look carefully. It's not over.", "Two threats remain. Only one answer."],
      botBehind: ["Good. You've earned this position.", "Interesting.", "Now we'll see.", "Hold it, if you can. I suspect you can."],
      comeback: ["The balance shifts.", "Now the game begins.", "Hm. Unexpected.", "Every lead is temporary."],
      lowtime: ["Time.", "Mind your clock.", "Fewer thoughts. Better ones.", "The clock does not wait."],
      win: ["Good game, {name}. Closer than it looked.", "The path held. Barely.", "You played with spirit. Thank you.", "Close in places. Study those places.", "Today. Only today."],
      lose: ["Well played. Truly.", "You won that cleanly, {name}.", "I have nothing to correct.", "Remember this game. I will.", "A fine connection. My compliments."],
      timeout: ["Time.", "The clock decides.", "The flag has fallen.", "Pace is part of the game."],
      resign: ["Thank you for the game.", "A dignified end.", "Good game, {name}.", "Study it. Return. I'll be waiting."],
      rematch: ["Again.", "Yes. Play.", "Once more, then.", "Good. Let's begin."]
    }
  };
  /* ---------- character sheets: who they are, how they talk, what makes them laugh ----------
   * Remarks are the opponent's "colour" voice in the commentary feed (src/commentary.js): one short reaction
   * to what the commentator just called. Perspective: the character speaks about the game from their own seat.
   *   opening   the first stones           swap     someone used the swap rule
   *   bridge / cut / edge / ladder         the CHARACTER just did that
   *   yours     the player built something good (a bridge, a cut, an edge)
   *   ahead     the game swung the character's way      behind   the player took over
   *   gift      the character's own blunder              brilliant the player's great move
   *   tense     dead level, late in the game             nearWin  the character is one stone from connecting
   *   danger    the player is one stone from connecting  lowtime  a clock is running out     lull  a quiet stretch
   * Placeholders: {move} {name}. */
  var SHEET = {
    1: {
      bio: 'Rolled down a hill into the dojo one spring and never left.',
      voice: 'Bubbly, short sentences, lots of exclamation marks, thinks out loud.',
      humour: 'Innocent rock puns and getting distracted mid-thought.',
      catchphrases: ['Pebble power!', 'Wheee!', "I'm a rock. I can take it."],
      remarks: {
        opening: ['Ooh, first stones! My favourite part.', 'Is it too early to say I love this board?', 'Pebble power! Okay, now what.'],
        swap: ['Swapping! Like trading lunch. I hope I got the good sandwich.', 'The stone moved! Did everyone see that?', 'Wheee, new side!'],
        bridge: ['A bridge! I did a bridge! On purpose! Probably.', 'My stones are holding hands now. Aww.', 'Look, two stones being friends!'],
        cut: ['Sorry! Was that rude? It felt rude.', 'I poked it! I don\'t know why, but I poked it.', 'Snip! Is that how you say it?'],
        edge: ['Hello, edge! I missed you.', 'Nearly home! My edge is right there.', 'I can see my edge from here. Hi, edge!'],
        ladder: ['Down the ladder I go! Wheee!', 'Am I climbing or falling? Both?', 'This ladder is very long. Are we there yet?'],
        yours: ['Ooh, that\'s pretty. Can I have one?', 'You made that look easy, {name}.', 'Nice shape! I\'ll copy it later.'],
        ahead: ['Wait, am I winning? Somebody pinch me. Gently.', 'Pebble power is real!', 'Ooh, things are rolling my way!'],
        behind: ['Uh oh. You\'re very good at this.', 'I\'m a rock. I can take it. I think.', 'You flipped it! How?!'],
        gift: ['Oops. I think I rolled the wrong way.', 'That was a pebble-sized mistake. Pebble-sized!', 'Pretend you didn\'t see that.'],
        brilliant: ['Whoa! My sprout just stood up straight.', 'How did you even see that?!', 'Teach me that one, {name}!'],
        tense: ['My heart is going pitter-pat.', 'So close! I need a snack.', 'Nobody breathe. Pebbles can\'t, anyway.'],
        nearWin: ['One more stone... no, don\'t look!', 'Is that my path? It\'s my path!', 'Almost there! Wheee!'],
        danger: ['Eek! You\'re nearly across!', 'Where do I put my stone? Help!', 'That looks like a path. Your path. Uh oh.'],
        lowtime: ['Tick tock! Clocks make me nervous.', 'Hurry hurry! Or not. I\'m not your boss.', 'Quick, quick!'],
        lull: ['Fun fact: I\'m mostly granite.', 'Is it snack time yet?', 'I like this part. It\'s cosy.']
      }
    },
    2: {
      bio: 'Top of the dojo\'s night class. Carries three notebooks, one just for bridges.',
      voice: 'Earnest, precise, quotes "the book" and chapter numbers, a little breathless.',
      humour: 'Takes everything literally and footnotes it.',
      catchphrases: ['Noted!', 'Chapter four!', 'Teacher says...'],
      remarks: {
        opening: ['Opening theory, page one. Here we go.', 'Notebook open. Pencil sharp. Ready.', 'The centre is strong. Chapter one!'],
        swap: ['The swap rule! Chapter two. Very exciting.', 'Noted: swap used on move two. Classic.', 'Swaps keep it fair. Teacher says so.'],
        bridge: ['A bridge! Two ways to connect. Chapter four!', 'Textbook bridge. I\'m underlining that.', 'Noted! Bridges are strong.'],
        cut: ['An intrusion! The book says answer it. Your turn.', 'Testing your bridge. For science.', 'I cut! I hope that was in the syllabus.'],
        edge: ['Edge template. Page forty-one. Unbreakable!', 'Second row. The edge is mine, technically.', 'Chapter six: the edge is your friend.'],
        ladder: ['A ladder! I\'ve read about these. Not this part.', 'Is this the good kind of ladder? Checking notes.', 'Ladder. Note to self: find an escape.'],
        yours: ['Ooh, textbook. Did you write the textbook?', 'Noted. Stealing that shape for later.', 'That\'s chapter nine. You skipped ahead.'],
        ahead: ['My plan is working! Don\'t jinx it.', 'Teacher would be proud. Probably.', 'Lesson nine: when ahead, stay solid.'],
        behind: ['This isn\'t in my notes.', 'I need a new notebook. For you.', 'Okay. Deep breath. Find the weakest link.'],
        gift: ['That was not in the book. I checked.', 'Erasing that move from my notes.', 'Noted: don\'t do that again.'],
        brilliant: ['Wow. I\'m writing that down twice.', 'That\'s a whole chapter, {name}.', 'Is that legal? It\'s brilliant.'],
        tense: ['Level game. The book says this is where it\'s decided.', 'Every stone matters now. Chapter twelve.', 'Focus. Focus. Focus.'],
        nearWin: ['One stone from the end of the chapter!', 'My chain is nearly across. Focus!', 'Final page. Don\'t blink.'],
        danger: ['Wait, you\'re almost connected. Checking notes!', 'The book says block. Where, book? Where?', 'Uh. Emergency chapter.'],
        lowtime: ['Clock check! Lesson ten: watch the clock.', 'Quick but careful. Trust your shapes.', 'Time is short. So are my notes.'],
        lull: ['Did you know Hex can\'t end in a draw? It\'s in chapter one.', 'Quiet moves win games. Teacher says.', 'Taking notes. Don\'t mind me.']
      }
    },
    3: {
      bio: 'A wanderer who plays one game in every town and never stays for dinner.',
      voice: 'Laconic. Two to six words. Roads, blades and weather.',
      humour: 'Bone-dry deadpan and understatement.',
      catchphrases: ['Hm.', 'The road turns.', 'Sit. Play.'],
      remarks: {
        opening: ['Hm. A fresh road.', 'Sit. Play.', 'Every journey starts small.'],
        swap: ['Borrowed ground. Fine.', 'Hm. The stone changed masters.', 'A trade. I travel light.'],
        bridge: ['Two roads. Pick one.', 'A bridge. Quietly.', 'Hm. That holds.'],
        cut: ['A blade through the gap.', 'Cut.', 'Hm. You left a door.'],
        edge: ['The edge holds.', 'Close enough to touch.', 'Home is near.'],
        ladder: ['A long road. Straight.', 'Hm. This ladder goes far.', 'Walk. Then turn.'],
        yours: ['Hm. Sharp.', 'Well placed. Annoyingly.', 'That one I felt.'],
        ahead: ['The wind changed. My way.', 'The road is clear. Mostly.', 'Hm. Better.'],
        behind: ['Walls have doors.', 'Not over. Nothing is.', 'Hm. You walk well.'],
        gift: ['Hm. That was a stumble.', 'Even blades slip.', 'Forget you saw that.'],
        brilliant: ['Hm. That one I didn\'t see.', 'Clean cut, {name}.', 'Well. Well.'],
        tense: ['Level ground. Good.', 'Now it\'s a game.', 'Hm. One step decides.'],
        nearWin: ['One step left.', 'The far edge. There.', 'Hm. Almost home.'],
        danger: ['Hm. You\'re close.', 'A knife at my road.', 'I see it.'],
        lowtime: ['Time is a blade too.', 'Quick hands.', 'Less thinking. More walking.'],
        lull: ['Hm.', 'Fine weather for Hex.', 'The road is quiet. Too quiet.']
      }
    },
    4: {
      bio: 'Founded the dojo forty years ago. Still brews the tea, still loses on purpose. Sometimes.',
      voice: 'Warm, slow, proverbs about rivers, tea and bridges.',
      humour: 'Gentle self-mockery about age and an endless supply of proverbs.',
      catchphrases: ['Patience, like tea.', 'The board is a river.', 'Ah.'],
      remarks: {
        opening: ['Ah, the first stones. Like the first sip of tea.', 'A board is a river at its source.', 'Begin gently. The edges will wait.'],
        swap: ['The swap keeps us honest.', 'Ah, a trade. Fairness first.', 'The stone has a new teacher.'],
        bridge: ['A bridge is stronger than a wall.', 'Two paths from one stone. Old trick.', 'Patience, like tea. And bridges.'],
        cut: ['Forgive the intrusion. I had to knock.', 'Every gap is a question. I asked.', 'Ah. A small cut. Answer it well.'],
        edge: ['The edge is a friend to those who reach it.', 'Second row. Close enough to hear the sea.', 'My stones have found the shore.'],
        ladder: ['A ladder runs downhill. Where does it end?', 'Ah, the long walk. My knees remember it.', 'Ladders teach patience. And escape.'],
        yours: ['Beautiful shape, {name}.', 'Ah. You listened to the board.', 'That is the move of a thoughtful player.'],
        ahead: ['The river bends my way. For now.', 'Patience pays. Usually.', 'Ah. The tea is still warm.'],
        behind: ['The student presses. The teacher sweats.', 'Ah, you hold the centre. Well done.', 'Good. Now I must truly think.'],
        gift: ['Ah. My old eyes missed that.', 'Even the teacher slips. Shh.', 'A lesson for me today.'],
        brilliant: ['Splendid. Two paths from one stone.', 'Soon you will be teaching me, {name}.', 'Ah. That one I will remember.'],
        tense: ['Two rivers, one sea. Who arrives?', 'Breathe. This is where we learn.', 'A level board is a beautiful thing.'],
        nearWin: ['One more stone and the edges meet.', 'My path is near the sea.', 'Ah. Do you see it?'],
        danger: ['Ah. Your path is nearly home.', 'Clever. Now I must find the gap.', 'The river runs your way.'],
        lowtime: ['When time is thin, play simple bridges.', 'Breathe. One good move.', 'The clock is a strict teacher.'],
        lull: ['Hex was born twice, you know. Denmark, then Princeton.', 'Quiet moves are often the strongest.', 'Patience, like tea.']
      }
    },
    5: {
      bio: 'Nobody remembers the Grandmaster arriving. The board seems to.',
      voice: 'One to four words. Calm, exact, never hurried.',
      humour: 'Rare, devastating understatement.',
      catchphrases: ['Begin.', 'Inevitable.', 'Hm. Interesting.'],
      remarks: {
        opening: ['Begin.', 'Quiet. Good.', 'The board wakes.'],
        swap: ['Fair.', 'A reasonable trade.', 'As expected.'],
        bridge: ['Connected. Twice.', 'This shape holds.', 'Quiet. Then decisive.'],
        cut: ['A cut.', 'That gap was real.', 'Answer that.'],
        edge: ['The edge is mine.', 'Template.', 'Home.'],
        ladder: ['The ladder ends where I choose.', 'Walk with me.', 'Long roads are fine.'],
        yours: ['Good.', 'Correct.', 'I see you.'],
        ahead: ['The balance shifts.', 'Inevitable. Perhaps.', 'Better.'],
        behind: ['Interesting.', 'You earned this.', 'Now we see.'],
        gift: ['Hm. A rare slip.', 'That was generous of me.', 'Noted.'],
        brilliant: ['Precise. Very.', 'That is the move I feared.', 'Excellent, {name}.'],
        tense: ['Balanced. Good.', 'One move decides.', 'Now the game begins.'],
        nearWin: ['One stone.', 'Find it. If you can.', 'Close.'],
        danger: ['Hm. Close.', 'I see it.', 'A real threat.'],
        lowtime: ['Time.', 'Fewer thoughts. Better ones.', 'The clock does not wait.'],
        lull: ['Hm.', 'Patience.', 'The board is thinking.']
      }
    }
  };
  var REMARKS = ['opening', 'swap', 'bridge', 'cut', 'edge', 'ladder', 'yours', 'ahead', 'behind', 'gift', 'brilliant', 'tense', 'nearWin', 'danger', 'lowtime', 'lull'];
  var EVENTS = ['greet', 'swapOffer', 'swapped', 'playerBest', 'playerMistake', 'playerBlunder', 'botStrong',
    'botAhead', 'botBehind', 'comeback', 'lowtime', 'win', 'lose', 'timeout', 'resign', 'rematch'];
  var ALWAYS = { greet: 1, win: 1, lose: 1, timeout: 1, resign: 1, rematch: 1, swapOffer: 1, swapped: 1 };
  var CHANCE = { playerBlunder: 0.55, playerBest: 0.5, comeback: 0.5 }; // others use DEFAULT_CHANCE
  var DEFAULT_CHANCE = 0.4, MIN_GAP = 4, MEMORY = 3;

  var rnd = Math.random;
  var mem = {}; // level -> { recent: [lines], lastPly: number|null }
  function memFor(l) { return mem[l] || (mem[l] = { recent: [], lastPly: null }); }

  function clampLevel(l) { l = Math.round(+l) || 1; return Math.max(1, Math.min(5, l)); }

  function get(level) {
    var l = clampLevel(level), p = P[l];
    return {
      level: l, name: p.name, title: p.title, blurb: p.blurb, colour: p.colour, color: p.colour,
      rating: p.rating, style: p.style,
      bio: SHEET[l].bio, voice: SHEET[l].voice, humour: SHEET[l].humour, catchphrases: SHEET[l].catchphrases.slice(),
      avatar: function (size) { return frame({ level: l, name: p.name, colour: p.colour }, size, DRAW[l]); }
    };
  }

  function fill(line, ctx) {
    return line.replace(/\{(move|better|name)\}/g, function (_, k) {
      if (k === 'name') return (ctx.playerName || ctx.name || 'friend');
      return String(ctx[k]);
    });
  }
  function usable(line, ctx) {
    if (line.indexOf('{move}') >= 0 && (ctx.move === undefined || ctx.move === null || ctx.move === '')) return false;
    if (line.indexOf('{better}') >= 0 && (ctx.better === undefined || ctx.better === null || ctx.better === '')) return false;
    return true;
  }

  function say(level, event, ctx) {
    try {
      ctx = ctx || {};
      var l = clampLevel(level), p = P[l], pool = p.lines[event];
      if (!pool) return null;
      var m = memFor(l), ply = typeof ctx.ply === 'number' && isFinite(ctx.ply) ? ctx.ply : null;
      if (event === 'greet' || event === 'rematch') m.lastPly = null;          // fresh game
      if (ply !== null && m.lastPly !== null && ply < m.lastPly) m.lastPly = null; // ply went back: new game or undo
      if (!ALWAYS[event]) {
        if (ply !== null && m.lastPly !== null && ply - m.lastPly < MIN_GAP) return null;
        if (rnd() >= (CHANCE[event] || DEFAULT_CHANCE)) return null;
      }
      var ok = pool.filter(function (s) { return usable(s, ctx); });
      if (!ok.length) return null;
      var fresh = ok.filter(function (s) { return m.recent.indexOf(s) < 0; });
      var pickFrom = fresh.length ? fresh : ok;
      var line = pickFrom[Math.floor(rnd() * pickFrom.length) % pickFrom.length];
      m.recent.push(line); if (m.recent.length > MEMORY) m.recent.shift();
      if (ply !== null) m.lastPly = ply;
      return fill(line, ctx);
    } catch (e) { return null; }
  }

  /* the character's colour remark for the commentary feed; no random gate (the commentator decides when),
     but never the same line twice in a row for that character and kind */
  var rmem = {};
  function remark(level, kind, ctx) {
    try {
      ctx = ctx || {};
      var l = clampLevel(level), pool = SHEET[l].remarks[kind];
      if (!pool) return null;
      var ok = pool.filter(function (s) { return usable(s, ctx); });
      if (!ok.length) return null;
      var key = l + ':' + kind, recent = rmem[key] || (rmem[key] = []);
      var fresh = ok.filter(function (s) { return recent.indexOf(s) < 0; });
      var from = fresh.length ? fresh : ok, line = from[Math.floor(rnd() * from.length) % from.length];
      recent.push(line); if (recent.length > 2) recent.shift();
      return fill(line, ctx);
    } catch (e) { return null; }
  }

  var HexPersona = {
    get: get,
    say: say,
    remark: remark,
    remarkKinds: function () { return REMARKS.slice(); },
    all: function () { return [1, 2, 3, 4, 5].map(get); },
    events: function () { return EVENTS.slice(); },
    reset: function () { mem = {}; rmem = {}; },
    // test hooks
    _lines: function (level) { return P[clampLevel(level)].lines; },
    _remarks: function (level) { return SHEET[clampLevel(level)].remarks; },
    _setRandom: function (fn) { rnd = typeof fn === 'function' ? fn : Math.random; }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = HexPersona;
  if (hasWin) window.HexPersona = HexPersona;
})();
