# CONTEXT PRIMER v3 — Smart Chess Trainer (SCT)

**What this project is:** Smart Chess Trainer (SCT) — курсовий вебзастосунок з дисципліни «Проєктування інформаційних систем». Аналізує шахові партії (PGN), будує тактичні вправи, показує прогрес через інтервальне повторення (Leitner / SM-2).

**Stack:** React 19 + TypeScript + Vite; Cloudflare Workers + Hono; D1 (SQLite); `chess.js` 1.4.0; Playwright (Python) + `axe-core` для E2E/WCAG.

## Що вже зроблено та верифіковано
- **Unit & API тести (`npm test`):** **110/110 pass** (0 fail, 0 skipped); `npm run typecheck` = **0**; `npm run build` = **OK** (`dist/chess/index.js` ~270 kB, `dist/client` ~334 kB).
- **E2E (`npm run test:e2e` + розширені спеки):**
  - Базові: `help`, `puzzle`, `trainer`, `analysis`, `a11y`, `mobile-overflow` — усі **PASS**.
  - Нові: `tests/e2e/p1_features.spec.py` (Admin Audit UI + RBAC + CSV + mobile overflow=0, пояснення помилок у `GameReviewPanel`, багатохідна вправа у `PuzzlesPanel`) — **PASS**.
  - **WCAG 2.2 AA (`tests/e2e/axe_audit.spec.py`):** `axe-core` на всіх 6 панелях (`Імпорт`, `Мої партії`, `Аналіз FEN`, `Вправи`, `Прогрес учнів`, `Аудит безпеки`) на desktop (`1280x800`) і mobile (`390x844`) — **0 critical/serious порушень**, `overflow=0`.
- **Продуктивність:**
  - `QR-01` = **185 мс** (≤ 5000 мс); `QR-02` = **p50 31 мс / p95 36 мс** (≤ 3000 мс).
  - **1000-game pagination benchmark:** `GET /api/games?limit=50&offset=0` на 1000 партій — **PASS ≤ 200 мс**.
- **Банк вправ (локальна D1):** **10 518** вправ (`Polgar 5334` = 3954, `Encyclopaedia 6th` = 2735; `due` = 7089), 0 orphans, 0 dup trainer links.
- **Функціонал P1+:**
  - Пагінація API (`limit`/`offset` + `{ items, total, limit, offset }`) + UI-кнопки в `GamesListPanel.tsx` + індекс `idx_puzzle_difficulty`.
  - Rate limiting (`src/worker/middleware/rate-limit.ts`: import 10/min, analyze 20/min, attempt 60/min, demo 20/min).
  - Admin Audit UI (`GET /api/admin/audit-log` JSON/CSV + `AdminAuditPanel.tsx` для `admin`).
  - JSON Error States (`src/app/lib/safe-json.ts` + `app.onError` JSON 400/500).
  - Пояснення помилок українською (`explainMoveMistake` у `src/shared/classifier.ts`) + багатохідні вправи (`ply` у `POST /api/puzzles/:id/attempt` та `PuzzlesPanel.tsx`).
  - `STOCKFISH_URL` HTTP/UCI адаптер у `src/shared/eval-adapter.ts` (`Lichess Cloud -> STOCKFISH_URL -> Minimax`).
- **Курсова записка:** `docs/SCT_Пояснювальна_записка.docx` + `.pdf` (**31 стор.**).

## Єдиний залишок (для Super Model / майбутнього розвитку)
- Вбудований **Stockfish WASM** безпосередньо у Cloudflare Worker bundle (замість зовнішнього `STOCKFISH_URL` або Minimax fallback) — `NEEDS_SUPER_MODEL` (поточної безкоштовної/Worker-сумісної інтеграції достатньо для курсової).
