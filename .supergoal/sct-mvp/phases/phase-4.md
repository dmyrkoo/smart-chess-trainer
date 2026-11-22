SUPERGOAL_PHASE_START
Phase: 4 of 8 — FEN analysis (UC-02)
Task: Implement standalone FEN position analysis with eval display
Mandatory commands: bun run typecheck
Acceptance criteria: 5
Evidence required: API response for valid/invalid FEN, cached FEN reuse, board display with eval, typecheck pass
Depends on phases: 3

## Work description

### API endpoint
Add `POST /api/positions/analyze` to worker:
- Accept JSON: `{ fen: string }`
- Validate FEN length ≤ 255 chars
- Validate FEN with chess.js: `new Chess(fen)` — if throws, return 400
- Normalize FEN (strip halfmove/fullmove counters for caching)
- Check position_eval table for existing fen_norm record
  - If found with status='evaluated': return cached result
  - If not found: evaluate with demo adapter, insert record, return result
- Response: `{ fen, score_cp, best_move, depth, cached: boolean }`

### UI
Add "Аналіз позиції" section to the app:
- FEN input field with validation feedback
- "Аналізувати" button
- Result display:
  - Board component showing the FEN position
  - Eval bar (vertical bar showing advantage, like lichess)
  - Score in centipawns
  - Best move highlighted on board
- Error state for invalid FEN

### Acceptance criteria
1. POST /api/positions/analyze accepts FEN string ≤ 255 chars
2. Invalid FEN returns 400 with validation error
3. Valid FEN is evaluated using the same eval adapter as UC-03
4. Result shows centipawn score, best move suggestion, position on board
5. Cached position_eval is reused if same fen_norm already exists

[Agent will print SUPERGOAL_PHASE_VERIFY and SUPERGOAL_PHASE_DONE here during execution]
