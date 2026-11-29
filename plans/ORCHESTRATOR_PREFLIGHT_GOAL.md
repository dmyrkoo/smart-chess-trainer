# Orchestrator pre-flight — review the /goal BEFORE Codex

**How to use:** paste the block below into an **Orchestrator** agent (or any strong
reviewer). It will read the roadmap/phases and the draft `/goal`, then return a
go/no-go verdict + a corrected `/goal`. Only after it says GO do you paste the
final `/goal` into Codex.

---

/goal "You are a pre-flight reviewer. Do NOT execute the verification and do NOT edit code. Your job is to validate a draft /goal prompt against the real files, then return a verdict.

Read these files:
- .supergoal/sct-verification-ultra-2026-11-27/ROADMAP.md
- .supergoal/sct-verification-ultra-2026-11-27/PROTOCOL.md
- .supergoal/sct-verification-ultra-2026-11-27/STATE.md
- all .supergoal/sct-verification-ultra-2026-11-27/phases/phase-1.md .. phase-9.md
- plans/UPDATED_GOAL_PROMPT.md

Then check the draft /goal in plans/UPDATED_GOAL_PROMPT.md for ALL of the following, and report pass/fail + evidence for each:
1. TIMEBOX: states a 150-minute budget and a triage rule at 120 minutes.
2. CRITERIA CHECKSUM: requires counting acceptance criteria across all 9 phase files and asserting the total equals the number in ROADMAP.md (currently 62). If the real total differs from 62, report the real number.
3. TRUST-PRIOR CAP: caps trust-prior at 15 of the criteria.
4. DEV SERVER: tells the model to check/start npm run dev on 127.0.0.1:5184 before Playwright, with a 2-minute fallback.
5. HONEST FAILURE: permits FAILURE_HANDOFF on a genuine 3-strike P0 instead of faking a pass.
6. GIT SAFETY: forbids git reset/checkout.
7. MARKERS: requires SUPERGOAL_PHASE_START/VERIFY/DONE per phase, AUDIT_COMPLETE before SUPERGOAL_RUN_COMPLETE.
8. PHASE COUNT: confirms there are exactly 9 phases and the prompt says 9.
9. MANDATORY COMMANDS: typecheck/test/build appear in the prompt or are inherited from phase files.
10. NO CONTRADICTION: the success condition does not conflict with the 3-strikes rule.

Output format:
- Print PREFLIGHT_START.
- For each of the 10 checks: PASS/FAIL + one-line evidence.
- If the real criteria total != 62, print CRITERIA_MISMATCH with the real number.
- Print PREFLIGHT_VERDICT: GO or NO_GO.
- If NO_GO, print the minimal corrected /goal block (only the lines that need to change).
- Print PREFLIGHT_DONE.

Do not run git reset/checkout. Do not modify any file."