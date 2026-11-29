# THINKING — SCT P0/P1 Hardening

## Goals
1. Reproduce P0 IDOR and QR-01 with transcript evidence (done in planning).
2. Close P0: IDOR/answer leakage, QR-01, demo auth/seed.
3. Close P1: FR-14, best_move/book/counters/bucket, 10MB/UCI/source/cascade.
4. Add API integration tests and Playwright E2E tests.
5. Update documentation so it matches the code.
6. Leave the uncommitted modular refactor intact.

## Constraints
- Windows 10/11 + PowerShell; Node 26.3.1; Python 3.12.6 + Playwright installed; Wrangler 4.151.3.
- React 19 + TypeScript 5.9 + Vite 8; Cloudflare Workers + Hono 4; D1 local.
- `npm run dev` on 5184; local D1 in `.wrangler/state/v3/d1/...`.
- No `git reset/checkout`; working tree has the real refactor.
- Code changes only after the user confirms the plan.
- Respond to the user in Ukrainian.

## Risks (top 3)
1. **IDOR fix breaks trainer/rating flow.** Removing `correct_move` from GET/due breaks `PuzzlesPanel.handleSM2Rating`, which currently submits `currentPuzzle.correct_move`. Mitigation: add a rating-only endpoint / update the latest answer attempt; keep `correct_move` out of all pre-answer responses; test owner, stranger, trainer, admin.
2. **QR-01 cannot be guaranteed on cold cache if Lichess is slow.** 87 sequential requests with 1.5 s timeout explain 153 s. Mitigation: bounded concurrency (8), shorter timeout, retry/backoff, cache-first, fast fallback depth, and a hybrid import budget: HTTP 201 ≤ 5 s; if analysis exceeds budget, status `analyzing` + background continuation; UI polls `/status`. Measure both request and completion.
3. **Schema migrations on an existing polluted D1.** `source` column, cascade trigger, rating semantics, and duplicate trainer links must not destroy data. Mitigation: additive `ALTER TABLE ... ADD COLUMN` in `initialize()`, idempotent trigger creation, no table rebuild, tests on a separate D1 state dir.

## Non-obvious dependencies
- Phase 1 (test harness) must isolate D1 state; otherwise IDOR/QR-01 tests pollute the user's DB.
- Phase 2 (ownership + rating semantics) feeds Phase 5 (`avg_attempts`), Phase 7 (UCI/attempt tests), and Phase 8 (cascade delete).
- Phase 3 (status/progressive analysis) defines the `importing → analyzing → complete|failed` contract used by Phase 6 counters and Phase 9 E2E.
- Phase 4 (demo auth) is needed for trainer E2E in Phase 5 and Phase 9.
- Phase 6 (`best_move`/`best_reply` semantics) must be settled before Phase 9's acceptance matrix.
- Phase 7 (input limits) and Phase 8 (data integrity) are independent of each other but both depend on Phase 2's attempt/ownership contract.
- Phase 9 is the Polish & Harden phase; it assumes Phases 1–8 are green.

## Self-critique (Stage 6a)
1. **Falsifiability:** Phase 3 originally said "when Lichess responds" and Phase 5 used a single-run p95. Rewritten to deterministic `SCT_EVAL_MODE=offline`/mocked-fetch criteria and "median of 3 runs".
2. **Phase atomicity:** The original Phase 7 mixed 10 MB/UCI limits with `source`/cascade integrity. Split into Phase 7 (input limits and validation) and Phase 8 (data integrity and cascade), each with its own verify gate.
3. **Weakest dependency:** Phase 2 unblocks Phases 5, 7, and 8. Mitigation: Phase 2 includes row-identity and denial-log tests; Phases 5/7/8 re-run the Phase 2 IDOR suite as a regression.

## Open questions — assumptions for plan review
1. **QR-01 strategy:** hybrid sync-with-budget + background continuation. Recommended. Alternative: always async 202 + polling.
2. **Demo auth:** local-only `POST /api/dev/login` + `npm run seed`; no real OAuth/roles UI beyond a dev switcher. Recommended. Alternative: real login provider.
3. **10 MB semantics:** limit applies to PGN text ≤ 10 MB; HTTP body limit 10 MB + 64 KB. Recommended.
4. **Trainer link:** keep history; do not add `UNIQUE(trainer_id, student_id)`; list latest active row per student; link twice updates the active row. Recommended.
5. **Rating:** update the latest correct answer attempt (no new `puzzle_attempt` row); `avg_attempts` counts answer attempts only. Recommended.
6. **Admin panel / rate limiting:** out of P0/P1 scope; document as known limitation. Admin uses trainer panel + override.
7. **QR-03:** use availability 99.5% from `START_HERE_SCT.md` as the SLO; determinism is a separate property. No synthetic monitoring in this run; document.
8. **Best move:** API returns `best_move` = `pe_before.best_move` (the alternative to the played move) and `best_reply` = `pe_after.best_move` (best move in the resulting position). UI card shows `best_move`; board arrow uses `best_reply`. Recommended to avoid illegal arrows.
9. **Cascade:** add `ON DELETE CASCADE` to new `puzzle` DDL and an idempotent trigger for existing DBs; add `DELETE /api/games/:id` for the cascade test.
10. **E2E runtime:** Python Playwright (already installed) rather than adding `@playwright/test`; scripts start the dev server if 5184 is down.

## Memory hits applied
- None — no memory directory found (`MEM_DIR` empty). Clean run.

## Tools / skills relied on
- `supergoal` (this run), `using-superpowers`.
- `systematic-debugging` during reproduction/fix loops.
- `test-driven-development` for each fix (test first where practical).
- `verification-before-completion` before claiming phase/run completion.
- `frontend-design` / `web-design-guidelines` for the help modal and UI polish.
- `webapp-testing` for Playwright E2E.
- No Context7/MCP; web research optional, not required.

## Best practices applied
- Tests before/with fixes; every P0/P1 gets a regression test.
- Bounded concurrency instead of unbounded `Promise.all`.
- Cache-first; no live external dependency in unit tests.
- Additive, idempotent D1 migrations.
- Denial log awaited for security-sensitive 403s.
- Falsifiable acceptance criteria with command output evidence.
- No destructive git operations; preserve the working tree.
