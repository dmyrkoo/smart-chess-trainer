# Hydrogen #6 — safe mechanical work (API test expansion + data integrity + docs)

**Still Hydrogen. No risky logic. More tests, data checks, docs.**

---

/goal "You are Hydrogen with a large budget. Do NOT edit risky logic. FIRST read plans/CONTEXT_PRIMER.md.

TASK A — API test expansion (tests/api.test.ts):
- Add 4 tests: (1) import-book with >2000 puzzles returns 413/400, (2) FEN exactly 255 chars ok, (3) FEN 256 chars -> 400, (4) batch import 3 games with 1 duplicate.
- Run npm test; must stay green.

TASK B — data integrity (read-only, use node:sqlite or the D1 file):
- Count puzzles, attempts, games, users. Write plans/DATA_INTEGRITY.md.
- Check: 0 orphan puzzles (puzzle without classification), 0 duplicate active trainer links.

TASK C — docs:
- Update VERIFICATION_SUMMARY.md with the new test count.
- Add plans/TESTING_CHECKLIST.md: a 1-page manual test checklist (import, review, puzzles, FEN, trainer, security, mobile).

OUTPUT per task:
TASK_START <A/B/C>
CHANGE=<files>
VERIFY=<commands + results>
TASK_DONE <A/B/C>

Rules: no git reset/checkout; no new deps; no logic changes; Ukrainian user-facing; one task at a time; if a real bug is found, STOP and say 'needs Opus'."

---

## Why safe for Hydrogen
- API tests = copy existing patterns.
- Data integrity = read-only SQL.
- Docs = text edits.
- No engine/security/migration logic.