SUPERGOAL_PHASE_START
Phase: 7b of 11 — PGN puzzle book import (inserted)
Task: Import `[SetUp "1"]` + `[FEN]` PGN puzzle books into the shared puzzle/review flow without leaking solutions or breaking owner isolation.
Mandatory commands: npm run typecheck; npm test; npm run build
Acceptance criteria: 6
Evidence required: book import counts; duplicate re-import counts; `/due` membership; foreign-owner 403; invalid FEN/move counts; UI import transcript
Depends on phases: 1, 2, 7

## Why

Analysis-generated puzzles only cover a player's own mistakes. A player must be able to load an external PGN puzzle book (one FEN + solution line per record) and practise it through the same SM-2 schedule, while the server keeps the solution hidden until an attempt.

## Deliverables

- `src/shared/puzzle-book.ts` — multi-PGN split, header parsing, FEN/move validation, title/theme/difficulty derivation, dedupe hash.
- `src/worker/routes/puzzles.ts` — `POST /api/puzzles/import-book`, owner-scoped dedupe, `origin='book'`, inclusion in `/due`, `/schedule`, `/attempt` with `kind='answer'`.
- `src/worker/db/schema.ts` — nullable `classification_id`, `owner_id`, `origin`, `source_pgn_hash`, `title`, `theme`, `solution_line`; book dedupe index.
- `src/app/components/ImportPanel.tsx` — «Книга вправ (PGN)» mode, sample book, result summary.
- `src/app/components/PuzzlesPanel.tsx` — book title/theme metadata and error retry.
- `tests/api.test.ts` — import/dedupe/due/solve/invalid/cross-user tests.
- `tests/e2e/puzzle.spec.py` — import a one-puzzle book and solve it in the UI.

## Work

1. Split the uploaded PGN into records; require `[SetUp "1"]` and a parseable `[FEN]`.
2. Resolve the solution from the mainline, falling back to `[Solution]`; the first move is the checked answer, the rest is stored as `solution_line`.
3. Validate every move against `chess.js` from the FEN; count invalid records instead of aborting the whole book.
4. Derive `title` from `[Event]` (fallback «Вправа N»), `theme` from `[Theme]`, `difficulty` from `[Level]` clamped to 1–4.
5. Dedupe per owner on `(fen_norm, first_move_uci)`; re-importing the same book yields `duplicates_count` and no new rows.
6. Include book puzzles in `/api/puzzles/due`, `/schedule`, and `/attempt`; never return `correct_move` or `solution_line` before an attempt.
7. UI: add the book mode, sample, import summary, and navigation to «Вправи».

## Acceptance criteria

1. A valid book with N records imports N puzzles with `imported_count = N`, `invalid_count = 0`.
2. Re-importing the same book yields `imported_count = 0` and `duplicates_count = N`.
3. A book record with an invalid/missing FEN or illegal first move is skipped and counted in `invalid_count`; the remaining records still import.
4. Imported book puzzles appear in `/api/puzzles/due` for the owner and can be solved through `/attempt`, scheduling the next review.
5. `GET /api/puzzles` and `/due` never expose `correct_move`/`solution_line`; a foreign user cannot read or attempt the book puzzles (403) and cannot change their schedule.
6. `npm run typecheck`, `npm test`, `npm run build` pass; the UI import path is covered by an E2E journey.

## Test plan

- API: import 3 valid records; re-import; invalid FEN; illegal move; due membership; solve and verify schedule; cross-user attempt 403; response bodies checked for solution fields.
- E2E: import one `Ra8#` book, open «Вправи», play `a1→a8`, assert «Блискуче!».

## Out of scope

- Multi-move solution checking (only the first move is graded).
- Multiple accepted answers.
- ZIP/Chessable archives and automatic theme detection.

## Evidence

Print import/duplicate/invalid counts, due membership, cross-user statuses, and the E2E transcript.
