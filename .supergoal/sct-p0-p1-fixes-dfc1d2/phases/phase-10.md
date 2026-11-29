SUPERGOAL_PHASE_START
Phase: 10 of 11 — Polish and harden
Task: Run the full regression, security/a11y checks, performance gates, docs consistency, and the final audit; fix only verified gaps.
Mandatory commands: npm run typecheck; npm test; npm run build
Acceptance criteria: 8
Evidence required: full unit/API/E2E/perf outputs; security matrix; a11y results; final audit block; `git diff --stat` and cleanliness grep
Depends on phases: 1–9

## Why

Per-phase checks are self-reports. The final phase re-validates the original roadmap against the complete working tree, catches cross-phase regressions, and proves the release is actually done.

## Deliverables

- Full regression artifacts under the run root.
- Any focused fixes needed by the audit, with their own tests.
- Updated verification report if final numbers differ.
- Final audit checklist and transcripts.

## Work

1. Re-run every mandatory command plus:
   - `npm run test:e2e` (or the documented Python runner);
   - `node scripts/perf-qr01.mjs`;
   - QR-02 timing probe;
   - security matrix probe (foreign game/moves/puzzles/status/analyze/attempt/schedule; role escalation; answer leak; missing Origin/JSON).
2. Verify accessibility: help dialog name/focus/Escape, keyboard review arrows, focus-visible, form labels, contrast spot-check, reduced motion if present.
3. Verify mobile 320/390/768 and Chromium; note Firefox/WebKit if unavailable.
4. Re-read `ROADMAP.md` acceptance criteria and spot-check each; mark trust-prior only for non-deterministic visual items.
5. Check deliverable paths and DB invariants (cascade, no duplicate links, no orphan attempts).
6. Cleanliness: no new `console.log`/`FIXME`/session TODO in production code; no debug scripts committed under `src/`; no accidental reset of the modular refactor.
7. Fix any found gap with a focused change and rerun the affected check.
8. Write `AUDIT_COMPLETE` only after all checks pass; then `SUPERGOAL_RUN_COMPLETE`.

## Acceptance criteria

1. `npm run typecheck` exits 0; `npm test` passes all unit + API tests; `npm run build` succeeds.
2. Full Playwright E2E passes: player import/review/puzzle, trainer link/period/trend/unlink, help dialog, mobile.
3. QR-01 cold 87-half-move import response ≤5 000 ms; QR-02 progress ≤3 000 ms.
4. Security matrix: every foreign resource returns 403/404; no attempt/schedule mutation; no `correct_move` in GET/due; no role escalation via JSON.
5. Accessibility checks pass for the help dialog and keyboard review; no pageerrors; mobile overflow 0 at 320/390.
6. Docs match the final commands/results; no stale claims or fake demo hashes.
7. Deliverable files exist; cascade/unique-link invariants hold; no new debug logging in `src/`.
8. Final audit re-runs commands, verifies all 77 criteria status, prints `AUDIT_COMPLETE` before `SUPERGOAL_RUN_COMPLETE`.

## Test plan

- Use the final audit protocol from `PROTOCOL.md`: phase completeness, aggregated commands, criterion spot-check, deliverable check.
- Save raw outputs to the run root for the report.
- If a criterion fails, write a focused `audit-fix-1.md` and execute it inline; do not expand scope.

## Evidence

Print the final command matrix, E2E/perf/security summary, audit coverage, and `AUDIT_COMPLETE`.
