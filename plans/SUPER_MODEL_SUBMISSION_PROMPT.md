# SUPER MODEL SUBMISSION PROMPT — New Chat (Opus 5.5 / Astra-Sol 6.2)

/supergoal "Read `plans/CONTEXT_PRIMER_v7.md`, `plans/AUDIT_2026_11_30.md`, and `.agents/skills/chess/SKILL.md`.
Current baseline: `typecheck=0`, `npm test=114/114`, `build=ok`, `axe-core=0 critical/serious`, `10 518` puzzles in D1.

Execute only the remaining high-complexity upgrades (ONE AT A TIME, keeping all 114+ tests and E2E green):

1. **In-Worker + Browser Stockfish WASM (Offline Deep Engine):**
   - Bundle a Workers-compatible single-threaded `.wasm` Stockfish build (static `.wasm` import, no `SharedArrayBuffer` / Node `fs`) as the offline engine in `src/shared/eval-adapter.ts` (keeping `EVAL_MODE=static` deterministic for unit tests and preserving `source: 'lichess' | 'stockfish' | 'minimax'`).
   - Optional client-side Web Worker Stockfish toggle so friends testing in browser get depth-14+ local analysis with zero server load.
   - Benchmark accuracy against 100 Lichess puzzle positions (>= 90% best_move match, depth >= 12) and verify Worker bundle size stays within Cloudflare Workers limits.

2. **Durable Background Queue for Analysis (`QR-01` Scale):**
   - Upgrade `waitUntil` in `src/worker/routes/games.ts` to Cloudflare Queues or Durable Object queue with idempotent retries (`status: 'queued' | 'analyzing' | 'complete' | 'failed'`).
   - Stress-test 50 parallel imports (100% reach terminal state, 0 stuck).

3. **Chess QoL & ECO Opening Detection:**
   - Add CC0 `lichess-org/chess-openings` ECO badge to `GameReviewPanel` + board flip (`f`), right-click arrows/highlights, Web Audio move/capture/check sounds (mute toggle), and `Copy FEN` / `Open in Lichess`.

4. **Diagrams + Final Coursework Defense Audit:**
   - Ensure all 7 diagrams (`use_case`, `er`, `component`, `sequence_import_eval`, `architecture_deployment`, `state_lifecycle`, `dfd_security`) are in `docs/images/` and embedded in `docs/SCT_Пояснювальна_записка.docx` + `.pdf`.
   - Re-run `npm run typecheck && npm test && npm run build && npm run test:e2e` and `tests/e2e/axe_audit.spec.py`.
   - Update `VERIFICATION_SUMMARY.md` and `plans/CONTEXT_PRIMER_v7.md`.

Rules: no `git reset`/`git checkout`; no commits unless asked; no paid deps; Ukrainian UI."