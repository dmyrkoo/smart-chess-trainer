# UPDATED /goal PROMPT — SCT deep verification (dispatch-ready)

Copy-paste this as a single `/goal` into Codex. It includes the 5 hardening fixes
(timebox, criteria checksum, trust-prior cap, dev-server handling, honest failure).

---

/goal "Execute all 9 phases of .supergoal/sct-verification-ultra-2026-11-27/ROADMAP.md sequentially. Read .supergoal/sct-verification-ultra-2026-11-27/phases/phase-N.md for each phase; do the work; run mandatory commands; save evidence under evidence/phase-N/; print SUPERGOAL_PHASE_START, SUPERGOAL_PHASE_VERIFY, SUPERGOAL_PHASE_DONE for each phase; update STATE.md; follow .supergoal/sct-verification-ultra-2026-11-27/PROTOCOL.md for timebox, failure recovery, and final audit.

TIMEBOX: Total wall-clock budget is 150 minutes. Track elapsed time after each phase. If you reach 120 minutes and any phase remains, switch to triage mode: complete only P0/security/chess-legality criteria, mark the rest trust-prior with a screenshot or evidence reference, and still print all 9 SUPERGOAL_PHASE_DONE blocks plus AUDIT_COMPLETE. Never skip the final audit.

CRITERIA CHECKSUM: Before the audit, count the acceptance criteria across all 9 phase files; the total must equal 62. If it does not, print AUDIT_GAPS with the discrepancy and stop. Do not proceed with a mismatched count.

TRUST-PRIOR CAP: No more than 15 of the 62 criteria may be trust-prior. Exceeding 15 is a failed run even if SUPERGOAL_RUN_COMPLETE prints. Prefer real evidence; use trust-prior only for genuinely visual-only items with a screenshot.

DEV SERVER: The dev server may not be running. Before any Playwright phase, check curl http://127.0.0.1:5184; if it is down, start npm run dev in the background and wait for readiness. If it cannot start within 2 minutes, mark E2E criteria trust-prior with the error and continue — do not spend the timebox on infrastructure.

HONEST FAILURE: If a genuine P0 security or chess-legality defect cannot be fixed after 3 strikes, printing FAILURE_HANDOFF and stopping is the correct outcome — do not fake a pass to avoid it. A clean run has no FAILURE_HANDOFF; a blocked run is acceptable if honestly reported.

SCOPE: Do not expand scope beyond a failed criterion; record any deferred criterion in evidence/phase-N/deferred.md with the reason and never silently drop a criterion.

DATA: Do NOT mass-import puzzle books (Polgar 5334, Encyclopaedia 6th ed) while the verification run is active; the local library is for post-verification demo data. See docs/PUZZLE_BOOK_IMPORT_ANALYSIS.md.

PUZZLE-BOOK IMPORT RISKS (for the post-verification demo data step, not this run):
1. FEN REQUIRED: parsePuzzleBook skips any record without a [FEN] header. Before import, verify FEN count ≈ record count (Select-String -Pattern '\[FEN ' | Measure-Object). If low, do NOT use the puzzle-book path.
2. 10 MB LIMIT: 5334 + ~6000 records may exceed the 10 MB PGN limit (413). Split into chunks of 500-1000 records before import.
3. IMPORT TIME: 5000+ records x ~100 ms = 8+ min sequential. Run once, in the background, AFTER the verification run; never during it (pollutes D1 and perf numbers).
4. LICENCE: these are personal study files. For a public repo, commit only a small curated fixture set, not the whole library.

After phase 9, run the FINAL AUDIT: re-read ROADMAP.md, re-run typecheck/test/build/E2E/perf, verify all 62 criteria and deliverables, fix only audit gaps, print AUDIT_COMPLETE, then SUPERGOAL_RUN_COMPLETE. Do not run git reset/checkout. Done when SUPERGOAL_RUN_COMPLETE appears with AUDIT_COMPLETE before it, 9 SUPERGOAL_PHASE_DONE blocks, and no FAILURE_HANDOFF or AUDIT_HANDOFF."

---

## What changed vs the original prompt

| # | Addition | Why |
|---|---|---|
| 1 | TIMEBOX 150 min + triage at 120 min | Prevents spending the whole budget on Phase 3 and skipping 8–9 |
| 2 | CRITERIA CHECKSUM = 62 | Stops invented/dropped criteria |
| 3 | TRUST-PRIOR CAP = 15 | Closes the "fake 75%" loophole |
| 4 | DEV SERVER check/start | Stops infra rabbit-holes in E2E phases |
| 5 | HONEST FAILURE clause | Resolves the "no FAILURE_HANDOFF" vs 3-strikes contradiction |

## Note on baseline numbers
STATE.md says "63/63 tests" but the last verified baseline was 51/51. Phase 1
(Baseline freeze) re-records the real numbers, so this is informational only.