# SCT — AI Handoff & Battle-Test Report

> **ІСТОРИЧНИЙ ДОКУМЕНТ (аудит від 24.11.2026).** P0/P1-дефекти, описані нижче, виправлено в межах ремедіації. Актуальний стан, команди та вимірювання: [`docs/SCT_VERIFICATION_REPORT.md`](SCT_VERIFICATION_REPORT.md).

**Призначення:** цей документ має прочитати інший AI-агент (або людина), щоб **продовжити** роботу над Smart Chess Trainer без доступу до попередньої розмови.  
**Мова відповідей для користувача:** українська.  
**Дата аудиту:** 24.11.2026.  
**Статус:** перший бойовий прохід завершено; **код не змінювався**; знайдено P0/P1-дефекти; потрібні виправлення й повторна перевірка.

---

## 0. TL;DR для наступного AI

1. **Проєкт робочий:** `npm run typecheck` — 0, `npm test` — 25/25, `npm run build` — OK, браузерний E2E — 23 PASS / 1 FAIL.
2. **Головні блокери:**
   - **P0 IDOR:** `POST /api/puzzles/:id/attempt` приймає чужий пазл, повертає `correct_move`, спроба потрапляє в розклад атакуючого.
   - **P0 QR-01:** імпорт 87 напівходів — **22 206 мс** замість ≤ 5 000 мс; аналіз послідовний.
   - **P0 демо:** тренер/адмін не можуть увійти локально; `seed.sql` має фейкові `token_hash`, `seed.mjs` створює лише гостя.
3. **FR-14 не виконано:** немає фільтра періоду, тренд захардкожений, `avg_attempts` подвоюється, повторна прив'язка створює дублікати, немає unlink UI.
4. **Ще P1:** у рев'ю «кращий хід» — це хід суперника; перші 5 напівходів примусово `book`; лічильники без стартової позиції; `+1 день` у «Сьогодні»; межа 10 МБ дає 500; UCI не валідується; кешований FEN бреше про джерело; каскад БД неповний; «Довідка» мертва.
5. **Документація застаріла/суперечлива:** `CODE_QUALITY_REVIEW.md`, `README.md`, `.supergoal/sct-mvp/STATE.md`, `docs/UI_UX_AUDIT.md` не можна подавати як доказ поточного стану.
6. **Git:** HEAD `61d6d1e`; модульний рефакторинг **не закомічений**; у HEAD моноліти 1228/1002 рядків, у робочому дереві — 52/230.
7. **Перші дії:** прочитати `START_HERE_SCT.md`, цей файл, `README.md`; запустити baseline; відтворити P0; виправити IDOR + QR-01 + demo auth; додати тести; оновити матрицю/документи.
8. **Не робити:** не вірити self-audit-файлам; не робити `git reset/checkout` (загубите незакомічений рефакторинг); не видаляти `.wrangler` без підтвердження; не змінювати схему без міграції.

---

## 1. Завдання користувача

Користувач попросив:

- Провести **детальний перший прохід бойового тестування** SCT.
- Перевірити **кожну функцію** на відповідність вимогам (`UC-01…UC-08`, `FR-01…FR-15`, `QR-01…QR-03`).
- Знайти **баги/прогалини**.
- Порадити, **як і на якій основі тестувати далі**.
- Звітувати, **чи відповідає застосунок вимогам**.
- Усі пояснення — **українською**.
- Код поки **не змінювати** (це аудит).

Наступний AI має продовжити з місця, де зупинилися: або (а) виправляти P0/P1 і додавати тести, або (б) продовжувати тестування за планом розділу 9. Якщо користувач не сказав явно «виправляй» — спочатку уточнити, чи починати фікси, чи ще тестувати.

---

## 2. Репозиторій та середовище

### 2.1. Локація

```text
C:\Users\dmytr\.config\freebuff-desktop\local-projects\650f7fb9-a22d-41e2-88da-d5bdb6416f4d
```

Remote: `https://github.com/dmyrkoo/smart-chess-trainer.git`  
HEAD: `61d6d1e fix(app): fix cross-site origin check for localhost and flip board orientation on color select`

### 2.2. Стек

- React 19 + TypeScript 5.9 + Vite 8
- Cloudflare Workers + Hono 4
- Cloudflare D1 (SQLite) локально
- chess.js 1.4.0
- Playwright (Python) для E2E
- Node `node:sqlite` для інспекції D1
- Windows 10/11, PowerShell (`pwsh`)

### 2.3. Команди

```powershell
npm install
npm run dev            # http://127.0.0.1:5184 (Vite + worker)
npm run dev:realtime   # inspector 9234, окремий термінал
npm run typecheck
npm test
npm run build
npm run seed           # seed.mjs: лише гість + Scholar's Mate
```

### 2.4. D1

```text
.wrangler/state/v3/d1/miniflare-D1DatabaseObject/
9ba2b04bf514d9facfd57ed57d849e77241a7adc99d1c1545d06688b43d84248.sqlite
```

