SUPERGOAL_PHASE_START
Phase: 7 of 8 — Trainer progress and access control (UC-07/08)
Task: Implement trainer-student linking, progress dashboard, and role-based access control with denial logging
Mandatory commands: bun run typecheck
Acceptance criteria: 7
Evidence required: trainer link creation, progress API response with stats, 403 for unauthorized, denial log entry, typecheck pass
Depends on phases: 1

## Work description

### Trainer-student linking
- `POST /api/trainer/students` — trainer links to a student
  - Body: `{ student_id: string, expires_at: number }`
  - Requires role='trainer'
  - Creates trainer_student record with assigned_at = now
  - Return 201 with link record
- `DELETE /api/trainer/students/:student_id` — remove link (soft: set expires_at to now)
- `GET /api/trainer/students` — list trainer's linked students

### Progress dashboard (UC-07)
- `GET /api/trainer/students/:student_id/progress?from=timestamp&to=timestamp`
  - Requires active trainer_student link (assigned_at ≤ now ≤ expires_at)
  - Returns for the student within the period:
    - `games_count`: number of analyzed games
    - `accuracy_pct`: percentage of good/excellent moves out of all classified
    - `puzzles_total`: total puzzles generated
    - `puzzles_solved`: puzzles with at least one correct attempt
    - `avg_attempts`: average attempts per puzzle
    - `improvement_trend`: compare accuracy of first half vs second half of period
  - QR-02: response ≤ 3 seconds

### UI
- Navigation: add "Прогрес учнів" section for trainer role
- Dashboard view:
  - Student selector (dropdown of linked students)
  - Date range picker
  - Stats cards: games, accuracy, puzzles solved
  - Simple bar chart or table for improvement trend

### Access control (UC-08)
Create middleware `requireRole(...roles)` and `requireAccess(resourceOwnerId)`:
- Check user.role against allowed roles
- For trainer accessing student data: verify active trainer_student link
- For player accessing own data: verify user.id matches resource owner
- On denial:
  - Return 403 `{ error: "Доступ заборонено", reason: "..." }`
  - Log denial to `access_denial_log` (simple D1 table or in-memory for prototype)

### Access denial log
Add table: `access_denial_log` — id TEXT PK, user_id TEXT, resource TEXT, reason TEXT, attempted_at INTEGER
- Create index on user_id + attempted_at
- Log each 403 response

### Apply UC-08 retroactively
- Apply access control middleware to all existing endpoints from Phases 2-6
- GET /api/games/* — owner only (or trainer with link)
- GET /api/puzzles/* — owner only (or trainer with link)
- POST /api/games/import — authenticated players only
- POST /api/puzzles/:id/attempt — puzzle owner only

### Acceptance criteria
1. POST /api/trainer/link creates trainer_student record with time bounds
2. GET /api/trainer/students/:id/progress returns stats for a linked student within allowed period
3. Trainer dashboard shows accuracy %, games count, puzzles solved/total per student (QR-02 ≤ 3s)
4. UC-08: API endpoints check role + relationship before granting access
5. Access denied returns 403 with reason; denial attempt logged
6. Players cannot access other players' data; trainers only see linked students
7. trainer_student.assigned_at + expiry defines the access window

[Agent will print SUPERGOAL_PHASE_VERIFY and SUPERGOAL_PHASE_DONE here during execution]
