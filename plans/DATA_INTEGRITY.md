# DATA INTEGRITY — звіт перевірки локальної D1 БД (read-only)

**Джерело:** `.wrangler/state/v3/d1/miniflare-D1DatabaseObject/9ba2b04bf514d9facfd57ed57d849e77241a7adc99d1c1545d06688b43d84248.sqlite` (перевірено через `node:sqlite` у режимі `readOnly: true`).

## Лічильники таблиць
| Таблиця | Кількість рядків |
|---|---:|
| `puzzle` | **10 518** (із них 8 403 `origin = 'book'` без `classification_id`, 2 115 аналітичних) |
| `puzzle_attempt` | **36** |
| `game` | **724** |
| `users` | **221** |

## Перевірки цілісності
- **Orphan analysis puzzles (`origin = 'analysis'` без валідної `move_classification`):** **0** (PASS)
- **Дублікати активних зв'язків тренера (`trainer_student` за `(trainer_id, student_id)`):** **0** (PASS)
