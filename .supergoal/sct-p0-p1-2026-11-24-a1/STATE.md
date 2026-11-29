> **SUPERSEDED 2026-11-24.** This planning run was never dispatched. It is replaced by `.supergoal/sct-p0-p1-fixes-dfc1d2/` (10 phases, 71 criteria, adds test foundation, async QR-01, and API/E2E coverage). Do not dispatch this run.

# STATE - SCT P0/P1 Hardening

**Status:** PLANNING
**Current phase:** 0
**Baseline ref:** 61d6d1e
**Total phases:** 9
**Acceptance criteria:** 57
**Run root:** `.supergoal/sct-p0-p1-2026-11-24-a1`
**Created:** 2026-11-24
**Task:** Reproduce P0, then fix P0/P1 in the order from `docs/SCT_AI_HANDOFF.md`, add API/E2E tests, update docs.

## Phase progress
| Phase | Name | Status |
|-------|------|--------|
| 1 | Test harness and safety net | pending |
| 2 | P0 puzzle IDOR and answer leakage | pending |
| 3 | P0 QR-01 performance | pending |
| 4 | P0 demo auth and seed | pending |
| 5 | P1 trainer FR-14 | pending |
| 6 | P1 review correctness | pending |
| 7 | P1 input limits and validation | pending |
| 8 | P1 data integrity and cascade | pending |
| 9 | P2 UX polish, docs, and acceptance | pending |

## Baseline evidence (2026-11-24)
- `npm run typecheck` → exit 0, no output.
- `npm test` → 25/25 pass, 9 suites, 3.3 s.
- `npm run build` → OK, worker 240.23 kB, client 312.12 kB.
- Dev server `http://127.0.0.1:5184` alive; guest session 200.
- D1 local: 34 player, 3 trainer, 0 admin; 28 games; 176 puzzles; 22 attempts; 8 links.
- P0 IDOR reproduced: user B got `200 {"correct":true,"correct_move":"g7g6"}` on user A's puzzle; B schedule `total` 0 → 1. GET A's puzzles by B was correctly 403.
- P0 QR-01 reproduced: 87-ply random PGN import took **153 321 ms**; warm re-analyze 592 ms; status `positions_total=87` (expected 88).
- P1 D-05 reproduced: `/api/games/:id/moves` for 1.e4 returned `best_move=a7a5` (opponent reply).

## Notable events
- 2026-11-24 — Fresh Supergoal run claimed. Existing `.supergoal/sct-mvp` is active/stale; not touched. Coexistence warning printed to user.
- 2026-11-24 — Recon: read START_HERE, handoff, README, routes, shared modules, schema, auth, UI, seed, tests.
- 2026-11-24 — Baseline green; P0 IDOR and QR-01 reproduced.
- 2026-11-24 — Manual test guide created at `C:\Users\dmytr\AppData\Local\Temp\opencode\sct-verify\SCT_MANUAL_TESTING.md`.
- 2026-11-24 — Plan split into 9 phases after self-critique: limits/validation and data integrity separated.

## Failure log
(empty)

## Constraints
- Do **not** run `git reset`, `git checkout -- .`, or any destructive git command.
- The uncommitted modular refactor is the current source of truth.
- Do not trust `CODE_QUALITY_REVIEW.md`, `.supergoal/sct-mvp/STATE.md`, `docs/UI_UX_AUDIT.md` as current state.
- Code changes start only after the user confirms "Start now" in Stage 6.
