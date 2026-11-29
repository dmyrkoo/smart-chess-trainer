SUPERGOAL_PHASE_START
Phase: 2 of 9 — Functional API/UC matrix
Task: Prove every API route and use case works, including errors, role gates, and owner isolation; fix only demonstrated gaps with tests.
Mandatory commands: npm run typecheck; npm test; npm run build
Acceptance criteria: 8
Evidence required: route × role × expected/actual matrix, new test names, 5xx scan, UC coverage table
Depends on phases: 1

## Why

Passing tests do not prove route coverage. This phase builds an explicit matrix from the route inventory and closes any untested contract, especially error codes and cross-user access.

## Deliverables

- `evidence/phase-2/api-matrix.md` — route, method, role, expected status, actual status, test reference.
- Extended `tests/api.test.ts` for any uncovered contract.
- `evidence/phase-2/uc-coverage.md` — UC-01..UC-08 → tests/evidence.
- Fixes (if any) with a failing test first.

## Work

1. Read the Phase 1 inventory and list every route.
2. For each route, define: allowed roles, success shape, main error codes, owner-isolation rule.
3. Walk the existing `tests/api.test.ts`; mark each matrix row as covered or gap.
4. Add tests for gaps, prioritising: session/role, import boundaries, game detail/moves/status/analyze, FEN, puzzles due/schedule/attempt/rating, trainer link/progress/period/unlink, demo roles.
5. Run the suite; record actual statuses in the matrix.
6. Scan the test log for unhandled 5xx; every 5xx must be either a deliberate test fixture or a fixed defect.
7. Update `uc-coverage.md` with the test names that prove each UC.

## Acceptance criteria

1. The matrix covers every route in `src/worker/routes/*.ts` and `src/worker/middleware/auth.ts`.
2. Session/auth rows cover guest, player, trainer, admin, and 401 without a cookie.
3. Import rows cover 201 `analyzing`, duplicate 409, empty 400, 10 MB boundary, and multi-PGN.
4. Game rows cover list/detail/moves/status/analyze and foreign-owner 403/404.
5. FEN rows cover valid 200, malformed 400, cached `true`, and source persistence.
6. Puzzle rows cover due/schedule/attempt/rating, invalid UCI 400, foreign 403, and no answer leak.
7. Trainer rows cover link/progress/period/unlink, invalid period 400, and player 403.
8. Every row is `pass` or has a documented exception; no unexpected 5xx remains; every fix has a test.

## Test plan

- Use the hermetic `node:sqlite` D1 adapter and `EVAL_MODE=static`.
- Prefer extending `tests/api.test.ts`; do not add a parallel test framework.
- For each gap: write the failing assertion, run it, fix, rerun.
- Record the exact test name next to each matrix row.

## Out of scope

- Browser-level UI flows (Phase 4/5).
- Chess-rule conformance (Phase 3).
- Performance (Phase 7).

## Evidence

Print the matrix summary (rows, pass, exceptions), the new test names, and the 5xx scan result.
