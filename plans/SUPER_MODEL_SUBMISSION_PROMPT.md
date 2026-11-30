# SUPER MODEL SUBMISSION PROMPT — New Chat (Opus 5.5 / Astra-Sol 6.2)

/supergoal "Read `plans/CONTEXT_PRIMER_v7.md`, `plans/AUDIT_2026_11_30.md`, and `.agents/skills/chess/SKILL.md`.
Current baseline (`main` @ `b2dda2e`): `typecheck=0`, `npm test=115/115`, `build=ok`, `axe-core=0 critical/serious`, `overflow=0`, `QR-01=97ms`, `QR-02 p95=36ms`, `10 518` puzzles in D1.
Already done: 7 diagrams, 36-page `.docx`/`.pdf`, `README.md`, `docs/FRIENDS_TEST_GUIDE.md`, local Stockfish `.exe` bridge (`scripts/local-stockfish-bridge.mjs`), Web Audio, ECO badge, board flip (`f`), Copy FEN / Lichess link.

Execute ONLY the remaining high-complexity upgrades (ONE AT A TIME, keeping all 115+ tests and E2E green):

1. **In-Worker + Browser Stockfish WASM (Offline Deep Engine):**
   - Bundle a Workers-compatible single-threaded `.wasm` Stockfish build (static `.wasm` import, no `SharedArrayBuffer` / Node `fs`) as the offline engine in `src/shared/eval-adapter.ts` (keeping `EVAL_MODE=static` deterministic for unit tests and preserving `source: 'lichess' | 'stockfish' | 'minimax'`).
   - Optional client-side Web Worker Stockfish toggle so friends testing in browser get depth-14+ local analysis with zero server load or `.exe` install.
   - Benchmark accuracy against 100 Lichess puzzle positions (>= 90% best_move match, depth >= 12) and verify Worker bundle size stays within Cloudflare Workers limits.

2. **Durable Background Queue for Analysis (`QR-01` Scale):**
   - Upgrade `waitUntil` in `src/worker/routes/games.ts` to Cloudflare Queues or Durable Object queue with idempotent retries (`status: 'queued' | 'analyzing' | 'complete' | 'failed'`).
   - Stress-test 50 parallel imports (100% reach terminal state, 0 stuck).

3. **Chess Board Polish (Right-click Arrows & Highlights):**
   - Add right-click square highlights & arrow drawing in `src/app/Board.tsx` (cleared on left-click/move), keeping mobile `overflow=0` and `axe-core=0`.

4. **Final Verification & Docs Sync:**
   - Re-run `npm run typecheck && npm test && npm run build && npm run test:e2e`, `axe_audit.spec.py`, `mobile-overflow.spec.py`, `perf-qr01.mjs`, `perf-qr02.mjs`.
   - Update `VERIFICATION_SUMMARY.md`, `plans/CONTEXT_PRIMER_v7.md`, and `docs/SCT_Пояснювальна_записка.docx` + `.pdf` if architecture/metrics changed.

Rules: no `git reset`/`git checkout`; no commits unless asked; no paid deps; Ukrainian UI."