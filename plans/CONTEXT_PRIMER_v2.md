# CONTEXT PRIMER v2 — read this FIRST (for Opus + super models)

**What this project is:** Smart Chess Trainer (SCT) — курсовий вебзастосунок з дисципліни «Проєктування інформаційних систем». Аналізує шахові партії (PGN), будує тактичні вправи, показує прогрес через інтервальне повторення (Leitner / SM-2).

**Stack:** React 19 + TypeScript + Vite; Cloudflare Workers + Hono; D1 (SQLite); `chess.js` 1.4.0; Playwright (Python) для E2E; Lichess Cloud + Minimax fallback.

**Що вже зроблено (не переробляй):**
- P0/P1 дефекти закрито (IDOR, QR-01, demo-auth, FR-14, best_move/book/counters/bucket, 10MB/source/cascade, help/UX, docs).
- Верифікація **9/9** фаз завершена (`COMPLETE`); **106/106** unit/API тестів; `typecheck` 0; `build` OK (`dist/chess/index.js` 264.98 kB, `dist/client` 333.11 kB).
- **E2E (Playwright, `127.0.0.1:5184`):** **8/8 PASS** (`help`, `puzzle`, `trainer`, `analysis`, `design`, `a11y`, `journey-import-review-puzzle`, `mobile-overflow`).
- **Perf:** `QR-01` = **390 мс** (≤ 5000 мс); `QR-02` = **p50 33 мс / p95 184 мс** (≤ 3000 мс).
- **Банк вправ (локальна D1):** **10 518** вправ (Polgar 5334: 3954, Encyclopaedia 6th: 2735; `due` = 7089), 0 orphans, 0 dup trainer links.
- **Курсова записка:** `docs/SCT_Пояснювальна_записка.docx` + `.pdf` (**31 стор.**, 8 скрінів, Додатки А/Б/В, Unicode-формули, оновлений TOC).
- **Скіли:** 15 Claude-скілів встановлено + `chess` скіл у `.agents/skills/chess/SKILL.md`.
- **P1-1 (Pagination):** `GET /api/games` і `GET /api/puzzles/due` підтримують `limit` (1..200, default 50) та `offset` (>= 0), повертають `{ items, total, limit, offset }`; додано індекс `idx_puzzle_difficulty ON puzzle(difficulty, created_at)`. UI (`App.tsx`, `PuzzlesPanel.tsx`) та тести оновлено під envelope.
- **P1-2 (Rate limiting):** `src/worker/middleware/rate-limit.ts` — sliding-window per-user/anon rate limiter у `src/worker/index.ts` (import 10/min, analyze 20/min, attempt 60/min, demo 5/min) з `429` JSON + `Retry-After`.
- **P1-3 (Admin audit UI):** `src/worker/routes/admin.ts` (`GET /api/admin/audit-log?limit=100[&format=csv]`, admin-only, 403 для player/trainer з логуванням у `access_denial_log`), UI `src/app/components/AdminAuditPanel.tsx` у бічній панелі для `role === 'admin'`.
- **P1-4 (Error states):** `src/app/lib/safe-json.ts` для безпечного парсингу відповідей без падіння на не-JSON; `app.onError` гарантує JSON 400/500 без HTML.

**Що лишилось (для Super Models: Opus 5.5 / Astra-Sol 6.2):**
1. P1 — реальний рушій (Stockfish WASM/сервіс) замість Minimax fallback.
2. P1/P2 — багатохідні рішення (`solution_line` > 1 ходу) + пояснення помилок.
3. P1/P2 — повний WCAG AA + `axe-core` аудит.
4. P1 — фінальний E2E та perf-бенчмарк (1000+ партій, rate limit, admin audit UI).

**Правила:** НЕ `git reset`/`git checkout`; НЕ комітити без прохання; українська для user-facing; один важкий `/goal` на день.
**Команди:** `npm run typecheck` / `npm test` / `npm run build` / `npm run dev` (`http://127.0.0.1:5184`).
**Артефакти:** `plans/FINAL_SWEEP.md`, `plans/HANDOFF_TO_OPUS.md`, `plans/DELIVERABLES.md`, `plans/DOCX_VERIFY.md`.
