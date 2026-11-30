SUPERGOAL_PHASE_START
Phase: 1 of 8 — Engine assets and UCI core
Task: Every later engine feature (browser worker, in-Worker opt-in, benchmark) needs a pinned GPL-isolated Stockfish build and a tested UCI parser.
Type: brownfield
Mandatory commands: npm run typecheck, npm test, npm run build, node scripts/copy-engine.mjs, node scripts/engine-node.mjs "<startpos FEN>" 14
Acceptance criteria: 8
Evidence required: npm ls stockfish output, copy-engine output with sizes, git check-ignore exit code, uci test names list, npm test summary line (tests/pass/fail), engine-node JSON line
Depends on phases: none

## Why

Every later engine feature (browser worker, in-Worker opt-in, benchmark) needs a pinned GPL-isolated Stockfish build and a tested UCI parser.

## Deliverables

- `package.json` — `stockfish` added as an exact-pinned dependency (single-threaded lite NNUE build, no SharedArrayBuffer)
- `scripts/copy-engine.mjs` — copies the engine `.js` + `.wasm` into `public/engine/` (wired into `dev` and `build` npm scripts)
- `.gitignore` — `public/engine/` ignored (binaries are not committed)
- `THIRD_PARTY_NOTICES.md` — Stockfish GPL-3 notice, exact version, upstream source URLs, statement that SCT code is a separate work
- `src/shared/uci.ts` — pure UCI line parser + White-POV EvalResult mapper
- `tests/uci.test.ts` — unit tests, added to the `npm test` script
- `scripts/engine-node.mjs` — Node harness: `node scripts/engine-node.mjs <fen> <depth>` prints one JSON line

## Work

- Inspect the `stockfish` npm package (latest stable, e.g. 17.1.x) and pick the single-threaded lite build (`*-lite-single*`). Confirm by grep that it does not require `SharedArrayBuffer`/`crossOriginIsolated`. If the lite-single build is missing, use the smallest single-threaded wasm build available and record why.
- Install with exact version (`npm install stockfish@<x.y.z> --save-exact`); bun.lock may also need updating if the project uses bun — keep both lockfiles consistent with what exists.
- Write `scripts/copy-engine.mjs` (pure Node fs/path, idempotent, prints copied file sizes) producing stable names `public/engine/stockfish.js` and `public/engine/stockfish.wasm` (patch the wasm filename lookup only via the engine's documented `locateFile`/URL-hash mechanism, never by editing the GPL source). Wire it so `npm run dev` and `npm run build` run it first (e.g. `"dev": "node scripts/copy-engine.mjs && vite --host 0.0.0.0"`).
- Write `src/shared/uci.ts`: `parseInfoLine(line)` → `{depth, seldepth?, scoreCp?, mate?, pv: string[], multipv, bound?: 'lower'|'upper'} | null`; `parseBestMove(line)` → `{best: string|null, ponder?: string} | null`; `toEvalResult(fen, info, best)` → `EvalResult` with score in White POV (negate when black to move) and mate mapped to the same convention the existing minimax uses (inspect `evaluatePosition`/`minimaxAlphaBeta` mate scores in `src/shared/eval-adapter.ts` and match sign/magnitude), `source: 'stockfish'`. Validate best move format `[a-h][1-8][a-h][1-8][qrbn]?`.
- Write `scripts/engine-node.mjs` that loads the same engine build in Node (the package supports Node), sends `uci`/`isready`/`position fen`/`go depth N`, parses via the same logic (import `src/shared/uci.ts` — Node 26 strips types — or duplicate minimal parsing if import fails, documenting why), validates bestmove with chess.js, prints `{fen, depth, best, scoreCp, mate, ms}` and exits.
- Write THIRD_PARTY_NOTICES.md and add a one-line pointer in README.md.

## Acceptance criteria (all must pass — verify each in transcript)

- `npm ls stockfish` prints exactly one pinned version (no `^`/`~` in package.json) and THIRD_PARTY_NOTICES.md names that same version, the GPL-3.0 licence and the upstream source URL.
- `node scripts/copy-engine.mjs` exits 0 and `public/engine/stockfish.js` + `public/engine/stockfish.wasm` exist afterwards (sizes printed); running it twice is idempotent (exit 0 both times).
- `git check-ignore public/engine/stockfish.wasm` exits 0 (binary not tracked).
- `grep -c SharedArrayBuffer public/engine/stockfish.js` evidence plus explanation shows the chosen build runs without cross-origin isolation (no COOP/COEP headers added anywhere: `grep -rn "Cross-Origin-Embedder-Policy" src` = 0 matches).
- `tests/uci.test.ts` contains >= 10 tests covering: cp score, positive mate, negative mate, black-to-move sign flip, lowerbound/upperbound lines ignored, multipv>1 ignored, malformed line → null, `bestmove (none)` → best null, promotion move `e7e8q`, info line without score → null score.
- `npm test` passes with total test count >= 125 and 0 failures (uci tests included in the npm test script).
- `node scripts/engine-node.mjs "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1" 14` prints JSON with `depth >= 14` and a `best` that chess.js accepts as legal, in < 30 s.
- `npm run typecheck` exits 0 and `npm run build` exits 0.

## Mandatory commands (run each, surface last ~10 lines + exit code)

- npm run typecheck
- npm test
- npm run build
- node scripts/copy-engine.mjs
- node scripts/engine-node.mjs "<startpos FEN>" 14

## Evidence required in transcript

- npm ls stockfish output
- copy-engine output with sizes
- git check-ignore exit code
- uci test names list
- npm test summary line (tests/pass/fail)
- engine-node JSON line

## Notes

If Node cannot load the browser-oriented build, check the package README for the Node entry (`require('stockfish')` / CLI). The Node harness must use the SAME .wasm file as the browser so the Phase 4 benchmark is representative.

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
