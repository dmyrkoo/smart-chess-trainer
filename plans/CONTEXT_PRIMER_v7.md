# CONTEXT PRIMER v7 — Smart Chess Trainer (SCT) [PRE-FRIENDS & SUPER-MODEL READY]

**Stack:** React 19 + TypeScript + Vite; Cloudflare Workers + Hono; D1 (SQLite); `chess.js` 1.4.0; Playwright + `axe-core`.

## Verified Baseline (2026-11-30, `main` @ `b2dda2e`)
- `npm run typecheck` = **0**
- `npm test` = **147/147 pass** (0 fail, 0 skipped)
- `npm run build` = **OK** (`dist/chess/index.js` 282.31 kB; client JS 352.30 kB, CSS 47.40 kB)
- `npm run test:e2e` = **35/35 PASS** (6 spec-файлів: help, puzzle, trainer, analysis, local_engine, board_annotations); `axe_audit.spec.py` = **0 critical/serious**, `mobile-overflow.spec.py` = **overflow=0**, `a11y.spec.py` + `p1_features.spec.py` = PASS (перезапущено у фінальній верифікації Super-Model run, 2026-11-30).
- **Perf:** `QR-01` 85–112 ms (<= 5s, 88/88 positions, 67 puzzles), `QR-02` p50 26–31 ms / p95 32–36 ms (<= 3s), 1000-game pagination `GET /api/games?limit=50&offset=0` <= 200 ms. Import now returns `status: queued`.
- **Engine bench:** Stockfish.js 19.0.1 lite WASM — **99/100** best-move match on 100 CC0 Lichess puzzles @ depth 12 (`npm run bench:engine`, `docs/bench/stockfish-wasm-bench.md`).
- **Queue stress:** 50 parallel imports → 50/50 `complete`, 0 stuck; restart drill also 0 stuck (`npm run stress:imports`, `docs/bench/queue-stress.md`).
- **D1 Puzzle Bank:** 10 518 puzzles (`Polgar 5334`: 3954, `Encyclopaedia 6th`: 2735; `due`: 7089), 0 orphans.
- **Coursework:** `docs/SCT_Пояснювальна_записка.docx` + `.pdf` (36 pages, 16 figures: 7 diagrams + 9 screenshots; Fig. 2.5 + Fig. 2.6 re-rendered for the durable queue from `.mmd` sources, TOC page numbers re-synced 2026-12-01).

## Eval Chain (`src/shared/eval-adapter.ts`)
1. `Lichess Cloud` (`source: 'lichess'`)
2. `STOCKFISH_URL` or `DEFAULT_STOCKFISH_URL` (`https://stockfish.online/api/s/v2.php`, `source: 'stockfish'`)
3. Deterministic `Minimax` fallback (`source: 'minimax'`; `EVAL_MODE=static` for tests)
- **`EVAL_MODE=wasm` (opt-in, dev only):** in-Worker Stockfish WASM (`src/worker/engine/wasm-stockfish.ts`, static `.wasm` import, no SharedArrayBuffer/fs) → minimax. Needs a `SCT_WASM_ENGINE=1` build (vite `define`); the default build tree-shakes it. ≈ 1.25 MB gzip fits Worker size limits, but depth 12 needs ~200 ms CPU (free plan ~10 ms) → not for production. `source` stays `'stockfish'`.
- **Browser engine:** toggle «Локальний рушій (Stockfish у браузері)» (localStorage `sct.localEngine`, default off) → Web Worker `/engine/stockfish.js` (copied by `scripts/copy-engine.mjs`, gitignored), depth 14, zero server calls.
- **Licence:** Stockfish is GPL-3.0, shipped as a separate unmodified asset — see `THIRD_PARTY_NOTICES.md`.
- **Local `.exe` Engine Support:** Browser sandbox cannot execute `C:\Users\dmytr\Documents\ChessBase\stockfish\stockfish\stockfish-windows-x86-64-universal.exe` directly. Use either: (a) local Node UCI-to-HTTP bridge (`scripts/local-stockfish-bridge.mjs` -> `STOCKFISH_URL=http://127.0.0.1:8765/eval`), or (b) browser-side `stockfish.wasm` Web Worker (works for all friends without install), or (c) In-Worker single-threaded `.wasm` (Super-Model upgrade).

## QoL Status (Inspired by Onyx Chess Lab & Rookatouille, Ponytail-filtered)
- **Done:** Web Audio move/capture/check + mute (`src/app/lib/sound.ts`), board flip (`f`), `Copy FEN` / `Open in Lichess`, CC0 ECO opening badge (`src/shared/eco.ts`), local Stockfish bridge (`scripts/local-stockfish-bridge.mjs`), `docs/FRIENDS_TEST_GUIDE.md`.
- **Done (Super-Model run 2026-11-30):** right-click highlights + right-drag arrows (`src/app/lib/annotations.ts`, `Board.tsx`), browser + in-Worker Stockfish WASM, durable D1 analysis queue.
- **Remaining for Super-Models:** none.
- **Deferred to Diploma / v2 (YAGNI for now):**
  - ONNX screenshot-to-FEN (`diagram-squares-1.2.0.onnx` style) — too heavy for coursework scope.

## Diagrams Status (`docs/images/`)
- **All 7 present:** `use_case_diagram.png`, `er_diagram.png`, `component_diagram.png`, `architecture_deployment.png`, `state_lifecycle.png`, `dfd_security.png`, `sequence_import_eval.png` + `state_lifecycle.png` (re-rendered for the durable queue from their `.mmd` sources).
- Screenshot: `board_annotations.png` (right-click arrows/highlights).

## Durable Analysis Queue (`src/worker/queue/analysis-queue.ts`)
- D1 table `analysis_job(game_id PK → game ON DELETE CASCADE, status queued|analyzing|complete|failed, attempts, max_attempts=3, lease_until, last_error)`; created + backfilled idempotently in `initialize()`.
- Import inserts game + positions + job in one batch → `201 status: queued`; `waitUntil(analyzeGame)` drains via `claim` (conditional UPDATE … RETURNING, exactly one winner), heartbeat-extended 60 s lease, `complete` / `fail` (retry until 3 attempts).
- Self-healing: `GET /api/games/:id/status` and `GET /api/games` rescue jobs queued > 5 s or with an expired lease; optional cron `*/5` `scheduled()` sweep. Per-isolate pool `MAX_ACTIVE_DRAINS = 2` keeps requests responsive.
- `game.status` CHECK was **not** rebuilt (DROP TABLE would cascade-delete moves/puzzles/attempts in D1); stored `importing` is exposed as API `queued`.
- Queue health: `GET /api/admin/metrics` → `queue {queued, analyzing, complete, failed, stuck}`.
