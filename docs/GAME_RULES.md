# Game Rules

Every game runs on the same party engine. Each game in the playlist goes through **intro (8s) → game → results (12s)**. With auto-advance off, results wait for the host. The host can pause, resume, skip to the next phase, skip a game or end the party at any time. A pause is a one-minute break with a countdown everyone sees; the host can add a minute at a time (up to 10 minutes) or resume early, and the game resumes on its own when the break ends, with the time the phase had left.

"Answer time" and "voting time" are room settings: answer time is 20–180s (default 60s), voting time is 10–90s (default 30s). When the timer runs out, the phase moves on with whatever has been submitted. "Everyone acted" checks only wait for connected players.

## Content and safety

- **Party intensity:**
  - Casual unlocks casual content only.
  - Fun unlocks casual and fun.
  - Spicy unlocks casual, fun and spicy. It is opt-in and 18+.
  - Chaos unlocks casual, fun and chaos.
  - Deep Talk unlocks casual and deep.
- **Language:** the host picks the question language in party settings (English or Bahasa Indonesia, default English). Questions, secret missions and Impostor words are drawn in that language only, so a party never mixes languages. Admins manage the library from the admin console's Questions page; a question written in only one language appears only in parties of that language. If the library has nothing usable for a game in that language, the built-in set is used.
- **Exclusions:** each player can privately exclude these sensitive categories: romance, personal history, embarrassing moments, physical dares, phone and social media. System content in an excluded category never targets that player.
- **Safety skip:** free in every game. No penalty, and no one is told why. In Anonymous Truth or Dare it is limited to one per player per game.

## Anonymous Truth or Dare (2+ players, not scored)

1. **Submission:** everyone writes their required number of truths and dares into an anonymous pool. This phase lasts max(60s, 2 × answer time). Players can also tag each card with an intensity. Each card's author is stored but never shown.
2. **Each round:** the wheel spins (about 7s, with a slow creep at the end) and picks a player. The selection is fair: a player who has played less is more likely to be picked. The round's player picks truth or dare, and a card is drawn. A player never gets their own card.
3. **Variations.** Round 1 is always Classic. After that, Classic is weighted 3× so special rounds stay special.

   | Variation | What happens |
   | --- | --- |
   | Classic Mystery | One player, truth or dare. |
   | Double Trouble | Two players take on the same card. |
   | Everyone Answers | Everyone answers the same truth privately. Answers are revealed shuffled, with no names. |
   | Karma | The player draws a card they wrote themselves. It is shown publicly as Classic so the twist isn't spoiled. |
   | Pick Your Poison | The player picks one of three hidden cards. |
   | The Jury | The room secretly votes who gets the card. Only totals are shown. |

   A variation is only picked when the room can support it. For example, The Jury needs 3 or more players, and Karma needs a player who has an unused card of their own.
4. **Safety skip:** each player can skip a card once per game. Once it is used, only "Done" is offered (or let the timer run out). A second skip is refused by the server.
5. When the pool runs out, the game ends early.

## Most Likely To (3+ players, not scored)

1. A statement appears. Everyone privately votes for the player it fits best. Voting lasts the voting time.
2. The reveal (9s) shows totals only. Ties are shown as ties.
3. Individual votes are never revealed, not even to the host.

## Who Said That? (3+ players, 100 points per correct guess)

**Not anonymous.** Before submitting, players must agree that their name will be revealed.

1. **Submission:** max(60s, 1.5 × answer time). Each player submits one confession or fact (5–240 characters).
2. **Each round:** one fact is shown, and everyone guesses who wrote it during the voting time. The author also "guesses", so no one can spot them by who didn't vote, but their own guess scores nothing.
3. **Reveal (8s):** the author is revealed, and correct guessers get 100 points each.
4. An author can withdraw their fact before its round. A withdrawn fact is skipped with a 5s notice and reveals no one.
5. The number of rounds is the smaller of the configured rounds and the number of facts submitted.

## Finish the Sentence (3+ players, scored)

1. **Answering** (answer time): everyone finishes the prompt.
2. **Voting** (voting time): answers are shown shuffled, under opaque ids. You can't vote for your own answer.
3. **Results** (6s plus 1s per answer, at most 20s): vote totals, plus the winning answer(s).
4. **Scoring:** 50 points per vote received, plus 100 points for each top answer. Ties all win.
5. **Authors:** hidden by default. In that case, points are deferred until the game ends, so leaderboard changes can't reveal who wrote what. The host can choose before the game to reveal authors. Then names appear in results and points apply per round.

## The Impostor (3+ players, 150 points to the winning side)

1. **Role reveal (15s):** each player presses and holds to see their role. The crew sees the secret word; the impostor sees only that they are the impostor. Players tap "ready" to move on.
2. **Clues** (answer time): everyone gives one clue, in the app or out loud.
3. **Voting** (voting time + 30s for discussion): vote for who you think is faking.
4. **Outcome:**
   - **One clear leader who is the impostor:** the impostor gets one last guess at the word (30s). If the guess is correct, the impostor wins. Otherwise the crew wins.
   - **Anyone else voted out, a tie, or no votes:** the impostor escapes and wins.
5. **Reveal (10s).** If the crew wins, every crew member gets 150 points. If the impostor wins, the impostor gets 150 points.

## Secret Mission (2+ players, 150 points per verified mission)

You can play it as a game in the playlist, as a party-wide overlay (the room setting "Secret missions"), or both.

1. Each player privately gets one harmless mission, such as getting someone to say a particular word. If a mission doesn't suit them, they can **replace** it or **decline** it, with no questions asked.
2. **Claiming a completed mission:**
   - **Peer verification** (default): pick a witness. The witness sees the mission text only if the claimant allows it. They approve or reject the claim. A rejected mission can be claimed again.
   - **Honor system:** a claim is verified immediately.
3. A verified mission is worth 150 points.
4. **As a game:** missions stay active for the configured minutes, then an 8s reveal.
5. **As an overlay:** missions stay active for the whole party and are revealed on the Party Complete screen. Mission text appears in the shareable recap only if its owner consented.

## Scoring and the leaderboard

- **Default points:**

  | Event | Points |
  | --- | --- |
  | Correct guess | 100 |
  | Winning answer | 100 |
  | Vote received | 50 |
  | Impostor-game side win | 150 |
  | Mission verified | 150 |

- **Normalisation:** a game played with more rounds than its default is scaled down by max(0.5, default rounds ÷ rounds played). The result is rounded to the nearest 10, and is never below 10.
- **Awarded once:** every award has a unique key, so replays or retries never double-score.
- **Turning scoring off:** with scoring disabled, games still play but no points are shown.
- **Ranking:** ties share a rank (1, 1, 3).

## Awards

At the end of the party, awards are computed from aggregate stats. An award is given only when its count is above zero. A player can win several awards. Ties go to the higher total score.

| Award | Goes to |
| --- | --- |
| Party MVP | Highest score |
| The Detective | Most correct guesses (Who Said That? authors and Impostor votes) |
| Comedian | Most winning Finish the Sentence answers |
| Creative Genius | Most votes received for answers |
| Master of Disguise | Most impostor wins |
| Secret Agent | Most verified missions |
| Team Player | Most participation plus crew wins |

See [SECURITY.md](SECURITY.md) for the trade-off this creates for anonymous answers.
