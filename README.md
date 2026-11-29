# Smart Chess Trainer (SCT) ♟️🚀

[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61dafb.svg)](https://react.dev/)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-Hono-orange.svg)](https://workers.cloudflare.com/)
[![Cloudflare D1](https://img.shields.io/badge/Cloudflare_D1-SQLite-yellow.svg)](https://developers.cloudflare.com/d1/)
[![Tests](https://img.shields.io/badge/Tests-115%2F115%20PASS-brightgreen.svg)]()
[![A11y](https://img.shields.io/badge/WCAG_2.2_AA-0_Violations-success.svg)]()
[![Puzzles Bank](https://img.shields.io/badge/Puzzle_Bank-10%2C518_Exercises-purple.svg)]()

> **Smart Chess Trainer (SCT)** — повноцінна open-source web-система для інтелектуального аналізу шахових партій, автогенерації тактичних вправ на основі власних помилок та інтервального повторення (Spaced Repetition: SuperMemo SM-2 / Leitner).

---

## 🌟 Ключові можливості (Features)

- **⚡ Блискавичний імпорт PGN (QR-01 ≤ 100 мс):** Асинхронний бекграундний аналіз через Cloudflare `waitUntil` з опитуванням прогресу в реальному часі. Підтримка великих PGN до 10 МБ із захистом від DoS (`413` JSON) та дедуплікацією (`409`).
- **🧠 Гібридний каскад оцінки позицій:**
  1. *Lichess Cloud Evaluation API* (миттєвий хмарний кеш мільйонів позицій);
  2. *Stockfish HTTP / Local Bridge* (глибина 12+, локальний міст через Node child_process під `stockfish.exe`);
  3. *Вбудований детермінований Minimax Alpha-Beta fallback* (повна автономність без інтернету).
- **♟️ Шаховий QoL високого рівня:**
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
Показує роботу неблокуючого прийому PGN, планування аналізу через `waitUntil`, каскад Lichess -> Stockfish -> Minimax та поллінг статусу.

![Діаграма послідовності](docs/images/sequence_import_eval.png)

### 3. Діаграма станів (State Lifecycle: Game & SM-2)
Життєвий цикл аналізу гри (`importing -> analyzing -> complete`) та переходи вправ за алгоритмом інтервальних повторень.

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

---

## 🧪 Тестування та верифікація якості

Проєкт повністю покритий автоматизованими тестами:

```bash
# Перевірка типів TypeScript
npm run typecheck

# 115 Unit та API тестів (Node.js Test Runner)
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
```

Детальні інструкції для ручного тестування: [`docs/FRIENDS_TEST_GUIDE.md`](docs/FRIENDS_TEST_GUIDE.md).

---

## 📂 Структура репозиторію

```text
├── docs/                      # Повна технічна документація та записка
│   ├── images/                # 7 UML/Архітектурних діаграм та UI скріншоти
│   ├── FRIENDS_TEST_GUIDE.md  # Інструкція для тестувальників
│   ├── SCT_Пояснювальна_записка.docx # Офіційна пояснювальна записка (36 стор.)
│   └── SCT_Пояснювальна_записка.pdf  # PDF-експорт записки
├── scripts/                   # Утиліти: міст Stockfish, імпорт баз, perf-проби
├── src/
│   ├── app/                   # React 19 Frontend (Board, Panels, Audio, Libs)
│   ├── shared/                # Ізоморфна шахова бізнес-логіка (chess.js, SM-2, ECO)
│   └── worker/                # Backend на Cloudflare Workers (Hono REST API, D1)
├── tests/                     # 115 Unit/API тестів + Playwright E2E сценарії
└── package.json
```

---

## 📄 Ліцензія

Розповсюджується під ліцензією [MIT](LICENSE). Використовувані датасети шахових задач мають статус **CC0 / Public Domain**.
