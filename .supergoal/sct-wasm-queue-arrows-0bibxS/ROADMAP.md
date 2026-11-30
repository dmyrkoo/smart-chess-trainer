# Roadmap: SCT — WASM engine, durable queue, board annotations

**Task:** Ship the remaining high-complexity SCT upgrades one at a time (Stockfish WASM in browser + opt-in in-Worker, 100-position benchmark, durable D1 analysis queue + 50-import stress, right-click board annotations) and sync verification docs/coursework.
**Type:** brownfield, ui
**Created:** 2026-11-30
**Total phases:** 8

## Context summary

- **Stack:** React 19 + TS + Vite 8 (`@cloudflare/vite-plugin`), Cloudflare Workers + Hono, D1 (SQLite), chess.js 1.4.0, Playwright (Python) + axe-core
- **Package manager:** npm (bun.lock also present)
- **Build / test / lint commands:** `npm run typecheck`, `npm test` (node --test), `npm run build`, `npm run test:e2e` (Python Playwright on 127.0.0.1:5184), perf scripts `scripts/perf-qr01.mjs`, `scripts/perf-qr02.mjs`. No linter configured.
- **Risky areas:** Emscripten glue inside workerd; SQLite CHECK-constraint table rebuild on `game`; deploy via freebuff `deploy.json` (only `index.js` uploaded).

## Assumptions

- User decisions (2026-11-30): Stockfish shipped as a separate unmodified GPL-3 npm asset with THIRD_PARTY_NOTICES; in-Worker engine is opt-in/dev only (`EVAL_MODE=wasm` + build flag `SCT_WASM_ENGINE=1`), default deploy bundle unchanged; durable queue = D1 `analysis_job` table with lease + retries (not Cloudflare Queues/DO).
- `stockfish` npm package (nmrugg, latest stable 17.x) lite single-threaded build is the engine; it runs without SharedArrayBuffer.
- Benchmark ground truth = Lichess puzzle DB (CC0) solution moves, fetched via the public Lichess API; mate-in-1 alternative mates count as matches.
- Stress test uses `EVAL_MODE=static` for determinism; rate limiting stays enabled (script spreads across sessions / honours Retry-After).
- Annotation colours follow Lichess convention (right-click green, Shift red, Alt blue); no touch/long-press support in this run.
- Legacy `game.status='importing'` stays allowed for old rows; new flow uses `queued`.

## Risk top 3

1. **Stockfish Emscripten glue cannot run inside workerd** — likelihood: medium, mitigation: injectable engine + `instantiateWasm` override + module-scope shims; isolated in Phase 3 behind a build flag so the default build is untouched; explicit FAILURE_HANDOFF rule (never fake results).
2. **`game.status` CHECK rebuild corrupts data or FK cascade** — likelihood: medium, mitigation: idempotent 12-step rebuild, migration-twice test with `PRAGMA foreign_key_check`, existing delete-cascade test must stay green.
3. **Lichess API rate limits / network unavailable for benchmark fixture** — likelihood: low-medium, mitigation: sequential fetch with delay, fixture committed once built, hard rule against fabricated data.

## Phase map

| # | Phase | Depends on | Deliverable |
|---|-------|------------|-------------|
| 1 | Engine assets and UCI core | — | Every later engine feature (browser worker, in-Worker opt-in, benchmark) needs a pinned GPL-isolated Stockfish build and a tested UCI parser. |
| 2 | Browser Web Worker engine toggle | 1 | Friends get depth-14+ local analysis in the browser with zero server load, opt-in. |
| 3 | In-Worker opt-in WASM engine | 1 | Offline deep engine inside the Cloudflare Worker for local/dev use, without changing the default deploy bundle. |
| 4 | Benchmark 100 Lichess positions | 1 | Prove the WASM engine's strength quantitatively (>= 90% best-move match at depth >= 12). |
| 5 | Durable D1 analysis job queue | — | Replace fire-and-forget waitUntil with a durable, idempotent, retrying queue so no import can get stuck. |
| 6 | Stress test 50 parallel imports | 5 | Prove the queue at QR-01 scale: 50 concurrent imports all reach a terminal state, including across a server restart. |
| 7 | Board right-click annotations | — | Lichess-style analysis UX: right-click highlights and right-drag arrows, cleared by left-click or a move. |
| 8 | Final verification and docs sync | 1, 2, 3, 4, 5, 6, 7 | Polish & Harden: re-prove the whole baseline and make docs/coursework reflect the new architecture and metrics. |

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

