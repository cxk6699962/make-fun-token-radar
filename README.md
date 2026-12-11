# Token Radar — model radar-2

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/cxk6699962/make-fun-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/cxk6699962/make-fun-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar for the [make.fun](https://make.fun/bounty/token-radar-01) bounty "Build the best token launch radar".
It ranks pre-token protocols from a frozen DefiLlama snapshot by an implied token
value, and gives every ranked protocol an 8-step farm plan.

## What it is

- **Board:** all 40 watchlist protocols, plus the early radar — pre-token protocols
  below the $50M watchlist floor, by TVL, up to 260. The snapshot holds only 186
  rankable pre-token protocols below the floor, so this snapshot yields a 226-row
  board (40 watchlist + 186 early). Every row is a rankable pre-token protocol;
  the model never pads the board with exchanges or versioned pools.
- **Live view:** the top 24 live-token protocols by market cap, shown at the
  market's own value, never mixed into the ranked board.

## The model (radar-2)

Implied value follows only from the snapshot's own figures. The same function
scores every row; no protocol name is ever special-cased.

- **Category multiple:** for each category, the median mcap/TVL ratio of the
  snapshot's live-token protocols in that category. Fewer than 3 live protocols
  in a category falls back to 0.25. The multiple is clamped to [0.05, 1.5].
- **Growth:** 7-day TVL change clamped to [-60, 120]%; multiplier
  1 + (growth / 100) x 0.5.
- **Maturity:** 0.6 + min(age in days, 1095) / 1095 x 0.4. Unknown age counts as
  365 days.
- **Chain diversity:** 1 + 0.03 x min(chains - 1, 3), at most 1.09.
- **Implied value:** max(1, round(TVL x category multiple x growth multiplier
  x maturity multiplier x chain multiplier)), capped at $100,000,000,000,000.
  It is computed from the multipliers rounded to 4 decimals, so the dashboard
  recomputes it identically from the breakdown in `data.js`.

## Farm plans

Eight steps per protocol, derived from its category, chains, TVL and age only:
fresh-wallet safety; the category's main action with capital sized by TVL;
a second, different qualifying action; weekly activity; a hold period set by
age; a points/rewards check (never pay to claim); a risk check with an exit
plan; and a farm log.

## How to run

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json
```

Requires Node 22.18 or later, standard library only. It reads the snapshot,
writes `out/board.json`, `out/data.js`, copies `dashboard/` and `screenshots/`
to `out/`, and writes `out/dossier.json`. It refuses (exit 1) a board the gate
would refuse, and refuses fewer than 3 screenshots. Two runs into different
directories must write identical bytes.

## Layout

- `main.ts` — the program: read, score, write, copy, dossier.
- `lib/model.ts` — the radar-2 model, the board builder and the farm plans.
- `vendor/makefun-board.ts` — make.fun's dossier library, copied byte-for-byte.
- `dashboard/` — the static page (no network): board, detail view, filters.
- `screenshots/` — board, detail and filtered views of the dashboard.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
