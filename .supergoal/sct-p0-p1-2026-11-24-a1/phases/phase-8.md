SUPERGOAL_PHASE_START
Phase: 8 of 9 — P1 data integrity and cascade
Task: Persist the eval source, make game deletion cascade cleanly, and prove migration idempotency.
Mandatory commands: npm run typecheck; npm test; npm run test:api; npm run build
Acceptance criteria: 6
Evidence required: source payloads; orphan counts; migration-twice output; delete statuses
Depends on phases: 1, 2, 3

# Phase 8 — P1 data integrity and cascade

## Why
`GET /api/positions/analyze` returns `source` on a fresh eval but drops it on a cache hit, so the UI labels a cached Lichess eval as Minimax. `puzzle.classification_id` has no `ON DELETE CASCADE`; deleting a game leaves classifications/puzzles/attempts behind. There is no owner-scoped game delete to prove cleanup.

## Work

### 1. Persist `position_eval.source`
`src/worker/db/schema.ts`:
- Add `source TEXT` to the `position_eval` DDL.
- Add an idempotent migration in the `.then(...)` chain:
  `await db.prepare('ALTER TABLE position_eval ADD COLUMN source TEXT').run().catch(() => {})`.
- Existing rows get `NULL`; treat `NULL` as `'unknown'` in the API/UI.

`src/worker/routes/positions.ts`:
- SELECT `source` on the cache lookup.
- Cached response: include `source: cached.source ?? 'unknown'`, `cached: true`.
- Fresh response: include `source: evalRes.source ?? 'minimax'`, `cached: false`.
- INSERT/UPDATE `source` on write.
- Do not overwrite an existing non-null source with `NULL` on a cache update.

`src/app/components/FenAnalyzePanel.tsx`:
- Label mapping:
  - `lichess` → `Lichess Cloud Database`
  - `minimax` → `Minimax Alpha-Beta`
  - `unknown`/missing → `Невідоме джерело`
- Append `(з кешу D1)` only when `cached` is true.
- A cached Lichess eval must still say Lichess.

### 2. Cascade `puzzle → move_classification`
`src/worker/db/schema.ts`:
- Fresh DDL: `classification_id TEXT NOT NULL UNIQUE REFERENCES move_classification(id) ON DELETE CASCADE`.
- Existing DBs: add an idempotent trigger:
```sql
CREATE TRIGGER IF NOT EXISTS trg_puzzle_cascade
AFTER DELETE ON move_classification
BEGIN
  DELETE FROM puzzle WHERE classification_id = OLD.id;
END;
```
- `puzzle_attempt` already has `ON DELETE CASCADE` to `puzzle`, so attempts follow.
- Keep `game_move` and `move_classification` cascades as they are.

### 3. Owner-scoped game delete
Add `DELETE /api/games/:id` in `games.ts`:
- Load `id, owner_id`; missing → 404.
- Owner only (admin may be allowed only if explicitly documented; default owner-only); stranger → 403 and `await logDenial`.
- Delete in one `db.batch`:
  1. `puzzle_attempt` for puzzles of this game.
  2. `puzzle` for classifications of this game.
  3. `move_classification` for moves of this game.
  4. `game_move` for this game.
  5. `game` for this id/owner.
- Do not delete shared `position_eval` rows; they are a FEN cache and may be used by other games. Document this in the response/README.
- Return `{ deleted: true, game_id }`.
- The auth middleware must allow DELETE without a JSON body (Phase 5 change).

### 4. Migration idempotency
- Ensure every migration is additive or guarded:
  - `ALTER TABLE ... ADD COLUMN` in a `.catch(() => {})`.
  - `CREATE TRIGGER IF NOT EXISTS`.
  - `CREATE UNIQUE INDEX IF NOT EXISTS` (Phase 5).
- Test one of:
  - Restart the isolated API server against the same `.wrangler/api-test-state` and assert a request still succeeds and the `source` column exists.
  - Or extract the migration SQL and run it twice against a temporary `node:sqlite` DB; assert no throw and no data loss.
- Do not rebuild tables or drop columns.

### 5. Tests
`tests/api/integrity.test.mjs`:
- `POST /api/positions/analyze` with a fixture FEN → `source` present, `cached:false`.
- Repeat → `cached:true`, same `source`.
- Import a game, create an attempt, count rows in `game_move`, `move_classification`, `puzzle`, `puzzle_attempt`.
- `DELETE /api/games/:id` as owner → 200; counts 0; `position_eval` count may be > 0.
- Stranger delete → 403; missing → 404.
- `PRAGMA table_info(position_eval)` includes `source`; `PRAGMA foreign_key_list(puzzle)` shows `ON DELETE CASCADE` for fresh DBs; the trigger exists for migrated DBs.
- Restart/migration-twice evidence.

## Acceptance criteria
1. Fresh and cached FEN both return `source`; the cached value equals the original source; the UI label matches (`Lichess` / `Minimax` / `кеш`).
2. Deleting a game leaves zero orphans in `game_move`, `move_classification`, `puzzle`, and `puzzle_attempt`; shared `position_eval` rows may remain and are documented.
3. An existing D1 gets the `source` column and cascade trigger via an idempotent migration; running `initialize()` twice causes no data loss.
4. `DELETE /api/games/:id` is owner-only; a stranger → 403; a missing game → 404.
5. API tests cover cascade and source.
6. `npm run typecheck`, `npm test`, `npm run test:api`, `npm run build` pass.

## Evidence required
- Fresh/cached `/positions/analyze` JSON.
- `PRAGMA table_info(position_eval)` and `PRAGMA foreign_key_list(puzzle)`.
- Orphan counts before/after delete.
- Owner/stranger/missing delete statuses.
- Migration-twice or server-restart output.
- UI label assertion (API or E2E).

## Risks / notes
- SQLite cannot add a foreign key to an existing table with `ALTER TABLE`; the trigger is the migration path. Fresh DBs get the FK.
- The trigger and the FK cascade can both fire; the trigger deletes puzzles first, then the FK finds nothing. Harmless.
- Deleting a game must not delete `position_eval` rows that another game may reference. If orphaned evals become a problem, add a separate cache GC later.
- `source` is nullable for old rows; never assume it exists in UI code.
- The `DELETE` route must be registered before any generic `/api/games/:id` GET matcher if Hono routes overlap; Hono distinguishes methods, so order is not critical, but verify.
