# Context — SCT P0/P1 remediation

**Repo:** `C:\Users\dmytr\.config\freebuff-desktop\local-projects\650f7fb9-a22d-41e2-88da-d5bdb6416f4d`
**Branch:** `main`
**HEAD:** `61d6d1ed4fbfcd08875eb741bc63185b28928c9c`
**Working tree:** dirty, by design. The modular refactor (`src/worker/routes/`, `src/worker/db/`, `src/worker/middleware/`, `src/app/components/`, `src/shared/pgn-parser.ts`) is uncommitted. Do not run `git reset` / `git checkout -- .`.
**Previous supergoal run:** `.supergoal/sct-mvp` — historical, marked complete, and contradicted by the battle-test report. Not resumed.

## Baseline (run 2026-11-24)

| Command | Result |
|---|---|
| `npm run typecheck` | exit 0, no diagnostics |
| `npm test` | 25/25 pass, 9 suites, ~1.4 s |
| `npm run build` | exit 0; worker 240.23 kB, client 312.12 kB |

Notes:
- Node `v26.3.1`, npm `11.16.0`.
- Dev server already running at `http://127.0.0.1:5184` (PID 4928), using the persistent local D1 database.
- D1 database: `.wrangler/state/v3/d1/miniflare-D1DatabaseObject/9ba2b04bf514d9facfd57ed57d849e77241a7adc99d1c1545d06688b43d84248.sqlite`.
- The DB is dirty from prior probes. It was **not** reset or deleted.

## P0 reproduction (live API, 2026-11-24)

Probe: `.supergoal/sct-p0-p1-fixes-dfc1d2/repro-p0.mjs`
Results: `.supergoal/sct-p0-p1-fixes-dfc1d2/p0-repro-results.json`

### D-01 — IDOR on puzzle attempt — FAIL

- User A imported a game with a puzzle.
- User A's puzzle list leaked `correct_move: "g7g6"`.
- User B's `GET /api/games/<A-game>` correctly returned 403.
- User B's `POST /api/puzzles/<A-puzzle>/attempt` returned **200**, `correct: true`, `correct_move: "g7g6"`.
- User B's review schedule changed from `total: 0` to `total: 1`, `today: 1`.
- Expected: 403/404, no attempt row for B, no schedule change, denial logged.

### D-02 / QR-01 — cold 87-half-move import — FAIL

- PGN: legal, generated, 87 half-moves, uncached positions.
- `POST /api/games/import`: **201**, **132 830 ms** (target ≤ 5 000 ms).
- Result: 87 moves, 72 blunders, 75 puzzles.
- Expected: ≤ 5 000 ms; current sequential Lichess (1.5 s timeout) + depth-3 minimax fallback is orders of magnitude over budget.
- This is worse than the handoff's 22 206 ms and confirms the defect is structural, not a single slow request.

## Working assumptions for the plan

1. Scope is all P0 and P1 defects D-01…D-14, in the handoff order. P2 items are out of scope except the no-body `DELETE` issue needed for trainer unlink.
2. QR-01 will be solved architecturally: import returns quickly, analysis runs in the background with progress, cache-first evaluation, bounded concurrency, retry/timeout, and UI polling. A synchronous-only concurrency tweak is not enough.
3. Demo auth will be a local-only dev endpoint plus a real seed script; production must not expose role switching.
4. `trainer_student` keeps its coursework composite PK, but gets a unique active pair index and deduplication migration; re-linking updates the existing link instead of inserting a new card.
5. 10 MB is the PGN limit; the HTTP body limit gets a small JSON-envelope margin.
6. QR-03 will be documented honestly as the 99.5% availability target, not silently replaced by determinism; source labels will distinguish Lichess and minimax.
7. Tests: Node `node:test` API tests with a `node:sqlite` D1 adapter for fast deterministic coverage, plus Python Playwright E2E against the running dev server.
8. No production dependency on a real Stockfish binary will be added; UI/docs must stop claiming Stockfish.
