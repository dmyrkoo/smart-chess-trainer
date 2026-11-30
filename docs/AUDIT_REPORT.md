# Аудит пояснювальної записки SCT

**Дата:** 01.12.2026
**Об'єкт:** `docs/SCT_Пояснювальна_записка.docx` (276 абзаців, 2 таблиці, 16 inline-рисунків) і `docs/SCT_Пояснювальна_записка.pdf` (**35 сторінок**; початковий baseline 33 сторінки застарів після повторного збереження файлів о 23:59).
**Метод:** витяг усіх абзаців/таблиць/рисунків через `python-docx`, звірка кожного числового й технічного твердження з кодом, тестами, локальною D1 та свіжими командами. Кожен рядок нижче має доказ або позначку `НЕ ПЕРЕВІРЕНО`.

> **Головний висновок.** Записка структурно повна й переважно точна щодо фактичного стеку, але містить **підтверджені фактичні розбіжності** в описі схеми D1, ролей, алгоритму класифікації, інтервального повторення та в додатках А–В. Ці розбіжності виправлено мінімальними правками після backup; історія правок і повторна перевірка PDF — у `docs/AUDIT_SUMMARY.md`.

---

## 1. Критичні розбіжності (виправлено)

| # | Твердження в записці | Факт | Доказ | Дія |
|---|---|---|---|---|
| R-01 | §2.1: «схема складається з **8** пов'язаних таблиць»; висновки: «**9** таблиць» | Авторитетна схема створює **10** постійних таблиць | `src/worker/db/schema.ts:100-191` (9 таблиць) + `src/worker/queue/analysis-queue.ts:35-44` (`analysis_job`) | Замінити 8/9 на 10; перелічити фактичні таблиці |
| R-02 | Таблиці названо `sessions`, `games`, `game_moves`, `positions`, `puzzles` | Фактичні назви: `users`, `trainer_student`, `game`, `position_eval`, `game_move`, `move_classification`, `puzzle`, `puzzle_attempt`, `access_denial_log`, `analysis_job` | `schema.ts:100,110,118,130,142,153,161,163,185`; `analysis-queue.ts:35` | Переписати список §2.1 |
| R-03 | §2.1: `users(id, name, email, role ['student'\|'trainer'], created_at)` | Фактично: `id, name, role CHECK('player','trainer','admin'), token_hash UNIQUE, sub, expires_at, created_at`; таблиці `sessions` немає — токен зберігається в `users.token_hash` | `schema.ts:100-108`; `src/worker/middleware/auth.ts:76-89` | Виправити поля й ролі |
| R-04 | §2.1: `game_moves(id, game_id, position_id, half_move, san, eval_loss, category)` | Фактично `game_move(id, game_id, half_move, san, uci, position_before_id, position_after_id, created_at)`; `category`/`eval_loss` — в окремій `move_classification` | `schema.ts:142-159` | Виправити |
| R-05 | §2.1: `positions(id, fen, score_cp, best_move, depth, evaluated_at)` | Фактично `position_eval(position_id, fen_norm UNIQUE, zobrist_hash, eval_cp, best_move, depth, source, status, evaluated_at)` | `schema.ts:130-140` | Виправити |
| R-06 | §2.1: `puzzles(id, game_id, position_id, correct_move, difficulty, repetition_level, next_review_at, solved)` | Фактично `puzzle(id, classification_id UNIQUE, owner_id, origin, source_pgn_hash, title, theme, solution_line, fen, correct_move, difficulty, created_at)`; стан повторення — в `puzzle_attempt` | `schema.ts:5-18,163-176` | Виправити |
| R-07 | §2.1: `trainer_student(id, trainer_id, student_id, assigned_at, expires_at)` | Фактично складений PK `(trainer_id, student_id, assigned_at)`, без `id`; додатково унікальний індекс на пару | `schema.ts:110-116,245-247` | Виправити |
| R-08 | §2.1: `access_denial_log(id, user_id, resource_type, resource_id, denied_at)` | Фактично `(id, user_id, resource, reason, attempted_at)` | `schema.ts:185-191` | Виправити |
| R-09 | §2.1 і висновки не згадують `analysis_job` і `move_classification` | Це дві ключові таблиці поточного стану (черга аналізу та класифікація ходів) | `analysis-queue.ts:35-44`; `schema.ts:153-159` | Додати до переліку й ER-діаграми |
| R-10 | §2.2: «Основними акторами є Гравець (Студент) та Тренер» | Фактично три ролі: `player`, `trainer`, `admin`; адмін має окремі `/api/admin/audit-log` і `/api/admin/metrics` | `src/shared/sct-types.ts:5`; `schema.ts:103`; `src/worker/routes/admin.ts:8-12,66-70` | Виправити на три актори |
| R-11 | §2.2: «перші 5 ходів партії ідентифікуються як теоретичні (book moves)» | `book` ставиться лише для `halfMove <= 5` **і** `evalLoss <= 50`; інакше рання помилка не приховується | `src/shared/classifier.ts:81-85`; `src/shared/sct-types.ts:182-187` | Виправити: перші 5 напівходів і лише за малої втрати |
| R-12 | §2.2: шкала з 5 категорій, без `book` | Фактично 6 категорій: `blunder`, `mistake`, `inaccuracy`, `good`, `excellent`, `book` | `src/shared/sct-types.ts:11-18`; `classifier.ts:83-101` | Додати `book`, уточнити `excellent` |
| R-13 | §2.2: `excellent (ΔL ≤ 10)` | `excellent` ставиться лише якщо хід збігається з `bestMoveBefore` **і** `ΔL ≤ 10`; інакше `good` | `classifier.ts:87-89` | Уточнити формулювання |
| R-14 | §2.2: Лейтнер `R ∈ [1,5]`, `R_new = min(5, R+1)`, інтервал `I(R_new)` | Фактично рівень 0-базовий: `consecutive` правильних відповідей → `nextLevel = consecutive`; `calculateNextReview` повертає `now + I[level]`; перша правильна відповідь = 1 день, друга = 3 дні; помилка = 1 день | `src/worker/routes/puzzles.ts:434-450`; `src/shared/repetition.ts:13-29` | Виправити формулу й приклад |
| R-15 | §2.2 і додаток Б описують лише Лейтнера | У коді є **обидва** алгоритми: Лейтнер (типовий) і SM-2 (опційний, `algorithm: 'sm2'`, rating `again/hard/good/easy`) | `repetition.ts:31-108`; `puzzles.ts:394,421-433` | Додати SM-2 як опційний |
| R-16 | Формула оцінки: `E = M_white - M_black + P_center + P_advancement`; король = 0 | Фактично матеріал + piece-square tables (`PAWN_PST`…`KING_MID_PST`), король = 20000, мат = ±10000, нічия = 0, потім Alpha-Beta Minimax | `src/shared/eval-adapter.ts:6-13,17-97,99-120,245-271` | Замінити формулу на фактичну модель |
| R-17 | Додаток А: `classifyMove(evalLoss, isBestMove, plyIndex)`, `if (plyIndex < 10) return 'book'` | Фактична сигнатура — об'єкт `{halfMove, uci, scoreBefore, scoreAfter, bestMoveBefore}`; `book` — перші 5 напівходів і `evalLoss <= 50` | `classifier.ts:59-102` | Оновити лістинг |
| R-18 | Додаток Б: `calculateNextReview(currentLevel, success, nowMs)` → `{nextLevel, nextReviewAtMs}` | Фактично `calculateNextReview(isCorrect, currentLevel=0, now)` → `number`; окремо `calculateSM2(rating, state, now)` → `{repetitions, easeFactor, intervalDays, nextReviewAt}` | `repetition.ts:13-29,61-108` | Оновити лістинг |
| R-19 | Додаток В: `analyzeGame(db, gameId, evalMode: 'static' \| 'live')`, рядки 28–47 | Фактично `analyzeGame(db, gameId, evalMode='live', stockfishUrl?, options?)` на `games.ts:184`; наведений SQL — з `runAnalysis` (`games.ts:47-69`) | `src/worker/routes/games.ts:47-69,184-193` | Оновити сигнатуру/лістинг |
| R-20 | Додаток В: «D1 міграцій» | У додатку наведено роутер і запити, а не міграції; міграції/ініціалізація схеми — у `src/worker/db/schema.ts` | `schema.ts:94-256`; `games.ts:47-69`; `puzzles.ts:314-330` | Уточнити назву/вміст додатка |

