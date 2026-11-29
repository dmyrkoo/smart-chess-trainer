# Покриття сценаріїв UC-01–UC-08

Поточний запуск перевірив 63 модульні та API-тести й чотири браузерні сценарії. Перелік нижче вказує, який результат підтверджено для кожного прецеденту. Для докладного покриття окремих маршрутів див. [матрицю API](api-matrix.md).

| Прецедент | Вимоги | Підтверджена поведінка | Перевірки й результати |
|---|---|---|---|
| UC-01 | FR-01, 03, 04, 08, 10 | Імпорт, перевірка дубліката, список і стан партії | [imports a small PGN fast (201 analyzing) and completes in the background](../baseline/test.log) · [games list refreshed after completion](../baseline/e2e.log) |
| UC-02 | FR-02 | Перевірка окремої позиції FEN | [rejects a malformed FEN with 400](../baseline/test.log) · [analyzes a FEN and caches the result](../baseline/test.log) |
| UC-03 | FR-05–07 | Повторне використання оцінок та збереження джерела | [reuses cached evaluations when importing a different game (QR-01 cache)](../baseline/test.log) · [persists and returns the evaluation source for fresh and cached results (D-11)](../baseline/test.log) |
| UC-04 | FR-09 | Генерація вправ за класифікованими помилками | [generates puzzle candidate with correct move and difficulty](../baseline/test.log) · [67 вправ, 88/88 оцінених позицій](../baseline/perf-qr01.json) |
| UC-05 | FR-10–12 | Запис відповіді та оцінювання розв'язання | [returns correct_move only after a legal attempt](../baseline/test.log) · [correct move is accepted and rated](../baseline/e2e.log) |
| UC-06 | FR-13 | Інтервали повторення та групи розкладу | [calculates Leitner repetition intervals correctly](../baseline/test.log) · [buckets an exact +1 day schedule as tomorrow (D-08)](../baseline/test.log) |
| UC-07 | FR-14 | Період звіту тренера й припинення зв’язку з учнем | [accepts a period filter and returns a numeric trend](../baseline/test.log) · [unlink removes the active link](../baseline/e2e.log) |
| UC-08 | FR-15 | Обмеження доступу до власних даних і панелі тренера | [denies trainer endpoints to a player with 403](../baseline/test.log) · [denies access to another player's game with 403](../baseline/test.log) |

