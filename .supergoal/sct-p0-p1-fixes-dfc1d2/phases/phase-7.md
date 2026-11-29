SUPERGOAL_PHASE_START
Phase: 7 of 11 — Limits and data integrity
Task: Fix the 10 MB boundary, persist/return evaluation source, and add cascade deletion from game to attempts.
Mandatory commands: npm run typecheck; npm test; npm run build
Acceptance criteria: 7
Evidence required: 10MB-1/10MB/10MB+1 statuses; cached/fresh source JSON; cascade row counts before/after; migration idempotency output
Depends on phases: 1, 2, 3

## Why

The app must never return a 500/HTML on a legal boundary request, must not lie about whether an eval came from Lichess or minimax, and must not leave orphaned puzzle data after a game is deleted.

## Deliverables

- `src/worker/index.ts` — HTTP body limit 10 MB + 64 KB JSON-envelope margin, JSON 413.
- `src/worker/routes/games.ts` — explicit PGN-length check with field/reason, JSON 413.
- `src/worker/db/schema.ts` — `position_eval.source` migration; puzzle FK rebuild with `ON DELETE CASCADE`; idempotent.
- `src/worker/types.ts` / `src/shared/sct-types.ts` — `source` field.
- `src/worker/routes/positions.ts` — select/save/return `source` on fresh and cached paths.
- `src/app/components/FenAnalyzePanel.tsx` — label based on actual source, including cached.
- `tests/api.test.ts` — boundary/source/cascade tests.

## Work

1. Set `bodyLimit` to `10 * 1024 * 1024 + 64 * 1024` and keep a JSON `onError` 413.
2. In the import route, check `pgn.length > 10 * 1024 * 1024` → 413 `{ field: 'pgn', reason: 'max_size_exceeded' }`. A 10 MB−1 PGN with a valid game and comment must be accepted (or fail parsing with 400 if deliberately invalid, never 413/500).
3. Add `source TEXT` to `position_eval` via idempotent `ALTER TABLE ... ADD COLUMN` (catch duplicate-column). Persist `evalRes.source` on insert/upsert; include it in cached responses. Existing NULL rows are `unknown`.
4. Rebuild `puzzle` with `classification_id ... ON DELETE CASCADE`:
   - create `puzzle_new`, copy rows, drop old, rename;
   - preserve the unique classification constraint and index;
   - run as one batch with `PRAGMA defer_foreign_keys = ON` (SQLite ignores `foreign_keys` toggles inside a transaction);
   - detect an already-correct FK and skip.
5. Ensure `game -> game_move -> move_classification -> puzzle -> puzzle_attempt` deletes cleanly when `DELETE FROM game WHERE id=?` runs.
6. Add tests that create a chain, delete the game, and assert zero orphans in all five tables.
7. UI: FEN card must say `Lichess Cloud`, `Minimax Alpha-Beta`, or `unknown` accurately for fresh and cached results.

## Acceptance criteria

1. A valid 10 MB−1 PGN with a large plain-text comment returns 201; it never returns 413 or 500 solely because of size.
2. Exactly 10 MB PGN returns 413 JSON with `field: 'pgn'`/`reason: 'max_size_exceeded'` or the body-limit JSON; not HTML.
3. 10 MB+1 and a body above the HTTP limit return 413 JSON; no 500/HTML.
4. A cached FEN response includes the stored `source`; a fresh response includes the actual source and persists it.
5. The UI label matches the source for both fresh and cached results.
6. Deleting a game removes all related moves, classifications, puzzles, and attempts; orphan counts are 0.
7. Migrations are idempotent: running initialization twice does not error, duplicate columns/FKs are skipped, and `npm run typecheck`, `npm test`, `npm run build` pass.

## Test plan

- Boundary test builds a valid minimal PGN padded with a comment to exact sizes; assert statuses/content-types.
- Source test seeds a cached row with `source='lichess'`; fresh path uses a stub/static source where feasible.
- Cascade test uses the D1 adapter with `PRAGMA foreign_keys=ON`; counts rows in five tables.
- Migration test calls `initialize()` twice on the same DB.

## Out of scope

- Rate limiting and TTL for position evaluations.
- Real availability monitoring.

## Evidence

Print the three boundary statuses, cached/fresh source JSON, cascade before/after counts, and a second `initialize()` result.