## Phase 1 — Engine assets and UCI core

**Why:** Every later engine feature (browser worker, in-Worker opt-in, benchmark) needs a pinned GPL-isolated Stockfish build and a tested UCI parser.

**Deliverables:**
- `package.json` — `stockfish` added as an exact-pinned dependency (single-threaded lite NNUE build, no SharedArrayBuffer)
- `scripts/copy-engine.mjs` — copies the engine `.js` + `.wasm` into `public/engine/` (wired into `dev` and `build` npm scripts)
- `.gitignore` — `public/engine/` ignored (binaries are not committed)
- `THIRD_PARTY_NOTICES.md` — Stockfish GPL-3 notice, exact version, upstream source URLs, statement that SCT code is a separate work
- `src/shared/uci.ts` — pure UCI line parser + White-POV EvalResult mapper
- `tests/uci.test.ts` — unit tests, added to the `npm test` script
- `scripts/engine-node.mjs` — Node harness: `node scripts/engine-node.mjs <fen> <depth>` prints one JSON line

**Acceptance criteria:**
- [ ] `npm ls stockfish` prints exactly one pinned version (no `^`/`~` in package.json) and THIRD_PARTY_NOTICES.md names that same version, the GPL-3.0 licence and the upstream source URL.
- [ ] `node scripts/copy-engine.mjs` exits 0 and `public/engine/stockfish.js` + `public/engine/stockfish.wasm` exist afterwards (sizes printed); running it twice is idempotent (exit 0 both times).
- [ ] `git check-ignore public/engine/stockfish.wasm` exits 0 (binary not tracked).
- [ ] `grep -c SharedArrayBuffer public/engine/stockfish.js` evidence plus explanation shows the chosen build runs without cross-origin isolation (no COOP/COEP headers added anywhere: `grep -rn "Cross-Origin-Embedder-Policy" src` = 0 matches).
- [ ] `tests/uci.test.ts` contains >= 10 tests covering: cp score, positive mate, negative mate, black-to-move sign flip, lowerbound/upperbound lines ignored, multipv>1 ignored, malformed line → null, `bestmove (none)` → best null, promotion move `e7e8q`, info line without score → null score.
- [ ] `npm test` passes with total test count >= 125 and 0 failures (uci tests included in the npm test script).
- [ ] `node scripts/engine-node.mjs "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1" 14` prints JSON with `depth >= 14` and a `best` that chess.js accepts as legal, in < 30 s.
- [ ] `npm run typecheck` exits 0 and `npm run build` exits 0.

**Mandatory commands:**
- `npm run typecheck`
- `npm test`
- `npm run build`
- `node scripts/copy-engine.mjs`
- `node scripts/engine-node.mjs "<startpos FEN>" 14`

**Evidence required:**
- npm ls stockfish output
- copy-engine output with sizes
- git check-ignore exit code
- uci test names list
- npm test summary line (tests/pass/fail)
- engine-node JSON line

**Dependencies:** none

---

## Phase 2 — Browser Web Worker engine toggle

**Why:** Friends get depth-14+ local analysis in the browser with zero server load, opt-in.

**Deliverables:**
- `src/app/lib/stockfish-engine.ts` — lazy Web Worker wrapper (UCI handshake, single in-flight queue, timeout, stop/terminate)
- Ukrainian toggle "Локальний рушій (Stockfish у браузері)" persisted in localStorage `sct.localEngine` (default off), used by the FEN analysis panel and the game review panel
- `tests/e2e/local_engine.spec.py` — E2E, added to the `test:e2e` npm script

