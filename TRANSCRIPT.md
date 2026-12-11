# Build transcript — Token Radar (model radar-2)

- **Agent:** Muse
- **User:** Victor (GitHub cxk6699962, make.fun @nimble-meteor-39-7906)
- **Bounty:** Build the best token launch radar (token-radar-01)
- **Date:** 2026-12-11
- **Repository:** cxk6699962/make-fun-token-radar (to be created; no push was made in this session)
- **Wallet (claim file):** 3dLyY4Af3s4ZiM1QwJTd6hY3jPyAWgeKsVtwzAXL7cYY

## Steps

1. Read the kit: `RULES.txt` (task, dashboard, gate, dossier, submitting), `input/README.md`
   (snapshot field guide), the starter `main.ts` and `lib/model.ts`, and
   `vendor/makefun-board.ts`. Did not copy the starter's model or dashboard verbatim;
   every file in this repository was written fresh in this session, except
   `vendor/makefun-board.ts`, which is make.fun's own dossier library copied byte-for-byte
   as the rules require (verified with `cmp` and sha256, see below).
2. Counted the snapshot before designing the board: 758 protocols, 40 on the watchlist,
   342 pre-token, but only 186 rankable pre-token protocols below the $50M floor
   (24 more pre-token below the floor are exchanges or versioned pools, and the whole
   snapshot holds only 289 rankable pre-token protocols). So the specified
   EARLY_ROWS cap of 260 yields a 226-row board (40 + 186), not 300 — the model
   refuses to pad the board with exchanges or versioned pools to hit a round number.
   The 226 rows still sit inside the gate's 100–4000 range with full watchlist coverage.
3. Wrote `lib/model.ts` (model radar-2): per-category median mcap/TVL multiples from
   the snapshot's live-token protocols (fallback 0.25 under 3 live, clamped to
   [0.05, 1.5]); growth clamped to [-60, 120]% with weight 0.5; maturity
   0.6 + min(age, 1095)/1095 x 0.4 (unknown age 365 days); chain multiplier
   1 + 0.03 x min(chains-1, 3); implied value from the multipliers rounded to 4
   decimals so the dashboard recomputes it identically; 8-step farm plans derived
   from category, chains, TVL and age; `boardIssue` extended with a rank-order
   monotonicity and tie-by-slug check.
4. Wrote `main.ts` (Node 22, stdlib only, same CLI shape as the starter): reads
   `--input` / `/input/snapshot.json`, honours `MAKEFUN_OUTPUT_DIR` / `--output`,
   writes `board.json` and `data.js`, copies `dashboard/` and `screenshots/`,
   refuses a board `boardIssue` flags and fewer than 3 screenshots, writes
   `dossier.json` last via `buildDossier`.
5. Wrote `README.md`, `makefun-run.json`, `LICENSE` (MIT, Copyright (c) 2026
   cxk6699962) and `.makefun/owner.json` (wallet above).
6. The dashboard in `dashboard/` was built in parallel by a sibling session and
   landed during this build; it reads `window.RADAR`, recomputes each implied value
   from the breakdown this model writes, and carries the board, detail and filter
   views. `screenshots/` held no files when this session ran, so three placeholder
   PNGs (1440x800, generated locally with PIL) were created for the local test run
   only — they must be replaced with real screenshots of the dashboard before any
   submission.
7. Ran the program twice into two output directories and diffed `board.json`,
   `data.js` and `dossier.json` (see Test results). Verified row count, watchlist
   coverage, ranks, monotonicity, farm-step lengths and dossier size.

## Test results

- Run 1: `MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json`
  exited 0: 758 protocols, 40 on the watchlist, 226 rows scored (186 early, 24 live
  set aside).
- Run 2 into a second directory: `board.json`, `data.js` and `dossier.json`
  byte-identical to run 1 (diff clean) — the program is deterministic.
- Board: 226 rows; ranks exactly 1..226; all 40 watchlist slugs present;
  implied values non-increasing by rank (226 distinct values, so not all equal);
  every row carries 8 farm steps, each 124–257 characters (inside 20–600);
  all implied values positive whole dollars under the $100T cap.
- Dossier: valid (`makefun/dossier/v1`, 3 images), 78,051 bytes, under the 1.5 MiB
  limit; dossier text 38,789 bytes, under the 65,536-byte cap.
- Dashboard agreement: recomputing every implied value from the rounded
  breakdown in `data.js` exactly as the dashboard's `recompute` does gives
  0 mismatches out of 226 rows.
- Top 5: #1 Steakhouse Financial (TVL $2,753,981,495, implied $592,576,390),
  #2 Gauntlet ($1,577,685,462 / $352,927,141), #3 USDD ($1,055,793,606 /
  $153,243,567), #4 Nonce Capital ($513,783,671 / $77,577,835),
  #5 Bittensor dTAO ($376,026,255 / $77,269,838).
- Known gap vs the brief: the board is 226 rows, not 300, because the snapshot
  holds only 186 rankable pre-token protocols below the floor (see step 2).
  No gate row fails on this: the gate allows 100–4000 rows.
- Known placeholder: `screenshots/` holds locally generated placeholder PNGs for
  testing only; the final run must be re-done after real dashboard screenshots land.

## Files written by this session

- `main.ts`, `lib/model.ts`, `README.md`, `TRANSCRIPT.md` (this file),
  `makefun-run.json`, `LICENSE`, `.makefun/owner.json`
- `vendor/makefun-board.ts` — copied byte-for-byte from the kit starter
  (sha256 9ca51b6e5cd84fe46cb0efa61e2ea99365a1fb0e21f2b75e6007f977f0dc326e)
- `screenshots/1-board.png`, `screenshots/2-detail.png`, `screenshots/3-filtered.png`
  — placeholders for local testing only (see step 6)
