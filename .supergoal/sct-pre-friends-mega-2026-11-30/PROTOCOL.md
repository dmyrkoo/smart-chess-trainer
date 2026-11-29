# PROTOCOL — Supergoal Execution Loop

1. Read `.supergoal/sct-pre-friends-mega-2026-11-30/STATE.md` to find Current phase `N`.
2. Read `.supergoal/sct-pre-friends-mega-2026-11-30/phases/phase-N.md`.
3. Print `SUPERGOAL_PHASE_START` with phase metadata.
4. Execute work and run all `Mandatory commands`.
5. Print `SUPERGOAL_PHASE_VERIFY` with pass/fail per criterion.
6. On failure: 1st fail -> `FAILURE_PROBE` + retry once; 2nd fail -> `FAILURE_ESCALATE` + write `phase-N.fix.md` + run inline; 3rd fail -> `FAILURE_HANDOFF` + set `Status: BLOCKED`.
7. On pass: print `SUPERGOAL_PHASE_DONE`, update `STATE.md`, advance to `N+1`.
8. After Phase 5: run Final Audit against `ROADMAP.md`, re-run `npm run typecheck && npm test && npm run build && npm run test:e2e`, print `AUDIT_COMPLETE` then `SUPERGOAL_RUN_COMPLETE`.
