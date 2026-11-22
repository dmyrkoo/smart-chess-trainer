# ROADMAP — Smart Chess Trainer (SCT)

**Task**: Transform existing Rook chess app into SCT coursework web application with PGN import, game analysis, puzzle generation, spaced repetition, and trainer progress views.

**Stack**: React 19 / TypeScript / Vite / Cloudflare Workers (Hono) / D1 / chess.js

**Classification**: `brownfield`, `refactor`, `ui`

---

## Phase 1 — Database schema and auth refactor
**Why**: Everything depends on the SCT domain tables and role-based identity.
**Deliverables**: D1 migration with 8 tables, updated auth middleware supporting roles (player/trainer/admin), shared TypeScript types.
**Acceptance criteria** (7):
1. D1 schema creates all 8 tables: users, trainer_student, game, game_move, position_eval, move_classification, puzzle, puzzle_attempt
2. users table has role column with CHECK constraint ('player', 'trainer', 'admin')
3. trainer_student has composite PK (trainer_id, student_id, assigned_at)
4. position_eval has fen_norm as UNIQUE alternate key and zobrist_hash index
5. Session middleware sets player with role from D1
6. `bun run typecheck` passes
7. Shared types exported from src/shared/sct-types.ts match table shapes

**Mandatory commands**: `bun run typecheck`
**Dependencies**: none

---

## Phase 2 — PGN import (UC-01, FR-01/03/04/08/10)
**Why**: The core entry point — users import their games for analysis.
**Deliverables**: PGN upload API endpoint, PGN parsing with chess.js, game + game_move records in D1, duplicate detection, status tracking, import UI.
**Acceptance criteria** (8):
1. POST /api/games/import accepts PGN text + owner color, returns game record with status
2. PGN is validated via chess.js; invalid PGN returns 400 with field + reason
3. Duplicate PGN within same owner returns 409 with explanation
4. game record stores PGN, status ('importing', 'analyzing', 'complete', 'failed'), move count
5. game_move records created for each half-move with position_before_id and position_after_id
6. position_eval records created for each unique FEN (initially status='pending')
7. Import completes ≤ 5 seconds (QR-01) for a standard game (~80 half-moves)
8. UI shows import form, file size limit (10MB), import progress/status

**Mandatory commands**: `bun run typecheck`
**Dependencies**: Phase 1

---

## Phase 3 — Position evaluation and move classification (UC-03, FR-05/06/07/09)
**Why**: The analysis engine that powers everything — eval positions, classify moves.
**Deliverables**: Demo eval adapter, batch position evaluation, move classification with categories, analysis status updates.
**Acceptance criteria** (7):
1. Demo eval adapter produces deterministic centipawn scores based on material + position
2. All positions for a game are evaluated and position_eval records updated with score + depth
3. Each move is classified by comparing before/after eval: blunder (>200cp), mistake (100-200), inaccuracy (50-100), good (<50)
4. move_classification records created with category, eval_loss, and position references
5. Game status updates to 'complete' when all positions evaluated and moves classified
6. If evaluation fails, game status is 'failed' with partial data preserved
7. UI badge "Демонстраційний аналіз" visible when demo adapter is in use

**Mandatory commands**: `bun run typecheck`
**Dependencies**: Phase 2

---

## Phase 4 — FEN analysis (UC-02, FR-02)
**Why**: Allow standalone position analysis without importing full game.
**Deliverables**: FEN input form, single position evaluation, result display with eval bar.
**Acceptance criteria** (5):
1. POST /api/positions/analyze accepts FEN string ≤ 255 chars
2. Invalid FEN returns 400 with validation error
3. Valid FEN is evaluated using the same eval adapter as UC-03
4. Result shows centipawn score, best move suggestion, position on board
5. Cached position_eval is reused if same fen_norm already exists

**Mandatory commands**: `bun run typecheck`
**Dependencies**: Phase 3

---

## Phase 5 — Puzzle generation (UC-04, FR-09)
**Why**: Tactical puzzles are the training output of analysis.
**Deliverables**: Puzzle generation from classified blunders/mistakes, puzzle records in D1.
**Acceptance criteria** (5):
1. After classification, blunders and mistakes generate puzzle records
2. puzzle record references classification_id, stores FEN, correct_move (UCI), difficulty
3. UNIQUE(classification_id) enforced — one puzzle per classification per cycle
4. Only "tactically suitable" positions generate puzzles (not endgame king+pawn, not forced)
5. Puzzle count shown in game analysis summary

**Mandatory commands**: `bun run typecheck`
**Dependencies**: Phase 3

---

## Phase 6 — Puzzle solving and spaced repetition (UC-05/06, FR-10/11/12/13)
**Why**: The training loop — solve puzzles, record attempts, schedule reviews.
**Deliverables**: Puzzle solving UI with board, attempt recording, repetition scheduling, review calendar.
**Acceptance criteria** (8):
1. Puzzle view shows position on Board component with "Знайдіть найкращий хід" prompt
2. Player submits move in UCI format (click source → destination on board)
3. Correct answer: puzzle_attempt recorded with is_correct=true, next review scheduled
4. Wrong answer: attempt recorded, correct move shown with explanation
5. Spaced repetition intervals: [1, 3, 7, 14, 30] days (simplified Leitner)
6. Review calendar view (UC-06) shows active puzzles grouped by next review date
7. puzzle_attempt history (0..*) is preserved for each puzzle
8. GET /api/puzzles/due returns puzzles due for review today

**Mandatory commands**: `bun run typecheck`
**Dependencies**: Phase 5

---

## Phase 7 — Trainer progress and access control (UC-07/08, FR-14/15)
**Why**: Multi-role access and trainer dashboard complete the stakeholder model.
**Deliverables**: Trainer-student linking, progress dashboard, role-based access control, denial logging.
**Acceptance criteria** (7):
1. POST /api/trainer/link creates trainer_student record with time bounds
2. GET /api/trainer/students/:id/progress returns stats for a linked student within allowed period
3. Trainer dashboard shows accuracy %, games count, puzzles solved/total per student (QR-02 ≤ 3s)
4. UC-08: API endpoints check role + relationship before granting access
5. Access denied returns 403 with reason; denial attempt logged
6. Players cannot access other players' data; trainers only see linked students
7. trainer_student.assigned_at + expiry defines the access window

**Mandatory commands**: `bun run typecheck`
**Dependencies**: Phase 1

---

## Phase 8 — Polish and harden
**Why**: Edge cases, error states, documentation, and verification for coursework submission.
**Deliverables**: Error handling, loading states, empty states, Ukrainian copy review, README with run/test commands, demo data seeding.
**Acceptance criteria** (10):
1. All error responses include field + reason in Ukrainian
2. Loading states shown during import, analysis, puzzle loading
3. Empty states for: no games, no puzzles, no students
4. All UI copy is Ukrainian, sentence case
5. README.md updated with SCT description, run commands, test commands, demo data instructions
6. Demo seed script creates sample user, game with PGN, completed analysis, and puzzles
7. `bun run typecheck` passes with zero errors
8. `bun run build` succeeds
9. No console.log in production app code
10. FR and UC identifiers documented in code comments and README

**Mandatory commands**: `bun run typecheck`, `bun run build`
**Dependencies**: Phases 1–7
