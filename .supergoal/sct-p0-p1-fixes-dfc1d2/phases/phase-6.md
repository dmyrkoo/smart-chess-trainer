SUPERGOAL_PHASE_START
Phase: 6 of 11 — Review and scheduling correctness
Task: Fix best-move provenance, forced book moves, position counters, day buckets, and stale schedule UI.
Mandatory commands: npm run typecheck; npm test; npm run build
Acceptance criteria: 8
Evidence required: API response for 1.e4 showing a2a4; Fool's Mate classification/puzzle output; 7-move status counters; bucket unit output; `npm test` summary
Depends on phases: 2, 3

## Why

These defects make the review and repetition features look correct while teaching the wrong move and mis-scheduling reviews. They are independent, testable logic bugs that must be fixed before final UX/docs.

## Deliverables

- `src/worker/routes/games.ts` — `/moves` returns `pe_before.best_move`; status counts the starting position.
- `src/app/components/GameReviewPanel.tsx` — consumes the corrected best move for arrow/label.
- `src/shared/classifier.ts` — book only for low-loss opening moves.
- `src/shared/repetition.ts` — calendar-day bucket classification with boundary tolerance.
- `src/app/components/PuzzlesPanel.tsx` — reloads schedule after attempt/rating.
- `tests/sct.test.ts` / `tests/api.test.ts` — regression cases.

## Work

1. Best move: in `GET /api/games/:id/moves`, join `position_eval pe_before` on `gm.position_before_id` and select `pe_before.best_move`; keep `pe_after.eval_cp` for the evaluation graph. Update the `ReviewMove` type and UI.
2. Book classification: `book` only when `halfMove <= 5` **and** `evalLoss <= 50` (or a documented theory flag). A large opening blunder must get its real category. Add Fool's Mate `1.f3 e5 2.g4??` → `blunder` and at least one puzzle.
3. Counters: count distinct positions from the union of `position_before_id` and `position_after_id` for the game, including the starting position. 7 half-moves → 8 total.
4. Buckets: classify by calendar day around `now` (overdue if before today; today; tomorrow; this_week; later), so `next = now + dayMs` and ±1 ms are `tomorrow`, not `today`. Add fixed-date tests that do not depend on the machine timezone if possible.
5. UI: after a puzzle attempt or SM-2 rating, refresh `/api/puzzles/schedule` (and due list) so the calendar is not stale.
6. Add API assertions for best move and counters, and unit assertions for book/bucket.

## Acceptance criteria

1. For `1.e4`, `GET /api/games/:id/moves` returns `best_move: 'a2a4'` from `pe_before`, not `a7a5` from `pe_after`.
2. The review UI no longer reads `pe_after.best_move` for the arrow or label; a component/E2E assertion shows the displayed best move equals the API value (`a2a4` in the fixture), while `eval_cp` still comes from `pe_after`.
3. Fool's Mate `1.f3 e5 2.g4??` produces `blunder` for `2.g4` and at least one puzzle; no forced `book` at half-move 3/4.
4. A low-loss opening move (≤50 cp) is still allowed to be `book`.
5. A 7-half-move game reports `positions_total: 8`, with evaluated/unevaluated counts summing to 8.
6. `categorizeScheduleBucket(now + dayMs, now)` and `±1 ms` return `tomorrow`; `now + 1 ms` returns `today`; overdue is still overdue.
7. After a correct attempt/rating, the schedule response reflects the new `next_review_at` without a full page reload.
8. `npm run typecheck`, `npm test`, and `npm run build` pass.

## Test plan

- API fixture with before/after best moves intentionally different.
- Unit classifier table: opening blunder, opening good, midgame blunder.
- API counter fixture with 7 moves and 8 positions.
- Bucket table with fixed timestamps and ±1 ms around a day.
- UI/E2E assertion for schedule refresh (can be part of the phase 8 E2E if needed).

## Out of scope

- Changing eval depth or source (phase 7).
- Redesigning the review screen.

## Evidence

Print the `/moves` JSON for `1.e4`, the Fool's Mate summary, the status JSON, and bucket test output.
