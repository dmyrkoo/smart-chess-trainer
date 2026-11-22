SUPERGOAL_PHASE_START
Phase: 1 of 8 — Database schema and auth refactor
Task: Create D1 schema with 8 SCT domain tables and refactor auth middleware for role-based access
Mandatory commands: bun run typecheck
Acceptance criteria: 7
Evidence required: schema SQL output, typecheck pass, shared types file content
Depends on phases: none

## Work description

Replace the existing Rook D1 schema (players, games tables) with the SCT domain model. Create all 8 tables in the `initialize()` function in `src/worker/index.ts`.

### Tables to create

1. **users** — id TEXT PK, name TEXT, role TEXT CHECK ('player','trainer','admin'), token_hash TEXT UNIQUE, sub TEXT, expires_at INTEGER, created_at INTEGER
2. **trainer_student** — trainer_id TEXT, student_id TEXT, assigned_at INTEGER, expires_at INTEGER, PRIMARY KEY (trainer_id, student_id, assigned_at), FK to users
3. **game** — id TEXT PK, owner_id TEXT FK users, pgn TEXT, owner_color TEXT CHECK ('w','b'), status TEXT CHECK ('importing','analyzing','complete','failed'), move_count INTEGER, pgn_hash TEXT, created_at INTEGER, UNIQUE(owner_id, pgn_hash)
4. **game_move** — id TEXT PK, game_id TEXT FK game ON DELETE CASCADE, half_move INTEGER, san TEXT, uci TEXT, position_before_id TEXT FK position_eval, position_after_id TEXT FK position_eval, created_at INTEGER
5. **position_eval** — position_id TEXT PK, fen_norm TEXT UNIQUE, zobrist_hash INTEGER, eval_cp INTEGER, best_move TEXT, depth INTEGER, status TEXT CHECK ('pending','evaluated','failed'), evaluated_at INTEGER
6. **move_classification** — id TEXT PK, game_move_id TEXT FK game_move ON DELETE CASCADE UNIQUE, category TEXT CHECK ('blunder','mistake','inaccuracy','good','excellent','book'), eval_loss INTEGER, created_at INTEGER
7. **puzzle** — id TEXT PK, classification_id TEXT FK move_classification UNIQUE, fen TEXT, correct_move TEXT, difficulty INTEGER, created_at INTEGER
8. **puzzle_attempt** — id TEXT PK, puzzle_id TEXT FK puzzle ON DELETE CASCADE, user_id TEXT FK users, answer TEXT, is_correct INTEGER, next_review_at INTEGER, attempt_at INTEGER

### Indexes
- CREATE INDEX idx_position_zobrist ON position_eval(zobrist_hash)
- CREATE INDEX idx_game_owner ON game(owner_id, created_at)
- CREATE INDEX idx_game_move_game ON game_move(game_id, half_move)
- CREATE INDEX idx_puzzle_classification ON puzzle(classification_id)
- CREATE INDEX idx_puzzle_attempt_user ON puzzle_attempt(user_id, next_review_at)

### Auth refactor
- Refactor the session middleware to work with the new `users` table
- Keep the existing guest cookie mechanism but add `role` to the session
- Export Session type with `role` field from shared types
- Freebuff auth integration remains the same

### Shared types
Create `src/shared/sct-types.ts` with TypeScript interfaces matching all 8 tables:
- User, TrainerStudent, Game, GameMove, PositionEval, MoveClassification, Puzzle, PuzzleAttempt
- GameStatus, MoveCategory, EvalStatus union types

### Acceptance criteria
1. D1 schema creates all 8 tables: users, trainer_student, game, game_move, position_eval, move_classification, puzzle, puzzle_attempt
2. users table has role column with CHECK constraint ('player', 'trainer', 'admin')
3. trainer_student has composite PK (trainer_id, student_id, assigned_at)
4. position_eval has fen_norm as UNIQUE alternate key and zobrist_hash index
5. Session middleware sets player with role from D1
6. `bun run typecheck` passes
7. Shared types exported from src/shared/sct-types.ts match table shapes

[Agent will print SUPERGOAL_PHASE_VERIFY and SUPERGOAL_PHASE_DONE here during execution]
