# THINKING — SCT P0/P1 remediation

## Goals

- Keep the existing React/TS + Cloudflare Workers/Hono + D1 architecture.
- Close every P0 and P1 defect from `docs/SCT_AI_HANDOFF.md` in its prescribed order.
- Prove each fix with API tests and E2E tests, not self-report.
- Leave documentation that matches the code, including an honest QR-03 statement.
- Preserve the uncommitted modular refactor; never reset the worktree.

## Constraints

- UI and user-facing copy stay Ukrainian.
- Coursework domain model must stay recognizable: 8 domain tables plus `access_denial_log`, `trainer_student` composite PK, FR/UC identifiers.
- No new production service or paid dependency is required.
- Local D1 is dirty; migrations must be idempotent and must not require deleting `.wrangler`.
- Import QR-01 target is ≤ 5 s for ~80 half-moves; QR-02 target is ≤ 3 s.
- The fix for answer leakage must not break SM-2 grading in the UI.
- Background analysis must survive Worker request termination; use `waitUntil` and persist progress.
- Tests must not depend on live Lichess for every run; deterministic test mode is required.

## Top risks

1. **QR-01 architecture is the deepest change.** Async import + polling touches API contract, Worker lifecycle, UI state, and tests. Mitigation: define the contract first (`201 analyzing` + `/status`), persist progress, add a perf probe, and keep a synchronous fallback path for tiny games/tests.
2. **Security refactor can break legitimate trainer/student access or SM-2 rating.** Mitigation: centralize access lookup (`puzzle -> classification -> move -> game`), add an IDOR matrix, keep the correct answer only in the POST response, and update the puzzle UI to retain the submitted move locally.
3. **Schema migration on a dirty local DB.** Adding `source`, `kind`, a unique link index, and cascade requires table rebuilds/dedup. Mitigation: idempotent migrations, dedupe before unique index, copy/rename in a transaction, and tests on a disposable SQLite DB.
4. **Test harness drift from D1.** A shim can pass while real D1 fails. Mitigation: implement the exact D1 subset used by the app, run API tests against it, and run a real-server E2E/perf pass against Wrangler.
5. **Scope is large.** Ten phases with overlapping files. Mitigation: phase gates, no phase advances without its own acceptance evidence, and a final audit re-reads the original roadmap.

## Non-obvious dependencies

- UCI validation (D-10) must land with the IDOR/answer-leak fix (D-01) because both change the attempt contract and the puzzle UI.
- `kind='rating'` (D-04) must precede the average-attempts fix; otherwise rating rows keep inflating `avg_attempts`.
- `source` migration (D-11) must precede route/UI source labels.
- Cascade migration (D-12) depends on a clean puzzle table; run it after the security contract is stable.
- Trainer period/trend depends on the stable attempt contract from D-01/UCI validation (phase 2), completed analysis/puzzles (phase 3), link dedupe, and correct attempt filtering; UI unlink depends on allowing bodyless `DELETE`.
- Eval `source` persistence (D-11) depends on the background analysis path from phase 3; the migration itself is independent.
- Docs phase depends on factual outputs from all previous phases.

## Key decisions / assumptions to confirm in plan review

- **QR-01:** asynchronous analysis with cache-first + bounded concurrency; import response is fast, `/status` reports progress, UI polls.
- **Demo auth:** local-only `POST /api/demo/session` with roles; no production role switching.
- **Trainer links:** keep composite PK for coursework, add unique active pair and update-on-relink.
- **QR-03:** document availability target 99.5%, not determinism; distinguish Lichess vs minimax source.
- **10 MB:** PGN limit, HTTP body limit 10 MB + 64 KB envelope margin.
- **Test stack:** Node API tests with `node:sqlite` D1 adapter; Python Playwright E2E against port 5184.

## Best practices applied

- Test-first for every behavior change; regression test before/with fix.
- Server-side authorization and validation for every puzzle mutation.
- Bounded concurrency and explicit retry/timeout for external eval calls.
- Idempotent migrations; no destructive reset.
- Accessible help dialog and visible analysis states.
- Evidence-first completion: command output and E2E/perf artifacts, not narrative claims.