Тестова БД **забруднена** користувачами/партіями/спробами цього прогону. Для чистих вимірювань — окремий reset (див. 8.7).

### 2.5. Git-стан на момент аудиту

```text
HEAD: 61d6d1e
Modified:
  .supergoal/sct-mvp/STATE.md
  index.html
  src/app/App.tsx
  src/app/Board.tsx
  src/shared/eval-adapter.ts
  src/shared/repetition.ts
  src/shared/sct-types.ts
  src/styles.css
  src/worker/index.ts
  tests/sct.test.ts
Untracked:
  .agents/
  .idea/
  lecture15.txt
  scripts/import-study.mjs
  src/app/components/
  src/shared/pgn-parser.ts
  src/worker/db/
  src/worker/middleware/
  src/worker/routes/
  src/worker/types.ts
  "Лекція 15 Рекомендаціїні системи.pdf"
```

**Важливо:** модульний рефакторинг (52-рядковий `src/worker/index.ts`, 230-рядковий `src/app/App.tsx`, нові `routes/`, `components/`) існує **лише в робочому дереві**. У HEAD — моноліти 1228/1002 рядків. Якщо закомітити/здати HEAD без цих файлів, 1k-line rule і частина функціоналу будуть іншими. Не робити `git reset --hard` / `git checkout -- .`.

---

## 3. Джерела вимог і документація

### 3.1. Авторитетні джерела

- `START_HERE_SCT.md` — головне джерело UC/FR/QR, моделі даних, відкритих рішень.
- Матеріали ЛР № 1–8 (якщо додані) — точні формулювання FR/QR, модель, архітектура.
- `ULTRAPROMPT.md` — QC-процес, українська мова, фази, публікація.

### 3.2. Що саме вимагається (коротко)

- **UC-01:** імпорт PGN ≤10 МБ + колір, валідація, дублікат, партія/ходи, статус, результати.
- **UC-02:** FEN ≤255 символів.
- **UC-03:** оцінка позицій: пошук, кеш, **пакетні асинхронні запити**, ліміти, повтори.
- **UC-04:** умовна генерація пазлів після класифікації.
- **UC-05:** показ пазла, відповідь **UCI**, запис спроби, планування повторення.
- **UC-06:** графік повторень активних вправ.
- **UC-07:** прогрес **пов'язаного** учня **за період**.
- **UC-08:** RBAC за роллю/зв'язком, відмова, журнал.
- **QR-01:** імпорт ≤5 с (типова ~80 напівходів).
- **QR-02:** панель тренера ≤3 с.
- **QR-03:** у `START_HERE` — **доступність 99,5%**; у `README` — **детермінованість**. Це конфлікт, який треба узгодити з ЛР №1.

### 3.3. Документи, яким НЕ можна вірити як поточному стану

| Файл | Чому застарілий/хибний |
|---|---|
| `CODE_QUALITY_REVIEW.md` | Каже 1371/1028 рядків, 17/17 тестів, «функціонально ідеально», «всі чутливі endpoint-и перевіряють власника», «bucket коректний», «eval-adapter 114 рядків, детермінований 1-ply». Фактично: HEAD 1228/1002, робоче дерево 52/230, тести 25/25, IDOR є, bucket bug є, адаптер — Lichess + minimax depth 3. |
| `README.md` | Каже «вбудований детермінований адаптер» і QR-03 = детермінованість; UI каже «Lichess Cloud + Stockfish»; фактично Lichess + minimax. Порт 5173 vs 5184. Seed обіцяє користувачів, яких `seed.mjs` не створює. |
| `.supergoal/sct-mvp/STATE.md` | «All 56 criteria verified PASS», «E2E verification done» — суперечить знайденим дефектам. |
| `docs/UI_UX_AUDIT.md` | «100% WIG compliance», але «Довідка» — мертва кнопка; аудит не покриває нові компоненти/реальні E2E. |

Висновок: ці файли — **історія/декларації**, а не докази. Для звіту використовувати фактичні API/E2E/DB-виміри.

---

## 4. Що вже перевірено (детально)

### 4.1. Baseline

| Перевірка | Результат |
|---|---|
| `npm run typecheck` | 0 помилок |
| `npm test` | 25/25 PASS (9 suites) |
| `npm run build` | OK: worker 240 kB, client 312 kB |
| Dev server | `http://127.0.0.1:5184` |
| Lichess Cloud | доступний, ~240 мс |

Юніт-тести — **лише unit**, без реального Worker/D1/HTTP. Вони не ловлять IDOR, межі 10 МБ, подвійний запис, period-фільтр, best_move, book-баг. Тест `categorizeScheduleBucket` перевіряє ідеальну межу `now + dayMs`, тому не ловить реальний дрейф мс.

### 4.2. API-інтеграційний прогін

Скрипт: `C:\Users\dmytr\AppData\Local\Temp\opencode\sct-battle\api-battle-final.mjs`  
Результати: `api-results-2.json`

Покрито:

- **Auth:** гостьова сесія; 401 без cookie; 403 без Origin; 415 text/plain; 401 forged cookie.
- **UC-01:** валідний PGN 201 `complete`; 7 ходів/1 зівок/1 пазл; дублікат 409; невалідний/порожній/лише заголовки 400; batch 2/2; batch duplicates; mixed batch partial success; game list/detail/moves/status.
- **UC-02:** FEN valid/cached/normalization/malformed/empty/>255/mate.
- **UC-04/05/06:** генерація пазла, wrong/correct Leitner, schedule, due, SM-2 rating, empty/unknown answer.
- **UC-08:** чужі game/moves/puzzles/status/analyze → 403; denial log; admin override.
- **UC-07:** player 403; trainer role/list/link/progress/game access/moves; QR-02 63 мс.
- **DB:** усі доменні таблиці, composite PK, zobrist index, SHA-256 session token.

**Усі перевірені кейси PASS, крім дефектів, перелічених у розділі 6.** Це не означає повну відповідність: API-прогін не покривав IDOR пазла, UCI-сміття, period-фільтр, межу 10 МБ, best_move, book-баг, cascade, source.

### 4.3. Браузерний E2E (Playwright/Chromium)

Скрипт: `ui-battle.py`  
Результати: `ui-results.json`  
Скріншоти: `shots\01-import.png` … `11-mobile.png`

**23 PASS / 1 FAIL / 1 NOTE.**

PASS:

- гостьова сесія, заголовок «Гість»;
- стартова панель «Імпорт партії»;
- перемикання теми `theme-0 → theme-1`;
- пресет «Оперна партія (Морфі)» заповнює textarea;
- невалідний PGN → українська помилка;
- імпорт Scholar's Mate через UI → рев'ю за 233 мс;
- у рев'ю 1 зівок, таблиця ходів, SVG-графік;
- «← До списку партій» → «Ваші партії (1)»;
- пазл завантажується, wrong move → «Неправильний хід!»;
- correct move → «Блискуче!»;
- SM-2 кнопки; після «Добре» due-черга порожня;
- FEN-панель повертає метрики; невалідний FEN → помилка;
- тренерський nav прихований для гостя;
- batch-файл → «Знайдено 2 партій»; імпорт 2/2; список 3 партії;
- мобільний 390×844: horizontal overflow = 0;
- немає pageerror; єдиний console error — очікуваний 400 на невалідний PGN.

FAIL:

- **«Довідка» нічого не відкриває** (`onClick={() => {}}`).

NOTE:

- console 400 — очікуваний, не дефект.

### 4.4. Тренерський E2E

Скрипт: `trainer-ui.py`  
Результати: `trainer-results.json`  
Скріншоти: `shots\12-trainer.png` … `15-trainer-duplicate.png`

Щоб побачити панель, роль тренера виставлено вручну в D1 (у реальному UI цього шляху немає).

- PASS: nav «Прогрес учнів» після зміни ролі.
- PASS: прив'язка учня за UUID; картка з'являється.
- **FAIL:** немає фільтра періоду (0 `input[type=date]`, 0 згадок «Період»).
- **FAIL:** немає кнопки відв'язки (0 кнопок «Відв'язати/Видалити/Завершити»).
- **FAIL:** повторна прив'язка створює **2 картки**; React warning duplicate keys.
- **Хибнонегативний асерт:** перевірка `'Середня точність'` була case-sensitive, а CSS робить текст uppercase. Фактично картка рендерить: «ЗІГРАНО ПАРТІЙ 1», «СЕРЕДНЯ ТОЧНІСТЬ 86%», «РОЗВ'ЯЗАНО ВПРАВ 1/1», «СПРОБ НА ВПРАВУ 2», «Динаміка: Позитивна». **Не виправляти продукт через цей FAIL** — це тест-асерт.

### 4.5. Продуктивність

| Сценарій | Час | Коментар |
|---|---:|---|
| QR-01: Kasparov, 87 напівходів, холодний імпорт | **22 206 мс** | послідовний Lichess/minimax |
| QR-01: warm re-analysis (кеш) | 33 мс | кеш D1 |
| UI import Scholar's Mate (7 ходів) | 233 мс | коротка партія |
| QR-02: trainer progress | 63 мс | PASS |
| FEN fresh | 194 мс | `source: lichess`, depth 30 |
| FEN cached | 13 мс | без `source` |

### 4.6. D1-інспекція

Скрипти: `query3.mjs`, `query-attempts.mjs`, `probe4.mjs`.

Підтверджено:

- 7 напівходів → у БД **8** позицій (стартова + 7), API status → **7**.
- `1.e4` → `pe_before.best_move = a2a4`, `pe_after.best_move = a7a5`; API `/moves` віддає `a7a5`.
- Fool's Mate: `2.g4` → `book`, `eval_loss 9850`, **0 пазлів**.
- Після правильної спроби `next_review_at = now + 1 день` → schedule bucket **today**, не tomorrow.
- `answer: "zzzz"` → 200, запис у `puzzle_attempt`.
- Чужий пазл: B → 200 `correct: true`, `correct_move` у відповіді, schedule B `total: 1`.
- Повторні прив'язки: 2–3 рядки `trainer_student` на пару.
- Одна вправа + рейтинг: 3–4 `puzzle_attempt`; trainer `avg_attempts` = 2 для 1 вправи.
- Ролі в тестовій БД: 28 player, 3 trainer, 0 admin; seed-користувачів з `hash_%` немає.

