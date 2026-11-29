# SCT — Курсова: база для продовження в Codex

**Дата:** 2026-11-28
**Стан:** верифікацію завершено (9/9 фаз, `STATE.md` = IN_PROGRESS → усі фази complete).
**Наступний крок:** продовжити роботу над курсовою в Codex (Claude Code — скіли встановлено).

---

## 1. Що вже зроблено (підтверджено evidence)

| Область | Стан | Доказ |
|---|---|---|
| Baseline | typecheck 0, tests 63/63, build OK | `evidence/baseline/` |
| UC-01…08 (API) | 20/20 маршрутів, 104 комбінації | `evidence/phase-2/api-matrix.md` |
| Chess conformance | PGN/FEN/легальність/класифікація/пазли | `evidence/phase-3/` |
| Design/responsive | 4 ширини, 3 теми | `evidence/phase-4/` |
| A11y/keyboard | діалог, фокус, клавіатура | `evidence/phase-5/` |
| Security/roles/data | IDOR/CSRF/role/cascade | `evidence/phase-6/` |
| Performance | QR-01 93 мс, QR-02 27 мс | `evidence/phase-7/` |
| Docs truth | README/handoff/roadmap оновлено | `evidence/phase-8/` |
| Final regression | усі гейти зелені | `evidence/phase-9/` |

**Підсумок:** P0/P1 дефекти з `docs/SCT_AI_HANDOFF.md` закрито; застосунок можна впевнено подавати.

---

## 2. Що лишилось для курсової (98/100)

За `docs/SCT_98_ROADMAP.md` (поточна оцінка ~86→98):

1. **Реальний рушій** (Stockfish WASM/сервіс) замість Minimax — P1.
2. **Курований банк вправ** — імпорт локальних книг (див. §4) — P0.
3. **Багатохідні рішення** (`solution_line` вже є) + пояснення помилок — P1.
4. **Пагінація + індекси** для 1000+ партій — P1.
5. **Rate limiting + admin audit UI + WCAG AA** — P1/P2.

---

## 3. Як продовжити в Codex (покроково)

### Крок 1 — прочитати контекст
```
1. START_HERE_SCT.md
2. docs/SCT_AI_HANDOFF.md
3. docs/SCT_VERIFICATION_REPORT.md
4. docs/SCT_98_ROADMAP.md
5. .supergoal/sct-verification-ultra-2026-11-27/STATE.md
```

### Крок 2 — baseline
```bash
npm run typecheck
npm test
npm run build
```
Очікуй: 0 / 63+ / OK. Якщо не так — спершу розберись, не продовжуй.

### Крок 3 — обрати наступну задачу
Пріоритет: **банк вправ (P0)** → **реальний рушій (P1)** → **пагінація (P1)** → **UX/WCAG (P1/P2)**.

### Крок 4 — один `/goal` на задачу
Використовуй шаблон `plans/UPDATED_GOAL_PROMPT.md` (timebox, checksum, trust-prior cap, dev-server, honest failure, scope, data). Для кожної задачі — окремий запуск.

### Крок 5 — evidence + STATE
Кожна задача: `evidence/phase-N/`, оновити `STATE.md`, `npm test` після кожної.

---

## 4. Банк вправ (P0) — локальні книги

**Файли:**
- `C:\Users\dmytr\Downloads\Telegram Desktop\Laszlo Polgar Chess 5334 Problems Combinations and Games.pgn`
- `C:\Users\dmytr\Downloads\Telegram Desktop\Encyclopaedia_of_Chess_Combinations_6th_Edition_by_Chess_Informant.pgn`

**Перед імпортом (Risk A):**
```powershell
Select-String -Path "...\Laszlo Polgar Chess 5334 Problems Combinations and Games.pgn" -Pattern '\[FEN ' | Measure-Object
```
Якщо FEN ≈ кількість записів — `node scripts/import-study.mjs "<file>.pgn"`. Інакше — див. `docs/PUZZLE_BOOK_IMPORT_ANALYSIS.md`.

**Розбити на чанки** (<10 МБ) і робити **після** верифікації, у фоні.

---

## 5. Корисні файли/скіли

| Що | Де |
|---|---|
| Chess-скіл | `.agents/skills/chess/SKILL.md` |
| 15 Claude-скілів | `C:\Users\dmytr\.claude\skills\` |
| Верифікаційний `/goal` | `plans/UPDATED_GOAL_PROMPT.md` |
| Оркестратор pre-flight | `plans/ORCHESTRATOR_PREFLIGHT_GOAL.md` |
| Конкуренти/план | `plans/COMPETITOR_RESEARCH_PLAN.md` |
| Інвентар шахів | `docs/CHESS_PUZZLE_INVENTORY.md` |
| Імпорт книг | `docs/PUZZLE_BOOK_IMPORT_ANALYSIS.md` |
| 98/100 план | `docs/SCT_98_ROADMAP.md` |

---

## 6. Правила (не порушувати)
- Не `git reset`/`git checkout` — робоче дерево є deliverable.
- Не комітити без прохання.
- Українська для user-facing.
- Не масово імпортувати книги під час активного `/goal`.
- Один важкий `/goal` на день; легша модель — для pre-flight/research.