---

## 2. Числові твердження

| Твердження | Джерело в записці | Статус | Доказ / коментар |
|---|---|---|---|
| 147 модульних/інтеграційних/API-тестів | §3.4, висновки | **підтверджено** | `npm test` → 147/147, 42 suites, exit 0; `evidence/final-test.txt` |
| 42 набори | §3.4, висновки | **підтверджено** | Той самий лог: 42 suites |
| 100 % успішне проходження | §3.4, висновки | **підтверджено** | 147 pass, 0 fail |
| 35/35 E2E у 6 spec-файлах | §3.4 (неявно), README | **підтверджено** | `npm run test:e2e` → 35/35 PASS, exit 0; `evidence/` |
| WCAG 2.2 AA: 0 критичних/серйозних | §3.4, висновки | **підтверджено** | `python tests/e2e/axe_audit.spec.py` → `PASS WCAG audit (axe-core): critical/serious=0`, exit 0; 6 панелей × desktop/mobile |
| 0 горизонтального переповнення | §3.4 | **підтверджено** | axe-скрипт перевіряє overflow на 6 панелях у двох viewport; `mobile-overflow.spec.py` → 0 на 390px |
| 33 сторінки PDF (у prompt/старому baseline) | prompt, README | **розбіжність** | Актуальні DOCX/PDF — **35 сторінок**; файли перезаписані 30.11.2026 23:59:19 після baseline. `evidence/pdf_heading_pages.txt` |
| 35 сторінок PDF (актуальний файл) | DOCX/PDF | **підтверджено** | `pypdfium2`: 35 сторінок; TOC збігається: 7/10/10/11/13/13/14/19/22/22/22/23/26/28/31/33/33/34/35 |
| 16 рисунків | §2–3 | **підтверджено** | `python-docx`: `inline_shapes=16` (7 схем + 9 скриншотів) |
| TOC 7/10/10/11/13/13/14/19/22/22/22/23/26/28/31/33/33/34/35 | TOC | **підтверджено** | PDF heading scan; після правок перевірено повторно (див. `AUDIT_SUMMARY.md`) |
| Порт 5184 | §3.2 | **підтверджено** | `vite.config.ts:8` (`port: 5184, strictPort: true`); `wrangler.jsonc` `APP_ORIGIN` |
| QR-01: 85–112 мс, 88/88 позицій, 67 вправ | §3.4 | **підтверджено** | `node scripts/perf-qr01.mjs` → 85 ms, 88/88, 67; exit 0; `evidence/` |
| QR-02: медіана 26–31 мс, p95 32–36 мс | §3.4 | **підтверджено** | `node scripts/perf-qr02.mjs` → median 31 ms, p95 32 ms; exit 0 |
| 10 000 повторів оцінки → 100 % ідентичність | §3.4 | **підтверджено** | `{"runs":10000,"same":10000,"first":{"score_cp":70,"best_move":"b1c3","depth":1,"source":"minimax"}}`; `evidence/determinism-10k.txt` |
| Пагінація 1000 партій < 200 мс | §3.4 | **НЕ ПЕРЕВІРЕНО** | Немає тесту/бенчмарку в `tests/` або `scripts/`; у локальній D1 815 партій, не 1000. Виправлено на вимірюваний показник або позначку |
| Бандл: worker 282.31 kB, client JS 352.30 kB, CSS 47.40 kB | README/аудит | **підтверджено** | `npm run build` exit 0; `evidence/build.txt` |
| «9 таблиць D1» | Завдання, висновки | **розбіжність** | Фактично 10 (див. R-01) |
| «8 таблиць D1» | §2.1 | **розбіжність** | Фактично 10 (див. R-01) |
| 10 518 вправ | README, `plans/CONTEXT_PRIMER_v7.md`, `docs/FRIENDS_TEST_GUIDE.md` | **розбіжність** | Локальна D1 на 01.12.2026: `puzzle` = **12 157** (`analysis` 3 717, `book` 8 440); `evidence/db_counts.txt`. Це не твердження записки, але супровідні документи треба синхронізувати |