---

## 5. Матриця відповідності

### 5.1. UC

| UC | Статус | Коротко |
|---|---|---|
| UC-01 | ⚠️ | Імпорт/валідація/дублікат/batch працюють; QR-01, 10 МБ, лічильники, best_move — ні. |
| UC-02 | ✅ | FEN-валідація/кеш/мат/межі — коректно; source-лейбл — нюанс. |
| UC-03 | ⚠️ | Пошук/кеш є; пакетних асинхронних запитів/повторів/TTL немає. |
| UC-04 | ⚠️ | Генерація є; перші 5 ходів `book` ламають ранні зівки. |
| UC-05 | ⚠️ | Пазл/фідбек/SM-2 є; IDOR, витік відповіді, UCI, подвійний запис. |
| UC-06 | ⚠️ | Календар є; `+1 день` → today; лише кількості; stale після rating. |
| UC-07 | ❌ | Панель є; **період відсутній**, тренд hardcoded, метрики/дублікати/unlink. |
| UC-08 | ⚠️ | Більшість RBAC працює; **чужий пазл** — дірка. |

### 5.2. FR

| FR | Статус | Коротко |
|---|---|---|
| FR-01 | ⚠️ | PGN ≤10 МБ фактично менше; 10 МБ−1 → 500 HTML. |
| FR-02 | ✅ | FEN ≤255. |
| FR-03 | ✅ | Валідація/дублікат/field+reason. |
| FR-04 | ✅ | Партія/ходи/позиції before/after. |
| FR-05 | ❌ | Немає пакетних асинхронних запитів. |
| FR-06 | ⚠️ | Ліміти часткові; 10 МБ межа некоректна; rate limit немає. |
| FR-07 | ⚠️ | Кеш є; TTL/повтори/source немає. |
| FR-08 | ⚠️ | Лічильники без стартової позиції; best_move у рев'ю неправильний. |
| FR-09 | ⚠️ | Класифікація/пазли є; book-баг; cascade неповний. |
| FR-10 | ⚠️ | UCI не валідується; correct_move витікає. |
| FR-11 | ⚠️ | Спроба пишеться; IDOR; рейтинг = окремий запис. |
| FR-12 | ✅ | Математика Leitner/SM-2 коректна. |
| FR-13 | ⚠️ | Календар є; bucket bug; stale. |
| FR-14 | ❌ | Період/тренд/метрики/дедуп/unlink. |
| FR-15 | ⚠️ | Більшість RBAC; IDOR пазла; logDenial fire-and-forget. |

### 5.3. QR

| QR | Статус | Факт |
|---|---|---|
| QR-01 | ❌ | 22 206 мс проти ≤5 000 мс. |
| QR-02 | ✅ | 63 мс проти ≤3 000 мс. |
| QR-03 | ❓ | Конфлікт визначення; доступність не виміряна; детермінованість Lichess не доведена. |

---

## 6. Дефекти (з файлами, відтворенням і фіксами)

### P0

#### D-01. IDOR у пазлах + витік `correct_move` + забруднення розкладу

**Файли:**
- `src/worker/routes/puzzles.ts`
  - `POST /api/puzzles/:id/attempt` — 85–205; немає перевірки власника (105–115); повертає `correct_move` (196–204).
  - `GET /api/games/:id/puzzles` — 15–83; віддає `correct_move` (39, 72).
  - `GET /api/puzzles/due` — 207–261; віддає `correct_move` (216, 250).
  - `GET /api/puzzles/schedule` — 263–307; фільтр лише `pa.user_id` (278), без власника партії.

