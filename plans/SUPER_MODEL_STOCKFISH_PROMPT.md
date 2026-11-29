# SUPER MODEL PROMPT — Stockfish WASM / Production Engine

/supergoal "Read `plans/CONTEXT_PRIMER_v5.md` and `.agents/skills/chess/SKILL.md`. All P0/P1/P2 features, WCAG 2.2 AA (0 axe violations), and 113/113 tests are already complete and green.

Only remaining item (`NEEDS_SUPER_MODEL`):
- Integrate a Cloudflare Workers-compatible single-threaded Stockfish WASM module (static `.wasm` import, no `SharedArrayBuffer` / Node `fs`) OR configure a production `STOCKFISH_URL` service into `src/shared/eval-adapter.ts` (keeping `EVAL_MODE=static` deterministic for tests and `source: 'lichess' | 'stockfish' | 'minimax'`).
- Verify `npm run typecheck && npm test && npm run build` + `npm run test:e2e` remain green and Worker bundle stays within Cloudflare limits.

Rules: no `git reset`/`git checkout`; no commits unless asked; no paid deps; Ukrainian UI."