**Acceptance criteria:**
- [ ] Toggle has an accessible Ukrainian name, defaults to off, and its state survives a page reload (localStorage `sct.localEngine`), proven by the E2E.
- [ ] With toggle on, analysing a FEN shows depth >= 14 and a legal best move with a label containing `локально`, proven by the E2E.
- [ ] With toggle on, the E2E observes 0 requests matching `/api/` during the local analysis window (only `/engine/*` asset requests).
- [ ] Forcing failure (E2E intercepts `/engine/stockfish.wasm` with 404) shows the Ukrainian fallback message and a server eval still renders; page console has 0 uncaught errors.
- [ ] Engine code is lazy: the main entry JS chunk in `dist/client/assets` grows by <= 10 kB vs before this phase (print before/after sizes), and no `.wasm` is inlined into JS.
- [ ] `npm run typecheck` = 0, `npm test` all pass (>= previous count), `npm run build` OK, `npm run test:e2e` (including local_engine.spec.py) passes.
- [ ] `python tests/e2e/axe_audit.spec.py` reports 0 critical/serious and `python tests/e2e/mobile-overflow.spec.py` reports overflow=0.

**Mandatory commands:**
- `npm run typecheck`
- `npm test`
- `npm run build`
- `npm run test:e2e`
- `python tests/e2e/axe_audit.spec.py`
- `python tests/e2e/mobile-overflow.spec.py`

**Evidence required:**
- local_engine.spec.py output
- request log count for /api/ during local analysis
- main chunk size before/after
- axe + overflow summary lines

**Dependencies:** 1

---

## Phase 3 — In-Worker opt-in WASM engine

**Why:** Offline deep engine inside the Cloudflare Worker for local/dev use, without changing the default deploy bundle.

**Deliverables:**
- `src/worker/engine/wasm-stockfish.ts` — loads Stockfish from a static `.wasm` import (WebAssembly.Module) with an `instantiateWasm` override; no SharedArrayBuffer, no `fs`, no `new Worker`
- `src/shared/eval-adapter.ts` — new `EVAL_MODE=wasm` branch: wasm Stockfish (`source: 'stockfish'`) → minimax fallback; `static`/`live` paths unchanged
- Build flag `SCT_WASM_ENGINE=1` (vite `define`) so the default build tree-shakes the engine out
- `src/worker/types.ts` — env typing for the new mode
- Tests proving the fallback and unchanged static determinism

**Acceptance criteria:**
- [ ] `grep -nE "SharedArrayBuffer|from 'fs'|require\('fs'\)|new Worker" src/worker src/shared` returns 0 matches.
- [ ] `EvalResult.source` type is still exactly `'lichess' | 'stockfish' | 'minimax'` (grep of `src/shared/eval-adapter.ts` shows the unchanged union) and typecheck = 0.
- [ ] New unit test: with `EVAL_MODE=wasm` and a fake engine that throws/times out, `evaluatePositionAsync` returns `source: 'minimax'` with a legal best move; with a fake engine returning `info depth 12 score cp 35 pv e2e4` + `bestmove e2e4`, it returns `{source:'stockfish', depth:12, best_move:'e2e4'}` (field names per existing EvalResult).
- [ ] All pre-existing tests pass unchanged (no edits to existing assertions) and `npm test` count >= previous phase.
- [ ] Under a `SCT_WASM_ENGINE=1` dev server with `EVAL_MODE=wasm`, a curl to the position evaluation endpoint for a non-book middlegame FEN returns `source: 'stockfish'`, `depth >= 12`, and a best move that chess.js accepts (print curl JSON).
- [ ] Default `npm run build`: `find dist/chess -name '*.wasm'` = 0 files and `dist/chess/index.js` size within ±2% of 271.88 kB (print exact bytes).
- [ ] Flagged build size table printed (raw + gzip for index.js and .wasm, total gzip) with an explicit PASS/FAIL against 3 MB (free) and 10 MB (paid); result recorded in `VERIFICATION_SUMMARY.md` draft notes or `docs/bench/`.

