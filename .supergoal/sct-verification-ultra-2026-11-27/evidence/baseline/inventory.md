# Інвентар маршрутів і панелей SCT

На 27 листопада 2026 року Hono реєструє 20 прикладних маршрутів через п’ять маршрутизаторів. Ідентифікатори сценаріїв і вимог взято зі START_HERE_SCT.md. Спільна перевірка доступу UC-08 / FR-15 поширюється на захищені ресурси.

| Метод | Маршрут | Модуль | Призначення та вимоги |
|---|---|---|---|
| POST | /api/session | middleware/auth.ts | Створення або відновлення сесії, UC-08 / FR-15 |
| POST | /api/demo/session | middleware/auth.ts | Демо-сесія з роллю, інфраструктура UC-08 / FR-15 |
| POST | /api/games/import | routes/games.ts | Імпорт однієї партії, UC-01 / FR-01, FR-03, FR-04, QR-01 |
| POST | /api/games/import-batch | routes/games.ts | Пакетний імпорт партій, UC-01 / FR-01, FR-03, FR-04 |
| GET | /api/games | routes/games.ts | Список партій користувача, UC-01 / FR-08 |
| GET | /api/games/:id | routes/games.ts | Дані партії, UC-01 / FR-08 |
| GET | /api/games/:id/moves | routes/games.ts | Ходи й оцінки для перегляду, UC-01, UC-03 / FR-05, FR-08 |
| GET | /api/games/:id/status | routes/games.ts | Статус і лічильники, UC-01 / FR-08 |
| POST | /api/games/:id/analyze | routes/games.ts | Аналіз і генерація вправ, UC-03, UC-04 / FR-05–FR-09 |
| POST | /api/positions/analyze | routes/positions.ts | Валідація FEN, оцінювання та кеш, UC-02, UC-03 / FR-02, FR-05–FR-07 |
| POST | /api/puzzles/import-book | routes/puzzles.ts | Додаткове джерело вправ для UC-05 / FR-10 |
| GET | /api/games/:id/puzzles | routes/puzzles.ts | Вправи за партією, UC-04, UC-05 / FR-09, FR-10 |
| POST | /api/puzzles/:id/attempt | routes/puzzles.ts | Відповідь, оцінка та планування, UC-05 / FR-10–FR-12 |
| GET | /api/puzzles/due | routes/puzzles.ts | Вправи до повторення, UC-05, UC-06 / FR-10, FR-13 |
| GET | /api/puzzles/schedule | routes/puzzles.ts | Графік повторень, UC-06 / FR-13 |
| POST | /api/trainer/link | routes/trainer.ts | Зв’язок тренера й учня, UC-07, UC-08 / FR-14, FR-15 |
| POST | /api/trainer/students | routes/trainer.ts | Альтернативний маршрут тієї самої операції, UC-07, UC-08 / FR-14, FR-15 |
| GET | /api/trainer/students | routes/trainer.ts | Перелік учнів, UC-07 / FR-14 |
| DELETE | /api/trainer/students/:student_id | routes/trainer.ts | Припинення зв’язку, UC-07, UC-08 / FR-14, FR-15 |
| GET | /api/trainer/students/:id/progress | routes/trainer.ts | Звіт про прогрес за період, UC-07 / FR-14, QR-02 |

Файл src/worker/index.ts встановлює обмеження тіла запиту та middleware сесії для /api/*. Невідомий шлях API повертає 404. За наявності конфігурації зовнішнього входу запит проходить через обгортку Freebuff, за її відсутності /auth/* повертає 503. Інші шляхи обслуговує ASSETS.

## Панелі та діалог

| Компонент src/app/components | Сценарій та вимоги |
|---|---|
| ImportPanel | Імпорт PGN і книг вправ, UC-01, UC-05 / FR-01, FR-03, FR-04, FR-10 |
| GamesListPanel | Перегляд партій і стану аналізу, UC-01 / FR-08 |
| GameReviewPanel | Перегляд ходів, оцінок та вправ, UC-01, UC-03, UC-04 / FR-05–FR-10 |
| FenAnalyzePanel | Окремий аналіз FEN, UC-02, UC-03 / FR-02, FR-05–FR-07 |
| PuzzlesPanel | Розв’язання та повторення, UC-05, UC-06 / FR-10–FR-13 |
| TrainerPanel | Зв’язок із учнями та прогрес, UC-07, UC-08 / FR-14, FR-15 |
| HelpDialog | Довідкова інфраструктура, яку відкриває App.tsx |

Рейтинг вправи приймає маршрут спроби. Окремого маршруту рейтингу у початковій версії немає.

