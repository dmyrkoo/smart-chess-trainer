---
name: chess
description: Work with chess data and the Smart Chess Trainer (SCT) codebase — PGN/FEN parsing, puzzle import, UCI validation, classification, spaced repetition, and dataset/licence checks. Use when the task mentions chess, PGN, FEN, puzzles, tactics, openings, ECO, Stockfish/Minimax eval, or SCT.
---

# Chess skill (SCT)

Use this when working with chess data or the SCT app. Keep user-facing copy Ukrainian.

## 1. Core invariants (do not break)
- **Board/legality:** all moves validated with `chess.js` v1.4.0. Never trust raw UCI.
- **FEN normalization:** strip halfmove/fullmove counters for dedupe (`normalizeFen`).
- **PGN import:** `splitMultiPgn` → per-game `SetUp`/`FEN` validation → mainline or `Solution`.
- **Puzzle answer:** first move of the solution line is the graded answer; UCI format `[a-h][1-8][a-h][1-8][qrbn]?`.
- **Classification:** `book` only when `halfMove <= 5` AND `evalLoss <= inaccuracy` (D-06 fix). Thresholds: blunder >200, mistake >100, inaccuracy >50.
- **Repetition:** Leitner `[1,3,7,14,30]` days; SM-2 EF floor 1.3. Bucket: past=overdue, exact +1 day=tomorrow (D-08 fix).
- **Security:** every puzzle mutation resolves `puzzle → classification → move → game` and checks `canAccessGame`. `correct_move` never in GET/due; only after a recorded attempt.

## 2. Key files
| Concern | File |
|---|---|
| Types/thresholds | `src/shared/sct-types.ts` |
| PGN parsing | `src/shared/pgn-parser.ts` |
| Puzzle book import | `src/shared/puzzle-book.ts` |
| Classification | `src/shared/classifier.ts` |
| Repetition | `src/shared/repetition.ts` |
| Eval adapter | `src/shared/eval-adapter.ts` |
| Worker routes | `src/worker/routes/{games,puzzles,positions,trainer}.ts` |
| Schema/migrations | `src/worker/db/schema.ts` |
| API tests | `tests/api.test.ts` |
| Unit tests | `tests/sct.test.ts` |

## 3. Dataset handling
- **First choice:** local library (see `docs/CHESS_PUZZLE_INVENTORY.md`) — `(DSQÍ) Preventing Blunders…`, `Four Knights`, `1001 Endgame`.
- **Second choice:** Lichess puzzle DB (CC0) per `docs/CHESS_DATASETS.md`.
- **Licence gate:** CC0/MIT/Apache = safe; GPL = do not copy into SCT; personal study files = do not commit wholesale.
- **Import:** `node scripts/import-study.mjs <file.pgn>`; verify via `GET /api/puzzles/due`.

## 4. Verification commands
```bash
npm run typecheck
npm test
npm run build
node scripts/perf-qr01.mjs   # QR-01 ≤ 5s
node scripts/perf-qr02.mjs   # QR-02 ≤ 3s
```

## 5. Common pitfalls
- Do not label early moves `book` just because `halfMove <= 5` (hides blunders).
- Do not return `correct_move` before an attempt (answer leak).
- Do not use `pe_after.best_move` for "best move" in review — use `pe_before.best_move`.
- Do not use `Math.floor` for day buckets (off-by-one at exact +1 day).
- Do not run `git reset`/`git checkout` — the worktree is the deliverable.