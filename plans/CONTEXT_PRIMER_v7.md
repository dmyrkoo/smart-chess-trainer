# CONTEXT PRIMER v7 — Smart Chess Trainer (SCT) [PRE-FRIENDS & SUPER-MODEL READY]

**Stack:** React 19 + TypeScript + Vite; Cloudflare Workers + Hono; D1 (SQLite); `chess.js` 1.4.0; Playwright + `axe-core`.

## Verified Baseline (2026-11-30)
- `npm run typecheck` = **0**
- `npm test` = **115/115 pass** (0 fail, 0 skipped)
- `npm run build` = **OK** (`dist/chess/index.js` 271.88 kB, `dist/client` 344.15 kB)
- `npm run test:e2e` + `a11y.spec.py` + `mobile-overflow.spec.py` + `p1_features.spec.py` + `axe_audit.spec.py` = **ALL PASS** (`0` critical/serious WCAG 2.2 AA violations, `overflow=0`).
- **Perf:** `QR-01` 97 ms (<= 5s), `QR-02` p50 27 ms / p95 36 ms (<= 3s), 1000-game pagination `GET /api/games?limit=50&offset=0` <= 200 ms.
- **D1 Puzzle Bank:** 10 518 puzzles (`Polgar 5334`: 3954, `Encyclopaedia 6th`: 2735; `due`: 7089), 0 orphans.
- **Coursework:** `docs/SCT_Пояснювальна_записка.docx` + `.pdf` (36 pages, 7 diagrams + fresh screenshots, TOC refreshed).

## Eval Chain (`src/shared/eval-adapter.ts`)
1. `Lichess Cloud` (`source: 'lichess'`)
2. `STOCKFISH_URL` or `DEFAULT_STOCKFISH_URL` (`https://stockfish.online/api/s/v2.php`, `source: 'stockfish'`)
3. Deterministic `Minimax` fallback (`source: 'minimax'`; `EVAL_MODE=static` for tests)
- **Local `.exe` Engine Support:** Browser sandbox cannot execute `C:\Users\dmytr\Documents\ChessBase\stockfish\stockfish\stockfish-windows-x86-64-universal.exe` directly. Use either: (a) local Node UCI-to-HTTP bridge (`scripts/local-stockfish-bridge.mjs` -> `STOCKFISH_URL=http://127.0.0.1:8765/eval`), or (b) browser-side `stockfish.wasm` Web Worker (works for all friends without install), or (c) In-Worker single-threaded `.wasm` (Super-Model upgrade).

## QoL Backlog (Inspired by Onyx Chess Lab & Rookatouille, Ponytail-filtered)
- **High-ROI / Low-bloat (Coursework + Friends Demo):**
  - Move/Capture/Check/Castle Web Audio sound effects + mute toggle.
  - Board flip (`f` hotkey) + right-click square highlights / arrows + `Copy FEN` / `Open in Lichess` link.
  - ECO opening badge on `GameReviewPanel` (CC0 `lichess-org/chess-openings`).
- **Deferred to Diploma / v2 (YAGNI for now):**
  - ONNX screenshot-to-FEN (`diagram-squares-1.2.0.onnx` style) — too heavy for coursework scope.

## Diagrams Status (`docs/images/`)
- **Existing (3):** `use_case_diagram.png`, `er_diagram.png`, `component_diagram.png`.
- **Missing for Coursework + Diploma (4):** Sequence Diagram (`Import -> Async Eval -> D1 -> UI Poll`), Deployment/Architecture Diagram, State Lifecycle Diagram (`Game` + `SM-2/Leitner`), Data Flow / Security Boundary Diagram (`IDOR` + `correct_move` strip).