---

## 3. Технічні твердження

| Твердження | Статус | Доказ / коментар |
|---|---|---|
| Стек: React 19, TypeScript 5.9, Vite, Cloudflare Workers, Hono, D1, chess.js | **підтверджено** | `package.json`; `wrangler.jsonc`; `src/worker/index.ts` |
| «API < 15 мс з будь-якої точки світу» | **неперевірено / overclaim** | Немає вимірювання глобальної латентності; локальні perf-тести міряють інше. Виправлено на «цільовий орієнтир edge-розгортання» без гарантії 15 мс |
| «D1 повністю підтримує ACID» | **overclaim** | D1 — serverless SQLite; підтримує транзакційні batch-операції, але не варто обіцяти «повний ACID» для розподіленого середовища. Виправлено на «транзакційні batch-операції та зовнішні ключі» |
| «Worker використовує < 25 МБ, 2–5 мс CPU» | **неперевірено** | Немає вимірювання memory/CPU у Workers; локальний Node не репрезентативний. Виправлено на рекомендаційні ліміти без вигаданих вимірів |
| «1.4 ГГц, 1 ГБ RAM, 512 кбіт/с» | **рекомендація, не вимір** | Це розумні мінімуми для SPA, але не перевірені на слабкому залізі. Позначено як рекомендаційні |
| «React 19 Concurrent Mode» | **термінологічна неточність** | У React 19 коректніше «concurrent rendering»; «Concurrent Mode» — стара назва експериментального режиму. Виправлено |
| «TypeScript запобігає runtime-помилкам undefined» | **overclaim** | TypeScript зменшує клас помилок, але не гарантує відсутність `undefined` у runtime. Пом'якшено |
| «Hono має практично нульовий overhead проти Express.js» | **неперевірено** | Маркетингове порівняння без бенчмарку в репозиторії. Пом'якшено |
| Каскад: Lichess Cloud → Stockfish HTTP → Minimax | **підтверджено** | `eval-adapter.ts:426-468`; `fetchLichessCloudEval` 285-348; `fetchStockfishEval` 354-410; `evaluatePosition` 245-271 |
| Локальний UCI-міст Stockfish | **підтверджено** | `scripts/local-stockfish-bridge.mjs:1-10,95-132`; README quick start |
| Опційний Stockfish WASM у Worker | **підтверджено** | `src/worker/engine/index.ts`; `SCT_WASM_ENGINE=1`; типова збірка без WASM |
| Черга `analysis_job`: claim/lease/retry | **підтверджено** | `analysis-queue.ts:35-44`; `LEASE_MS=60_000`, `MAX_ATTEMPTS=3`; тести `tests/queue.test.ts` |
| Пагінація `limit/offset` і каскадне видалення | **підтверджено** | `games.ts:483-533,767`; E2E/API тести |
| ECO-бейдж | **частково** | `src/shared/eco.ts` — локальний довідник 25 префіксів, не повний Opening Explorer; у записці варто казати «локальний ECO-довідник», а не «повна класифікація» |
| Web Audio, клавіша F, українські пояснення | **підтверджено** | `src/app/lib/sound.ts`; `GameReviewPanel.tsx:304-308`; `classifier.ts:18-57` |
| Фільтр вправ за джерелом | **підтверджено** | `PuzzlesPanel.tsx:19,188`; `puzzle.origin` |
| Адмін-аудит + CSV | **підтверджено** | `admin.ts:8-58`; `AdminAuditPanel.tsx` |
| Кабінет тренера: link/expiry/progress | **підтверджено** | `trainer.ts:10-118`; `TrainerPanel.tsx` |
| Lichess OAuth | **не реалізовано** | Немає OAuth-провайдера Lichess; є Freebuff auth (`authFor`) і локальний demo login. У записці не подано як факт — добре |
| Lichess sync / Opening Explorer / Study Room / endgame recommendations | **не реалізовано** | Пошук у `src/` не знаходить відповідних модулів; у записці не подано як факт — добре |
| 64-бітний polyglot Zobrist як PK | **не реалізовано** | `zobristHash` — 32-бітний FNV-1a (`src/worker/types.ts:84-91`); `position_eval.zobrist_hash INTEGER` з індексом, не PK |
| 95 % узгодженості з Lichess Puzzle DB | **не перевірено** | Немає тесту/метрики; у записці не подано як факт — добре |
| Шифрування OAuth-токенів | **не реалізовано** | Немає OAuth-токенів Lichess; session token зберігається як `token_hash` (SHA-256), не шифрування |
| До 3 retry | **частково** | Черга: `MAX_ATTEMPTS=3`; Lichess Cloud helper приймає `retries`, але типовий виклик — `retries=0`; Stockfish HTTP без retry |

