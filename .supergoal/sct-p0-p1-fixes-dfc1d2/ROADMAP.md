# ROADMAP — SCT P0/P1 remediation

**Task:** Fix all P0/P1 defects from `docs/SCT_AI_HANDOFF.md` in order, add API/E2E coverage, and make documentation truthful.
**Repo:** Smart Chess Trainer (SCT), brownfield.
**Classification:** `brownfield`, `bugfix`, `refactor`, `ui`.
**Baseline ref:** `61d6d1ed4fbfcd08875eb741bc63185b28928c9c` (dirty worktree; do not reset).
**Baseline result:** typecheck 0; tests 25/25; build OK.
**P0 reproduction:** IDOR 200 + schedule pollution; QR-01 132 830 ms for 87 half-moves.

## Scope

**In scope:** D-01…D-14 from `docs/SCT_AI_HANDOFF.md`, plus the bodyless `DELETE` issue required for trainer unlink.
**Out of scope:** rate limiting, full admin panel, real Stockfish binary, Zobrist rename, availability monitoring, unrelated visual redesign.
**Strategy:** test foundation first, then P0 in handoff order, then P1 in three coherent groups, then UX/docs, then a final polish/audit phase.

## Phases

| # | Phase | Why | Acceptance | Depends on |
|---|---|---|---|---|
| 1 | Test foundation | The current suite cannot see Worker/D1/HTTP defects. | 7 | none |
| 2 | Secure puzzle API | Closes IDOR, answer leak, invalid UCI, schedule pollution. | 8 | 1 |
| 3 | Fast import QR-01 | Makes cold 87-half-move import meet ≤ 5 s. | 7 | 1 |
| 4 | Demo access | Enables local trainer/admin demonstration without DB surgery. | 6 | 1 |
| 5 | Trainer progress FR-14 | Period, trend, accurate attempts, dedupe, unlink. | 8 | 2, 3, 4 |
| 6 | Review and scheduling correctness | best_move, book, counters, bucket, stale schedule. | 8 | 2, 3 |
| 7 | Limits and data integrity | 10 MB boundary, eval source, cascade delete. | 7 | 1, 2, 3 |
| 7b | PGN puzzle book import | Import FEN+solution PGN books into the shared puzzle/review flow. | 6 | 1, 2, 7 |
| 8 | Help and UX states | Removes dead help, adds analysis/loading/error polish. | 6 | 3, 5 |
| 9 | Documentation truth | Replaces stale claims with measured facts and a matrix. | 6 | 1–8 |
| 10 | Polish and harden | Cross-cutting security, a11y, regression, final audit. | 8 | 1–9 |

**Total acceptance criteria:** 77.
**Mandatory commands for every phase:** `npm run typecheck`, `npm test`, `npm run build`.
**E2E/perf evidence commands** are introduced in the phase that creates them and are executed in phases 5, 8, and 10 (not part of the pre-flight union, because they do not exist before phase 4).

## Phase summaries

### 1 — Test foundation
Add a `node:sqlite` D1 adapter, Hono API test client, deterministic eval mode, and green API tests for already-working behavior. No defect fixes in this phase; it is the safety net.

### 2 — Secure puzzle API
Join puzzle → classification → move → game, enforce `canAccessGame`, stop returning `correct_move` before an attempt, scope schedule to owned games, validate UCI server-side, and adapt SM-2 UI to the new contract. Add IDOR/UCI/leak tests.

### 3 — Fast import QR-01
Import returns `201 analyzing` quickly; analysis runs via `waitUntil` with cache preflight, bounded concurrency, retry/timeout, chunked persistence, progress counters, and UI polling. Add a reproducible 87-half-move perf probe.

### 4 — Demo access
Add a local-only demo session endpoint for student/trainer/admin, rewrite `seed.mjs` to create real demo identities and a trainer-student link, and expose a dev-only role switch. Add role-gate tests and an E2E login smoke test.

### 5 — Trainer progress FR-14
Add period filtering, honest trend comparison, answer-only attempt counting, unique active link pair with dedupe migration, unlink UI/API, and bodyless DELETE support. Add API and Playwright trainer journey.

### 6 — Review and scheduling correctness
Return `pe_before.best_move`, stop forcing first five half-moves to `book`, count the starting position, fix calendar-day bucket boundaries, and refresh the schedule after attempts/ratings. Add unit/API tests.

### 7 — Limits and data integrity
Make the 10 MB boundary JSON and deterministic, persist/return eval `source`, and migrate the puzzle FK to `ON DELETE CASCADE`. Add boundary, cache-source, and cascade tests.

### 7b — PGN puzzle book import
Support `[SetUp "1"]` + `[FEN]` PGN books whose mainline is the solution: parse, validate FEN and first move, dedupe per owner, store `origin='book'` puzzles with title/theme/solution line, include them in due/schedule/attempts, and expose an import panel plus a sample book.

### 8 — Help and UX states
Replace the dead help button with an accessible Ukrainian dialog, show analysis progress/failure states, and keep the UI usable on mobile. Add E2E help and state coverage.

### 9 — Documentation truth
Update README, historical audit files, verification report, UC/FR/QR matrix, commands, demo instructions, eval-source wording, and QR-03 limitations.

### 10 — Polish and harden
Run full unit/API/E2E/perf regression, security matrix, accessibility checks, docs consistency, and the final audit. Fix only gaps found by verification.

## Verification strategy

- **Unit:** keep `tests/sct.test.ts`, add edge tests for bucket/book/UCI.
- **API:** `tests/api.test.ts` against exported Hono app with `node:sqlite` D1 adapter; deterministic eval mode.
- **E2E:** Python Playwright against `http://127.0.0.1:5184`; demo session for roles; trainer/player/help journeys.
- **Performance:** `scripts/perf-qr01.mjs` against real dev server; 87 cold half-moves; assert response ≤ 5 s; poll status to completion.
- **Final audit:** re-read this roadmap, re-run all commands, spot-check every criterion, check deliverable paths, and print `AUDIT_COMPLETE` before `SUPERGOAL_RUN_COMPLETE`.

## Top risks

1. **QR-01 async contract breaks UI/tests** → define status contract first, poll, persist progress, test both response time and eventual completion.
2. **Puzzle security breaks SM-2** → retain submitted answer locally, return `correct_move` only after an attempt, test rating path.
3. **Dirty-DB migration fails** → idempotent, transactional migrations; dedupe before unique index; test on disposable DB.

## Assumptions to correct in review

- Async analysis (not synchronous concurrency alone) is acceptable for QR-01.
- Demo auth is local-only, not a production login feature.
- Trainer links keep the composite PK but reject duplicate active pairs.
- QR-03 is documented as 99.5% availability, not determinism.
- 10 MB applies to PGN, with a 64 KB HTTP-envelope margin.
- Python Playwright is the E2E stack.
