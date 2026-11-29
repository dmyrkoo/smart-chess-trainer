SUPERGOAL_PHASE_START
Phase: 1 of 9 — Test harness and safety net
Task: Add isolated API/E2E harnesses and chess fixtures without changing application behavior.
Mandatory commands: npm run typecheck; npm test; npm run test:api; npm run test:e2e; npm run build
Acceptance criteria: 5
Evidence required: command exit codes; ports/state dirs; fixture list; process-cleanup proof; `git diff --stat` with no `src/` changes
Depends on phases: none

# Phase 1 — Test harness and safety net

## Why
Every P0/P1 fix needs a regression test, but the existing suite is 25 unit tests that never touch the Worker, D1, HTTP, or the browser. Running new tests against the user's polluted D1 would corrupt their data and make results non-deterministic. This phase builds the safety net first, with no product behavior changes.

## Work

### 1. Chess fixtures
Create `tests/fixtures/`:

| File | Content |
|---|---|
| `pgn/scholars-mate.pgn` | `1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#` |
| `pgn/fools-mate.pgn` | `1. f3 e5 2. g4?? Qh4#` |
| `pgn/legal-mate.pgn` | Légal's Mate, 7 moves |
| `pgn/opera-game.pgn` | Morphy vs Duke/Count, 17 moves |
| `pgn/kasparov-immortal.pgn` | Kasparov vs Topalov 1999, exactly 87 plies |
| `pgn/multi-3.pgn` | 3 games: 1 valid, 1 duplicate of the valid one, 1 invalid |
| `pgn/edge-castling-ep-promo.pgn` | castling, en passant, promotion |
| `pgn/unicode-comments.pgn` | Ukrainian names/comments, `{}` comments, `()` variations, `<script>` string |
| `fens.json` | start, mate-in-1, stalemate, castling, en passant, promotion, check/fork, pinned piece, invalid FEN, >255-char FEN |

Add `tests/fixtures/README.md` with one line per fixture and the expected behavior. Verify the Kasparov fixture has exactly 87 plies with `chess.js` before committing it.

### 2. API harness (isolated Worker + D1)
Create:

- `vite.api.config.ts` — `cloudflare({ persistState: { path: '.wrangler/api-test-state' }, config: { vars: { APP_ORIGIN: 'http://127.0.0.1:5185' } } })`, `server: { port: 5185, strictPort: true }`.
  - If the plugin does not merge `config.vars`, add a full `wrangler.test.jsonc` copy with `APP_ORIGIN: "http://127.0.0.1:5185"` and use `configPath`.
  - The origin allowlist in `auth.ts` currently hardcodes 5173/5184, so the override is load-bearing for 5185/5186.
- `tests/api/lib/client.mjs` — cookie-aware `ApiClient`:
  - `request(path, body, expectedStatus)`, `session()`, `loginAs(role)`.
  - Sends `Origin: http://127.0.0.1:5185` and `Content-Type: application/json`.
- `tests/api/lib/db.mjs` — direct access to the isolated D1:
  - Locate `.wrangler/api-test-state/v3/d1/miniflare-D1DatabaseObject/*.sqlite` with retry.
  - `createUser({ role, name })`: generate a 64-hex token, `token_hash = sha256(token)`, insert into `users`, return `{ id, token, cookie }`.
  - `createLink(trainerId, studentId)`, `countRows(table, whereSql, params)`, `exec(sql, params)`.
  - Uses `node:sqlite` `DatabaseSync` (Node 26).
- `tests/api/lib/fixtures.mjs` — load fixture files; `buildPgnOfBytes(n)`; `KASPAROV_87`.
- `tests/api/smoke.test.mjs` — at least 5 assertions:
  1. `POST /api/session` → 200 and a guest id.
  2. Import Scholar's Mate → 201.
  3. `GET /api/games` includes the imported game.
  4. `GET /api/games/:id/moves` returns 7 moves.
  5. `GET /api/games/:id/status` returns `complete`.
