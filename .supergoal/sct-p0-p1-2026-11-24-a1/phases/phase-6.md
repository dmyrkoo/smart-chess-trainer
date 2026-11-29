SUPERGOAL_PHASE_START
Phase: 6 of 9 — P1 review correctness
Task: Show the right best move, stop forcing early blunders to book, and fix schedule buckets.
Mandatory commands: npm run typecheck; npm test; npm run test:api; npm run build
Acceptance criteria: 6
Evidence required: moves payload; classifier test; status counts; bucket test output; UI assertion
Depends on phases: 2, 3

# Phase 6 — P1 review correctness

## Why
For `1.e4`, `/api/games/:id/moves` returns `best_move: "a7a5"` because it reads `pe_after.best_move` — the opponent's reply in the resulting position. The review card labels that as the best move. Separately, `classifyMove` returns `book` for every half-move ≤ 5, so Fool's Mate `2.g4??` (eval loss 9850) is classified as book and produces no puzzle. `categorizeScheduleBucket` uses `Math.floor` on a millisecond diff, so `now + 1 day` can land in `today`.

## Work

### 1. Best move vs best reply
`src/worker/routes/games.ts` moves query:
```sql
SELECT
  gm.id, gm.half_move, gm.san, gm.uci,
  mc.category, mc.eval_loss,
  pe_before.best_move AS best_move,
  pe_after.best_move AS best_reply,
  pe_after.eval_cp
FROM game_move gm
LEFT JOIN move_classification mc ON mc.game_move_id = gm.id
LEFT JOIN position_eval pe_before ON pe_before.position_id = gm.position_before_id
LEFT JOIN position_eval pe_after ON pe_after.position_id = gm.position_after_id
WHERE gm.game_id = ?
ORDER BY gm.half_move ASC
```
- `best_move` is legal in the position before the played move (the alternative the player should have found).
- `best_reply` is legal in the position after the played move (the opponent's best answer).
- Update `ReviewMove` in `src/shared/sct-types.ts` with `best_reply?: string | null`.
- `GameReviewPanel.tsx`:
  - The move card shows `best_move` (label «Кращий хід»).
  - The board arrow uses `best_reply` for the current after-move FEN.
  - If `best_reply` is missing, hide the arrow; never draw an illegal arrow.
  - Keep the eval chart on `eval_cp` (after the move), which is the standard.

### 2. Classifier: book only on low loss
`src/shared/classifier.ts`:
```ts
if (halfMove <= CLASSIFICATION_THRESHOLDS.book_moves && evalLoss <= 20) {
  return { category: 'book', evalLoss }
}
```
- Remove the unconditional early-game `book` return.
- Keep the `excellent` check for the best move with `evalLoss <= 10`.
- Fool's Mate `2.g4??` (loss 9850) → `blunder`; `generatePuzzlesForGame` then creates a puzzle.
- Add a unit test for `1.f3 e5 2.g4??` and for a quiet early move with loss 0 (still book).

### 3. Status counters
Phase 3 already changed `GET /api/games/:id/status` to include the start position via a `UNION` of `position_before_id`/`position_after_id`. Add a regression test here:
- 7 half-moves → `positions_total=8`.
- `positions_evaluated + positions_unevaluated = positions_total`.
- After analysis completes, `positions_evaluated=8`.

### 4. Calendar-day buckets in Europe/Kyiv
`src/shared/repetition.ts`:
- Add `dayIndex(ms)` using `Intl.DateTimeFormat` with `timeZone: 'Europe/Kyiv'` and `formatToParts`; convert to `Date.UTC(y, m-1, d)`.
- `diffDays = Math.round((dayIndex(next) - dayIndex(now)) / MS_PER_DAY)`.
- `diffDays < 0` → `overdue`; `0` → `today`; `1` → `tomorrow`; `<= 7` → `this_week`; else `later`.
- Test with `now = Date.UTC(2026, 10, 24, 10, 0, 0)` (12:00 Kyiv):
  - `now + 1 day` → `tomorrow`.
  - `now + 1 day - 1` → `today`.
  - `now + 1 day + 1` → `tomorrow`.
  - `now - 1` → `overdue`.
  - A late-evening case (22:00 Kyiv + 2h) → `tomorrow` if the calendar date changes.
- Keep the function pure; no `Date.now()` inside except the default argument.

### 5. UI
- `GameReviewPanel.tsx`: labels and arrow as above.
- `PuzzlesPanel.tsx`: the calendar refresh after rating is Phase 2; verify it still works with the new bucket logic.
- If the review shows a "best move" text, make it clear whether it is the move in the current position or the alternative to the played move.

## Acceptance criteria
1. For 1.e4, `best_move` is legal in the before-FEN and differs from the played move; `best_reply` is legal in the after-FEN; both are returned.
2. Fool's Mate `2.g4??` → `blunder`, and `puzzle_count >= 1`.
3. Status counters remain correct after the review changes: 7 half-moves → `positions_total=8`; evaluated + unevaluated = total (implementation landed in Phase 3).
4. `now + 1 day` at noon Europe/Kyiv → bucket `tomorrow`; boundary `±1 ms` tested.
5. UI shows `best_move` in the card and `best_reply` as the board arrow; no illegal arrow.
6. Unit + API tests pass.

## Evidence required
- `/moves` JSON for 1.e4 with both fields and the before/after FEN legality check.
- Classifier unit test output.
- Status JSON for a 7-ply game.
- Bucket test output for the boundary cases.
- UI assertion or screenshot showing the card label and arrow.

## Risks / notes
- `position_eval.best_move` is a UCI string from Lichess or minimax. Validate legality with `chess.js` before returning or drawing; a malformed cached value must not crash the UI.
- The before-position may not be evaluated if analysis is partial; return `best_move: null` rather than the after-position value.
- Do not change the eval chart semantics; it intentionally uses the after-move evaluation.
- The `Intl` timezone database must be available in Workers; verify with a unit test in the Node test runner and a Worker API test. If `Europe/Kyiv` is unavailable, fall back to a fixed UTC+2/+3 offset with a documented limitation.