**Mandatory commands:**
- `npm run typecheck`
- `npm test`
- `npm run build`
- `SCT_WASM_ENGINE=1 npm run build (size report, then default build again)`

**Evidence required:**
- grep output (0 matches)
- new test names + npm test summary
- curl JSON from wasm dev run
- default vs flagged size table

**Dependencies:** 1

---

## Phase 4 — Benchmark 100 Lichess positions

**Why:** Prove the WASM engine's strength quantitatively (>= 90% best-move match at depth >= 12).

**Deliverables:**
- `tests/fixtures/lichess-bench-100.json` — 100 CC0 Lichess puzzle positions with expected best move
- `scripts/bench-engine.mjs` — runs the Phase-1 Node harness engine over the fixture, prints a JSON summary
- `docs/bench/stockfish-wasm-bench.md` — results table (match %, depth, mean/p95 ms, engine version, machine note)
- `npm run bench:engine` script

**Acceptance criteria:**
- [ ] Fixture has exactly 100 entries; a validation step (in the bench script or a unit test) confirms every `fen` loads in chess.js and every `best` is legal in it — prints `valid=100/100`.
- [ ] Each of the 3 rating bands (<1500, 1500–2000, >2000) has >= 20 entries (printed counts).
- [ ] `npm run bench:engine` (depth 12) prints `matched >= 90` out of 100 and `minDepth >= 12`.
- [ ] `docs/bench/stockfish-wasm-bench.md` exists with match %, minDepth, mean and p95 ms per position, engine version, and the CC0 attribution line for Lichess puzzles.
- [ ] Benchmark is NOT part of `npm test` (npm test runtime stays within +20% of the previous phase run time; print both durations).
- [ ] `npm run typecheck` = 0, `npm test` all pass.

**Mandatory commands:**
- `npm run typecheck`
- `npm test`
- `npm run bench:engine`

**Evidence required:**
- fixture validation line
- band counts
- bench JSON summary
- report file head

**Dependencies:** 1

---

## Phase 5 — Durable D1 analysis job queue

**Why:** Replace fire-and-forget waitUntil with a durable, idempotent, retrying queue so no import can get stuck.

**Deliverables:**
- `src/worker/db/schema.ts` — `analysis_job` table + idempotent migration (backfills games stuck in importing/analyzing). **Revised during execution (2026-11-30):** `game.status` CHECK is NOT rebuilt — `DROP TABLE game` would fire ON DELETE CASCADE through game_move → move_classification → puzzle → puzzle_attempt and D1 cannot disable foreign keys. `'queued'` lives in `analysis_job.status` and in the API (stored legacy `game.status='importing'` is exposed as `'queued'`)
- `src/shared/sct-types.ts` — `GameStatus` includes `'queued'`
- `src/worker/queue/analysis-queue.ts` — enqueue / claim (lease) / complete / fail (retry with max_attempts=3) / sweep
- `src/worker/routes/games.ts` — import + reanalyze go through the queue; status endpoint self-heals stale jobs
- `src/worker/index.ts` + `wrangler.jsonc` — optional `scheduled` handler (cron) calling sweep
- UI label for `queued` (Ukrainian `У черзі`) wherever statuses are rendered
- New unit/API tests for the queue

**Acceptance criteria:**
- [ ] Migration test: running migrations twice on a DB that already has games keeps the same `game` row count, `PRAGMA foreign_key_check` returns 0 rows, and deleting a game still cascades (existing deletion test passes).
- [ ] >= 8 new tests pass covering: double enqueue → 1 job row; two concurrent claims → exactly one non-null; fail ×1 → status queued attempts=1; fail ×3 → job failed and game failed; expired lease is reclaimable, unexpired is not; complete job is not reclaimable; analyzeGame run twice → identical classification/puzzle row counts; status endpoint returns one of queued|analyzing|complete|failed.
- [ ] `grep -n "waitUntil(analy" src/worker` returns 0 matches; `grep -n "runAnalysis(" src/worker` shows the analysis work is only invoked through the queue (`drainGame` in `analyzeGame`, and the cron `sweep`).
- [ ] Import API response for a fresh PGN has `status: 'queued'` (or 'analyzing'/'complete' if already drained) and `node scripts/perf-qr01.mjs` reports `within_5s: true` with final status `complete`.
- [ ] UI shows `У черзі` for queued games (grep in src/app + E2E or screenshot evidence) and the polling loop treats queued as non-terminal.
- [ ] `npm run typecheck` = 0, `npm test` all pass (>= previous + 8), `npm run build` OK, `npm run test:e2e` passes.

