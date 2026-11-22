SUPERGOAL_PHASE_START
Phase: 6 of 8 — Puzzle solving and spaced repetition (UC-05/06)
Task: Build puzzle solving UI, attempt recording, spaced repetition scheduling, and review calendar
Mandatory commands: bun run typecheck
Acceptance criteria: 8
Evidence required: puzzle board interaction, correct/incorrect response handling, next_review_at scheduling, due puzzles API, review calendar UI, typecheck pass
Depends on phases: 5

## Work description

### Puzzle solving UI
Create a puzzle solving view using the existing Board component:
- Show position from puzzle.fen on the Board
- Display "Знайдіть найкращий хід" prompt with side-to-move indicator
- Player interacts with the board to make a move (click source → destination)
- The move is captured as UCI notation (e.g., "e2e4")
- Compare with puzzle.correct_move:
  - **Correct**: Green feedback "Правильно!", record attempt, schedule next review
  - **Wrong**: Red feedback "Не вірно", show the correct move highlighted on the board, record attempt
- "Наступна вправа" button to move to next puzzle

### API endpoints
- `POST /api/puzzles/:id/attempt` — record an attempt
  - Body: `{ answer: string }` (UCI notation)
  - Logic: compare answer with puzzle.correct_move
  - Create puzzle_attempt record with is_correct, answer, attempt_at
  - If correct: calculate next_review_at based on Leitner intervals
  - Return: `{ correct: boolean, correct_move: string, next_review_at: number | null }`

- `GET /api/puzzles/due` — get puzzles due for review
  - Query puzzle_attempts for this user where next_review_at ≤ now
  - Also include puzzles never attempted
  - Return list with puzzle info

### Spaced repetition logic (`src/shared/repetition.ts`)
Simplified Leitner system:
- Intervals: [1, 3, 7, 14, 30] days
- Track consecutive correct answers (level)
- Correct answer: advance level, schedule next_review_at = now + intervals[level]
- Wrong answer: reset level to 0, schedule next_review_at = now + 1 day
- Level stored implicitly: count consecutive correct attempts from latest

### Review calendar (UC-06)
- `GET /api/puzzles/schedule` — group active puzzles by next_review_at date
- UI shows calendar-like view:
  - Today: N puzzles due
  - Tomorrow: M puzzles
  - This week: grouped by day
  - Total active puzzles

### Acceptance criteria
1. Puzzle view shows position on Board component with "Знайдіть найкращий хід" prompt
2. Player submits move in UCI format (click source → destination on board)
3. Correct answer: puzzle_attempt recorded with is_correct=true, next review scheduled
4. Wrong answer: attempt recorded, correct move shown with explanation
5. Spaced repetition intervals: [1, 3, 7, 14, 30] days (simplified Leitner)
6. Review calendar view (UC-06) shows active puzzles grouped by next review date
7. puzzle_attempt history (0..*) is preserved for each puzzle
8. GET /api/puzzles/due returns puzzles due for review today

[Agent will print SUPERGOAL_PHASE_VERIFY and SUPERGOAL_PHASE_DONE here during execution]
