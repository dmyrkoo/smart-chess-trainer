# Hydrogen #5 — safe mechanical work (E2E coverage + perf probes + a11y + docs)

**Still Hydrogen (big budget). No risky logic. Expand tests, run probes, verify a11y, update docs.**

---

/goal "You are Hydrogen with a large budget. Do NOT edit risky logic. FIRST read plans/CONTEXT_PRIMER.md.

TASK A — E2E coverage (tests/e2e/):
- Read existing specs (help, puzzle, trainer, analysis, design, a11y).
- Add 2 new Playwright specs: (1) import → review → puzzle full journey, (2) mobile 390px overflow == 0.
- Run them against 127.0.0.1:5184; record pass/fail.

TASK B — perf probes:
- Run node scripts/perf-qr01.mjs and node scripts/perf-qr02.mjs.
- Record p50/p95 in plans/PERF_SNAPSHOT.md. Do not change code.

TASK C — a11y spot-check:
- Run the a11y spec; record axe-core violations (if any) in plans/A11Y_SNAPSHOT.md.
- Do NOT fix; just report.

TASK D — docs:
- Update VERIFICATION_SUMMARY.md with the new test count + perf numbers.

OUTPUT per task:
TASK_START <A/B/C/D>
CHANGE=<files>
VERIFY=<commands + results>
TASK_DONE <A/B/C/D>

Rules: no git reset/checkout; no new deps; no logic changes; Ukrainian user-facing; one task at a time; if a real bug is found, STOP and say 'needs Opus'."

---

## Why safe for Hydrogen
- E2E specs = copy existing patterns.
- Perf/a11y = run existing scripts, record output.
- Docs = text edits.
- No engine/security/migration logic.