---

## 4. Структура, рисунки, таблиці

| Перевірка | Статус | Доказ / коментар |
|---|---|---|
| Титул, завдання, TOC, вступ, розділи 1–3, висновки, література, додатки А/Б/В | **підтверджено** | 276 абзаців; заголовки знайдено; `evidence/report_extract.txt` |
| 16 підписів рисунків | **підтверджено** | 16 inline-рисунків; підписи `Рис. 2.1–2.11`, `Рис. 3.1–3.3` |
| Підписи не відірвані від рисунків | **перевірено на baseline** | PDF 33 стор.; після правок — повторна перевірка |
| Таблиця 3.1: шапка повторюється | **потрібна перевірка після правок** | У DOCX перевірити `w:tblHeader`; у PDF — візуально |
| Формули в Unicode, без сирого LaTeX | **підтверджено** | `ΔL`, `E`, `I` — Unicode-текст; LaTeX-кодів немає |
| Додаток А відповідає коду | **розбіжність** | Див. R-17 |
| Додаток Б відповідає коду | **розбіжність** | Див. R-18 |
| Додаток В відповідає коду | **розбіжність** | Див. R-19, R-20 |
| ER-діаграма відповідає схемі | **розбіжність** | На схемі старий набір таблиць; потрібна регенерація на 10 таблиць |
| Use-Case: 3 актори | **розбіжність** | У тексті 2 актори; потрібно додати адміністратора |
| Компонентна діаграма відповідає коду | **частково** | Базова архітектура React/Worker/D1 правильна; для audit-документа потрібна розширена C4 L2/L3 |

