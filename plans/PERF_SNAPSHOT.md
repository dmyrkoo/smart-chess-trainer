# PERF SNAPSHOT — Smart Chess Trainer (2026-11-29)

**Середовище:** `http://127.0.0.1:5184` (без змін коду).

## QR-01 (`node scripts/perf-qr01.mjs`)
- **Статус:** `ok: true` (`within_5s: true`)
- **Час відповіді імпорту (`elapsed_ms`):** **185 мс** (бюджет 5 000 мс)
- **Перехід статусу:** `analyzing` → `complete`
- **Оброблено:** 87 ходів, 88/88 позицій, 67 вправ

## QR-02 (`node scripts/perf-qr02.mjs`)
- **Статус:** `ok: true` (`iterations: 10`, бюджет 3 000 мс)
- **min:** 26 мс
- **p50 (median):** **31 мс**
- **p95:** **36 мс**
- **max:** 36 мс
