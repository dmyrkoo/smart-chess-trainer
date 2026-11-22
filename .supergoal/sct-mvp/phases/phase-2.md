SUPERGOAL_PHASE_START
Phase: 2 of 8 — PGN import (UC-01)
Task: Implement PGN file upload, validation, duplicate detection, game+move record creation with status tracking
Mandatory commands: bun run typecheck
Acceptance criteria: 8
Evidence required: API response for valid/invalid/duplicate PGN, game_move count, status field, typecheck pass
Depends on phases: 1

## Work description

### API endpoint
Add `POST /api/games/import` to `src/worker/index.ts`:
- Accept JSON body: `{ pgn: string, color: 'w' | 'b' }`
- Validate PGN size ≤ 10MB (body limit already exists at 4096, increase for this endpoint or accept as text)
- Parse PGN with chess.js: `const chess = new Chess(); chess.loadPgn(pgn)`
- On parse failure: return 400 `{ error: "Невалідний PGN", field: "pgn", reason: "..." }`
- Compute pgn_hash as SHA-256 of normalized PGN text
- Check UNIQUE(owner_id, pgn_hash): if exists, return 409 `{ error: "Цю партію вже імпортовано", field: "pgn" }`
- Create game record with status='importing'
- Extract all half-moves via `chess.history({ verbose: true })`
- For each position (initial + after each move):
  - Normalize FEN (strip move counters for position identity)
  - Insert or find position_eval record (fen_norm UNIQUE)
  - Create game_move record with position_before_id and position_after_id
- Update game status to 'analyzing'
- Return game record with status and move count

### UI
Refactor the "New game" panel in App.tsx to show an "Імпорт партії" form:
- Textarea for PGN paste (or file upload)
- Color selector (white/black) — reuse existing side-controls
- Import button
- Status display after import (importing → analyzing → complete/failed)
- Error display for validation/duplicate

### Performance
QR-01 requires import ≤ 5s for standard games (~80 half-moves). With D1 batch inserts this should be achievable. Use `db.batch()` for bulk insert of game_moves and position_evals.

### Acceptance criteria
1. POST /api/games/import accepts PGN text + owner color, returns game record with status
2. PGN is validated via chess.js; invalid PGN returns 400 with field + reason
3. Duplicate PGN within same owner returns 409 with explanation
4. game record stores PGN, status ('importing', 'analyzing', 'complete', 'failed'), move count
5. game_move records created for each half-move with position_before_id and position_after_id
6. position_eval records created for each unique FEN (initially status='pending')
7. Import completes ≤ 5 seconds for a standard game (~80 half-moves)
8. UI shows import form, validates file size (10MB), displays import progress/status

[Agent will print SUPERGOAL_PHASE_VERIFY and SUPERGOAL_PHASE_DONE here during execution]
