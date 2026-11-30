SUPERGOAL_PHASE_START
Phase: 5 of 8 — Durable D1 analysis job queue
Task: Replace fire-and-forget waitUntil with a durable, idempotent, retrying queue so no import can get stuck.
Type: brownfield
Mandatory commands: npm run typecheck, npm test, npm run build, npm run test:e2e, node scripts/perf-qr01.mjs
Acceptance criteria: 6
Evidence required: migration test output, queue test names + npm test summary, grep outputs, perf-qr01 JSON line
Depends on phases: none

## Why

Replace fire-and-forget waitUntil with a durable, idempotent, retrying queue so no import can get stuck.

## Deliverables

- `src/worker/db/schema.ts` — `analysis_job` table + idempotent migration (backfills games stuck in importing/analyzing). **Revised during execution (2026-11-30):** `game.status` CHECK is NOT rebuilt — `DROP TABLE game` would fire ON DELETE CASCADE through game_move → move_classification → puzzle → puzzle_attempt and D1 cannot disable foreign keys. `'queued'` lives in `analysis_job.status` and in the API (stored legacy `game.status='importing'` is exposed as `'queued'`)
- `src/shared/sct-types.ts` — `GameStatus` includes `'queued'`
- `src/worker/queue/analysis-queue.ts` — enqueue / claim (lease) / complete / fail (retry with max_attempts=3) / sweep
- `src/worker/routes/games.ts` — import + reanalyze go through the queue; status endpoint self-heals stale jobs
- `src/worker/index.ts` + `wrangler.jsonc` — optional `scheduled` handler (cron) calling sweep
- UI label for `queued` (Ukrainian `У черзі`) wherever statuses are rendered
- New unit/API tests for the queue

## Work

- Schema: `analysis_job(game_id TEXT PRIMARY KEY REFERENCES game(id) ON DELETE CASCADE, status TEXT NOT NULL CHECK(status IN ('queued','analyzing','complete','failed')), attempts INTEGER NOT NULL DEFAULT 0, max_attempts INTEGER NOT NULL DEFAULT 3, lease_until INTEGER, last_error TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)` + index on `(status, lease_until)`. Migration must be idempotent (check sqlite_master / PRAGMA) and run in the existing migration mechanism. Extending `game.status` CHECK requires the SQLite 12-step table rebuild (PRAGMA foreign_keys handling, copy, rename) — keep legacy `'importing'` allowed for old rows.
- Queue API: `enqueue(db, gameId, {reset?})` = `INSERT ... ON CONFLICT(game_id) DO NOTHING` (or reset to queued with attempts=0 when `reset`); `claim(db, gameId|null, now, leaseMs=60000)` = single conditional `UPDATE ... SET status='analyzing', attempts=attempts+1, lease_until=? WHERE game_id=? AND (status='queued' OR (status='analyzing' AND lease_until < ?)) RETURNING *` — exactly-one-winner semantics; `complete()`; `fail(err)` → back to `queued` if attempts < max_attempts else `failed` (and game.status='failed'); `sweep(db, now, limit)` reclaims expired leases and drains up to `limit` queued jobs.
- Make `analyzeGame` idempotent on retry: re-running must not duplicate classifications/puzzles (use existing ON CONFLICT or delete-then-insert inside the job). Prove with a test counting rows after two runs.
- Routes: import inserts game with status `queued`, enqueues, responds immediately (QR-01), and `waitUntil(drain(gameId))`. `POST /api/games/:id/analyze` re-enqueues with reset and awaits the drain for that game (keeps its current synchronous contract). `GET /api/games/:id/status` calls `sweep` for that game when its job lease is expired or it is queued with no recent progress, then reports status. Remove all direct `waitUntil(analyzeGame(...))`.
- Game.status mirrors job status (queued/analyzing/complete/failed). Update client status rendering + polling to treat `queued` as non-terminal.

## Acceptance criteria (all must pass — verify each in transcript)

- Migration test: running migrations twice on a DB that already has games keeps the same `game` row count, `PRAGMA foreign_key_check` returns 0 rows, and deleting a game still cascades (existing deletion test passes).
- >= 8 new tests pass covering: double enqueue → 1 job row; two concurrent claims → exactly one non-null; fail ×1 → status queued attempts=1; fail ×3 → job failed and game failed; expired lease is reclaimable, unexpired is not; complete job is not reclaimable; analyzeGame run twice → identical classification/puzzle row counts; status endpoint returns one of queued|analyzing|complete|failed.
- `grep -n "waitUntil(analy" src/worker` returns 0 matches; `grep -n "runAnalysis(" src/worker` shows the analysis work is only invoked through the queue (`drainGame` in `analyzeGame`, and the cron `sweep`).
- Import API response for a fresh PGN has `status: 'queued'` (or 'analyzing'/'complete' if already drained) and `node scripts/perf-qr01.mjs` reports `within_5s: true` with final status `complete`.
- UI shows `У черзі` for queued games (grep in src/app + E2E or screenshot evidence) and the polling loop treats queued as non-terminal.
- `npm run typecheck` = 0, `npm test` all pass (>= previous + 8), `npm run build` OK, `npm run test:e2e` passes.

## Mandatory commands (run each, surface last ~10 lines + exit code)

- npm run typecheck
- npm test
- npm run build
- npm run test:e2e
- node scripts/perf-qr01.mjs

## Evidence required in transcript

- migration test output
- queue test names + npm test summary
- grep outputs
- perf-qr01 JSON line

## Notes

The freebuff deploy may not run crons; correctness must NOT depend on the cron — status-poll sweep + waitUntil drain are the primary drivers, cron is a bonus. Tests use `tests/helpers/d1-sqlite.ts`.

## Global rules (apply to every phase)

- NEVER run `git reset`, `git checkout`, `git stash`, `git clean`. No commits unless the user asks. The worktree is the deliverable.
- No paid dependencies/services. The `stockfish` npm package (GPL-3) is allowed ONLY as a separate, unmodified asset with notice (user decision 2026-11-30).
- All user-facing copy is Ukrainian. Code identifiers and comments may be English.
- `EVAL_MODE=static` must stay deterministic; `EvalResult.source` union stays exactly `'lichess' | 'stockfish' | 'minimax'`.
- Keep the baseline green after every phase: `npm run typecheck` = 0, `npm test` all pass (count >= 115 and never lower than the previous phase), `npm run build` OK.
- E2E runs need the dev server on `http://127.0.0.1:5184` (`npm run dev`, run in background; stop it when done). Python Playwright specs live in `tests/e2e/`.
- Read `.agents/skills/chess/SKILL.md` invariants before touching chess logic (UCI format, FEN normalization, correct_move never leaked, IDOR checks).
- Run long commands (dev server, benchmarks, stress) in the background and wait on them; never poll with sleep loops longer than needed.

---

The agent will, during execution, print SUPERGOAL_PHASE_START (above),
do the work, then print SUPERGOAL_PHASE_VERIFY, MEMORY_SAVED, and
SUPERGOAL_PHASE_DONE in order. On failure, the agent follows the
3-strike recovery protocol in .supergoal/sct-wasm-queue-arrows-0bibxS/PROTOCOL.md without further
instruction needed here.
