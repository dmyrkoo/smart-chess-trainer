SUPERGOAL_PHASE_START
Phase: 1 of 5 — Local Stockfish UCI Bridge
Task: Create zero-dependency Node UCI-to-HTTP bridge for local Stockfish .exe compatible with STOCKFISH_URL.
Mandatory commands: npm run typecheck && npm test
Acceptance criteria: 4
Evidence required: bridge script exists, health/eval check output against local Stockfish or mock UCI, typecheck=0, npm test=114+ pass
Depends on phases: none

## Work
- Create `scripts/local-stockfish-bridge.mjs` using Node built-ins (`node:http`, `node:child_process`, `node:url`).
- Accept `STOCKFISH_BIN` env var (defaulting to `C:\Users\dmytr\Documents\ChessBase\stockfish\stockfish\stockfish-windows-x86-64-universal.exe` if present, or CLI arg) and `PORT` (default `8765`).
- Expose `GET /eval?fen=<FEN>&depth=<D>` returning JSON `{ success: true, bestmove: "<uci>", evaluation: <pawns>, mate: <int|null>, depth: <D> }` matching `fetchStockfishEval` in `src/shared/eval-adapter.ts`.
- Expose `GET /health` returning `{ ok: true, engine }`.
- Handle invalid FEN/missing binary gracefully with `400`/`503` JSON (no crash, bounded timeout per request).

## Acceptance Criteria
1. `scripts/local-stockfish-bridge.mjs` exists and uses zero external npm dependencies.
2. `GET /eval?fen=...&depth=10` returns valid JSON parsable by `fetchStockfishEval` (`bestmove`, `evaluation`/`mate`, `depth`).
3. Missing/invalid `STOCKFISH_BIN` returns `503` JSON without crashing the process.
4. `npm run typecheck` exits 0 and `npm test` passes >= 114/114 tests.

[Agent will print SUPERGOAL_PHASE_VERIFY and SUPERGOAL_PHASE_DONE here during execution]
