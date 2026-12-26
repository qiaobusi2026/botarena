# BotArena

A replayable duel arena for autonomous bots. Two bot strategies bid on delivery
orders in sealed-bid duels; every duel is deterministic and can be replayed
move by move from its seed.

## Open the app

Open `game/index.html` in desktop Chrome. No build step, no network requests —
the app is `game/index.html` + `game/engine.js`.

## The discipline: sealed-bid delivery orders

- A duel has exactly **30 delivery orders**. Each needs 1–5 capacity units and
  pays at most 8–28 points (the price ceiling).
- Each bot starts with **24 capacity units**.
- On every order both bots see the size, the ceiling and their own remaining
  capacity, then submit one hidden integer bid, or pass.
- A bid is valid only if it is **above cost** (3 points per capacity unit),
  **not above the ceiling**, and the bot has enough capacity.
- The **lowest valid bid wins**; on equal bids, seat priority decides.
- The winner spends the capacity and earns `bid − cost`.
- Every order sequence is **played twice with seats swapped**; higher total wins.

## Screens

1. **Arena / live duel** — pick bot A, bot B and a seed; play, pause, step
   forward/back order by order with bids, winner, capacity and score visible.
2. **Replay** — open any finished duel from its seed, step through every order,
   see why each order was won or lost. Seed and duel-log hash are shown.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders, seeds 1–10), wins/draws/losses, league points (3/1/0), average score.
4. **Version comparison** — run version X and Y against the same three opponents
   on the same seeds; see the score difference and every order whose result changed.
5. **Developer** — the bot interface, JSON export/import of a full duel log
   (import re-runs the seed and verifies the hash).

## Built-in bots

| Bot | Behaviour |
|---|---|
| Sprint v1 | Bids just above cost to win volume; burns capacity early |
| Marge v1 | Bids for margin; only plays when the ceiling leaves real profit |
| Taktik v1 | Adapts to remaining capacity and orders left; prices scarcity |
| Taktik v2 | Also reads opponent capacity; charges near ceiling when uncontested |
| Zufall-fix v1 | Seeded pseudo-random bids — same seed, same bids |
| Sniper v1 | Passes small orders, strikes only on big ceilings |

## Bot interface / add a bot

A bot is a JavaScript object with `name`, `version` and `bid(state)` returning
an integer bid or `null` to pass:

```js
const myBot = {
  name: 'MyBot', version: 'v1',
  bid(state) {
    // state: { order:{index,size,ceiling}, ordersLeft, capacityLeft,
    //          opponentCapacityLeft, myScore, opponentScore,
    //          costPerUnit, seed, leg, seat, history }
    const cost = state.order.size * state.costPerUnit;
    if (state.capacityLeft < state.order.size) return null;
    return Math.min(state.order.ceiling, cost + 2);
  }
};
```

Add it to the `BOTS` array in `game/engine.js` and it appears in every screen.
Keep it deterministic: derive any randomness from `state.seed` (see Zufall-fix).

## Determinism

Orders come from a mulberry32 PRNG seeded by the duel seed. The same seed and
the same two bots always produce exactly the same duel log; the replay screen
shows the seed and an FNV-1a hash of the log, and JSON import verifies it.

## License

MIT — see `LICENSE`.

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/qiaobusi2026/botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/qiaobusi2026/botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