---

## 5. Перевірка детермінованості 10 000 разів

**Команда:**

```powershell
node --experimental-strip-types --input-type=module -e "import { evaluatePosition } from './src/shared/eval-adapter.ts'; const fen='r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4'; const first=evaluatePosition(fen,1); let same=0; for(let i=0;i<10000;i++){const r=evaluatePosition(fen,1); if(r.score_cp===first.score_cp && r.best_move===first.best_move) same++;} console.log(JSON.stringify({runs:10000,same,first}));"
```

**Результат:** `exit 0`, `{"runs":10000,"same":10000,"first":{"score_cp":70,"best_move":"b1c3","depth":1,"source":"minimax"}}`. Повний лог: `evidence/determinism-10k.txt`. Твердження §3.4 підтверджено: 10 000/10 000 однакових `score_cp` і `best_move`.

---

## 6. Що виправляється в DOCX

Після backup `docs/backup/SCT_Пояснювальна_записка.<timestamp>.docx`:

1. §2.1 — 10 таблиць, фактичні назви/поля, 3NF з позначенням керованої денормалізації кешу.
2. §2.2 — 3 актори; 6 категорій; умова `book`; умова `excellent`; фактична формула оцінки; Лейтнер 0-базовий + опційний SM-2.
3. §2.3 — «локальний ECO-довідник» замість повної класифікації.
4. §3.1 — рекомендаційні вимоги без вигаданих вимірів пам'яті/CPU.
5. §3.4 — прибрати/переформулювати непідтверджені 1000 партій < 200 мс; оновити часи таблиці 3.1 на останній прогін; залишити підтверджені 147/42, QR-01/02, WCAG.
6. Висновки — 10 таблиць, 6 категорій.
7. Додатки А/Б/В — актуальні сигнатури/лістинги; назва додатка В відповідає вмісту.
8. ER-діаграма — регенерація на 10 таблиць; use-case — 3 актори; за потреби компонентна/sequence/state/DFD — з відтворюваних джерел.

**Не змінюється:** загальна структура, стилі, шрифти, відступи, кількість розділів, історичні документи `docs/SCT_VERIFICATION_REPORT.md` і `plans/AUDIT_2026_11_30.md` (лише позначка «історичний»).

---

## 7. Залишкові ризики

- Після заміни ER-діаграми може змінитися висота сторінки 13 і номери TOC; потрібна повторна перевірка `Information(3)`.
- Часи в таблиці 3.1 залежать від машини; їх слід подавати як «останній прогін», а не абсолютну константу.
- Локальна D1 містить 12 157 вправ, але це dev-стані; для публікації слід вказати джерело/дату знімка.
- README посилається на `LICENSE`, якого немає в репозиторії; це окрема прогалина (див. `AUDIT_GIT.md`).
- README обіцяє 99/100 engine bench і 50/50 stress; ці числа треба перевірити окремими командами або позначити `НЕ ПЕРЕВІРЕНО`.

---

## 8. Пов'язані документи

- `docs/AUDIT_BASELINE.md` — baseline-команди й логи.
- `docs/AUDIT_GIT.md` — git-стан, ризики, план комітів.
- `docs/AUDIT_DIAGRAMS.md` — карта діаграм і статуси.
- `docs/AUDIT_SPEC_MATRIX.md` — матриця 16 функцій / 3 ролі / 10 quality targets.
- `docs/AUDIT_SUMMARY.md` — фінальний verdict і що виправлено.
- `.supergoal/sct-audit-diagrams-20261130/evidence/` — сирі логи.
