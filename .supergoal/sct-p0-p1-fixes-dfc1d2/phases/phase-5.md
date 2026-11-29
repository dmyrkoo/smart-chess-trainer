SUPERGOAL_PHASE_START
Phase: 5 of 11 — Trainer progress FR-14
Task: Add period filtering, honest trend, answer-only attempt metrics, duplicate-free links, and unlink UI/API.
Mandatory commands: npm run typecheck; npm test; npm run build
Acceptance criteria: 8
Evidence required: API tests for period/trend/avg/link/unlink; Playwright trainer journey output; QR-02 timing; `npm test` summary
Depends on phases: 2, 3, 4

## Why

UC-07/FR-14 is currently a dashboard-shaped placeholder: no period filter, hardcoded trend, inflated attempts, duplicate links, and no way to unlink. This is the largest remaining P1 block.

## Deliverables

- `src/worker/db/schema.ts` — migration adding `puzzle_attempt.kind` (`answer|rating`), dedupe of `trainer_student`, unique active pair index.
- `src/worker/routes/trainer.ts` — period query, previous-period comparison, answer-only avg, link upsert, unlink, bodyless DELETE.
- `src/worker/middleware/auth.ts` — allow `DELETE` without a JSON body.
- `src/app/components/TrainerPanel.tsx` — from/to inputs or presets, trend value, unlink button, no duplicate keys.
- `tests/api.test.ts` — period boundary, invalid range, trend, avg attempts, duplicate link, unlink, expired link, admin override.
- `tests/e2e/trainer.spec.py` — demo trainer → link → progress → filter → unlink journey.
- `src/shared/sct-types.ts` — `StudentProgress` period/trend fields if needed.

## Work

1. Add `kind TEXT NOT NULL DEFAULT 'answer' CHECK(kind IN ('answer','rating'))` to `puzzle_attempt` (idempotent migration). Rating submissions write `kind='rating'`; answer attempts write `kind='answer'`.
2. Support `GET /api/trainer/students/:id/progress?from=<ms>&to=<ms>`:
   - validate numeric and `from <= to`; invalid → 400 with field/reason;
   - filter games by `game.created_at` and attempts by `puzzle_attempt.attempt_at`;
   - default (both absent) keeps all-time behavior for backward compatibility.
3. Compute trend by comparing the selected window with the immediately preceding equal-length window: `trend = current_accuracy_pct - previous_accuracy_pct` (percentage points). Return 0 when no previous data; never hardcode 5/0.
4. Compute `avg_attempts` as answer attempts / distinct puzzles, excluding `kind='rating'`.
5. Link handling:
   - dedupe existing rows, keeping the latest active row per `(trainer_id, student_id)`;
   - add `CREATE UNIQUE INDEX IF NOT EXISTS idx_trainer_student_pair ON trainer_student(trainer_id, student_id)`;
   - `ON CONFLICT(trainer_id, student_id) DO UPDATE SET expires_at = excluded.expires_at` (keep original `assigned_at`);
   - list only active rows; no duplicate cards.
6. Unlink: `DELETE /api/trainer/students/:student_id` updates `expires_at` to now; returning success; subsequent progress is 403.
7. UI: date inputs/presets (30/90 days/all), "Відв'язати" with confirmation, trend text based on sign, loading/error states.
8. Add `npm run test:e2e` script if it does not exist; run the trainer journey against port 5184.

## Acceptance criteria

1. `?from`/`?to` filters games and attempts; a fixture outside the window is excluded and one inside is included.
2. Invalid/missing-pair/reversed dates return 400 with field/reason; no 500.
3. `avg_attempts` = 1.0 for one puzzle with one answer attempt and one rating event.
4. `improvement_trend` changes with fixture data and equals current minus previous accuracy; it is not constant.
5. Linking the same student twice produces exactly one active row and one card; no React duplicate-key warning.
6. Unlink removes the active link; progress returns 403; DELETE without a body is accepted.
7. Playwright trainer journey passes: demo login → link → select student → change period → see metrics/trend → unlink.
8. QR-02 progress response is ≤3 000 ms on the fixture; `npm run typecheck`, `npm test`, `npm run build` pass.

## Test plan

- Period fixture: two games/attempts at explicit timestamps, query inside/outside/previous window.
- Rating fixture: one correct answer + one SM-2 rating; assert avg_attempts 1.
- Link fixture: two POSTs; count rows; list length; then DELETE.
- E2E: uses demo endpoint, stable UUID copied from page state or API, asserts UI.
- Performance: measure the progress request in the E2E/API probe.

## Out of scope

- Admin panel.
- Full analytics redesign/graphs beyond the trend label.

## Evidence

Print period/trend/avg response JSON, link row count before/after, E2E PASS lines, and QR-02 ms.
