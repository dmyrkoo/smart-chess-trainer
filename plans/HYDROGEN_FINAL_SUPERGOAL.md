# HYDROGEN FINAL SUPERGOAL — UI Wiring & Final Regression

/supergoal "Read `plans/CONTEXT_PRIMER_v4.md` and `.agents/skills/chess/SKILL.md`. Do NOT redo finished work (113/113 tests, 0 axe violations, 10518 puzzles, docx 31p).

Execute ONE AT A TIME, keeping code minimal (Ponytail) and `npm run typecheck && npm test && npm run build` green:

1. **PuzzlesPanel Origin/Theme Filter UI:**
   - Add minimal filter pills (`Усі`, `З партій`, `З книг`) in `src/app/components/PuzzlesPanel.tsx` wired to `GET /api/puzzles/due?origin=...`.

2. **AdminAuditPanel Metrics Strip:**
   - Fetch `GET /api/admin/metrics` in `src/app/components/AdminAuditPanel.tsx` and render a compact 5-metric summary bar (Користувачі, Партії, Вправи, Позиції в кеші, Відмови).

3. **E2E Regression + Axe Re-verify:**
   - Extend `tests/e2e/p1_features.spec.py` to test `Видалити` game button in `GamesListPanel` and metrics strip in `AdminAuditPanel`.
   - Run `python tests/e2e/p1_features.spec.py`, `python tests/e2e/axe_audit.spec.py`, and `npm run test:e2e`.

Rules: no `git reset`/`git checkout`; no commits unless asked; no paid deps; Ukrainian UI; preserve all `chess.js` and `correct_move` security invariants."
