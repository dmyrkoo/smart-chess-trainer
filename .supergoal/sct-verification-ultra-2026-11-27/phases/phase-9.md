SUPERGOAL_PHASE_START
Phase: 9 of 9 — Final regression & audit
Task: Re-run every gate, verify deliverables and criteria, fix only audit gaps, then print AUDIT_COMPLETE and SUPERGOAL_RUN_COMPLETE.
Mandatory commands: npm run typecheck; npm test; npm run build
Acceptance criteria: 6
Evidence required: full command matrix, E2E/perf/security results, deliverable check, cleanliness grep, final audit block
Depends on phases: 1–8

## Why

Per-phase self-reports can hide cross-phase regressions. The final audit re-validates the original roadmap against the complete working tree.

## Deliverables

- `evidence/final/` — all final logs.
- `evidence/final/audit.md` — criteria status, deliverable check, cleanliness grep, coverage.
- Any focused audit fix with its own test.

## Work

1. Re-run `npm run typecheck`, `npm test`, `npm run build`; capture exit codes.
2. Re-run `npm run test:e2e` (4 specs) and both perf probes.
3. Re-run the security matrix (API tests + demo-origin guard + E2E switch).
4. Re-read `ROADMAP.md`; spot-check every acceptance criterion against files/tests/evidence.
5. Verify every deliverable path exists and is non-empty.
6. Cleanliness: no new `console.log`/`FIXME`/session TODO in `src/`; no debug scripts; `git diff --stat` shows the intended changes.
7. If a gap is found, write `phases/audit-fix-1.md`, fix it with a test, and rerun the affected gate.
8. Print `AUDIT_COMPLETE` with counts and coverage, then `SUPERGOAL_RUN_COMPLETE`.

## Acceptance criteria

1. `npm run typecheck`, `npm test`, and `npm run build` all exit 0 in the final run.
2. All four E2E specs pass with 0 page errors.
3. QR-01 ≤ 5 000 ms and QR-02 ≤ 3 000 ms in the final run.
4. The security matrix is green, including the demo host guard and role switch.
5. Every deliverable path exists; cascade/unique-link invariants hold; no new debug logging in `src/`.
6. The audit block reports 62 criteria pass/trust-prior, 0 missing deliverables, and prints `AUDIT_COMPLETE` before `SUPERGOAL_RUN_COMPLETE`.

## Test plan

- Use the same commands and probes as Phases 1–7; do not trust cached results.
- Compare the final numbers with the baseline manifest and the verification report.
- For any gap: failing test first, minimal fix, rerun the full affected gate.

## Out of scope

- New features or refactors not required by a failed criterion.
- Cosmetic changes without evidence.

## Evidence

Print the final command matrix, E2E/perf/security summary, deliverable table, cleanliness grep, audit coverage, `AUDIT_COMPLETE`, and `SUPERGOAL_RUN_COMPLETE`.
