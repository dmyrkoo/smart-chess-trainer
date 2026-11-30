SUPERGOAL_PHASE_START
Phase: 4 of 8 — Benchmark 100 Lichess positions
Task: Prove the WASM engine's strength quantitatively (>= 90% best-move match at depth >= 12).
Type: brownfield
Mandatory commands: npm run typecheck, npm test, npm run bench:engine
Acceptance criteria: 6
Evidence required: fixture validation line, band counts, bench JSON summary, report file head
Depends on phases: 1

## Why

Prove the WASM engine's strength quantitatively (>= 90% best-move match at depth >= 12).

## Deliverables

- `tests/fixtures/lichess-bench-100.json` — 100 CC0 Lichess puzzle positions with expected best move
- `scripts/bench-engine.mjs` — runs the Phase-1 Node harness engine over the fixture, prints a JSON summary
- `docs/bench/stockfish-wasm-bench.md` — results table (match %, depth, mean/p95 ms, engine version, machine note)
- `npm run bench:engine` script

## Work

- Build the fixture from the Lichess puzzle database (CC0). Acceptable sources in order: (1) the Lichess public puzzle API `https://lichess.org/api/puzzle/{id}` for known ids, (2) a small slice of the CC0 puzzle CSV if already available locally, (3) `https://lichess.org/api/puzzle/next` anonymous fetches. Respect rate limits (sequential, >= 1 s between requests, generic User-Agent, no personal data). Do not download the full ~250 MB dump.
- For each puzzle: apply the puzzle's first move (opponent move) to the given position to get the solver FEN; expected best = the second move in `Moves` (UCI). Record `{id, fen, best, rating, themes, source:'lichess-puzzle', license:'CC0'}`.
- Match rule: engine bestmove == expected; for `mateIn1` puzzles any move that gives immediate checkmate also counts (verify with chess.js). Document the rule in the report.
- Spread ratings: >= 20 positions each in <1500, 1500–2000, >2000.
- `bench-engine.mjs --depth 12` (default 12; also run 14 if time allows) reuses one engine process, `ucinewgame` between positions, records depth reached and ms; prints `{n, matched, matchPct, minDepth, meanMs, p95Ms, engineVersion}` and writes the markdown report.

## Acceptance criteria (all must pass — verify each in transcript)

- Fixture has exactly 100 entries; a validation step (in the bench script or a unit test) confirms every `fen` loads in chess.js and every `best` is legal in it — prints `valid=100/100`.
- Each of the 3 rating bands (<1500, 1500–2000, >2000) has >= 20 entries (printed counts).
- `npm run bench:engine` (depth 12) prints `matched >= 90` out of 100 and `minDepth >= 12`.
- `docs/bench/stockfish-wasm-bench.md` exists with match %, minDepth, mean and p95 ms per position, engine version, and the CC0 attribution line for Lichess puzzles.
- Benchmark is NOT part of `npm test` (npm test runtime stays within +20% of the previous phase run time; print both durations).
- `npm run typecheck` = 0, `npm test` all pass.

## Mandatory commands (run each, surface last ~10 lines + exit code)

- npm run typecheck
- npm test
- npm run bench:engine

## Evidence required in transcript

- fixture validation line
- band counts
- bench JSON summary
- report file head

## Notes

If the network is unavailable, stop with FAILURE_PROBE explaining it; do not fabricate fixture data or expected moves.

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
