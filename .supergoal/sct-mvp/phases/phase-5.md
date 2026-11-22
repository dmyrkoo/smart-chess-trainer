SUPERGOAL_PHASE_START
Phase: 5 of 8 — Puzzle generation (UC-04)
Task: Generate tactical puzzles from classified blunders and mistakes
Mandatory commands: bun run typecheck
Acceptance criteria: 5
Evidence required: puzzle records created after analysis, UNIQUE constraint enforced, puzzle count in game summary, typecheck pass
Depends on phases: 3

## Work description

### Puzzle generation logic (`src/shared/puzzle-generator.ts`)
After move classification (triggered at end of Phase 3 flow):
- Query move_classifications with category IN ('blunder', 'mistake') for the game
- For each classification:
  - Get the position_before FEN from the game_move
  - Get the best_move from the position_eval of position_before
  - Determine "tactical suitability":
    - Skip if fewer than 4 pieces on board (simple endgame)
    - Skip if only kings + pawns (not tactical)
    - Skip if the best_move is a forced capture (recapture) — optional for prototype
  - Create puzzle record:
    - classification_id (UNIQUE constraint)
    - fen: position_before FEN
    - correct_move: best_move from eval (UCI notation)
    - difficulty: based on eval_loss magnitude (higher loss = easier to spot)

### Integration
- Call puzzle generation at end of the analysis flow in worker
- After classification → generatePuzzles(game_id, db)
- Update game summary to include puzzle_count

### API
- GET /api/games/:id/puzzles — list puzzles for a game
- Returns puzzle with FEN, difficulty, solve status (from puzzle_attempt if exists)

### UI
- In game analysis view, show "Вправи (N)" section
- List puzzles with difficulty indicator and solve status
- Click to open puzzle in Phase 6's solving view

### Acceptance criteria
1. After classification, blunders and mistakes generate puzzle records
2. puzzle record references classification_id, stores FEN, correct_move (UCI), difficulty
3. UNIQUE(classification_id) enforced — one puzzle per classification per cycle
4. Only "tactically suitable" positions generate puzzles (not endgame king+pawn, not forced)
5. Puzzle count shown in game analysis summary

[Agent will print SUPERGOAL_PHASE_VERIFY and SUPERGOAL_PHASE_DONE here during execution]