- `scripts/run-api-tests.mjs`:
  - Delete `.wrangler/api-test-state` (only this test dir).
  - Spawn Vite via `node node_modules/vite/bin/vite.js --config vite.api.config.ts` (cross-platform, no shell).
  - Wait for `POST /api/session` readiness (60 s timeout).
  - Run `node --test tests/api` and stream output.
  - Always kill the Vite process tree: Windows `taskkill /pid <pid> /T /F`; POSIX `process.kill(-pid, 'SIGTERM')` with `detached: true`.
  - Exit with the test runner's code.

### 3. E2E harness (isolated browser + D1)
Create:

- `vite.e2e.config.ts` — same pattern, port 5186, `persistState: { path: '.wrangler/e2e-state' }`, `APP_ORIGIN: 'http://127.0.0.1:5186'`, plus `react()`.
- `tests/e2e/smoke.py` — Python Playwright:
  - Launch Chromium headless, viewport 1280×800.
  - `goto http://127.0.0.1:5186`, wait for the app shell.
  - Assert the guest session exists (sidebar shows `Гість`).
  - Assert the main navigation is visible.
  - Collect `pageerror` events; fail on any.
- `scripts/run-e2e.mjs`:
  - Delete `.wrangler/e2e-state`.
  - Spawn Vite on 5186; wait for HTTP 200.
  - Ensure a Playwright Chromium browser is available; if not, run `python -m playwright install chromium` once.
  - Run `python tests/e2e/smoke.py` (fall back to `python3` on non-Windows).
  - Always kill the Vite process tree; exit with the Python exit code.

### 4. Package scripts
Add to `package.json`:

```json
"test:api": "node scripts/run-api-tests.mjs",
"test:e2e": "node scripts/run-e2e.mjs",
"test:all": "npm run typecheck && npm test && npm run test:api && npm run test:e2e && npm run build"
```

Do not add `perf:qr01` yet; Phase 3 adds it.

### 5. Guardrails
- No changes under `src/`. If a test needs an app change, defer it to the phase that owns the behavior.
- Test state dirs are already covered by `.gitignore` (`.wrangler`).
- Never touch `.wrangler/state/v3/...` (the user's DB).
- No new runtime dependencies; use Node built-ins and the already-installed Playwright.

## Acceptance criteria
1. `npm run test:api` starts an isolated Worker/D1 on port 5185 with `.wrangler/api-test-state`, runs ≥ 5 assertions, exits 0, and kills the server plus child processes.
2. `npm run test:e2e` runs ≥ 1 Playwright smoke test on port 5186 with `.wrangler/e2e-state`, exits 0, and leaves no orphan process.
3. Fixtures exist for: 87-ply Kasparov, Scholar's Mate, Fool's Mate, Opera, Légal, multi-PGN (valid/duplicate/invalid), and FEN edge cases (start, mate, stalemate, castling, en passant, promotion, invalid, > 255 chars).
4. Baseline `npm run typecheck`, `npm test`, `npm run build` still pass.
5. No application behavior changes; the diff is limited to tests, scripts, test Vite configs, `package.json`, and docs.

## Evidence required
- Exit code and last ~10 lines for each mandatory command.
- `Get-NetTCPConnection -LocalPort 5185,5186` (or `netstat`) after the run: no listeners left.
- `git status --short` and `git diff --stat` showing no `src/` changes.
- Fixture list with ply counts.
- A sample API test output and the Playwright smoke output.

## Risks / notes
- The Cloudflare Vite plugin's `config.vars` override may not merge. Fallback: full `wrangler.test.jsonc` / `wrangler.e2e.jsonc` copies. Do not weaken the origin check to make tests pass.
- Playwright browsers may not be installed even though the Python package is. Installing Chromium is allowed and should be done once in this phase.
- The local D1 file is a normal SQLite database; `node:sqlite` can read it. If WAL locking blocks reads, open read-only or retry.
- Keep the API tests serial (`node --test` default concurrency 1 for files? set `--test-concurrency=1` if needed) to avoid racing the same test DB.
