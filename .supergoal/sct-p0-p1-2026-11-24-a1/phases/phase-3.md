SUPERGOAL_PHASE_START
Phase: 3 of 9 — P0 QR-01 performance
Task: Make an 87-ply import respond in ≤ 5 s and finish analysis predictably with bounded concurrency.
Mandatory commands: npm run typecheck; npm test; npm run test:api; npm run test:e2e; npm run build; npm run perf:qr01
Acceptance criteria: 6
Evidence required: import/complete timings; status JSON; concurrency evidence; offline transcript; UI polling evidence
Depends on phases: 1

# Phase 3 — P0 QR-01 performance

## Why
`importSingleGame` calls `analyzeGame`, which loops over every position with `await evaluatePositionAsync(...)`. Each call tries Lichess Cloud with a 1.5 s timeout, then falls back to minimax depth 3. On 87 plies the live run took **153 321 ms** (the handoff's earlier run was 22 206 ms). The import is synchronous, so the user waits for the whole analysis.

## Work

### 1. Deterministic eval mode
- Add `SCT_EVAL_MODE?: string` to `src/worker/types.ts` `Env`.
- Extend `evaluatePositionAsync(fen, fallbackDepth = 3, options?: { mode?: 'live' | 'offline'; timeoutMs?: number })`.
  - `offline`: skip Lichess entirely; return minimax.
  - `live`: current behavior.
- Reduce the Lichess timeout to 800 ms; retry once on 429/5xx with a 200 ms backoff; on abort/timeout return `null` and fall back.
- Pass `evalMode` from the route env through `importSingleGame` and `analyzeGame`; do not use module-level mutable state.

### 2. Bounded concurrency
- Add `src/shared/concurrency.ts` with `mapLimit<T, R>(items, limit, fn, options?: { deadline?: number })`.
  - At most `limit` promises in flight.
  - Stop starting new work when `Date.now() > deadline`; already-started work finishes.
  - Return `{ results, pending }`.
- Add a unit test: 87 fake items, limit 8, 10 ms each; assert max in-flight ≤ 8, all 87 complete in ≤ 5 s.

### 3. Analyze in chunks, persist progressively
Refactor `analyzeGame(db, gameId, options?: { budgetMs?: number; concurrency?: number; evalMode?: 'live' | 'offline' })`:
- Load moves and positions once.
- Build the `missing` list (`status !== 'evaluated' || eval_cp IS NULL`).
- Use `mapLimit(missing, 8, ...)`; persist each chunk of results with `batchAll` as it completes, not only after all positions.
- After each chunk, leave the game status `analyzing`; set `complete` only when all positions are evaluated and classifications/puzzles are generated.
- On error, set `failed` and return `{ completed: false }`.
- Return `{ completed: boolean; evaluated: number; total: number }`.
- Update callers (`importSingleGame`, `POST /api/games/:id/analyze`).

### 4. Import budget + continuation
- In `importSingleGame`, set `game.status = 'analyzing'` before analysis, then call `analyzeGame` with `budgetMs: 3000` (and the route's eval mode).
- In `POST /api/games/import`:
  - If analysis is not complete, call `c.executionCtx.waitUntil(analyzeGame(db, gameId, { evalMode }))` with a `.catch` that marks the game `failed`.
  - Return 201 with the summary; `status` may be `analyzing`.
- In `POST /api/games/:id/analyze`:
  - Access check as today.
  - If not complete, run `analyzeGame` with `budgetMs: 3000`; if still pending, `waitUntil` the rest.
  - Return the status payload (200) so the UI can use it as a resumable nudge.
- `waitUntil` is best-effort. The client-driven `POST /analyze` path guarantees progress if the isolate is recycled.

### 5. Status counters include the start position
Replace the status count query with a `UNION` of `position_before_id` and `position_after_id`:
```sql
WITH positions AS (
  SELECT position_before_id AS position_id FROM game_move WHERE game_id = ?
  UNION
  SELECT position_after_id FROM game_move WHERE game_id = ?
)
SELECT COUNT(*) AS positions_total,
       SUM(CASE WHEN pe.status = 'evaluated' THEN 1 ELSE 0 END) AS positions_evaluated,
       SUM(CASE WHEN pe.status != 'evaluated' THEN 1 ELSE 0 END) AS positions_unevaluated
FROM positions JOIN position_eval pe ON pe.position_id = positions.position_id
```
87 plies → 88 positions.

### 6. UI polling
- After import, if `status === 'analyzing'`, show `Аналіз…` with `positions_evaluated / positions_total`.
- Poll `GET /api/games/:id/status` every ~1 s.
- If still `analyzing` after two polls, call `POST /api/games/:id/analyze` to nudge, then keep polling.
- On `complete`, load the review; on `failed`, show a retry button.
- Keep the existing review/board behavior unchanged.

### 7. Perf script
- Add `vite.perf.config.ts`: port 5187, `persistState: { path: '.wrangler/perf-state' }`, `APP_ORIGIN: 'http://127.0.0.1:5187'`, `SCT_EVAL_MODE: 'offline'`.
- Add `scripts/perf-qr01.mjs`:
  - Delete `.wrangler/perf-state`; spawn Vite; wait for readiness.
  - Create a guest session; import `tests/fixtures/pgn/kasparov-immortal.pgn` (87 plies).
  - Measure `import_ms`; poll `/status` every 500 ms until `complete` or 30 s; measure `complete_ms`.
  - Print JSON `{ import_ms, complete_ms, status, positions_total, positions_evaluated }`; kill the server tree.
- Add `"perf:qr01": "node scripts/perf-qr01.mjs"` to `package.json`.

## Acceptance criteria
1. With `SCT_EVAL_MODE=offline`, a cold 87-ply import returns HTTP 201 in ≤ 5 000 ms on an isolated DB; status reaches `complete` in ≤ 15 000 ms; `positions_total=88` and `positions_evaluated=88`.
2. A unit test with a fake evaluator processes 87 positions through the bounded-concurrency loop in ≤ 5 000 ms and never exceeds concurrency 8.
3. Warm re-analysis of the same game is ≤ 1 000 ms.
4. No sequential `for ... await evaluatePositionAsync` loop remains; the concurrency limiter is capped at 8 (unit test + grep evidence).
5. Lichess 429, timeout, or offline produces no 500; the game ends `complete` or `failed` with a JSON status payload.
6. UI shows `Аналіз…` and polls `/status` at least once per 2 s; after `complete`, the review loads. E2E asserts the progress element appears and then disappears.

## Evidence required
- `npm run perf:qr01` JSON with both timings and counts.
- `npm run test:api` output with the 87-ply cold/warm test.
- Unit test output for `mapLimit` max-in-flight and duration.
- Grep showing no sequential eval loop; `concurrency = 8` in one place.
- E2E/component evidence of `Аналіз…` → review.
- A simulated 429/timeout test with a JSON `failed`/`complete` response, not HTML/500.

## Risks / notes
- `waitUntil` may be unreliable in local Miniflare. The `POST /analyze` nudge is the fallback; test it explicitly.
- Minimax depth 3 is CPU-heavy. If offline completion exceeds 15 s, lower the fallback depth for bulk analysis (e.g., depth 2) or cap quiescence; document the trade-off. Do not weaken the interactive FEN analyze path.
- Do not persist `position_eval` rows only at the end; a recycled isolate must leave usable progress.
- `SCT_EVAL_MODE=offline` must never be the production default. Only the test/perf configs set it.
