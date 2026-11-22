SUPERGOAL_PHASE_START
Phase: 8 of 8 — Polish and harden
Task: Error handling, loading/empty states, Ukrainian copy, documentation, demo seeding, final verification
Mandatory commands: bun run typecheck, bun run build
Acceptance criteria: 10
Evidence required: error message examples, loading states visible, empty states visible, README content, seed script output, typecheck + build pass, no console.log in app code
Depends on phases: 1, 2, 3, 4, 5, 6, 7

## Work description

### Error handling
- Audit all API endpoints for consistent error response format: `{ error: string, field?: string, reason?: string }`
- All error messages in Ukrainian
- Catch unhandled errors with Hono's onError handler (already exists, update messages)
- Client-side: show error-banner for API failures with dismiss button

### Loading states
- PGN import: show spinner/progress during import and analysis
- Position analysis: show loading while evaluating
- Puzzle list: skeleton or spinner while loading
- Game list: loading state

### Empty states
- "Немає партій" — no games imported yet
- "Немає вправ" — no puzzles generated
- "Немає учнів" — trainer with no linked students
- Use existing empty-history pattern from Rook

### Ukrainian copy audit
- Review ALL user-visible strings
- Sentence case throughout
- Consistent terminology: партія (game), хід (move), вправа (puzzle), позиція (position), аналіз (analysis)
- Error messages: descriptive, field + reason
- Navigation: "Мої партії", "Аналіз позиції", "Вправи", "Прогрес учнів"

### README.md update
- Description: Smart Chess Trainer — курсовий вебзастосунок для аналізу шахових партій
- Run instructions: bun install, bun run dev:realtime, bun run dev
- Test: bun run typecheck, bun run build
- Demo data: bun scripts/seed.ts
- Architecture: React/TS + Cloudflare Workers + D1 + chess.js
- FR and UC mapping table
- Note about demo eval adapter

### Demo seed script (`scripts/seed.ts`)
Create a seeding script that:
- Creates a sample player user
- Imports a sample PGN (Scholar's Mate or Italian Game)
- Runs analysis and classification
- Generates puzzles
- Creates a sample trainer user and links to student
- Outputs created IDs for testing

### Code cleanup
- Remove unused Rook-specific code (lobby polling, online game creation, realtime game sync)
- Keep Board, Piece, styles, auth
- Remove console.log from app code (keep in scripts)
- Verify no dead imports

### Final verification
- `bun run typecheck` — 0 errors
- `bun run build` — succeeds
- Grep for console.log in src/ — none in app code
- FR and UC identifiers in code comments

### Acceptance criteria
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

[Agent will print SUPERGOAL_PHASE_VERIFY and SUPERGOAL_PHASE_DONE here during execution]
