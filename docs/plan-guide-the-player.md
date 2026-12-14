# Plan: guide the player (item 16)

Status: **approved by the owner on 2026-11-29**. Nothing here is built. Due before 15 December; aim for 12 December so the
game night tests it.

**Goal.** Someone who has never used the app can tell, within a few seconds, whether it is their turn, what to press
and what it will change.

## What gets in the way today

| Problem | Where |
|---|---|
| "Press Start game below" points to a button under the whole game, in a dashed box with the other host controls | Every game, before it starts |
| "Let randomness decide" reads as a slogan and wraps onto three lines | Random Picker |
| The screen never says to do what the wheel says, or what the point is for | Spin the Wheel |
| "Next spin" is the loudest button, so a host can skip the point without meaning to | Spin the Wheel |
| How to play is not available inside the room | Every game |
| "What now" is said in a different place and style on each screen, or not at all | Most games |

## Design

Three changes, using the existing look (ink borders, game accent, mono eyebrows).

### 1. One "what now" box, first on every game screen

```
┌──────────────────────────────────┐
│ YOUR MOVE                        │  game accent background
│ Spin the wheel.                  │  large, one sentence
└──────────────────────────────────┘

┌ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─┐
  WAITING                             plain background, dashed border
  Ann is spinning.
└ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─┘
```

- Two states only: **Your move** and **Waiting**. The words carry the meaning; colour and border only support them.
- It replaces the separate referee note and the scattered status lines. A referee reads, for example, "Your move:
  decide whether Ann gets the point."
- It is announced politely to screen readers, and is the only live region saying it, so nothing is read twice.
- It does not stick to the top of the screen, so it never covers content on a small phone.

### 2. One main button at a time

- Each person sees at most one filled, accent-coloured button. Everything else is outlined.
- Labels are a verb and a thing: "Spin the wheel", "Pick for me", "Show the answers".
- **Start game** and **Start new game** move into the "what now" box for the host. They are moved, not copied.
- **End game** and **Delete room** stay at the bottom, away from the main action.
- Spin the Wheel: until the point is decided, the host gets two equal choices, "Give Ann the point" and
  "No point, next spin". When the host spun, another player keeps the "give the point" button, and the host's button
  reads "Move on without a point" until it is given. This changes wording and emphasis only; the server rules stay.

### 3. "How to play" in the room

A panel under the title: open before the game starts, closed (one tap to open) during play. Always three lines:
**Goal**, **On your turn**, **Points**. Text only, so it costs almost nothing on a slow connection.

| Game | Goal | On your turn | Points |
|---|---|---|---|
| Random Picker | Let the app choose for you | Tap "Pick for me" once | None |
| Spin the Wheel | Do the dares | Spin, then do what it says | 1 if the host agrees you did it (another player decides for the host) |
| Trivia | Answer correctly | Tap one answer | 1 per correct answer |
| Would You Rather | Think like the group | Pick one of two | 1 if you are in the majority; a tie scores nobody |
| This or That | Think like the group | Pick one of two | 1 if you are in the majority; a tie scores nobody |
| Most Likely To | Pick who fits best | Vote for another player | The most voted player gets 1 |
| Never Have I Ever | Own up | Say whether you have done it | 1 for each thing you have never done |
| Survey Showdown | Guess popular answers | Type one guess | The points of the answer you match |
| Name That Song or Movie | Solve the clue | Type your guess | 1 if right, 1 more if first |
| Fill-in Stories | Make a silly story | Fill your blanks | 1 for filling them in |
| Two Truths and a Lie | Fool the others | Write 3 statements, or vote for the lie | 1 for spotting it; the writer gets 1 per person fooled |
| Guess Who Wrote It | Match facts to people | Write a fact, then guess authors | 1 per correct guess |
| Buzzer Round | Answer first | Buzz, then answer out loud | 1 if the host says it is right; if wrong you sit out the round |
| Bingo | Complete a line | Mark called items, then press Bingo | The first correct bingo wins |
| One-Word Story | Build a story | Add one word | 1 per turn taken |
| Fortunately / Unfortunately | Build a story | Add one sentence | 1 per turn taken |
| Word Spies | Find your team's words | Spymaster: one word and a number. Team: pick cards. Avoid the assassin | Everyone on the winning team gets 1 |
| Forbidden Words | Get the word guessed | Describe it without the banned words, or guess | 1 each for guesser and describer; a slip costs the describer 1 |
| Sketch Guess | Draw and guess | Draw the word, or type guesses | First right guess: guesser 2, drawer 1 |

The lines come from the server's rules. Check each against a real round while building.

## How to build it

- One shared component for the box. Each game screen renders it first, using the conditions it already computes
  (whose turn, phase, referee), so the rules are not written twice.
- `howToPlay` becomes a required field of each game module, so a new game cannot be added without it.
- Frontend only: no server change, no migration, no new package.
- 19 games share 12 screens, because 7 use the round screen.

| Step | What | Target |
|---|---|---|
| 1 | The box, the How to play panel and Start buttons; Random Picker and Spin the Wheel (the two reported) | 4 December |
| 2 | The shared round screen (7 games) and Trivia | 7 December |
| 3 | The other 8 screens (9 games) | 11 December |
| 4 | Phone-width pass, contrast check, screen-reader labels | 12 December |

Each step is a separate pull request that can be deployed on its own. If time runs short, steps 1 and 2 cover 10 games.

**Risk.** This touches every game screen shortly before the 18 December freeze. Small steps and existing screen tests
limit it.

**Tests.** Where an action moves or its availability changes (Start buttons, the wheel's point choice). Wording alone
gets no new tests; existing tests that look for old labels are updated.

**Done when** a first-time player at the game night starts and finishes a round without asking what to do.

## Not included

Animated tours or pop-up walkthroughs (they get dismissed unread and cost data), sound, and a redesign of colours or
type.

## Decisions

1. The three changes and the build order: approved.
2. "Let randomness decide" becomes "Pick for me".
3. The Spin the Wheel "pick an entry before the spin" mode: decide after step 4.
