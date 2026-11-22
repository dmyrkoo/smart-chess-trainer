# THINKING — Smart Chess Trainer (SCT) on Rook

## Goals
Transform the existing Rook chess app into Smart Chess Trainer (SCT) — a coursework web application that analyzes chess games, generates tactical puzzles from mistakes, tracks spaced repetition, and shows training progress. Preserve the working React/TS + Cloudflare Workers + D1 stack, reuse Rook's Board/Piece/styles/auth components.

## Constraints
- **Stack**: React 19 + TypeScript + Vite + Cloudflare Workers (Hono) + D1 (SQLite). NOT Django/PostgreSQL — but map the same domain model.
- **Language**: UI and docs in Ukrainian.
- **IDs**: Preserve FR-xx and UC-xx identifiers from coursework labs.
- **Cloud Eval**: No real API → deterministic demo adapter. Mark clearly in UI.
- **Existing code**: Board.tsx, Piece.tsx, styles.css, auth — reuse. App.tsx, worker/index.ts — rewrite for SCT domain.
- **D1 schema**: Adapt the 8 domain tables (users, trainer_student, game, game_move, position_eval, move_classification, puzzle, puzzle_attempt) from MySQL → D1 SQLite migrations.
- **chess.js**: Already a dependency. Use for PGN parsing, move validation, FEN extraction.

## Risks
1. **D1 ≠ PostgreSQL schema gaps** — D1 is SQLite-based. No native UUID type, no ENUM. Mitigate: use TEXT for UUIDs, CHECK constraints for enums, INTEGER for booleans.
2. **Demo eval adapter fidelity** — Deterministic analysis may produce unconvincing results. Mitigate: Use centipawn-like scores based on material count + simple positional factors (similar to existing computer.ts). Classify moves by delta. Mark as "Демонстраційний аналіз" in UI.
3. **Scope creep** — 8 UCs is a lot. Mitigate: Phase-gate each UC, verify independently. Keep the UI minimal but complete.

## Dependencies
- Phase 1 (schema + auth) must come first — everything depends on DB tables and user sessions.
- Phase 2 (PGN import UC-01) depends on Phase 1.
- Phase 3 (Eval + classification UC-03) depends on Phase 2 (needs game_move records).
- Phase 4 (FEN analysis UC-02) can run after Phase 3 (reuses eval engine).
- Phase 5 (Puzzle generation UC-04) depends on Phase 3 (needs classifications).
- Phase 6 (Puzzle solving + repetition UC-05, UC-06) depends on Phase 5.
- Phase 7 (Trainer progress UC-07, access control UC-08) depends on Phase 1.
- Phase 8 (Polish & Harden) is last.

## Open Questions (assumed for prototype)
- **Classification thresholds**: blunder (> 200 cp loss), mistake (100–200 cp), inaccuracy (50–100 cp), good (< 50 cp). Marked as configurable.
- **Spaced repetition intervals**: [1, 3, 7, 14, 30] days. Simplified Leitner.
- **Puzzle acceptance**: UCI move must match the best engine move for the position.
- **Trainer metrics**: accuracy %, games analyzed count, puzzles solved/total, improvement trend.
- **Access denial log**: stored in-memory or simple D1 table.

## Tools/Skills relied on
- chess.js — PGN parsing, FEN extraction, move history
- Existing Rook Board/Piece components — game review UI
- Vite + @cloudflare/vite-plugin — build/dev
- Hono — HTTP routing
- D1 — database

## Best Practices Applied
- Shared types between worker and app (src/shared/)
- Server-validated moves and game state
- Deterministic demo adapter clearly separated from future real API
- Ukrainian UI copy, sentence case
