SUPERGOAL_PHASE_START
Phase: 1 of 11 — Test foundation
Task: Build a hermetic Worker/D1 API test harness and deterministic test mode before touching defect behavior.
Mandatory commands: npm run typecheck; npm test; npm run build
Acceptance criteria: 7
Evidence required: `npm test` output listing unit + API suites; `npm run typecheck`; `npm run build`; file list for `tests/helpers/d1-sqlite.ts` and `tests/api.test.ts`
Depends on phases: none

## Why

The existing 25 tests are pure functions. They cannot see IDOR, schedule pollution, HTTP limits, role checks, or D1 cascade behavior. Every later phase needs a fast, isolated way to exercise the real Hono app without depending on live Lichess or a dirty shared database.

## Deliverables

- `tests/helpers/d1-sqlite.ts` — `node:sqlite`-backed adapter implementing the D1 subset used by the app: `prepare`, `bind`, `first`, `all`, `run`, `batch`, `exec`.
- `tests/api.test.ts` — API client/helper that boots the exported Hono app with a fresh SQLite database, keeps cookies, and sends same-origin JSON requests.
- `src/worker/types.ts` — optional `EVAL_MODE?: 'static' | 'live'` test binding; static mode uses the synchronous minimax evaluator and never calls the network.
- `src/worker/routes/games.ts` / `src/worker/routes/positions.ts` — honor `EVAL_MODE=static` only when supplied; default behavior stays live.
- `package.json` — `npm test` runs `tests/sct.test.ts` and `tests/api.test.ts`.
- `tests/api.test.ts` positive baseline cases: guest session, 401 without cookie, 403 bad Origin, 415 non-JSON, small PGN import + review moves, cached FEN, trainer-role denial, schema table presence.

## Work

1. Create a disposable SQLite database per test file (temp directory, removed after run).
2. Implement enough D1 semantics for `initialize()` and the routes; foreign keys ON.
3. Add a request helper that accepts `method`, JSON body, cookie, and Origin, and returns `{ status, body, headers }`.
4. Add static eval mode so `POST /api/games/import` completes without Lichess. Do not change production defaults.
5. Write only tests for behavior that is already correct. Do not encode known bugs as expectations.
6. Keep the old `scripts/smoke.ts` untouched; it belongs to the legacy Rook app and is not part of this suite.

## Acceptance criteria

1. `tests/helpers/d1-sqlite.ts` is a working D1-compatible adapter over `node:sqlite`; `initialize()` creates all domain tables in a fresh test DB.
2. `tests/api.test.ts` exercises the exported Hono app with real request/response objects and real cookies; no dev server is required.
3. `EVAL_MODE=static` makes import analysis deterministic and network-free; when the binding is absent, the adapter still uses Lichess/minimax.
4. Baseline API tests cover: 401 without cookie, 403 foreign Origin, 415 non-JSON body, 201 small PGN import reaching `complete`, `/moves` shape, cached FEN with `cached: true`, trainer-role denial for a player, and presence of all 9 schema tables (`users`, `trainer_student`, `game`, `position_eval`, `game_move`, `move_classification`, `puzzle`, `puzzle_attempt`, `access_denial_log`).
5. `npm test` runs unit + API tests and all pass.
6. API tests are hermetic: each suite uses a fresh DB, deletes it on teardown, and never writes to `.wrangler`.
7. `npm run typecheck` and `npm run build` pass; no production behavior changes when `EVAL_MODE` is unset.

## Test plan

- Run API tests twice in a row to prove no shared state.
- Assert `process.env` is not required; the test binding is passed through `env`.
- Add one test that proves static mode returns quickly and one that proves the default path is still selected without the binding (unit-level selection test, not a live call).

## Out of scope

- Fixing IDOR, QR-01, trainer, or schema defects. This phase only creates the safety net.
- Adding Playwright. E2E infrastructure lands in phase 4.

## Evidence

Print the exact `npm test` summary, the API test names, and `Test-Path`/`Get-ChildItem` output for the new files.
