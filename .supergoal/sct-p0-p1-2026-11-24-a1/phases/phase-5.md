SUPERGOAL_PHASE_START
Phase: 5 of 9 — P1 trainer FR-14
Task: Add period filtering, real trend, correct averages, deduplicated links, and unlink UI.
Mandatory commands: npm run typecheck; npm test; npm run test:api; npm run test:e2e; npm run build
Acceptance criteria: 7
Evidence required: period/trend payloads; link row counts; unlink transcript; 100-student timings; E2E assertion
Depends on phases: 1, 2, 4

# Phase 5 — P1 trainer FR-14

## Why
`trainer.ts` ignores every period parameter, hardcodes `improvement_trend` to `5` or `0`, counts rating rows as extra attempts (`avg_attempts: 2` for one puzzle), and links the same student repeatedly because the PK includes `assigned_at`. The DELETE endpoint exists but the UI has no unlink control. With 100 students the per-student query pattern will not meet QR-02.

## Work

### 1. Period parsing
Add a helper in `trainer.ts`:
- `from`/`to` accept epoch ms or ISO `YYYY-MM-DD`.
- Default: last 30 days (`to = now`, `from = now - 30 days`).
- Validate `from <= to`, both finite, and `to - from <= 366 days`.
- Invalid → 400 `{ field: 'period', reason: 'invalid_period' }`.
- Echo `{ from, to }` in every progress response.

### 2. Batch progress endpoint
Add `GET /api/trainer/progress?from=&to=` returning all linked students in one request:
```json
{
  "period": { "from": 0, "to": 0 },
  "students": [
    { "student_id": "...", "student_name": "...", "games_count": 1,
      "accuracy_pct": 75, "puzzles_total": 2, "puzzles_solved": 1,
      "avg_attempts": 1.5, "improvement_trend": 4, "trend": "up" }
  ]
}
```
- Fetch the active student list once.
- Aggregate games/accuracy in one query grouped by `g.owner_id` with `g.created_at BETWEEN ? AND ?`.
- Aggregate puzzles/attempts in one query grouped by `g.owner_id`; join `puzzle_attempt` on `pa.user_id = g.owner_id` and `pa.attempt_at BETWEEN ? AND ?`.
- Compute the previous equal-length window `[from - (to - from), from]` with the same two queries.
- Merge in JS; students with no data get zeros.
- No per-student query loop.

### 3. Trend
- `currentAccuracy = accurateMoves / totalClassified * 100` (rounded).
- `previousAccuracy` from the previous window.
- `improvement_trend = Math.round(currentAccuracy - previousAccuracy)` (percentage points).
- `trend = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat'`.
- If the previous window has zero classified moves: `improvement_trend = 0`, `trend = 'flat'`, `trend_basis = 'insufficient_data'`.
- Add these fields to `StudentProgress` in `src/shared/sct-types.ts`.

### 4. Link dedupe + upsert
In `src/worker/db/schema.ts` (after table creation):
```sql
DELETE FROM trainer_student
WHERE rowid NOT IN (
  SELECT MAX(rowid) FROM trainer_student GROUP BY trainer_id, student_id
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_trainer_student_pair
  ON trainer_student(trainer_id, student_id);
```
- This keeps the latest row per pair and is idempotent.
- In `handleTrainerLink`, replace the PK conflict target:
```sql
INSERT INTO trainer_student (trainer_id, student_id, assigned_at, expires_at)
VALUES (?, ?, ?, ?)
ON CONFLICT(trainer_id, student_id) DO UPDATE SET
  assigned_at = excluded.assigned_at,
  expires_at = excluded.expires_at
```
- `GET /api/trainer/students` returns one row per active student (the unique index guarantees it).

### 5. Unlink
- `DELETE /api/trainer/students/:student_id` deletes the row:
  `DELETE FROM trainer_student WHERE trainer_id = ? AND student_id = ?`.
- Return 200 `{ deleted: true }` even if the row was already absent (idempotent).
- Progress for the unlinked student → 403 and a denial-log row.
- Allow DELETE requests without a JSON body in `authMiddleware`: require JSON only for `POST`/`PUT`/`PATCH`, not `DELETE`.
- `TrainerPanel.tsx`: add a "Відв'язати" button per card; confirm with a simple `window.confirm`; refresh the list and progress.

### 6. UI period + trend
`TrainerPanel.tsx`:
- Add a period control: quick buttons 7/30/90 days plus `from`/`to` date inputs.
- Call the batch progress endpoint and render cards from `students`.
- Show `improvement_trend` with an arrow and the `trend` label (Зростання / Спад / Без змін).
- Show `avg_attempts` with one decimal.
- Keep the existing link form; after link/unlink, refresh the list.

### 7. Tests
- `tests/api/trainer.test.mjs`:
  - Link twice → `GET /trainer/students` length 1; DB count 1; no duplicate-key warning.
  - Period: create two games, set `created_at` to now−10d and now−40d via direct DB update; `from=now−30d` → 1 game; `from=now−60d` → 2; invalid `from > to` → 400.
  - Trend: synthetic classifications/attempts in current and previous windows; assert `up`, `down`, `flat`, and `insufficient_data`.
  - `avg_attempts`: one puzzle + correct attempt + rating → `1`.
  - Unlink → 200, list empty, progress 403, denial row.
  - QR-02: create 100 students with links and a few games; call batch progress 3 times; median ≤ 3000 ms.
- E2E: trainer login → link student → change period → unlink → card disappears.

## Acceptance criteria
1. `?from=&to=` changes games/accuracy/puzzles/attempts; an invalid range → 400; the period is echoed.
2. `improvement_trend` = current accuracy − previous equal-window accuracy (percentage points); up/down/flat cases tested.
3. One puzzle + correct answer + rating → `avg_attempts=1`.
4. Linking the same student twice → one active row, one card, no duplicate-key warning.
5. Unlink → DELETE 200, card disappears, progress → 403, denial log row.
6. Progress for 1/10/100 students completes in ≤ 3 000 ms (median of 3 runs).
7. API/E2E tests pass, including the Phase 2 IDOR regression suite.

## Evidence required
- Period payloads for two windows; invalid-range 400.
- Trend payloads for up/down/flat/insufficient.
- `SELECT COUNT(*) FROM trainer_student WHERE trainer_id=? AND student_id=?` before/after double link.
- Unlink response, list length, progress 403, denial row.
- 100-student timings (3 runs, median).
- E2E trainer journey output.

## Risks / notes
- The unique-index migration must run before the upsert; existing duplicate rows would otherwise make the index creation fail. The dedupe `DELETE` handles that.
- `rowid` is available because `trainer_student` is a normal rowid table; do not use it on `WITHOUT ROWID` tables.
- Do not count rating updates as new attempts; Phase 2 already updates the same row. Legacy duplicate rows may still inflate old data; document that fresh data is correct.
- The batch endpoint is the QR-02 path; the per-student endpoint can stay for compatibility but must use the same period/trend logic.
- Admin override: `canAccessStudent` already allows admins; the batch endpoint should include all students for an admin or document that admins use the per-student view. Keep the trainer's own links as the default.
