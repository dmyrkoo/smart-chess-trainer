# CONTEXT PRIMER v4 — Smart Chess Trainer (SCT)

**Project:** Smart Chess Trainer (SCT) — React 19 + TypeScript + Vite; Cloudflare Workers + Hono; D1 (SQLite); `chess.js` 1.4.0; Playwright + `axe-core`.

## Verified State
- `npm run typecheck` = **0**
- `npm test` = **113/113 pass** (0 fail, 0 skipped)
- `npm run build` = **OK**
- `npm run test:e2e` + `a11y.spec.py` + `mobile-overflow.spec.py` + `p1_features.spec.py` = **ALL PASS**
- `axe_audit.spec.py` (6 panels, desktop `1280x800` + mobile `390x844`) = **0 critical/serious violations**, `overflow=0`
- **Perf:** `QR-01` 185 ms (<= 5s), `QR-02` p50 31 ms / p95 36 ms (<= 3s), 1000-game pagination `GET /api/games?limit=50&offset=0` <= 200 ms.
- **D1 Puzzle Bank:** 10 518 puzzles (Polgar 5334: 3954, Encyclopaedia 6th: 2735; `due`: 7089).
- **Coursework:** `docs/SCT_Пояснювальна_записка.docx` + `.pdf` (31 pages).

## Implemented P0/P1 Features
- **Pagination:** `GET /api/games` & `GET /api/puzzles/due` (`limit`/`offset`, `{items, total, limit, offset}`, `idx_puzzle_difficulty`, `GamesListPanel` controls).
- **Rate limiting:** `src/worker/middleware/rate-limit.ts` (`429` JSON + `Retry-After`).
- **Admin Audit & Metrics:** `GET /api/admin/audit-log` (JSON/CSV) + `AdminAuditPanel.tsx` + `GET /api/admin/metrics` (admin-only).
- **Delete Game:** `DELETE /api/games/:id` (owner/admin only, 404 IDOR + denial log, cascade delete) + button in `GamesListPanel.tsx`.
- **Puzzles & Review:** `GET /api/puzzles/due?origin=...&theme=...`, multi-move `ply` stepping (`POST /api/puzzles/:id/attempt`), Ukrainian mistake explanations (`explainMoveMistake`), `safeJson` error handling, `STOCKFISH_URL` HTTP/UCI adapter.

## Remaining (Final Polish / Super Model)
1. UI filter controls in `PuzzlesPanel.tsx` for `?origin=book|analysis` & `theme`, plus showing `eval_sources` metrics card inside `AdminAuditPanel.tsx`.
2. Final E2E check for `DELETE /api/games/:id` in UI + `GamesListPanel` pagination click.
3. Optional: in-worker **Stockfish WASM** (`NEEDS_SUPER_MODEL`).
