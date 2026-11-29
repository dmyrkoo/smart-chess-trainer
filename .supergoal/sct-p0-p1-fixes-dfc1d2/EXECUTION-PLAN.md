# Execution plan — resumed 2026-11-26

## Verified state before resuming

| Phase | Status | Evidence |
|---|---|---|
| 1 Test foundation | DONE | `tests/helpers/d1-sqlite.ts`, `tests/api.test.ts`, 51 tests pass |
| 2 Secure puzzle API | DONE | IDOR 403, UCI 400, no `correct_move` in GET/due, schedule scoped |
| 3 Fast import QR-01 | PARTIAL | bounded concurrency exists; async import, polling, perf probe missing |
| 4 Demo access | DONE | `/api/demo/session`, role tests |
| 5 Trainer FR-14 | PARTIAL | API period/trend/dedupe/unlink done; UI trend hardcoded; rating rows counted; no period validation; no E2E |
| 6 Review & scheduling | DONE | `pe_before.best_move`, book threshold, 8-position counters, bucket rounding |
| 7 Limits & integrity | PARTIAL | body limit, PGN size, source column done; cascade rebuild, tests, unknown-source label missing |
| 8 Help & UX | NOT STARTED | dead help button still `onClick={() => {}}` |
| 9 Documentation | NOT STARTED | README still claims deterministic adapter, 5173, Stockfish |
| 10 Polish & audit | NOT STARTED | — |
| 7b Puzzle books (new, user request) | NOT STARTED | PGN puzzle-book import design + implementation |

## Execution order

1. Phase 7 schema first (nullable `classification_id`, `owner_id`, `origin`, book metadata, cascade rebuild).
2. Phase 7b PGN puzzle book parser + API + UI + sample + tests.
3. Phase 3 completion (async import via `waitUntil`, chunked persistence, UI polling, perf script, tests).
4. Phase 5 completion (`kind` column, period validation, honest trend UI, schedule refresh, tests).
5. Phase 7 tests (10 MB boundary, source, cascade, idempotent migration).
6. Phase 8 help dialog + analysis/loading/error states + E2E.
7. Phase 9 docs truth + verification report + final summary + self-test guide.
8. Phase 10 full regression, perf, E2E, security matrix, audit.

## Guardrails

- Do not reset/checkout the dirty worktree.
- Keep the modular refactor (routes/, components/, db/, middleware/).
- All new user-facing copy in Ukrainian.
- Every fix gets a test or a reproducible command.
