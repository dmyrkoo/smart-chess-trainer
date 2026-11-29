# DOCS CONSISTENCY — узгодженість документації (2026-11-29)

## Що оновлено
- **`README.md`:**
  - Актуалізовано кількість тестів: `95 тестів, 28 наборів` (раніше 88/26).
  - Додано фактичні метрики продуктивності з `plans/PERF_SNAPSHOT.md`: `QR-01 = 185 мс`, `QR-02 p50 = 31 мс, p95 = 36 мс`.
  - Додано фактичний обсяг локального банку вправ (`10 518` вправ у D1, зокрема `Polgar 5334` та `Encyclopaedia 6th`).
  - Підтверджено стек (Lichess Cloud + Minimax fallback без Stockfish), порт `127.0.0.1:5184` та відповідність усіх `UC-01..UC-08`, `FR-01..FR-15`, `QR-01..QR-03` до `docs/SCT_VERIFICATION_REPORT.md`.

## Що перевірено як історичні документи
- `docs/SCT_AI_HANDOFF.md` (аудит 24.11.2026) — позначений як історичний із посиланням на `docs/SCT_VERIFICATION_REPORT.md`.
- `docs/UI_UX_AUDIT.md` (аудит 23.11.2026) — позначений як історичний із посиланням на `docs/SCT_VERIFICATION_REPORT.md`.
- `CODE_QUALITY_REVIEW.md` (аудит 23.11.2026) — позначений як історичний із посиланням на `docs/SCT_VERIFICATION_REPORT.md`.

## Підсумок узгодженості
- Усі ключові документи (`README.md`, `VERIFICATION_SUMMARY.md`, `docs/CHESS_PUZZLE_INVENTORY.md`, `docs/SCT_VERIFICATION_REPORT.md`, `plans/PERF_SNAPSHOT.md`, `plans/DATA_INTEGRITY.md`) узгоджені між собою та з фактичними результатами `npm run typecheck`, `npm test` (95/95) і `npm run build`.
