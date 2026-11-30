SUPERGOAL_PHASE_START
Phase: 3 of 8 — In-Worker opt-in WASM engine
Task: Offline deep engine inside the Cloudflare Worker for local/dev use, without changing the default deploy bundle.
Type: brownfield
Mandatory commands: npm run typecheck, npm test, npm run build, SCT_WASM_ENGINE=1 npm run build (size report, then default build again)
Acceptance criteria: 7
Evidence required: grep output (0 matches), new test names + npm test summary, curl JSON from wasm dev run, default vs flagged size table
Depends on phases: 1

## Why

Offline deep engine inside the Cloudflare Worker for local/dev use, without changing the default deploy bundle.

## Deliverables

- `src/worker/engine/wasm-stockfish.ts` — loads Stockfish from a static `.wasm` import (WebAssembly.Module) with an `instantiateWasm` override; no SharedArrayBuffer, no `fs`, no `new Worker`
- `src/shared/eval-adapter.ts` — new `EVAL_MODE=wasm` branch: wasm Stockfish (`source: 'stockfish'`) → minimax fallback; `static`/`live` paths unchanged
- Build flag `SCT_WASM_ENGINE=1` (vite `define`) so the default build tree-shakes the engine out
- `src/worker/types.ts` — env typing for the new mode
- Tests proving the fallback and unchanged static determinism

## Work

- Study how the engine's Emscripten glue initialises (Module factory, `instantiateWasm`, `print`/`postMessage` hooks). In workerd there is no Worker/fs/XHR: feed the precompiled `WebAssembly.Module` from `import sfWasm from '<path>/stockfish.wasm'` through `instantiateWasm`, capture stdout lines via `print`, send commands via the glue's command API. If the glue is only usable as a Web Worker script, wrap it by providing a minimal `self`/`postMessage` shim in module scope — never edit the GPL file itself; if a wrapper copy is unavoidable, keep it a separate file with the GPL header intact and list it in THIRD_PARTY_NOTICES.md.
- Gate: `const WASM_ENABLED = import.meta.env.SCT_WASM_ENGINE === '1'` (or `define: {__SCT_WASM__: ...}`) and dynamic `import()` behind it so the default build contains no engine code or `.wasm` (cloudflare vite plugin + freebuff `deploy.json` only upload `index.js`).
- `evaluatePositionAsync`: when `EVAL_MODE === 'wasm'` and the engine is compiled in, run `go depth 12` (configurable `WASM_DEPTH`, default 12, with a time cap) → `toEvalResult` → on any error/timeout fall back to `evaluatePosition(fen, depth)` minimax. When `EVAL_MODE==='wasm'` but the build lacks the engine, log once and use minimax.
- Unit tests: injectable engine interface (`EngineLike`) so tests can pass a failing fake and assert minimax fallback with `source: 'minimax'`; existing static tests untouched.
- Manual verification: `SCT_WASM_ENGINE=1` dev run with `EVAL_MODE=wasm` (via `.dev.vars` or wrangler vars — do not change the committed default `vars`) and hit the existing position-eval endpoint with curl.
- Size report: run `SCT_WASM_ENGINE=1 npm run build`, print raw + gzip sizes of `dist/chess/index.js` and the `.wasm` module, compare to Workers limits (free 3 MB gzip, paid 10 MB gzip), then run the default build again so `dist/` ends in default state.

## Acceptance criteria (all must pass — verify each in transcript)

- `grep -nE "SharedArrayBuffer|from 'fs'|require\('fs'\)|new Worker" src/worker src/shared` returns 0 matches.
- `EvalResult.source` type is still exactly `'lichess' | 'stockfish' | 'minimax'` (grep of `src/shared/eval-adapter.ts` shows the unchanged union) and typecheck = 0.
- New unit test: with `EVAL_MODE=wasm` and a fake engine that throws/times out, `evaluatePositionAsync` returns `source: 'minimax'` with a legal best move; with a fake engine returning `info depth 12 score cp 35 pv e2e4` + `bestmove e2e4`, it returns `{source:'stockfish', depth:12, best_move:'e2e4'}` (field names per existing EvalResult).
- All pre-existing tests pass unchanged (no edits to existing assertions) and `npm test` count >= previous phase.
- Under a `SCT_WASM_ENGINE=1` dev server with `EVAL_MODE=wasm`, a curl to the position evaluation endpoint for a non-book middlegame FEN returns `source: 'stockfish'`, `depth >= 12`, and a best move that chess.js accepts (print curl JSON).
- Default `npm run build`: `find dist/chess -name '*.wasm'` = 0 files and `dist/chess/index.js` size within ±2% of 271.88 kB (print exact bytes).
- Flagged build size table printed (raw + gzip for index.js and .wasm, total gzip) with an explicit PASS/FAIL against 3 MB (free) and 10 MB (paid); result recorded in `VERIFICATION_SUMMARY.md` draft notes or `docs/bench/`.

## Mandatory commands (run each, surface last ~10 lines + exit code)

- npm run typecheck
- npm test
- npm run build
- SCT_WASM_ENGINE=1 npm run build (size report, then default build again)

## Evidence required in transcript

- grep output (0 matches)
- new test names + npm test summary
- curl JSON from wasm dev run
- default vs flagged size table

## Notes

This is the highest-feasibility-risk phase. If after the 3-strike protocol the glue genuinely cannot run in workerd, FAILURE_HANDOFF must include the exact error, what shims were tried, and propose the fallback (browser-only engine + bridge) — do not fake a stockfish result. Miniflare does not enforce CPU limits; production free plan does (~10 ms CPU), which is why this mode is opt-in/dev only — state that in docs.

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
