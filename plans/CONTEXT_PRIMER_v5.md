# CONTEXT PRIMER v5 — Smart Chess Trainer (SCT) [FINAL HYDROGEN HANDOFF]

**Stack:** React 19 + TypeScript + Vite; Cloudflare Workers + Hono; D1 (SQLite); `chess.js` 1.4.0; Playwright + `axe-core`.

## Verified State (2026-11-30)
- `npm run typecheck` = **0**
- `npm test` = **113/113 pass** (0 fail, 0 skipped)
- `npm run build` = **OK** (`dist/chess/index.js` 271.80 kB, `dist/client` 336.53 kB)
- `npm run test:e2e` (`help`, `puzzle`, `trainer`, `analysis`) + `a11y.spec.py` + `mobile-overflow.spec.py` + `p1_features.spec.py` (incl. `Delete game`, `Admin metrics`, `Multi-move puzzle`, `Mistake explanation`) = **ALL PASS**
- `axe_audit.spec.py` (6 panels, desktop `1280x800` + mobile `390x844`) = **0 critical/serious violations**, `overflow=0`
- **Perf:** `QR-01` 185 ms, `QR-02` p50 31 ms / p95 36 ms, 1000-game pagination `GET /api/games?limit=50&offset=0` <= 200 ms.
- **D1 Puzzle Bank:** 10 518 puzzles (Polgar 5334: 3954, Encyclopaedia 6th: 2735; `due`: 7089).
- **Coursework:** `docs/SCT_Пояснювальна_записка.docx` + `.pdf` (31 pages).

## Completed P0/P1/P2 Scope
- Pagination (`GET /api/games`, `GET /api/puzzles/due` + `GamesListPanel` controls + `idx_puzzle_difficulty`)
- Rate limiting (`src/worker/middleware/rate-limit.ts`, `429` JSON + `Retry-After`)
- Admin Audit & Metrics (`GET /api/admin/audit-log` JSON/CSV, `GET /api/admin/metrics`, `AdminAuditPanel.tsx` with 5-metric strip)
- Delete Game (`DELETE /api/games/:id` + cascade + UI `Видалити`)
- Puzzles & Review (`PuzzlesPanel` `Усі`/`З партій`/`З книг` filter + multi-move `ply`, `explainMoveMistake` Ukrainian explanations, `safeJson` errors, `STOCKFISH_URL` HTTP/UCI adapter)

## Remaining (`NEEDS_SUPER_MODEL`)
- **In-Worker Stockfish WASM** (static `.wasm` import without `SharedArrayBuffer`/Node `fs` — or deploy external Stockfish HTTP service behind `STOCKFISH_URL`).
