SUPERGOAL_PHASE_START
Phase: 2 of 8 — Browser Web Worker engine toggle
Task: Friends get depth-14+ local analysis in the browser with zero server load, opt-in.
Type: brownfield, ui
Mandatory commands: npm run typecheck, npm test, npm run build, npm run test:e2e, python tests/e2e/axe_audit.spec.py, python tests/e2e/mobile-overflow.spec.py
Acceptance criteria: 7
Evidence required: local_engine.spec.py output, request log count for /api/ during local analysis, main chunk size before/after, axe + overflow summary lines
Depends on phases: 1

## Why

Friends get depth-14+ local analysis in the browser with zero server load, opt-in.

## Deliverables

- `src/app/lib/stockfish-engine.ts` — lazy Web Worker wrapper (UCI handshake, single in-flight queue, timeout, stop/terminate)
- Ukrainian toggle "Локальний рушій (Stockfish у браузері)" persisted in localStorage `sct.localEngine` (default off), used by the FEN analysis panel and the game review panel
- `tests/e2e/local_engine.spec.py` — E2E, added to the `test:e2e` npm script

## Work

- Find where the client requests server evaluation (FenAnalyzePanel.tsx, GameReviewPanel.tsx, App.tsx) and add a local path: when the toggle is on, evaluate via `StockfishEngine.analyse(fen, {depth: 14, timeoutMs: 20000})` and render using the existing EvalBar/eval UI with label `Stockfish (локально), глибина N`.
- Engine is created lazily on first use (`new Worker('/engine/stockfish.js#/engine/stockfish.wasm')` or the package's documented URL scheme), reused, and `terminate()`d when no panel uses it (ref-count or on unmount). Parsing uses `src/shared/uci.ts`.
- Failure path: worker `error`, missing WebAssembly, or timeout → Ukrainian message `Локальний рушій недоступний — використано серверний аналіз.` and fallback to the existing server request. No uncaught console errors.
- Toggle is a native checkbox (or button with aria-pressed) with a visible Ukrainian label, keyboard operable, placed where it does not cause horizontal overflow at 390px.
- E2E: enable toggle, analyse a known FEN (e.g. a mate-in-1), assert depth >= 14 shown and best move shown; record `page.on('request')` and assert zero requests to `/api/` evaluation endpoints during local analysis (asset requests to `/engine/` allowed); then disable toggle and assert server path is used again.

## Acceptance criteria (all must pass — verify each in transcript)

- Toggle has an accessible Ukrainian name, defaults to off, and its state survives a page reload (localStorage `sct.localEngine`), proven by the E2E.
- With toggle on, analysing a FEN shows depth >= 14 and a legal best move with a label containing `локально`, proven by the E2E.
- With toggle on, the E2E observes 0 requests matching `/api/` during the local analysis window (only `/engine/*` asset requests).
- Forcing failure (E2E intercepts `/engine/stockfish.wasm` with 404) shows the Ukrainian fallback message and a server eval still renders; page console has 0 uncaught errors.
- Engine code is lazy: the main entry JS chunk in `dist/client/assets` grows by <= 10 kB vs before this phase (print before/after sizes), and no `.wasm` is inlined into JS.
- `npm run typecheck` = 0, `npm test` all pass (>= previous count), `npm run build` OK, `npm run test:e2e` (including local_engine.spec.py) passes.
- `python tests/e2e/axe_audit.spec.py` reports 0 critical/serious and `python tests/e2e/mobile-overflow.spec.py` reports overflow=0.

## Mandatory commands (run each, surface last ~10 lines + exit code)

- npm run typecheck
- npm test
- npm run build
- npm run test:e2e
- python tests/e2e/axe_audit.spec.py
- python tests/e2e/mobile-overflow.spec.py

## Evidence required in transcript

- local_engine.spec.py output
- request log count for /api/ during local analysis
- main chunk size before/after
- axe + overflow summary lines

## Notes

Keep the toggle copy short. Do not add COOP/COEP headers. If the review panel evaluates many plies, local mode should only evaluate the currently displayed position (no bulk local analysis) to keep UX responsive.

## Global rules (apply to every phase)

- NEVER run `git reset`, `git checkout`, `git stash`, `git clean`. No commits unless the user asks. The worktree is the deliverable.
- No paid dependencies/services. The `stockfish` npm package (GPL-3) is allowed ONLY as a separate, unmodified asset with notice (user decision 2026-11-30).
- All user-facing copy is Ukrainian. Code identifiers and comments may be English.
- `EVAL_MODE=static` must stay deterministic; `EvalResult.source` union stays exactly `'lichess' | 'stockfish' | 'minimax'`.
- Keep the baseline green after every phase: `npm run typecheck` = 0, `npm test` all pass (count >= 115 and never lower than the previous phase), `npm run build` OK.
- E2E runs need the dev server on `http://127.0.0.1:5184` (`npm run dev`, run in background; stop it when done). Python Playwright specs live in `tests/e2e/`.
- Read `.agents/skills/chess/SKILL.md` invariants before touching chess logic (UCI format, FEN normalization, correct_move never leaked, IDOR checks).
- Run long commands (dev server, benchmarks, stress) in the background and wait on them; never poll with sleep loops longer than needed.

---

The agent will, during execution, print SUPERGOAL_PHASE_START (above),
do the work, then print SUPERGOAL_PHASE_VERIFY, MEMORY_SAVED, and
SUPERGOAL_PHASE_DONE in order. On failure, the agent follows the
3-strike recovery protocol in .supergoal/sct-wasm-queue-arrows-0bibxS/PROTOCOL.md without further
instruction needed here.
