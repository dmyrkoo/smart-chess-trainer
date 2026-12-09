# Smart Chess Trainer (SCT) ♟️🚀

[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61dafb.svg)](https://react.dev/)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-Hono-orange.svg)](https://workers.cloudflare.com/)
[![Cloudflare D1](https://img.shields.io/badge/Cloudflare_D1-SQLite-yellow.svg)](https://developers.cloudflare.com/d1/)
[![Tests](https://img.shields.io/badge/Tests-147%2F147%20PASS-brightgreen.svg)]()
[![A11y](https://img.shields.io/badge/WCAG_2.2_AA-0_Violations-success.svg)]()
[![Puzzles Bank](https://img.shields.io/badge/Puzzle_Bank-10%2C518_Exercises-purple.svg)]()

> **Smart Chess Trainer (SCT)** — повноцінна open-source web-система для інтелектуального аналізу шахових партій, автогенерації тактичних вправ на основі власних помилок та інтервального повторення (Spaced Repetition: SuperMemo SM-2 / Leitner).

---

## 🌟 Ключові можливості (Features)

- **⚡ Блискавичний імпорт PGN (QR-01 ≤ 100 мс) + стійка черга аналізу:** Імпорт одразу повертає `status: queued`, а аналіз виконує durable-черга на D1 (`analysis_job`: `queued → analyzing → complete | failed`, lease 60 с, до 3 повторів, самовідновлення через опитування статусу та cron). Стрес-тест: 50 паралельних імпортів → 50/50 завершено, 0 «застряглих» навіть після перезапуску сервера. Підтримка великих PGN до 10 МБ із захистом від DoS (`413` JSON) та дедуплікацією (`409`).
- **🧠 Гібридний каскад оцінки позицій:**
  1. *Lichess Cloud Evaluation API* (миттєвий хмарний кеш мільйонів позицій);
  2. *Stockfish HTTP / Local Bridge* (глибина 12+, локальний міст через Node child_process під `stockfish.exe`) або опційно *Stockfish WASM всередині Worker* (`EVAL_MODE=wasm`, лише локально);
  3. *Вбудований детермінований Minimax Alpha-Beta fallback* (повна автономність без інтернету).
- **♟️ Шаховий QoL високого рівня:**
  - 🧮 **Локальний Stockfish у браузері** (перемикач «Локальний рушій», Web Worker WASM, глибина 14, 0 запитів до сервера; 99/100 збігів найкращого ходу на 100 позиціях Lichess);
  - 🏹 **Стрілки та підсвічування на дошці** (правий клік — клітинка, правий drag — стрілка; Shift — червоний, Alt — синій; очищення лівим кліком або ходом);
  - 🔄 **Перевертання дошки** (гаряча клавіша `F` + кнопка);
  - 🔊 **Web Audio супровід** (звуки ходів, взяття та шахів без важких зовнішніх аудіопаків + режим Mute);
  - 📋 **Швидке копіювання FEN** та кнопка «Відкрити в Lichess»;
  - 🏷️ **ECO класифікація дебютів** (автоматичне визначення за міжнародною базою CC0);
  - 💡 **Українські контекстні пояснення помилок** («Чому це зівок / промах?»).
- **📚 Тактичний тренажер на 10 518 вправ:**
  - Фільтрація задач: *Усі*, *З власних партій* (персональні промахи) або *З класичних книг* (Polgar 5334, Encyclopaedia 6th);
  - Багатоходові тактичні ланцюжки з авто-відповіддю суперника;
  - Захист від витоку розв'язку (поле `correct_move` повністю приховане до першої спроби).
- **📈 Інтервальні повторення:** Алгоритми **SM-2 (Anki)** та **Лейтнер (5 рівнів)** із календарними бакетами (`overdue`, `today`, `tomorrow`, `this_week`, `later`).
- **🛡️ Повний захист та аудит (RBAC & IDOR):**
  - Ролі: `player`, `trainer`, `admin`;
  - Захист від викрадення чужих партій/вправ (IDOR `404`/`403`);
  - Обмежувач запитів **Rate Limiter** (`429 Too Many Requests`);
  - Журнал аудиту `access_denial_log` із фільтрацією та експортом у CSV.
- **♿ Доступність WCAG 2.2 AA & Responsive:**
  - `axe-core`: **0 критичних/серйозних порушень** на всіх панелях;
  - Повна адаптивність під мобільні екрани (320px, 390px, 768px) із **0px horizontal overflow**.

---

## 🏛️ Архітектурні діаграми (Architecture & Diagrams)

Усі діаграми проєкту змодельовані у форматі Mermaid та доступні у високій роздільній здатності в папці [`docs/images/`](docs/images/):

### 1. Архітектура розгортання (Deployment & Components)
Система працює як Serverless Edge застосунок на базі Cloudflare Workers + Hono, D1 (SQLite) та React 19 SPA.

![Архітектура розгортання](docs/images/architecture_deployment.png)

### 2. Діаграма послідовності: асинхронний аналіз (QR-01)
Показує неблокуючий прийом PGN, постановку аналізу у стійку чергу `analysis_job` (claim/lease/повтори), каскад Lichess -> Stockfish (HTTP / WASM) -> Minimax та поллінг статусу з самовідновленням черги.

![Діаграма послідовності](docs/images/sequence_import_eval.png)

### 3. Діаграма станів (State Lifecycle: Game & SM-2)
Життєвий цикл аналізу гри (`queued -> analyzing -> complete | failed`; у БД `queued` зберігається як `importing`) та переходи вправ за алгоритмом інтервальних повторень.

![Діаграма станів](docs/images/state_lifecycle.png)

### 4. Потоки даних та межі безпеки (Security & DFD)
Ізоляція даних користувачів, обробка ролей, захист від підбору IDOR та протоколювання порушень.

![Діаграма безпеки](docs/images/dfd_security.png)

---

## 📸 Інтерфейс застосунку (UI Previews)

| Мої партії (пагінація + видалення) | Огляд партії (ECO + Звук + Пояснення) |
|:---:|:---:|
| ![Мої партії](docs/images/screenshot_games_v2.png) | ![Огляд партії](docs/images/screenshot_review_v2.png) |
| **Тактичний тренажер (10k+ вправ)** | **Панель аудиту безпеки (Admin CSV)** |
| ![Вправи](docs/images/screenshot_puzzles_v2.png) | ![Аудит безпеки](docs/images/screenshot_admin_v2.png) |

---

## 🛠️ Швидкий старт (Quick Start)

### 1. Клонування та встановлення

```bash
git clone https://github.com/your-username/smart-chess-trainer.git
cd smart-chess-trainer
npm install
```

### 2. Запуск локального сервера розробки

```bash
npm run dev
```
Застосунок буде доступний за адресою: **`http://127.0.0.1:5184`**

### 3. (Опціонально) Підключення локального Stockfish `.exe`
Якщо ви бажаєте використовувати свій локальний рушій Stockfish:
```powershell
node scripts/local-stockfish-bridge.mjs
# Сервер підніметься на http://127.0.0.1:8765
# У .dev.vars додайте: STOCKFISH_URL=http://127.0.0.1:8765/eval
```

### 4. (Опціонально) Stockfish WASM
- **У браузері:** увімкніть «Локальний рушій (Stockfish у браузері)» на панелі «Аналіз FEN» або в огляді партії. Файли рушія копіюються автоматично (`npm run dev` / `npm run build` викликають `scripts/copy-engine.mjs`).
- **Усередині Worker (лише локально):** `SCT_WASM_ENGINE=1 npm run build`, потім `npx wrangler dev -c dist/chess/wrangler.json --var EVAL_MODE:wasm`. Збірка з рушієм ≈ 1.25 MB gzip, але глибина 12 потребує ~200 мс CPU — більше за ліміт безкоштовного плану Workers, тому типова збірка рушія не містить.

---

## 🧪 Тестування та верифікація якості

Проєкт повністю покритий автоматизованими тестами:

```bash
# Перевірка типів TypeScript
npm run typecheck

# 147 Unit та API тестів (Node.js Test Runner)
npm test

# Збірка (Worker + Client)
npm run build

# End-to-end тести (Playwright)
npm run test:e2e

# Перевірка доступності axe-core (0 violations)
python tests/e2e/axe_audit.spec.py

# Перевірка мобільного переповнення (overflow = 0)
python tests/e2e/mobile-overflow.spec.py

# Тести продуктивності QR-01 та QR-02
node scripts/perf-qr01.mjs
node scripts/perf-qr02.mjs

# Бенчмарк Stockfish WASM (100 позицій Lichess, глибина 12)
npm run bench:engine

# Стрес-тест черги: 50 паралельних імпортів (+ перезапуск сервера)
npm run build && npm run stress:imports
npm run stress:imports -- --restart-drill
```

Детальні інструкції для ручного тестування: [`docs/FRIENDS_TEST_GUIDE.md`](docs/FRIENDS_TEST_GUIDE.md).
Актуальна версія для тестування й подальшої розробки — [sct-public](https://github.com/dmyrkoo/sct-public).

---

## 📂 Структура репозиторію

```text
├── docs/                      # Повна технічна документація та записка
│   ├── images/                # 7 UML/Архітектурних діаграм та UI скріншоти
│   ├── FRIENDS_TEST_GUIDE.md  # Інструкція для тестувальників
│   ├── SCT_Пояснювальна_записка.docx # Офіційна пояснювальна записка (33 стор.)
│   └── SCT_Пояснювальна_записка.pdf  # PDF-експорт записки
├── scripts/                   # Утиліти: міст Stockfish, імпорт баз, perf-проби
├── src/
│   ├── app/                   # React 19 Frontend (Board, Panels, Audio, Libs)
│   ├── shared/                # Ізоморфна шахова бізнес-логіка (chess.js, SM-2, ECO)
│   └── worker/                # Backend на Cloudflare Workers (Hono REST API, D1)
├── tests/                     # 147 Unit/API тестів + Playwright E2E сценарії
└── package.json
```

---

## 📄 Ліцензія

Розповсюджується під ліцензією [MIT](LICENSE). Використовувані датасети шахових задач мають статус **CC0 / Public Domain**.

Рушій **Stockfish.js 19.0.1** (GPL-3.0) постачається як окремий незмінений файл (`public/engine/`, копіюється з `node_modules/stockfish` скриптом `scripts/copy-engine.mjs`) і не є частиною коду SCT. Деталі — у [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