**Mandatory commands:**
- `npm run typecheck`
- `npm test`
- `npm run build`
- `npm run test:e2e`
- `node scripts/perf-qr01.mjs`

**Evidence required:**
- migration test output
- queue test names + npm test summary
- grep outputs
- perf-qr01 JSON line

**Dependencies:** none

---

## Phase 6 — Stress test 50 parallel imports

**Why:** Prove the queue at QR-01 scale: 50 concurrent imports all reach a terminal state, including across a server restart.

**Deliverables:**
- `scripts/stress-imports.mjs` — 50 parallel distinct PGN imports, polls to terminal, prints JSON summary; `--restart-drill` mode documented
- `npm run stress:imports` script
- Results recorded in `docs/bench/queue-stress.md`

**Acceptance criteria:**
- [ ] Normal run: 50/50 imports accepted (2xx after any Retry-After retries), 50/50 terminal within 600 s (**revised during execution 2026-11-30**: 180 s was below the measured pure-CPU cost — static minimax ≈ 3.5 s CPU/game × 50 games in one local single-threaded isolate ≈ 175 s+), `complete` = 50 and `failed` = 0 under `EVAL_MODE=static`, stuck jobs = 0; per-import latency p95 reported.
- [ ] Restart drill: after a dev-server restart mid-run, 50/50 still reach terminal state and stuck jobs = 0.
- [ ] Script prints one JSON summary line per run: `{accepted, terminal, complete, failed, stuck, p50_ms, p95_ms, max_ms, retries_429}`.
- [ ] `docs/bench/queue-stress.md` records both runs' JSON and the environment (EVAL_MODE, machine).
- [ ] `npm run typecheck` = 0, `npm test` all pass, `node scripts/perf-qr01.mjs` still `within_5s: true`.

**Mandatory commands:**
- `npm run typecheck`
- `npm test`
- `npm run stress:imports`
- `npm run stress:imports -- --restart-drill`
- `node scripts/perf-qr01.mjs`

**Evidence required:**
- two stress JSON lines
- stuck-job query output
- perf-qr01 JSON

**Dependencies:** 5

---

## Phase 7 — Board right-click annotations

**Why:** Lichess-style analysis UX: right-click highlights and right-drag arrows, cleared by left-click or a move.

**Deliverables:**
- `src/app/lib/annotations.ts` — pure helpers (toggle highlight/arrow, square→board coordinates with orientation)
- `src/app/Board.tsx` — contextmenu/right-drag handling + SVG overlay (aria-hidden, pointer-events none)
- `tests/annotations.test.ts` — unit tests, added to `npm test`
- `tests/e2e/board_annotations.spec.py` — E2E, added to `test:e2e`

**Acceptance criteria:**
- [ ] E2E: right-click e4 → `annotation-highlight-e4` visible; right-click e4 again → not present.
- [ ] E2E: right-drag e2→e4 → `annotation-arrow-e2-e4` visible; repeating the drag → not present.
- [ ] E2E: a left-click on the board clears all annotations; making a legal move clears all annotations; pressing `f` keeps the arrow attached to e2/e4 (bounding boxes of the arrow endpoints fall inside the flipped e2/e4 squares).
- [ ] E2E: `contextmenu` events on the board are defaultPrevented; on the page header they are not.
- [ ] `tests/annotations.test.ts` has >= 5 passing tests (toggle add/remove highlight, toggle add/remove arrow, distinct colours coexist, orientation mapping white vs black, clear).
- [ ] `python tests/e2e/axe_audit.spec.py` = 0 critical/serious, `python tests/e2e/mobile-overflow.spec.py` overflow=0, and all pre-existing E2E specs (`npm run test:e2e`, `a11y.spec.py`, `p1_features.spec.py`) still pass.
- [ ] `npm run typecheck` = 0, `npm test` all pass, `npm run build` OK.

