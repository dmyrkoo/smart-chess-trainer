SUPERGOAL_PHASE_START
Phase: 2 of 9 — P0 puzzle IDOR and answer leakage
Task: Enforce puzzle ownership, stop leaking `correct_move`, and make rating update the existing attempt.
Mandatory commands: npm run typecheck; npm test; npm run test:api; npm run build
Acceptance criteria: 6
Evidence required: IDOR transcript; response keys; schedule counts; denial-log row; attempt row IDs before/after
Depends on phases: 1

# Phase 2 — P0 puzzle IDOR and answer leakage

## Why
`POST /api/puzzles/:id/attempt` only checks that the puzzle exists. Any authenticated guest can solve another player's puzzle, receive `correct_move`, and write an attempt into their own schedule. `GET /api/games/:id/puzzles` and `GET /api/puzzles/due` also return `correct_move` before an answer. `GET /api/puzzles/schedule` filters only by `puzzle_attempt.user_id`, so a polluted attempt appears in the attacker's calendar.

## Work

### 1. Ownership resolver
Add a helper in `src/worker/routes/puzzles.ts` (or `types.ts` if reused):

```sql
SELECT g.id AS game_id, g.owner_id
FROM puzzle p
JOIN move_classification mc ON mc.id = p.classification_id
JOIN game_move gm ON gm.id = mc.game_move_id
JOIN game g ON g.id = gm.game_id
WHERE p.id = ?
```

- `GET /api/games/:id/puzzles`: keep `canAccessGame` (owner, linked trainer, admin) for read access.
- `POST /api/puzzles/:id/attempt`: require `game.owner_id === player.id`. A linked trainer and an admin get 403; attempts are personal.
- `POST /api/puzzles/:id/rate`: same owner-only rule.
- On 403, `await logDenial(...)` before responding.

### 2. Remove `correct_move` from pre-answer payloads
- `src/shared/sct-types.ts`: remove `correct_move` from `PuzzleView`; add `PuzzleAttemptResult` and `PuzzleRatingResult` types without it.
- `GET /api/games/:id/puzzles`: remove `p.correct_move` from SELECT and the response map.
- `GET /api/puzzles/due`: same.
- `POST /api/puzzles/:id/attempt`: return `{ correct, next_review_at, algorithm, ease_factor, repetitions, interval_days }` only.
- UI: `src/app/components/PuzzlesPanel.tsx` must not read `correct_move`; after a correct answer show a success state, not the solution. Remove any "correct move" display.
- If a solution reveal is needed later, add an explicit owner-only endpoint after a correct attempt; do not put it back into list/due payloads.

### 3. Schedule/due ownership
`GET /api/puzzles/schedule` must join through `puzzle → move_classification → game_move → game` and filter `g.owner_id = ?` in addition to `pa.user_id = ?`. `GET /api/puzzles/due` already filters `g.owner_id`; keep it and add a regression test.

### 4. Rating endpoint (same-row update)
Add `POST /api/puzzles/:id/rate`:

```json
{ "rating": "again" | "hard" | "good" | "easy" }
```

- Owner-only; invalid rating → 400 `invalid_rating`.
- Find the latest correct attempt:
  `SELECT id, ease_factor, repetitions, interval_days FROM puzzle_attempt WHERE puzzle_id = ? AND user_id = ? AND is_correct = 1 ORDER BY attempt_at DESC LIMIT 1`.
- If none → 409 `no_correct_attempt`.
- Run `calculateSM2(rating, state, Date.now())`.
- `UPDATE puzzle_attempt SET ease_factor=?, repetitions=?, interval_days=?, next_review_at=?, algorithm='sm2' WHERE id=?`.
- Return the updated scheduling fields; insert no new row.
- Remove/ignore the old `rating` field on `POST /attempt` so a rating cannot create a second answer row. Keep `algorithm` for the initial answer schedule.

### 5. Denial log
`src/worker/types.ts` `logDenial` must return the insert promise. In `puzzles.ts`, `await` it for 403 paths so an API test can assert the row immediately. Do not change unrelated call sites in this phase.

### 6. UI
- `PuzzlesPanel.tsx`: remove `correct_move` usage; call `/api/puzzles/:id/rate` after a correct answer; reload schedule after attempt/rating so the calendar is not stale.
- Keep the board usable without the answer: the user enters a legal move, and the server decides.
- Update labels to Ukrainian and keep existing style.

## Acceptance criteria
1. Stranger `POST /api/puzzles/:id/attempt` → 403, body contains no `correct_move`, stranger schedule unchanged, and a row is written to `access_denial_log`.
2. `GET /api/games/:id/puzzles` and `GET /api/puzzles/due` contain no `correct_move`.
3. `POST /api/puzzles/:id/attempt` contains no `correct_move`; a legal wrong move records an attempt with `correct:false`.
4. Owner can GET/POST; a linked trainer can GET the game/puzzles but POST attempt/rate → 403; an admin can GET but attempt/rate → 403.
5. `GET /api/puzzles/schedule` and `/due` include only puzzles whose game is owned by the player.
6. Rating after a correct answer updates the latest correct attempt row (same `id`) and inserts no new row; the puzzle has exactly one attempt row for that user.

## Evidence required
- A/B transcript: A import → puzzle id; B attempt → 403; B schedule before/after `total`; denial row count.
- JSON key dumps for list/due/attempt showing no `correct_move`.
- Owner attempt + rate transcript with the attempt `id` before/after and `COUNT(*) = 1`.
- Trainer/admin transcripts.
- `npm run test:api` output with the IDOR suite.

## Risks / notes
- `canAccessGame` intentionally allows trainers/admins to read; do not reuse it for attempt/rate.
- The UI currently submits `currentPuzzle.correct_move` for SM-2 rating. Replacing that with the rating endpoint is load-bearing; search the whole `src/app` for `correct_move` before finishing.
- Existing polluted attempts in the user's DB are not cleaned in this phase; the schedule filter hides foreign puzzles, and the user's own attempts remain valid.
- Keep `correct_move` in the database; only stop exposing it before an answer.
