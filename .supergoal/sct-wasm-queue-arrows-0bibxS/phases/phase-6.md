SUPERGOAL_PHASE_START
Phase: 6 of 8 — Stress test 50 parallel imports
Task: Prove the queue at QR-01 scale: 50 concurrent imports all reach a terminal state, including across a server restart.
Type: brownfield
Mandatory commands: npm run typecheck, npm test, npm run stress:imports, npm run stress:imports -- --restart-drill, node scripts/perf-qr01.mjs
Acceptance criteria: 5
Evidence required: two stress JSON lines, stuck-job query output, perf-qr01 JSON
Depends on phases: 5

## Why

Prove the queue at QR-01 scale: 50 concurrent imports all reach a terminal state, including across a server restart.

## Deliverables

- `scripts/stress-imports.mjs` — 50 parallel distinct PGN imports, polls to terminal, prints JSON summary; `--restart-drill` mode documented
- `npm run stress:imports` script
- Results recorded in `docs/bench/queue-stress.md`

## Work

- Generate 50 distinct legal PGNs (deterministic seeds, 40–90 plies) so `pgn_hash` dedupe does not collapse them. Spread across enough demo sessions to stay under the import rate limit (read `src/worker/middleware/rate-limit.ts`); do NOT disable rate limiting in code. If the limit makes 50 parallel impossible from one IP, use multiple sessions/players and document; any 429 must be retried by the script with Retry-After and counted.
- Run against the dev server with `EVAL_MODE=static` (deterministic, no external API) and also once with default live mode if time allows (report separately).
- Poll every game's `/api/games/:id/status` until terminal or deadline 600 s. Afterwards query D1 (via an admin/metrics endpoint or wrangler d1 execute --local) for stuck jobs: `status='analyzing' AND lease_until < now` and `status='queued'`.
- Restart drill: start the 50 imports, kill the dev server after ~2 s, restart it, then keep polling — status-poll sweep must recover all jobs.

## Acceptance criteria (all must pass — verify each in transcript)

- Normal run: 50/50 imports accepted (2xx after any Retry-After retries), 50/50 terminal within 600 s (**revised during execution 2026-11-30**: 180 s was below the measured pure-CPU cost — static minimax ≈ 3.5 s CPU/game × 50 games in one local single-threaded isolate ≈ 175 s+), `complete` = 50 and `failed` = 0 under `EVAL_MODE=static`, stuck jobs = 0; per-import latency p95 reported.
- Restart drill: after a dev-server restart mid-run, 50/50 still reach terminal state and stuck jobs = 0.
- Script prints one JSON summary line per run: `{accepted, terminal, complete, failed, stuck, p50_ms, p95_ms, max_ms, retries_429}`.
- `docs/bench/queue-stress.md` records both runs' JSON and the environment (EVAL_MODE, machine).
- `npm run typecheck` = 0, `npm test` all pass, `node scripts/perf-qr01.mjs` still `within_5s: true`.

## Mandatory commands (run each, surface last ~10 lines + exit code)

- npm run typecheck
- npm test
- npm run stress:imports
- npm run stress:imports -- --restart-drill
- node scripts/perf-qr01.mjs

## Evidence required in transcript

- two stress JSON lines
- stuck-job query output
- perf-qr01 JSON

## Notes

If stuck > 0, that is a real bug in Phase 5 code — fix it here (scope: queue module only) and re-run both drills.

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
