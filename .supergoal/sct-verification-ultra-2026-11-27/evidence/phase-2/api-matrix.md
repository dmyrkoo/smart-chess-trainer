# Матриця відповідей SCT

Окремий запуск герметичних тестів Hono та SQLite. Кожен рядок прив’язаний до названого тесту. Роль показано до виконання запиту.

| Метод | Шлях | Роль | Очікувані статуси маршруту | Фактичний | Тест |
|---|---|---|---|---:|---|
| DELETE | /api/trainer/students/:id | trainer | 200, 204, 403, 404 | 200 | unlinks a student and then denies progress access |
| GET | /api/games | guest | 200, 401 | 401 | returns 401 without a session cookie |
| GET | /api/games | player | 200, 401 | 200 | denies another user access to a book puzzle with 403 |
| GET | /api/games/:id | player | 200, 403, 404 | 200 | denies another user access to a book puzzle with 403 |
| GET | /api/games/:id | player | 200, 403, 404 | 403 | denies access to another player's game with 403 |
| GET | /api/games/:id/moves | player | 200, 403, 404 | 200 | imports a small PGN fast (201 analyzing) and completes in the background |
| GET | /api/games/:id/moves | player | 200, 403, 404 | 403 | denies access to another player's game with 403 |
| GET | /api/games/:id/puzzles | player | 200, 403, 404 | 200 | denies a cross-user puzzle attempt with 403 and does not pollute schedule (D-01) |
| GET | /api/games/:id/puzzles | player | 200, 403, 404 | 200 | does not leak correct_move in GET /puzzles or /due |
| GET | /api/games/:id/puzzles | player | 200, 403, 404 | 200 | rejects an invalid UCI answer with 400 (D-10) |
| GET | /api/games/:id/puzzles | player | 200, 403, 404 | 200 | returns correct_move only after a legal attempt |
| GET | /api/games/:id/status | player | 200, 403, 404 | 200 | cascades game deletion through moves, classifications, puzzles and attempts |
| GET | /api/games/:id/status | player | 200, 403, 404 | 200 | denies another user access to a book puzzle with 403 |
| GET | /api/games/:id/status | player | 200, 403, 404 | 200 | imports a small PGN fast (201 analyzing) and completes in the background |
| GET | /api/games/:id/status | player | 200, 403, 404 | 200 | reuses cached evaluations when importing a different game (QR-01 cache) |
| GET | /api/games/:id/status | player | 200, 403, 404 | 403 | denies access to another player's game with 403 |
| GET | /api/puzzles/due | player | 200, 401 | 200 | denies another user access to a book puzzle with 403 |
| GET | /api/puzzles/due | player | 200, 401 | 200 | does not leak correct_move in GET /puzzles or /due |
| GET | /api/puzzles/due | player | 200, 401 | 200 | imports a book, dedupes it, and exposes it as a due book puzzle |
| GET | /api/puzzles/schedule | player | 200 | 200 | denies a cross-user puzzle attempt with 403 and does not pollute schedule (D-01) |
| GET | /api/puzzles/schedule | player | 200 | 200 | denies another user access to a book puzzle with 403 |
| GET | /api/trainer/students | admin | 200, 201, 403 | 200 | creates an admin and can access trainer endpoints |
| GET | /api/trainer/students | player | 200, 201, 403 | 403 | denies trainer endpoints to a player with 403 |
| GET | /api/trainer/students | trainer | 200, 201, 403 | 200 | creates a trainer via the local demo endpoint and can list students |
| GET | /api/trainer/students | trainer | 200, 201, 403 | 200 | does not create duplicate links on re-link |
| GET | /api/trainer/students/:id/progress | trainer | 200, 400, 403, 404 | 200 | accepts a period filter and returns a numeric trend |
| GET | /api/trainer/students/:id/progress | trainer | 200, 400, 403, 404 | 200 | links a trainer to a student and reads progress |
| GET | /api/trainer/students/:id/progress | trainer | 200, 400, 403, 404 | 400 | rejects a lone period bound and a reversed range with 400 |
| GET | /api/trainer/students/:id/progress | trainer | 200, 400, 403, 404 | 403 | unlinks a student and then denies progress access |
| POST | /api/demo/session | guest | 200, 403, 404 | 200 | accepts a period filter and returns a numeric trend |
| POST | /api/demo/session | guest | 200, 403, 404 | 200 | creates a trainer via the local demo endpoint and can list students |
| POST | /api/demo/session | guest | 200, 403, 404 | 200 | creates an admin and can access trainer endpoints |
| POST | /api/demo/session | guest | 200, 403, 404 | 200 | denies another user access to a book puzzle with 403 |
| POST | /api/demo/session | guest | 200, 403, 404 | 200 | does not create duplicate links on re-link |
| POST | /api/demo/session | guest | 200, 403, 404 | 200 | links a trainer to a student and reads progress |
| POST | /api/demo/session | guest | 200, 403, 404 | 200 | rejects a lone period bound and a reversed range with 400 |
| POST | /api/demo/session | guest | 200, 403, 404 | 200 | unlinks a student and then denies progress access |
| POST | /api/games/:id/analyze | player | 200, 202, 403, 404, 409 | 200 | denies another user access to a book puzzle with 403 |
| POST | /api/games/:id/analyze | player | 200, 202, 403, 404, 409 | 404 | denies access to another player's game with 403 |
| POST | /api/games/import | player | 201, 400, 403, 409, 413, 415 | 201 | accepts a 10 MB−1 PGN and rejects exactly 10 MB with a JSON 413 |
| POST | /api/games/import | player | 201, 400, 403, 409, 413, 415 | 201 | accepts a period filter and returns a numeric trend |
| POST | /api/games/import | player | 201, 400, 403, 409, 413, 415 | 201 | cascades game deletion through moves, classifications, puzzles and attempts |
| POST | /api/games/import | player | 201, 400, 403, 409, 413, 415 | 201 | denies a cross-user puzzle attempt with 403 and does not pollute schedule (D-01) |
| POST | /api/games/import | player | 201, 400, 403, 409, 413, 415 | 201 | denies access to another player's game with 403 |
| POST | /api/games/import | player | 201, 400, 403, 409, 413, 415 | 201 | does not leak correct_move in GET /puzzles or /due |
| POST | /api/games/import | player | 201, 400, 403, 409, 413, 415 | 201 | imports a small PGN fast (201 analyzing) and completes in the background |
| POST | /api/games/import | player | 201, 400, 403, 409, 413, 415 | 201 | rejects a duplicate PGN with 409 |
| POST | /api/games/import | player | 201, 400, 403, 409, 413, 415 | 201 | rejects an invalid UCI answer with 400 (D-10) |
| POST | /api/games/import | player | 201, 400, 403, 409, 413, 415 | 201 | returns correct_move only after a legal attempt |
| POST | /api/games/import | player | 201, 400, 403, 409, 413, 415 | 201 | reuses cached evaluations when importing a different game (QR-01 cache) |
| POST | /api/games/import | player | 201, 400, 403, 409, 413, 415 | 400 | rejects an empty PGN with 400 |
| POST | /api/games/import | player | 201, 400, 403, 409, 413, 415 | 403 | rejects a cross-site Origin with 403 |
| POST | /api/games/import | player | 201, 400, 403, 409, 413, 415 | 403 | rejects a state-changing request with no Origin and no Sec-Fetch-Site (fail closed) |
| POST | /api/games/import | player | 201, 400, 403, 409, 413, 415 | 409 | rejects a duplicate PGN with 409 |
| POST | /api/games/import | player | 201, 400, 403, 409, 413, 415 | 413 | accepts a 10 MB−1 PGN and rejects exactly 10 MB with a JSON 413 |
| POST | /api/games/import | player | 201, 400, 403, 409, 413, 415 | 413 | returns 413 JSON above the HTTP body limit (no 500/HTML) |
| POST | /api/games/import | player | 201, 400, 403, 409, 413, 415 | 415 | rejects a non-JSON body with 415 |
| POST | /api/games/import-batch | player | 200, 201, 400, 413 | 200 | denies another user access to a book puzzle with 403 |
| POST | /api/games/import-batch | player | 200, 201, 400, 413 | 400 | denies another user access to a book puzzle with 403 |
| POST | /api/positions/analyze | player | 200, 400 | 200 | analyzes a FEN and caches the result |
| POST | /api/positions/analyze | player | 200, 400 | 200 | persists and returns the evaluation source for fresh and cached results (D-11) |
| POST | /api/positions/analyze | player | 200, 400 | 400 | rejects a malformed FEN with 400 |
| POST | /api/puzzles/:id/attempt | player | 200, 400, 403, 404 | 200 | cascades game deletion through moves, classifications, puzzles and attempts |
| POST | /api/puzzles/:id/attempt | player | 200, 400, 403, 404 | 200 | denies another user access to a book puzzle with 403 |
| POST | /api/puzzles/:id/attempt | player | 200, 400, 403, 404 | 200 | imports a book, dedupes it, and exposes it as a due book puzzle |
| POST | /api/puzzles/:id/attempt | player | 200, 400, 403, 404 | 200 | returns correct_move only after a legal attempt |
| POST | /api/puzzles/:id/attempt | player | 200, 400, 403, 404 | 400 | rejects an invalid UCI answer with 400 (D-10) |
| POST | /api/puzzles/:id/attempt | player | 200, 400, 403, 404 | 403 | denies a cross-user puzzle attempt with 403 and does not pollute schedule (D-01) |
| POST | /api/puzzles/:id/attempt | player | 200, 400, 403, 404 | 403 | denies another user access to a book puzzle with 403 |
| POST | /api/puzzles/import-book | player | 200, 201, 400 | 200 | denies another user access to a book puzzle with 403 |
| POST | /api/puzzles/import-book | player | 200, 201, 400 | 200 | imports a book, dedupes it, and exposes it as a due book puzzle |
| POST | /api/puzzles/import-book | player | 200, 201, 400 | 400 | rejects a book without FEN positions with 400 |
| POST | /api/session | guest | 200, 403 | 200 | accepts a 10 MB−1 PGN and rejects exactly 10 MB with a JSON 413 |
| POST | /api/session | guest | 200, 403 | 200 | analyzes a FEN and caches the result |
| POST | /api/session | guest | 200, 403 | 200 | cascades game deletion through moves, classifications, puzzles and attempts |
| POST | /api/session | guest | 200, 403 | 200 | creates a guest session with a player role |
| POST | /api/session | guest | 200, 403 | 200 | creates all 9 domain tables |
| POST | /api/session | guest | 200, 403 | 200 | denies a cross-user puzzle attempt with 403 and does not pollute schedule (D-01) |
| POST | /api/session | guest | 200, 403 | 200 | denies access to another player's game with 403 |
| POST | /api/session | guest | 200, 403 | 200 | denies another user access to a book puzzle with 403 |
| POST | /api/session | guest | 200, 403 | 200 | denies trainer endpoints to a player with 403 |
| POST | /api/session | guest | 200, 403 | 200 | does not leak correct_move in GET /puzzles or /due |
| POST | /api/session | guest | 200, 403 | 200 | ignores a role supplied in the session JSON (no privilege escalation) |
| POST | /api/session | guest | 200, 403 | 200 | imports a book, dedupes it, and exposes it as a due book puzzle |
| POST | /api/session | guest | 200, 403 | 200 | imports a small PGN fast (201 analyzing) and completes in the background |
| POST | /api/session | guest | 200, 403 | 200 | persists and returns the evaluation source for fresh and cached results (D-11) |
| POST | /api/session | guest | 200, 403 | 200 | rejects a book without FEN positions with 400 |
| POST | /api/session | guest | 200, 403 | 200 | rejects a cross-site Origin with 403 |
| POST | /api/session | guest | 200, 403 | 200 | rejects a duplicate PGN with 409 |
| POST | /api/session | guest | 200, 403 | 200 | rejects a malformed FEN with 400 |
| POST | /api/session | guest | 200, 403 | 200 | rejects a non-JSON body with 415 |
| POST | /api/session | guest | 200, 403 | 200 | rejects a state-changing request with no Origin and no Sec-Fetch-Site (fail closed) |
| POST | /api/session | guest | 200, 403 | 200 | rejects an empty PGN with 400 |
| POST | /api/session | guest | 200, 403 | 200 | rejects an invalid UCI answer with 400 (D-10) |
| POST | /api/session | guest | 200, 403 | 200 | returns 413 JSON above the HTTP body limit (no 500/HTML) |
| POST | /api/session | guest | 200, 403 | 200 | returns correct_move only after a legal attempt |
| POST | /api/session | guest | 200, 403 | 200 | reuses cached evaluations when importing a different game (QR-01 cache) |
| POST | /api/trainer/link | trainer | 200, 201, 400, 403, 404, 409 | 201 | denies another user access to a book puzzle with 403 |
| POST | /api/trainer/link | trainer | 200, 201, 400, 403, 404, 409 | 400 | denies another user access to a book puzzle with 403 |
| POST | /api/trainer/students | trainer | 200, 201, 403 | 201 | accepts a period filter and returns a numeric trend |
| POST | /api/trainer/students | trainer | 200, 201, 403 | 201 | does not create duplicate links on re-link |
| POST | /api/trainer/students | trainer | 200, 201, 403 | 201 | links a trainer to a student and reads progress |
| POST | /api/trainer/students | trainer | 200, 201, 403 | 201 | rejects a lone period bound and a reversed range with 400 |
| POST | /api/trainer/students | trainer | 200, 201, 403 | 201 | unlinks a student and then denies progress access |
