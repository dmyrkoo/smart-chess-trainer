# HUGE SUPERGOAL PROMPT — for Next Hydrogen Model

/supergoal "You are a Hydrogen Model working on Smart Chess Trainer (SCT).
FIRST read:
1. `plans/CONTEXT_PRIMER_v2.md`
2. `plans/AUDIT_2026_11_30.md`
3. `.agents/skills/chess/SKILL.md`
4. `.agents/skills/webapp-testing/SKILL.md` (and `playwright-best-practices` / `web-design-guidelines` when working on E2E/WCAG)

Do NOT redo finished work:
- Verification 9/9, 108/108 unit/API tests, 10518 puzzles in D1, coursework docx/pdf (31p)
- P1-1 Pagination API + index, P1-2 Rate Limiting, P1-3 Admin Audit UI, P1-4 JSON Error States, Multi-move Puzzles + Mistake Explanations.

Execute these tasks ONE AT A TIME, keeping `npm run typecheck`, `npm test`, and `npm run build` green after every task:

## Task 1 — GamesListPanel Pagination UI + 1000-Game Performance Benchmark
- Add `page` / `total` / `limit` / `onPageChange` props to `src/app/components/GamesListPanel.tsx` and wire `offset` state in `src/app/App.tsx` (Ukrainian labels: «Попередня», «Наступна», «Сторінка X з Y»).
- Add a benchmark script `scripts/perf-pagination.mjs` (or test in `tests/api.test.ts`) that seeds 1000 games into a fresh `SqliteD1` and measures `GET /api/games?limit=50&offset=0` latency (must be <= 200 ms).
- Verify `npm run typecheck && npm test && npm run build`.

## Task 2 — Stockfish Engine Hook (`STOCKFISH_URL` + UCI Adapter)
- Check if a Stockfish WASM package is installable without paid deps; if Cloudflare Workers bundling of Stockfish WASM is blocked or requires a Super Model, implement a clean `STOCKFISH_URL` HTTP/UCI adapter in `src/shared/eval-adapter.ts` (priority: `Lichess Cloud` -> `STOCKFISH_URL` -> `Minimax`, preserving `EVAL_MODE=static` for tests and `source: 'lichess' | 'stockfish' | 'minimax'`), add unit tests with mocked fetch, and mark full WASM bundling as `NEEDS_SUPER_MODEL` in the final report.

## Task 3 — Playwright E2E Suite Expansion
- Using `.agents/skills/webapp-testing/SKILL.md`, inspect `tests/e2e/` and add E2E tests (against `http://127.0.0.1:5184`) covering:
  1. Admin Audit UI: switch demo role to `admin`, open «Аудит безпеки», verify table renders and CSV download endpoint returns `200 text/csv`; verify `player` cannot see the tab.
  2. Multi-move puzzle flow in `PuzzlesPanel` and mistake explanation visibility in `GameReviewPanel`.
  3. Pagination controls in `GamesListPanel` when >50 games exist (or mocked/seeded).
- Run `npm run test:e2e` and record exact pass/fail counts.

## Task 4 — WCAG 2.2 AA & `axe-core` Accessibility Audit
- Using `web-design-guidelines`, run an automated `axe-core` check (via Playwright) across all 6 panels (`import`, `games`, `analyze`, `puzzles`, `trainer`, `audit`) at desktop (`1280x800`) and mobile (`390x844`, `320x568`).
- Fix any critical/serious contrast, ARIA label, keyboard focus, or horizontal overflow issues (keeping all copy in Ukrainian).
- Re-run `axe-core` until 0 critical/serious violations remain.

## Task 5 — Update Context & Final Report
- Update `plans/CONTEXT_PRIMER_v3.md` with exact observed counts (`typecheck`, `npm test`, `npm run build`, `npm run test:e2e`, `axe-core`, perf timings).
- Update `VERIFICATION_SUMMARY.md` with a short addendum for the P1+ cycle.

OUTPUT markers per task:
HYDROGEN_START <n>
CHANGE=<files>
TEST=<tests run + exact result>
VERIFY=typecheck=<code> test=<pass/total> build=<ok>
HYDROGEN_DONE <n>

Final output:
ALL_TASKS_DONE=ok
CONTEXT=plans/CONTEXT_PRIMER_v3.md

Rules:
- NO `git reset` / `git checkout`; working tree is the deliverable.
- NO git commits unless explicitly asked.
- NO new paid dependencies.
- All user-facing UI and error messages MUST be in Ukrainian.
- Never leak `correct_move` or `solution_line` in `GET /api/puzzles/*`; always validate moves with `chess.js` 1.4.0."
