# Recon context — SCT P0/P1 run

## Baseline (2026-11-24)
- `npm run typecheck` → 0 errors.
- `npm test` → 25/25 pass (9 suites).
- `npm run build` → OK; worker 240.23 kB, client 312.12 kB.
- Dev server 5184 alive; guest session 200.

## Reproduced P0
- **IDOR:** A imported Scholar's Mate (`color=b`), puzzle `g7g6`; B (separate guest) POSTed the correct move → `200 {"correct":true,"correct_move":"g7g6",...}`; B schedule `total` 0 → 1; B GET A's puzzles was correctly 403.
- **QR-01:** 87-ply generated PGN import → `201` in **153 321 ms**; warm re-analyze 592 ms; status `positions_total=87` (expected 88).
- **P1 best_move:** `/api/games/:id/moves` for 1.e4 → `best_move=a7a5` (opponent reply).

## D1 state
- 34 player, 3 trainer, 0 admin; 28 games; 176 puzzles; 22 attempts; 8 links; 15 denial rows.
- `position_eval` has no `source` column.
- `puzzle.classification_id` FK has `ON DELETE NO ACTION`.
- `trainer_student` PK is `(trainer_id, student_id, assigned_at)`; duplicate active links exist.

## Key files
- `src/worker/routes/games.ts` — import, analyzeGame, moves, status.
- `src/worker/routes/puzzles.ts` — list/due/attempt/schedule.
- `src/worker/routes/trainer.ts` — link/list/progress/delete.
- `src/worker/routes/positions.ts` — FEN analyze/cache.
- `src/worker/db/schema.ts` — DDL + additive migrations.
- `src/worker/middleware/auth.ts` — guest session, role, origin/JSON checks.
- `src/worker/types.ts` — canAccessGame/Student, logDenial, hash, batchAll.
- `src/shared/eval-adapter.ts` — Lichess Cloud + minimax.
- `src/shared/classifier.ts` — book/blunder thresholds.
- `src/shared/repetition.ts` — Leitner/SM-2 + buckets.
- `src/app/components/PuzzlesPanel.tsx` — uses `correct_move` for rating.
- `src/app/components/TrainerPanel.tsx` — no period/unlink.
- `src/app/components/GameReviewPanel.tsx` — best_move/arrow.
- `src/app/components/FenAnalyzePanel.tsx` — source label.
- `src/app/App.tsx` — dead help button; dev role switcher needed.
- `scripts/seed.mjs` / `scripts/seed.sql` — demo auth gap.
- `tests/sct.test.ts` — 25 unit tests only.
