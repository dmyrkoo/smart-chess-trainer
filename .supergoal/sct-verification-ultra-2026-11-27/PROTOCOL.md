# PROTOCOL — SCT deep verification sprint

Run root: `.supergoal/sct-verification-ultra-2026-11-27`

## Per-phase loop

1. Read `STATE.md`; take the first `pending`/`in progress` phase.
2. Read `phases/phase-N.md` in full.
3. Print `SUPERGOAL_PHASE_START` with the phase header values.
4. Do the work. Write evidence under `evidence/phase-N/`.
5. Run the mandatory commands and every phase-specific probe. Read the output; do not infer.
6. Print `SUPERGOAL_PHASE_VERIFY`:
   - each acceptance criterion: `pass` / `fail` / `trust-prior` + evidence
   - `typecheck` / `test` / `build` exit codes
   - cleanliness: no new `console.log`, `FIXME`, session TODO, or debug scripts in `src/`
7. Print `SUPERGOAL_PHASE_DONE`.
8. Update `STATE.md`: mark the phase complete, set `Current phase` to N+1, append a dated event line.
9. Continue to the next phase. Do not stop between phases unless a human interrupts.

## Timebox rule

Each phase has a timebox in `ROADMAP.md`. If the box expires:
- If a P0 security, data-integrity, or chess-legality defect is open, finish it.
- Otherwise record the remaining gap in `evidence/phase-N/deferred.md`, mark the criterion `trust-prior` with the reason, and advance.
- Never silently drop a criterion.

## Failure recovery (3 strikes)

1. **First failure:** print `FAILURE_PROBE` with the failing criterion, what was tried, and a root-cause hypothesis; append it to `STATE.md`; retry once.
2. **Second failure:** print `FAILURE_ESCALATE`; write `phases/phase-N.fix.md` targeting only the failing criterion; execute it inline; on success rerun the phase verify.
3. **Third failure:** print `FAILURE_HANDOFF` with the probe history and three attempted fixes; set `STATE.md` to `BLOCKED`; stop.

## Final audit (after phase 9)

1. Print `AUDIT_START` with round, phase count, criteria count (62), and commands.
2. Re-read `ROADMAP.md`; do not trust prior verify blocks.
3. Check every phase has a `SUPERGOAL_PHASE_DONE` block.
4. Re-run `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`, `node scripts/perf-qr01.mjs`, `node scripts/perf-qr02.mjs`.
5. Spot-check every acceptance criterion against files/tests/evidence. UI-only items may be `trust-prior` with a screenshot reference.
6. Verify every deliverable path exists and is non-empty.
7. Cleanliness: grep `src/` for new `console.log`/`FIXME`/TODO; check `git status --short` and `git diff --stat`.
8. If gaps: print `AUDIT_GAPS`, write `phases/audit-fix-<round>.md`, fix inline, rerun from step 1. Cap at 3 rounds; on the third failure print `AUDIT_HANDOFF` and stop.
9. If clean: print `AUDIT_COMPLETE` with pass/trust-prior counts, deliverables present/missing, and coverage %; then print `SUPERGOAL_RUN_COMPLETE`.

## Hard constraints

- Never run `git reset` or `git checkout`; the dirty worktree is the deliverable.
- Do not commit unless the user explicitly asks.
- Do not expand scope beyond a failed criterion; document deferred work instead.
- Keep user-facing copy Ukrainian.
- The final transcript must contain `AUDIT_COMPLETE` before `SUPERGOAL_RUN_COMPLETE`.
