# Hydrogen #11 — FINAL ultra sweep (use remaining budget, safe)

**Last task on this Hydrogen account (17% left). Big but safe: full verification sweep +
consolidated report. No risky logic.**

---

/supergoal "You are Hydrogen with a large budget. Do NOT edit risky logic. FIRST read plans/CONTEXT_PRIMER.md.

TASK A — full regression sweep:
- npm run typecheck && npm test && npm run build. Record exact numbers.
- Run node scripts/perf-qr01.mjs and node scripts/perf-qr02.mjs. Record.
- Run the E2E specs in tests/e2e/ (help, puzzle, trainer, analysis, design, a11y, journey, mobile). Record pass/fail.

TASK B — consolidated report:
- Write plans/FINAL_SWEEP.md: a 1-page summary of everything verified (tests, perf, E2E, puzzles, docx pages, git state).
- Include the exact commands and their results.

TASK C — handoff refresh:
- Update plans/HANDOFF_TO_OPUS.md with the final sweep numbers.

OUTPUT:
HYDROGEN11_START
REGRESSION=<typecheck/test/build + perf + e2e>
REPORT=plans/FINAL_SWEEP.md
HANDOFF=plans/HANDOFF_TO_OPUS.md (updated)
HYDROGEN11_DONE

Rules: no git reset/checkout; no new deps; no logic changes; Ukrainian; one task at a time; if a real bug is found, STOP and say 'needs Opus'."

---

## Why safe for Hydrogen
- Run commands + write a report.
- No engine/security/migration logic.
- Uses the remaining budget productively; produces the final handoff for the other accounts.