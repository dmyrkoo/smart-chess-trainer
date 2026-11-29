# SUPER MODEL PROMPT v2 — for Opus 5.5 / Astra-Sol 6.2

/supergoal "You are a Super Model (Opus 5.5 / Astra-Sol 6.2). FIRST read `plans/CONTEXT_PRIMER_v2.md` and `docs/SCT_98_ROADMAP.md`. Do NOT redo finished work (verification 9/9, 10518 puzzles, docx 31p, P1-1 pagination, P1-2 rate limiting, P1-3 admin audit UI, P1-4 JSON error states).

Execute the remaining high-complexity tasks ONE AT A TIME, test-first, keeping `npm run typecheck`, `npm test`, and `npm run build` green after each task:

1. **Real Chess Engine (Stockfish WASM / worker-compatible engine):**
   - Replace or upgrade the Minimax fallback in `src/shared/eval-adapter.ts` with real Stockfish evaluation (keeping `EVAL_MODE=static` deterministic for unit tests and preserving `source: 'lichess' | 'stockfish' | 'minimax'`).
   - Verify centipawn accuracy and mate-in-N detection on test positions.

2. **Multi-move Puzzle Solutions & Mistake Explanations:**
   - Extend `PuzzlesPanel.tsx` and `/api/puzzles/:id/attempt` to support multi-ply `solution_line` sequences (opponent auto-reply + next player move) for book & analysis puzzles.
   - Add concise Ukrainian tactical explanations for blunders/mistakes in `GameReviewPanel.tsx`.

3. **WCAG AA + Automated `axe-core` Audit:**
   - Run automated `axe-core` accessibility audit across all panels (`import`, `games`, `analyze`, `puzzles`, `trainer`, `audit`) on desktop and mobile viewports.
   - Fix any contrast, ARIA, keyboard navigation, or focus-trap issues until 0 critical/serious violations.

4. **Final E2E & Performance Benchmark:**
   - Verify 1000-game pagination performance (API <= 200 ms, first render <= 500 ms).
   - Run full Playwright E2E suite including admin audit UI and rate limiting behavior.

OUTPUT markers per task:
SUPER_START <n>
CHANGE=<files>
TEST=<new tests + result>
VERIFY=typecheck=<code|0> test=<pass/total> build=<ok>
SUPER_DONE <n>

Final output:
ALL_DONE=ok
FINAL_VERIFY=typecheck=0 test=<pass/total> build=ok

Rules:
- NO `git reset` / `git checkout`; working tree is the deliverable.
- NO git commits unless explicitly asked.
- NO new paid dependencies.
- Ukrainian for all user-facing UI strings and error messages."
