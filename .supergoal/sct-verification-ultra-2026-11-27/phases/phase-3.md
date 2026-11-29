SUPERGOAL_PHASE_START
Phase: 3 of 9 — Chess conformance
Task: Prove chess rules, PGN/FEN handling, move classification, puzzle correctness, and evaluation sanity with a dedicated conformance suite.
Mandatory commands: npm run typecheck; npm test; npm run build
Acceptance criteria: 8
Evidence required: conformance test output, ≥40 assertion count, known-limitations note
Depends on phases: 1

## Why

The app can pass API tests while mis-grading a puzzle, mis-parsing a PGN, or mislabeling a blunder. This phase tests the chess domain directly.

## Deliverables

- `tests/chess-conformance.test.ts` — ≥ 40 assertions across PGN, FEN, rules, classification, puzzles, eval.
- `evidence/phase-3/conformance.log` — full test output.
- `evidence/phase-3/known-limitations.md` — first-move-only grading, no real Stockfish, etc.
- Fixes (if any) with a failing assertion first.

## Work

1. **PGN:** comments, NAGs, variations, multi-game input, headers, Unicode player names, black-to-move start, promotion, castling, en passant, checkmate/stalemate.
2. **FEN:** valid/invalid, side-to-move, castling rights, halfmove/fullmove counters, normalization (`fen_norm` = first four fields).
3. **Rules:** legal move generation, pinned pieces, checks, illegal moves, promotion choice, checkmate detection.
4. **Classification:** exact boundaries at 50/51, 100/101, 200/201 cp; `book` only for low-loss opening moves; early blunder never forced to `book`.
5. **Puzzles:** analysis-generated and book puzzles; first-move grading; solution hidden before attempt; attempt records and schedules.
6. **Eval sanity:** `EVAL_MODE=static` deterministic; minimax finds mate-in-1 and avoids hanging a queen in a simple fixture; source label matches `lichess|minimax|stockfish|unknown`.
7. Run the suite; if a gap is a real defect, fix it; if it is a product limitation, document it in `known-limitations.md` instead of expanding scope.

## Acceptance criteria

1. PGN conformance covers comments, NAGs, variations, multi-game, Unicode, promotion, castling, en passant, and black-to-move.
2. FEN conformance covers malformed input, side-to-move, castling rights, counters, and normalization.
3. Rules conformance covers pins, checks, illegal moves, promotion choice, and checkmate.
4. Classification boundaries are exact at 50/51, 100/101, and 200/201 cp.
5. `book` is allowed for a low-loss opening move and denied for an early blunder.
6. Puzzle conformance proves first-move grading, no pre-attempt solution leak, attempt recording, and scheduling for both puzzle origins.
7. Eval sanity proves deterministic static mode, a minimax mate-in-1/hanging-queen fixture, and correct source labels.
8. The suite has ≥ 40 assertions, all pass; any product limitation is documented in `known-limitations.md`.

## Test plan

- New file `tests/chess-conformance.test.ts` using `chess.js` and the shared classifier/eval modules.
- Use small, named fixtures; assert exact SAN/UCI and exact category strings.
- Keep network out: static eval mode; no Lichess calls.
- If a limitation is found, write the assertion as `skip` with a reason and record it in `known-limitations.md`.

## Out of scope

- Real Stockfish integration.
- Multi-move puzzle grading implementation (document only).
- Tablebase/endgame oracle.

## Evidence

Print the assertion count, pass/fail summary, the classification boundary table, and the known-limitations list.