**Відтворення:**
1. A створює гру з пазлом (Scholar's Mate, color=b).
2. B (окремий guest) викликає `POST /api/puzzles/<puzzleA>/attempt` з `{"answer":"g7g6","algorithm":"leitner"}`.
3. Факт: `200 {"correct":true,"correct_move":"g7g6",...}`.
4. `GET /api/puzzles/schedule` B → `total: 1`, `today: 1`.

**Очікування:** 403/404; `correct_move` не повертається до спроби; schedule B не змінюється; журнал відмови.

**Фікс:**
- Знайти `game` через `puzzle -> move_classification -> game_move -> game`, перевірити `canAccessGame`.
- Не віддавати `correct_move` у GET/due; перевіряти на сервері; у POST повертати лише `correct`, `next_review_at`, можливо `correct_move` **після** спроби (або взагалі ні).
- Schedule: join `game` і фільтрувати `g.owner_id = player.id` (або доступ тренера).
- Додати API-тест на IDOR + schedule.

#### D-02. QR-01: послідовний аналіз 22,2 с

**Файли:** `src/worker/routes/games.ts`
- `analyzeGame` 28–127.
- Послідовний цикл `for (const p of positions) await evaluatePositionAsync(...)` — 69–82.
- Оновлення БД лише після всіх eval — 84–86.
- `importSingleGame` автоматично викликає `analyzeGame` — 269.

**Причина:** Lichess Cloud на популярні позиції + 1,5 с timeout; 87 послідовних запитів; немає конкурентності/батчингу/retry; немає прогресивного збереження.

**Фікс (варіанти):**
- Обмежена конкурентність 4–8 + `Promise.all` чанками; батч-оновлення.
- Кеш перед запитом (уже є, але перевіряти до циклу).
- Retry/backoff на 429/5xx; timeout.
- Або асинхронний імпорт: 201 `analyzing`, фоновий аналіз, UI полінг `/status`.
- Ціль: p95 ≤ 5 с на 80 напівходах; виміряти cold/warm.

#### D-03. Тренер/адмін недемонстровані

**Файли:**
- `scripts/seed.sql` 5–9 — `hash_student_01`, `hash_trainer_01`, `hash_admin_01`.
- `scripts/seed.mjs` 31–48 — лише guest + PGN.
- `src/worker/middleware/auth.ts` 90–141 — новий користувач завжди `player`; роль з БД лише для існуючого cookie.
- UI: nav тренера лише для `role === trainer|admin` (`App.tsx` 139–147).

**Факт:** локально `FREEBUFF_CLIENT_ID` не задано → лише guest. Щоб побачити тренера, довелося вручну `UPDATE users SET role='trainer'`.

**Фікс:**
- Demo seed з реальними 64-hex токенами (cookie) або dev-only endpoint входу.
- Призначення ролей (admin UI/CLI).
- Документувати процедуру для захисту.
- Не зберігати фейкові хеші як «користувачів».

### P1

#### D-04. FR-14: період, тренд, метрики, дублікати, unlink

**Файли:**
- `src/worker/routes/trainer.ts`
  - link 8–55; `ON CONFLICT(trainer_id, student_id, assigned_at)` 39–43 → новий `assigned_at` кожного разу → дублікати.
  - list 57–83; повертає всі активні рядки.
  - delete 85–99; API є, UI немає.
  - progress 101–176; **period не читається**; `avg_attempts` 142–162; `improvement_trend` 172 hardcoded.
- `src/app/components/TrainerPanel.tsx` — link form 117–135; cards 151–158; progress 170+; немає period/unlink.

**Факт:**
- `?from/to`, `?period`, `?start/end`, `?days` → ідентична відповідь.
- Одна вправа + «Добре» → `avg_attempts: 2`.
- Повторна прив'язка → 2 картки + duplicate-key warning; у БД 2–3 рядки.
- `improvement_trend` = 5 або 0, не динаміка.

**Фікс:**
- SQL period: `g.created_at BETWEEN ? AND ?`, `pa.attempt_at BETWEEN ? AND ?`.
- Trend: порівняти accuracy/attempts у двох вікнах (напр. останні 30 днів vs попередні 30).
- `avg_attempts`: рахувати лише answer-спроби (додати `kind` або не писати rating як attempt).
- Link: або `UNIQUE(trainer_id, student_id)` + upsert expiry, або лишати історію, але list — `ROW_NUMBER() ... latest active`.
- Unlink UI + DELETE.
- Додати E2E.

#### D-05. «Кращий хід» — це хід суперника

**Файли:**
- `src/worker/routes/games.ts` 469–484: `pe_after.eval_cp`, `pe_after.best_move`.
- `src/app/components/GameReviewPanel.tsx` 63–94, 231–232, 320–321.

**Факт:** для `1.e4` API віддає `best_move: "a7a5"`; у БД `pe_before.best_move = a2a4`, `pe_after.best_move = a7a5`.

**Фікс:** для «Кращий» брати `pe_before.best_move`; для графіка оцінки можна лишити `pe_after.eval_cp` (це стандартно). Оновити тип/запит/UI.

#### D-06. Перші 5 напівходів примусово `book`

**Файл:** `src/shared/classifier.ts` 26–28.

**Факт:** Fool's Mate `2.g4` → `book`, `eval_loss 9850`, 0 пазлів.

**Фікс:** `book` лише за малої втрати (`eval_loss <= threshold`) або за наявності теорії; інакше — загальні пороги. Додати тест: `1.f3 e5 2.g4??` → `blunder` + пазл.

#### D-07. Лічильники FR-08 без стартової позиції

**Файл:** `src/worker/routes/games.ts` 519–527.

**Факт:** 7 напівходів → `positions_total: 7`; у БД 8 (стартова + 7).

**Фікс:** `COUNT(DISTINCT position_id)` по union `position_before_id`/`position_after_id`.

#### D-08. `+1 день` → «Сьогодні»

**Файл:** `src/shared/repetition.ts` 123–133.

**Факт:** `next_review_at = now + 1 день`; через мс різниця 0,99999 → `Math.floor = 0` → `today`.

**Фікс:** округлення з допуском (напр. `Math.ceil` для майбутніх) або порівняння календарних дат у TZ. Тест із `now + dayMs + 1ms` і `now + dayMs - 1ms`.

#### D-09. Межа 10 МБ: 500 HTML

**Файли:**
- `src/worker/index.ts` 14–21 — `bodyLimit(10 МБ)`.
- `src/worker/routes/games.ts` 313 — `pgn.length > 10 МБ`.

**Факт:** `10MB−100 → 400` (валідація), `10MB−10 → 413`, `10MB−1 → 500 HTML`, `10MB → 413`.

**Фікс:** body limit трохи більший за 10 МБ (напр. 10 МБ + 64 КБ) + перевірка `pgn.length`; завжди JSON-помилка; тести на 10 МБ−1/10 МБ/10 МБ+1. Уточнити, чи ліміт 10 МБ — на PGN, чи на HTTP-тіло.

#### D-10. Немає валідації UCI

**Файл:** `src/worker/routes/puzzles.ts` 100–115.

**Факт:** `answer: "zzzz"` → 200, `correct: false`, запис у БД.

**Фікс:** валідувати UCI через `chess.js`: формат, легальність, сторона, промоція; 400 з `field/reason`. Додати тести.

#### D-11. Кешований FEN бреше про джерело

**Файли:**
- `src/worker/routes/positions.ts` 54–73 — cached response без `source`.
- `src/worker/db/schema.ts` 39–48 — немає `source`.
- `src/app/components/FenAnalyzePanel.tsx` 179 — `source === 'lichess' ? ... : 'Minimax'`.

**Факт:** свіжий `{"source":"lichess","depth":30}`; кешований — без `source`; UI показує «Minimax Alpha-Beta (з кешу D1)».

**Фікс:** міграція `source`, зберігати/повертати; UI-лейбл.

#### D-12. Каскад БД неповний

**Файл:** `src/worker/db/schema.ts` 69–76.

`puzzle.classification_id REFERENCES move_classification(id)` без `ON DELETE CASCADE`. Вимога — каскад від партії через ходи/класифікації до пазлів і спроб.

**Фікс:** міграція + тест видалення партії (game → moves → classifications → puzzles → attempts).

#### D-13. «Довідка» — мертва кнопка

**Файл:** `src/app/App.tsx` 150–153.

**Факт:** `onClick={() => {}}`; E2E FAIL.

**Фікс:** модалка/сторінка довідки або прибрати кнопку.

#### D-14. Документація суперечить коду

- `CODE_QUALITY_REVIEW.md`: 1371/1028, 17/17, «функціонально ідеально», «всі endpoint-и перевіряють власника», «bucket коректний», «eval-adapter 114 рядків». Фактично — див. вище.
- `README.md`: deterministic adapter / QR-03 determinism / port 5173 / seed users.
- UI: «Lichess Cloud + Stockfish», фактично minimax.
- `STATE.md`: «56 criteria PASS».

**Фікс:** оновити під фактичний код; узгодити QR-03 з ЛР №1; прибрати «Stockfish» або додати Stockfish; оновити seed-документацію.

### P2 (коротко)

| Дефект | Файл/факт | Фікс |
|---|---|---|
| DELETE trainer без JSON → 415 | `auth.ts` 53–58 | дозволити DELETE без тіла або документувати |
| Немає адмін-панелі | START_HERE лишає відкритим | задокументувати або зробити мінімальну |
| Немає rate limiting | імпорт/спроби/Lichess | ліміти per user/IP |
| `logDenial` fire-and-forget | `types.ts` 33–45 | `waitUntil` або await |
| Календар не оновлюється після rating | `PuzzlesPanel.tsx` 35–54, 89–112 | викликати `loadPuzzles` після спроби |
| `seed.sql` фейкові хеші | 5–9 | реальні demo-токени |
| `zobristHash` — FNV-1a | `types.ts` 76–83 | перейменувати/зробити Zobrist |
| `DEMO_ADAPTER = true` | `eval-adapter.ts` 3 | оновити назви/прапорці |
| Немає `unavailable` у `position_eval` | `schema.ts` 39–48 | стан/міграція або документувати `failed` |

---

## 7. Що працює добре (не регресувати)

- typecheck 0, tests 25/25, build OK.
- Гостьова сесія, httpOnly cookie, SHA-256, Origin/CSRF, 401/403/415.
- PGN: валідація, дублікат у межах власника, batch 2/2, partial success, статус, список, ходи.
- FEN: валідація, нормалізація, кеш, мат, >255, порожній/невалідний.
- Пазли: генерація, дошка, wrong/correct, SM-2/Leitner, due.
- Рев'ю: графік, таблиця, клавіатура, статистика.
- Тренер: панель, прив'язка, картка, QR-02 63 мс.
- RBAC: чужі game/moves/puzzles/status/analyze → 403; журнал; admin override.
- UI: тема, пресети, batch, mobile 390×844 overflow=0, pageerror=0.

---

## 8. Що робити далі

### 8.1. Перші 30 хвилин

1. Прочитати `START_HERE_SCT.md`, цей файл, `README.md`.
2. `git status` — переконатися, що модульний рефакторинг на місці; **не робити reset/checkout**.
3. `npm run typecheck`, `npm test`, `npm run build`.
4. Запустити `npm run dev`; перевірити `http://127.0.0.1:5184`.
5. Відтворити P0:
   - IDOR-пазл (див. D-01).
   - QR-01 (імпорт довгого PGN; заміряти).
6. Відтворити P1:
   - `1.e4` → `a7a5`;
   - Fool's Mate → 0 пазлів;
   - status 7 vs 8;
   - schedule today;
   - 10 МБ−1;
   - `zzzz`;
   - trainer duplicate/period.
7. Зафіксувати baseline у новому звіті/нотатці.

### 8.2. Порядок фіксів

1. **P0 IDOR** + тести.
2. **P0 QR-01** (конкурентність/батч/кеш/retry або async import).
3. **P0 demo auth/seed** (реальні ролі/токени).
4. **P1 FR-14** (period, trend, attempts, dedupe, unlink).
5. **P1 best_move, book, counters, bucket.**
6. **P1 10 МБ, UCI, source, cascade.**
7. **P2 help/docs/labels/rate-limit.**
8. **Оновити матрицю UC/FR/QR і звіт.**

### 8.3. Тести, які треба додати

**API/інтеграційні:**
- IDOR-матриця для всіх ресурсів (game/moves/puzzles/status/analyze/attempt/schedule).
- UCI: `zzzz`, `e2e4`, `e2-e4`, `E2E4`, `e7e8q`, нелегальний, не та сторона.
- Одна вправа: wrong → correct → rating; перевірити кількість answer-спроб і rating-записів.
- Period: `from/to`, межі, невалідний діапазон, TZ.
- Link: повторна прив'язка не дублює; unlink → 403; expired → 403; admin override.
- 10 МБ: 10 МБ−1 / 10 МБ / 10 МБ+1; валідний PGN, добитий коментарем.
- FEN: source fresh/cached; >255; mate; normalization.
- Status: 7 напівходів → 8 позицій; failed.
- Cascade: delete game → orphans = 0.
- Batch: 10 партій, 3 дублікати, 2 невалідні.
- Auth: cookie expiry/forged, Origin, non-JSON, role escalation.

**Performance:**
- QR-01: 20/40/80/120 напівходів, cold/warm, 1/5/10 конкурентних, p50/p95/p99.
- QR-02: 1/10/100 учнів.
- Lichess 429/timeout/offline → fallback, no 500.
- QR-03: визначити критерій; availability — synthetic monitoring 7 днів; determinism — фіксований source/depth + повторюваність.

**E2E:**
- Повний player journey на чистій БД.
- Trainer journey: link → progress → period → unlink.
- Admin.
- Empty/loading/error states; «Довідка»; keyboard; focus; mobile 320/390/768; Chromium/Firefox/WebKit.
- Console: 0 pageerror; очікувані 400 логувати, не вважати дефектом.

### 8.4. Definition of Done

- P0/P1 закриті; P2 — за рішенням.
- RBAC-матриця: усі чужі ресурси → 403, журнал, БД без змін.
- QR-01 p95 ≤ 5 с; QR-02 p95 ≤ 3 с; QR-03 визначено й виміряно.
- Немає 500 на валідних/межових запитах.
- FR-14: period/trend/metrics/unlink/dedupe — E2E.
- Seed дає робочого тренера/адміна/учня без ручної правки БД.
- Документація відповідає коду; `CODE_QUALITY_REVIEW` оновлений/прибраний.
- Unit + API + E2E зелені в CI.

### 8.5. Відкриті питання до користувача

1. **QR-03:** доступність 99,5% чи детермінованість? Що каже ЛР №1?
2. **Адаптер:** залишаємо Lichess + minimax, чи переходимо на deterministic/Stockfish? Що писати в UI/README?
3. **Auth:** чи потрібен реальний логін/ролі, чи достатньо demo-seed + ручне призначення?
4. **Адмін-панель:** у скоуп чи ні?
5. **`trainer_student` PK:** залишаємо `(trainer_id, student_id, assigned_at)` (історія) чи додаємо `UNIQUE(trainer_id, student_id)` для активного зв'язку?
6. **Рейтинг:** це окрема подія чи оновлення тієї ж спроби? Як рахувати `avg_attempts`?
7. **Book:** чи вважати `book` лише за малої втрати? Як рахувати accuracy?
8. **10 МБ:** ліміт на PGN чи на HTTP-тіло? Чи потрібен строго 10 МБ PGN?
9. **Деплой/доступність:** де буде production і як міряти 99,5%?

---

## 9. План подальшого тестування (розширений)

### 9.1. Функціональне

- Повний player journey на чистій БД.
- Batch: 10 партій, дублікати, невалідні, partial success.
- Рев'ю: перший/середній/останній хід, клавіатура, стрілка best move, графік, back.
- Пазли: wrong/correct/rating, due, schedule, empty state.
- FEN: start/mate/invalid/>255/cached/normalization.
- Тренер: link/unlink/expired/period/trend/metrics/duplicate.
- Адмін: override, роль, доступ.

### 9.2. Безпека

- IDOR-матриця (усі ресурси).
- Cookie: expiry, forged, missing Origin, non-JSON.
- XSS: PGN/FEN/name.
- SQLi: параметризовані запити (перевірити).
- Rate limit: імпорт/спроби/Lichess.
- Answer leakage: `correct_move` у GET/POST.
- Role escalation: player → trainer/admin.

### 9.3. Продуктивність

- QR-01/02/03 (див. 8.3).
- Cold/warm cache.
- Lichess latency/failure.
- Concurrent imports.
- DB batch size/chunking.

### 9.4. Дані/цілісність

- Cascade delete.
- Orphans.
- Duplicate links.
- Counters.
- Transactions/batch atomicity.
- Timezone/day boundaries.

### 9.5. UX/a11y

- Keyboard-only board.
- Focus-visible.
- Screen reader labels.
- Contrast.
- Reduced motion.
- 320/390/768/1440.
- Chromium/Firefox/WebKit.
- Empty/loading/error states.
- «Довідка».

### 9.6. Доступність

- Визначити SLO.
- Synthetic monitoring 7 днів.
- Error budget 0,5%.
- Lichess dependency/fallback.
- Логи/алерти.

---

## 10. Артефакти

Усі шляхи — на машині користувача.

| Артефакт | Шлях |
|---|---|
| Повний звіт | `C:\Users\dmytr\AppData\Local\Temp\opencode\sct-battle\SCT-BATTLE-REPORT-2026-11-24.md` |
| API suite | `...\sct-battle\api-battle-final.mjs` |
| API results | `...\sct-battle\api-results-2.json` |
| UI E2E | `...\sct-battle\ui-battle.py` |
| UI results | `...\sct-battle\ui-results.json` |
| UI screenshots | `...\sct-battle\shots\01-import.png` … `11-mobile.png` |
| Trainer E2E | `...\sct-battle\trainer-ui.py` |
| Trainer results | `...\sct-battle\trainer-results.json` |
| Trainer screenshots | `...\sct-battle\shots\12-trainer.png` … `15-trainer-duplicate.png` |
| Probes | `...\sct-battle\probe2.mjs`, `probe4.mjs`, `query3.mjs`, `query-attempts.mjs` |
| D1 | `.wrangler/state/v3/d1/miniflare-D1DatabaseObject/9ba2b04bf514d9facfd57ed57d849e77241a7adc99d1c1545d06688b43d84248.sqlite` |

---

## 11. Готовий промпт для наступного AI

Скопіюй у новий чат:

```text
Ти продовжуєш роботу над Smart Chess Trainer (SCT) у репозиторії:
C:\Users\dmytr\.config\freebuff-desktop\local-projects\650f7fb9-a22d-41e2-88da-d5bdb6416f4d

Спочатку прочитай:
1. START_HERE_SCT.md
2. docs/SCT_AI_HANDOFF.md
3. README.md

Далі:
- Не вір CODE_QUALITY_REVIEW.md / STATE.md / UI_UX_AUDIT.md як поточному стану — вони застарілі.
- Не роби git reset/checkout: у робочому дереві є незакомічений модульний рефакторинг.
- Перевір baseline: npm run typecheck, npm test, npm run build.
- Відтвори P0: IDOR пазла (POST /api/puzzles/:id/attempt чужим користувачем) і QR-01 (імпорт 87 напівходів > 5 с).
- Далі виправ P0/P1 у порядку з docs/SCT_AI_HANDOFF.md, додай API/E2E тести, онови документацію.
- Відповідай українською. Код змінюй лише після підтвердження користувача, якщо він явно не сказав «виправляй».
```

---

## 12. Фінальний висновок

**SCT — сильний MVP з робочим ядром гравця, але не повністю відповідає вимогам курсової.**

- **Можна показувати:** гостьовий імпорт PGN, аналіз, рев'ю, пазли, FEN, тему, мобільну верстку, базовий тренерський екран.
- **Не можна приймати без фіксів:** IDOR пазла (P0), QR-01 (P0), FR-14/UC-07 (P1), best_move/book/counters/bucket (P1), demo auth (P0 для захисту).
- **Найнебезпечніше:** IDOR + витік `correct_move`.
- **Найпомітніше:** 22,2 с, «кращий хід» суперника, відсутність періоду, мертва «Довідка», суперечлива документація.
- **Після P0/P1:** застосунок можна впевнено подавати; головне — закомітити модульний рефакторинг і оновити docs.
