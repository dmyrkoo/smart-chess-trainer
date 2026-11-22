# PROTOCOL — Supergoal Execution Loop

Run Root: .supergoal/sct-mvp

## Loop:
1. Read `.supergoal/sct-mvp/STATE.md` -> get Current phase N.
2. Read `.supergoal/sct-mvp/phases/phase-N.md`.
3. Print `SUPERGOAL_PHASE_START` with phase details.
4. Execute work described in phase spec.
5. Run mandatory commands: `npm run typecheck` (and `npm run build` on Phase 8).
6. Verify acceptance criteria.
7. Print `SUPERGOAL_PHASE_VERIFY` block (criterion pass/fail).
8. Print `SUPERGOAL_PHASE_DONE`.
9. Update `STATE.md`: mark phase N done, set Current phase = N+1.
10. Repeat until Phase 8 is done.
11. Run Final Audit against `.supergoal/sct-mvp/ROADMAP.md`.
12. Print `AUDIT_COMPLETE` then `SUPERGOAL_RUN_COMPLETE`.

## Failure Recovery:
- Strike 1: FAILURE_PROBE, auto-retry phase once.
- Strike 2: FAILURE_ESCALATE, write fix spec, execute inline.
- Strike 3: FAILURE_HANDOFF, update STATE.md to BLOCKED.
