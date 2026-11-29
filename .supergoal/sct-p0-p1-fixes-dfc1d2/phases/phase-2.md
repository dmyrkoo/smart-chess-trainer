SUPERGOAL_PHASE_START
Phase: 2 of 11 — Secure puzzle API
Task: Close the puzzle IDOR, stop pre-attempt answer leakage, scope schedule access, and validate UCI server-side.
Mandatory commands: npm run typecheck; npm test; npm run build
Acceptance criteria: 8
Evidence required: API test names for IDOR/leak/UCI/schedule; `npm test` summary; before/after probe showing B receives 403 and schedule stays 0
Depends on phases: 1

## Why

This is the highest-severity defect: a different user can mutate another player's training schedule and receives the answer. It is also the contract change that later puzzle UX and trainer work depend on.

## Deliverables

- `src/worker/routes/puzzles.ts` — ownership lookup via `puzzle -> move_classification -> game_move -> game`, `canAccessGame`, denial log, UCI validation, safe response shape, owner-scoped schedule.
- `src/shared/sct-types.ts` — explicit `PuzzleAttemptResult` and optional `correct_move` only where an attempt has completed.
- `src/app/components/PuzzlesPanel.tsx` — keeps the successfully submitted move locally for SM-2 rating; never relies on `correct_move` from GET/due.
- `tests/api.test.ts` — IDOR matrix, leak assertions, schedule assertions, UCI matrix, rating flow.
- `tests/sct.test.ts` — pure UCI validator/edge tests if the helper lives in `src/shared/`.

## Work

1. In `POST /api/puzzles/:id/attempt`, fetch `puzzle.id`, `puzzle.fen`, `puzzle.correct_move`, and the owning `game.owner_id` in one query. If missing → 404. If `canAccessGame` is false → log `unauthorized_puzzle_attempt` and return 403.
2. Validate answer before reading/writing attempts:
   - lowercase, exact UCI shape `^[a-h][1-8][a-h][1-8][qrbn]?$`;
   - FEN must be legal and the move must be legal for the side to move;
   - promotions must be legal;
   - invalid/illegal/wrong-side → 400 with `field: 'answer'` and a precise `reason`.
3. Record an attempt only after validation and authorization.
4. Return `correct_move` only in the POST response (after the attempt). Remove it from `GET /api/games/:id/puzzles` and `GET /api/puzzles/due`.
5. Scope `GET /api/puzzles/schedule` by joining `game` and filtering `g.owner_id = player.id`; do not expose attempts on foreign puzzles.
6. Update `PuzzlesPanel`: store `lastAnswer` from the board move; on a correct attempt, SM-2 rating submits that same answer; never read `currentPuzzle.correct_move`.
7. Keep `GET /api/games/:id/puzzles` accessible to a linked trainer for viewing; attempts are still guarded by `canAccessGame` per the course rule.

## Acceptance criteria

1. User B `POST /api/puzzles/<A-puzzle>/attempt` returns 403 or 404; no `puzzle_attempt` row is created for B; a denial row is written.
2. User B's `GET /api/puzzles/schedule` remains `total: 0` after the denied attempt.
3. `GET /api/games/:id/puzzles` and `GET /api/puzzles/due` responses contain no `correct_move` field.
4. The owner can still load puzzle FEN/difficulty/category and solve it; a legal correct answer returns 200, records exactly one attempt, and returns `correct_move` in the POST response.
5. Invalid answers return 400 with `field: 'answer'` and no row: `zzzz`, `e2-e4`, and `E2E4` fail the UCI format; `e2e4` is illegal for the fixture; a wrong-side move and an illegal promotion also fail.
6. A legal but wrong move returns 200 `{ correct: false }`, records one row, and does not 500.
7. SM-2 rating still schedules a review after a correct solve using the answer the client just submitted; `PuzzlesPanel.tsx` contains no read of `correct_move`, and the owner rating API test passes.
8. `npm run typecheck`, `npm test`, and `npm run build` pass.

## Test plan

- IDOR matrix: A puzzle, B user, B game; attempt, schedule, due, game puzzles, status.
- Leak assertions: `Object.hasOwn` check for `correct_move` in GET/due.
- UCI table-driven cases with at least 8 invalid inputs and 3 valid ones.
- Owner schedule after a correct attempt: `total: 1`, bucket not polluted for B.
- Rating: solve → rating with same answer → next_review_at changes; rating without a valid answer is rejected.

## Out of scope

- `kind='rating'` accounting (phase 5); for now rating rows are still attempts.
- Trainer period/trend (phase 5).
- Async import (phase 3).

## Evidence

Print the failing-before/passing-after probe output, the API test names, and the `npm test` summary.
