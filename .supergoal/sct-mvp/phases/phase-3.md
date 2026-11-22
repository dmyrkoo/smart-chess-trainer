SUPERGOAL_PHASE_START
Phase: 3 of 8 — Position evaluation and move classification (UC-03)
Task: Build deterministic demo eval adapter, batch position evaluation, move classification engine
Mandatory commands: bun run typecheck
Acceptance criteria: 7
Evidence required: eval scores for sample positions, classification categories for a Scholar's Mate game, demo badge in UI, typecheck pass
Depends on phases: 2

## Work description

### Demo eval adapter (`src/shared/eval-adapter.ts`)
Create a deterministic evaluation function that produces centipawn scores:
- Material count: P=100, N=320, B=330, R=500, Q=900, K=0
- Positional bonus: center control, piece development, king safety (simple heuristics)
- Return: `{ score_cp: number, best_move: string | null, depth: number }`
- The existing `computer.ts` already has a `score()` function — adapt and expand it
- depth always = 1 for demo (single-pass material + position)
- Mark as demo: export `DEMO_ADAPTER = true`

### Batch evaluation flow
Add `POST /api/games/:id/analyze` or trigger automatically after import:
- Load all position_eval records with status='pending' for this game's moves
- Evaluate each position using demo adapter
- Update position_eval records: eval_cp, best_move, depth, status='evaluated'
- Use `db.batch()` for efficiency

### Move classification engine (`src/shared/classifier.ts`)
After all positions are evaluated:
- For each game_move, compare position_before eval vs position_after eval
- Compute eval_loss = abs(before_score - after_score) adjusted for perspective
- Classify:
  - blunder: eval_loss > 200
  - mistake: 100 < eval_loss ≤ 200
  - inaccuracy: 50 < eval_loss ≤ 100
  - good: eval_loss ≤ 50
  - excellent: move matches best_move AND eval_loss ≤ 10
  - book: first N moves (configurable, default 5)
- Create move_classification records

### Game status update
- All positions evaluated + all moves classified → game.status = 'complete'
- Any position failed → game.status = 'failed'
- Counts: FR-08 requires total, processed, unevaluated position counts in status response

### UI updates
- Game detail view shows analysis results: each move colored by classification
- Summary stats: X blunders, Y mistakes, Z inaccuracies
- Badge "Демонстраційний аналіз" when demo adapter is used
- Move list with colored indicators (red=blunder, orange=mistake, yellow=inaccuracy, green=good)

### Acceptance criteria
1. Demo eval adapter produces deterministic centipawn scores based on material + position
2. All positions for a game are evaluated and position_eval records updated with score + depth
3. Each move is classified by comparing before/after eval: blunder (>200cp), mistake (100-200), inaccuracy (50-100), good (<50)
4. move_classification records created with category, eval_loss, and position references
5. Game status updates to 'complete' when all positions evaluated and moves classified
6. If evaluation fails, game status is 'failed' with partial data preserved
7. UI badge "Демонстраційний аналіз" visible when demo adapter is in use

[Agent will print SUPERGOAL_PHASE_VERIFY and SUPERGOAL_PHASE_DONE here during execution]
