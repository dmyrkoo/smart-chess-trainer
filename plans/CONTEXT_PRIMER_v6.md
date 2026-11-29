# CONTEXT PRIMER v6 — Smart Chess Trainer (SCT) [COMPLETE]

**Stack:** React 19 + TypeScript + Vite; Cloudflare Workers + Hono; D1 (SQLite); `chess.js` 1.4.0; Playwright + `axe-core`.

## Verified State (2026-11-30)
- `npm run typecheck` = **0**
- `npm test` = **114/114 pass** (0 fail, 0 skipped)
- `npm run build` = **OK**
- `npm run test:e2e` (`help`, `puzzle`, `trainer`, `analysis`) + `a11y.spec.py` + `mobile-overflow.spec.py` + `p1_features.spec.py` = **ALL PASS**
- `axe_audit.spec.py` (6 panels, desktop `1280x800` + mobile `390x844`) = **0 critical/serious violations**, `overflow=0`
- **Perf:** `QR-01` 185 ms, `QR-02` p50 31 ms / p95 36 ms, 1000-game pagination `GET /api/games?limit=50&offset=0` <= 200 ms.
- **D1 Puzzle Bank:** 10 518 puzzles (Polgar 5334: 3954, Encyclopaedia 6th: 2735; `due`: 7089).
- **Coursework:** `docs/SCT_Пояснювальна_записка.docx` + `.pdf` (31 pages).

## Eval Chain (`src/shared/eval-adapter.ts`)
1. `Lichess Cloud` (`source: 'lichess'`)
2. `STOCKFISH_URL` or `DEFAULT_STOCKFISH_URL` (`https://stockfish.online/api/s/v2.php`, `source: 'stockfish'`)
3. Deterministic `Minimax` fallback (`source: 'minimax'`; `EVAL_MODE=static` uses Minimax directly for tests)

## Status
All P0/P1/P2 coursework & engineering items complete. Optional future upgrade: self-hosted single-threaded Stockfish `.wasm` inside Worker if offline depth-12+ is ever required.
