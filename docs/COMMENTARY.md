# Live commentary: research notes and how Hex Dojo uses them

`src/commentary.js` (global `HexCommentary`) gives every Arena game a play-by-play caller, and in games against a character
a second voice: the opponent's own asides (`HexPersona.remark`). This page lists the sources we studied, the ideas we took
from each, and where each idea lives in the code.

## Sources

### Games and products

1. **EA Sports FC / FIFA and NBA 2K: the two-person booth.**
   Both series pair a play-by-play caller with a colour analyst, and record huge banks of short lines (FIFA 12 shipped
   "more than 10,000 lines"; NPR reports sports games now reach up to a quarter of a million). The hard part is not the
   recording but the logic that decides *when* a line fires, as an EA audio designer put it about NFL Blitz. Players still notice
   repetition: a FIFA 16 commentator admits lines repeat, especially in long careers. NBA 2K17 rotated whole commentary teams to keep
   things fresh.
   - [EA: NFL Blitz audio](https://www.ea.com/news/nfl-blitz-audio), [EA: FIFA 12 announcers](https://ea.com/news/fifa-12-announcers-1),
     [NPR: Calling the shots](https://www.npr.org/sections/alltechconsidered/2013/11/18/245974844/calling-the-shots-realistic-commentary-heightens-video-games),
     [GameSpot: NBA 2K17 rotates its commentary teams](https://www.gamespot.com/articles/nba-2k17-rotates-its-commentary-teams-to-keep-thin/1100-6443430/),
     [Vice: Martin Tyler at the FIFA 16 launch](https://vice.com/da/article/a-conversation-with-football-commentator-martin-tyler-at-the-launch-of-fifa-16-959)
2. **Chess.com Game Review and its Coach.** Moves get labels from an expected-points model (Brilliant, Great, Best, Miss,
   Mistake, Blunder), and a virtual coach talks through the game move by move. "Great" is defined as the only good move, "Miss"
   as failing to punish the opponent's error, and the site is deliberately more generous with praise for new players.
   - [How moves are classified](https://support.chess.com/en/articles/8572705-how-are-moves-classified-what-is-a-blunder-or-brilliant-and-etc),
     [What is Game Review](https://support.chess.com/en/articles/8584089-what-is-game-review),
     [New classification system](https://www.chess.com/announcements/view/new-classification-system-in-game-review)
3. **Bastion (Supergiant Games): the reactive narrator.** Rucks comments on what the player just did, in real time,
   with lines that "have to be short" so the narration keeps pace with play, and often says something the player could not
   have known.
   - [Greg Kasavin: In-depth writing, Bastion](https://supergiantgames.com/blog/in-depth-writing-bastion),
     [PC Gamer: Kasavin on Bastion's narration](https://www.pcgamer.com/supergiants-greg-kasavin-explains-the-process-behind-bastions-narration),
     [GDC 2015 Game Narrative Review: Bastion](https://media.gdcvault.com/gdc2015/GameNarrativeReview/ChaseRaymentBastionNarrativeReview.pdf)

### Research papers

4. **Jhamtani, Gangal, Hovy, Neubig, Berg-Kirkpatrick (ACL 2018), "Learning to Generate Move-by-Move Commentary for Chess
   Games from Large-Scale Social Forum Data".** 298K move/comment pairs from 11K games. Human comments fall into a few types:
   describing the move, its quality, comparing it with alternatives, planning, and context. The model does best when it is fed
   explicit game-state features (threats, captures, what changed) rather than the raw board.
   [ACL Anthology](https://aclanthology.org/P18-1154/), [PDF](https://www.cs.cmu.edu/~hovy/papers/18ACL-chess-commentary.pdf)
5. **Vecer, Ichiba, Laudanovic (2007), "On Probabilistic Excitement of Sports Games"**, Journal of Quantitative Analysis in
   Sports 3(3). Excitement = total variation of the win probability over the game. The same idea drives FiveThirtyEight's NBA
   Excitement Index and the NFL's "exciting play" (a win-probability swing of 10% or more).
   [RePEc](https://ideas.repec.org/a/bpj/jqsprt/v3y2007i3n6.html), [PDF](https://www.stat.berkeley.edu/~aldous/157/Papers/vecer.pdf),
   [FiveThirtyEight NBA Excitement Index](https://fivethirtyeight.com/features/the-nba-excitement-index),
   [NFL win probability](https://operations.nfl.com/stats-central/stats-articles/win-probability-models-for-every-nfl-team-in-2019)
6. **Lee, Bulitko, Ludvig (2014), "Automated Story Selection for Color Commentary in Sports"**, IEEE TCIAIG 6(2) (SCoReS).
   Colour commentary is mostly well-timed stories; picking a relevant story for the current game state, especially in quiet
   stretches, measurably raised viewers' enjoyment.
   [AIIDE version](https://ojs.aaai.org/index.php/AIIDE/article/view/12505), [thesis](https://era.library.ualberta.ca/files/1n79h570m/thesis.pdf)

## Insights and where they live

| # | Insight | Source | In Hex Dojo |
|---|---|---|---|
| 1 | Two voices: a caller says what happened, an analyst adds personality | FIFA, NBA 2K | `pbp` lines from the commentator, `colour` lines from the opponent via `HexPersona.remark(level, kind, ctx)`. Pass and play and online get the neutral caller only. |
| 2 | The trigger logic is the product: events have priorities and big moments interrupt | NFL Blitz / FIFA | `PRI` table in commentary.js. Priority 6+ always speaks (end, double threat, near win, comeback, brilliant, swap, opening, low time); lower ones need a cooldown (`COOLDOWN = 2` plies) and pass a chance roll that rises with excitement. At most one call per move unless it is decisive. |
| 3 | Repetition kills immersion | FIFA 16, NBA 2K17 | A shared memory of the last 14 lines, least-recently-used fallback, per-kind gaps (`KIND_GAP`, e.g. a bridge call at most every 6 plies, "brilliant" every 8), and a persistent state (an open threat) is only announced when it is new. Tested: never the same line twice in a row over 60 random games. |
| 4 | Excitement = how much the win chances move | Vecer et al., 538, NFL | `eval(ply, evalRed)` sums the total variation; `heat` (0..1) = recent swing + closeness + how late the game is. Heat picks calm or "hot" templates, adds an interjection ("Here we go!") at fever pitch, and makes low-priority calls likelier. A 22% swing against the character is a "gift", a lead change is a "comeback", 86%+ is "decisive" (once). |
| 5 | Comment on game-state features, not raw positions | Jhamtani et al. | Cheap structure reads on the board after each move: bridges made, intrusions ("pokes"), cuts through a bridge, saved bridges, second-row edge templates, second-row ladders, one-stone-to-connect and double threats (`HexCore.instantWin`-style flood fill). No extra search. |
| 6 | Comment types: describe, judge quality, plan, context | Jhamtani et al. | Kinds map onto these: describe (bridge, cut, edge, ladder), quality (brilliant, blunder, from the coach's grade), plan (near win, decisive), context (opening, lull stories, end story). |
| 7 | Label quality generously for newcomers; praise the player | Chess.com | Only the big labels are voiced (brilliant, blunder); mistakes stay in the coach panel. The player's slips are framed as drama ("A wobble at c2. Champions bounce back."), never shame, per docs/VOICE.md. |
| 8 | React to the player's action, short lines, tell them something they could not know | Bastion | Every call is one sentence or two, tied to the move just played ("Bridge at d3! The chain stretches."). The character's asides reveal their inner life ("Pretend you didn't see that."). |
| 9 | Fill quiet stretches with a relevant story | SCoReS | After 7 quiet plies a `lull` line: true Hex history and lore (Hein 1942, Nash 1948, no draws, Polygon, strategy stealing, template tips). |
| 10 | End with a story, not a label | broadcast practice, SCoReS | `event('end')` adds context: came from behind, resignation, flag, or a quick win ("Over in 21 moves. Ruthless."). |

## Fairness rule

In a real game (coaching off, and every Match) the commentator must not help. `hide` is on, so it ignores win chances and
threats while the game runs and only describes stones already on the board; it never names an unplayed cell. Tested in
`tests/test_commentary.js`.

## Sample lines

- You open at c3. Confident. / *Pebble:* Is it too early to say I love this board?
- Bridge at d3! The chain stretches.
- You reach the top edge template. Hard to stop now.
- Blue cuts through at c5. That link is gone. (pass and play)
- Pebble slips! The door swings open for you. / *Pebble:* Oops. I think I rolled the wrong way.
- Oh! Two doors, one doorman. You're through.
- You join the edges. Take a bow.
- *Ronin:* Walls have doors. / *Sensei:* The student presses. The teacher sweats. / *Grandmaster:* That was generous of me.
