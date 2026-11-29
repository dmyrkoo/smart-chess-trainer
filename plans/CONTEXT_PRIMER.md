# CONTEXT PRIMER — read this FIRST (for Hydrogen + old Opus + super models)

**What this project is:** Smart Chess Trainer (SCT) — курсовий вебзастосунок з дисципліни
«Проєктування інформаційних систем». Аналізує шахові партії (PGN), будує тактичні вправи,
показує прогрес через інтервальне повторення (Leitner/SM-2).

**Stack:** React 19 + TypeScript + Vite; Cloudflare Workers + Hono; D1 (SQLite);
chess.js 1.4.0; Playwright (Python) для E2E.

**Що вже зроблено (не переробляй):**
- P0/P1 дефекти закрито (IDOR, QR-01, demo-auth, FR-14, best_move/book/counters/bucket, 10MB/source/cascade, help/UX, docs).
- Верифікація 9/9 фаз завершена: 60/62 критеріїв pass + 2 візуальні; 88/88 тестів; typecheck 0; build OK.
- Evidence: `.supergoal/sct-verification-ultra-2026-11-27/evidence/`.
- 15 Claude-скілів встановлено; є chess-скіл у `.agents/skills/chess/SKILL.md`.

**Що лишилось (98/100, `docs/SCT_98_ROADMAP.md`):**
1. P0 — банк вправ: імпорт локальних книг (Polgar 5334, Encyclopaedia 6th).
2. P1 — реальний рушій (Stockfish WASM/сервіс) замість Minimax.
3. P1 — багатохідні рішення + пояснення помилок.
4. P1 — пагінація + індекси.
5. P1/P2 — rate limiting, admin audit UI, WCAG AA.

**Дані (уже проінвентаризовано, `plans/DATA_RECON.md`):**
- Polgar 5334: 1.53 MB, 4747 `[FEN]` → importable.
- Encyclopaedia 6th: 1.63 MB, 3156 `[FEN]` → importable.
- 295 .pgn + 42 .pdf у Telegram Desktop.

**Правила:**
- НЕ `git reset`/`git checkout` — робоче дерево є deliverable.
- НЕ комітити без прохання.
- Українська для user-facing.
- Один важкий `/goal` на день; легші задачі — Hydrogen.
- Не масово імпортувати книги під час активного `/goal`.

**Команди:** `npm run typecheck` / `npm test` / `npm run build` / `npm run dev` (127.0.0.1:5184).

**Артефакти плану:** `plans/` (UPDATED_GOAL_PROMPT, COURSEWORK_CONTINUATION_CODEX, META_AUDIT_PROMPT, DATA_RECON, TEST_GUIDE_HYDROGEN, FETCH_RECON).