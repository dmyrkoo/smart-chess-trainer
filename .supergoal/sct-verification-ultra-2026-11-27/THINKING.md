# THINKING — SCT deep verification sprint

## Goals

1. Prove the current SCT build is correct across **functionality, chess rules, design/UX, accessibility, security, performance, and documentation**.
2. Fix only gaps that verification actually demonstrates, with a failing test first where possible.
3. Produce a reproducible evidence pack a reviewer can inspect without rerunning everything.
4. Finish inside a ~150-minute window (≈75% verification/fixes, ≈25% evidence/docs/audit).

## Constraints

- Dirty worktree is intentional; never reset/checkout.
- No new product scope beyond verified gaps (the missing demo UI switch is a known phase-4 gap and is in scope).
- No real Stockfish binary, no production auth, no full admin panel, no rate-limiting implementation unless a verified security failure requires it.
- All user-facing copy must be Ukrainian.
- Every phase must leave `typecheck`, `test`, `build` green.
- Timeboxed phases: if a phase exceeds its box, record remaining gaps and continue unless a P0 security/correctness defect is open.

## Top risks

1. **Shared dev DB contamination** → verification scripts create users/games/puzzles that leak into later phases. Mitigate with unique names, explicit cleanup where possible, and fresh demo sessions; record known residual rows.
2. **Chess conformance exposes design limits** (first-move-only grading, no engine tablebase) → document as known limitations, do not expand scope mid-run.
3. **Timebox pressure** → prioritize P0 (security, data integrity, chess legality) over cosmetic polish; screenshot/a11y checks are timeboxed but mandatory.
4. **Flaky external Lichess calls** → use `EVAL_MODE=static` for API tests; for dev-server checks allow minimax fallback and assert structured outcomes, not a specific source.
5. **E2E environment drift** → dev server must be on 5184; if it is down, start it and wait for readiness before E2E.

## Dependencies

- Phase 2 (functional matrix) depends on Phase 1 evidence and the dev server.
- Phase 3 (chess) depends only on Phase 1; can run in parallel with Phase 2.
- Phase 4 (design) depends on Phase 1; Phase 5 (a11y) depends on Phase 4.
- Phase 6 (security) depends on Phases 2 and 3.
- Phase 7 (performance) depends on Phase 2.
- Phase 8 (docs) depends on Phases 1–7.
- Phase 9 (final audit) depends on all.

## Assumptions (correct at plan review if wrong)

- "75% weekly limit in ~2h30m" means: size the run so a strong model spends most of a 150-minute window doing real verification/fixes, leaving a buffer for evidence and audit. It does not mean a quota-gaming loop.
- The current 63-test baseline is trustworthy but incomplete; independent checks are still required.
- Chromium is the only available Playwright browser; Firefox/WebKit gaps are documented, not blockers.
- The demo UI switch is the only known missing feature; everything else is verification/hardening.

## Tools and skills

- `webapp-testing` — Playwright reconnaissance/action pattern, screenshots, console/page-error capture.
- `antivibe` — senior-level audit notes for non-obvious design decisions (used in Phase 8 evidence).
- `ponytail-review` — over-engineering pass over new/changed code; findings only, no scope creep.
- `python-anti-slop` — strict typing and fail-fast for any new Python E2E scripts.
- `caveman-stats` — session usage stats if the harness exposes them.
- `supergoal` + `executing-plans` — phase loop, evidence blocks, final audit.

## Definition of done

- 62 acceptance criteria across 9 phases pass or are explicitly documented as trust-prior with a reason.
- Final audit re-runs commands, re-checks deliverables, prints `AUDIT_COMPLETE`, then `SUPERGOAL_RUN_COMPLETE`.