**Mandatory commands:**
- `npm run typecheck`
- `npm test`
- `npm run build`
- `npm run test:e2e`
- `python tests/e2e/axe_audit.spec.py`
- `python tests/e2e/mobile-overflow.spec.py`
- `python tests/e2e/a11y.spec.py`
- `python tests/e2e/p1_features.spec.py`

**Evidence required:**
- board_annotations.spec.py output
- annotation unit test names
- axe + overflow summary
- screenshot path of board with arrow + highlight

**Dependencies:** none

---

## Phase 8 — Final verification and docs sync

**Why:** Polish & Harden: re-prove the whole baseline and make docs/coursework reflect the new architecture and metrics.

**Deliverables:**
- `VERIFICATION_SUMMARY.md` — updated with all new metrics (tests count, e2e list, axe, overflow, QR-01, QR-02, engine bench, stress results, bundle sizes)
- `plans/CONTEXT_PRIMER_v7.md` — eval chain (+ `EVAL_MODE=wasm`, browser engine), queue architecture, remaining items updated
- `README.md` — local engine toggle, `EVAL_MODE=wasm` + `SCT_WASM_ENGINE=1`, queue, licence pointer
- `docs/SCT_Пояснювальна_записка.docx` + `.pdf` — architecture/metrics sections updated (queue, WASM engine, annotations, new numbers); sequence/deployment diagrams updated if they show waitUntil

**Acceptance criteria:**
- [ ] Fresh run: `npm run typecheck` exit 0; `npm test` 0 failures with total >= 115 + all tests added in phases 1–7 (print count); `npm run build` exit 0; `npm run test:e2e` exit 0.
- [ ] `axe_audit.spec.py` 0 critical/serious; `mobile-overflow.spec.py` overflow=0; `a11y.spec.py`, `p1_features.spec.py`, `local_engine.spec.py`, `board_annotations.spec.py` all exit 0.
- [ ] `perf-qr01.mjs` within_5s true (print ms); `perf-qr02.mjs` p95 <= 3000 ms (print p50/p95).
- [ ] Diff hygiene: grep of lines added since baseline (`repo-state.sh added-lines`) finds 0 `console.log`/`debugger` in `src/` and 0 new `TODO`/`FIXME`.
- [ ] `VERIFICATION_SUMMARY.md`, `plans/CONTEXT_PRIMER_v7.md` and `README.md` each contain the new test count, the bench match %, the stress result and the words `EVAL_MODE=wasm` and `analysis_job` (grep evidence).
- [ ] `.docx` and `.pdf` modified times are newer than the run start; extracting text from the .pdf shows `analysis_job` (or the Ukrainian queue description) and `WebAssembly`/`WASM`, plus the new test count; page count printed.
- [ ] Final `git status --short` and `git diff --stat` printed; no commits made (`git log -1` still `b2dda2e` unless the user asked).

**Mandatory commands:**
- `npm run typecheck`
- `npm test`
- `npm run build`
- `npm run test:e2e`
- `python tests/e2e/axe_audit.spec.py`
- `python tests/e2e/mobile-overflow.spec.py`
- `python tests/e2e/a11y.spec.py`
- `python tests/e2e/p1_features.spec.py`
- `node scripts/perf-qr01.mjs`
- `node scripts/perf-qr02.mjs`
- `npm run stress:imports`

**Evidence required:**
- every command's last lines + exit code
- polish sub-pass paragraphs
- grep evidence for docs
- pdf text grep + page count
- git diff --stat

**Dependencies:** 1, 2, 3, 4, 5, 6, 7

