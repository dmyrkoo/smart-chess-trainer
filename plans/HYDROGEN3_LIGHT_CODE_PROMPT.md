# Prompt #3 for Gemini Hydrogen — light CODE tasks (safe, small)

**Role:** Hydrogen may now do SMALL code changes (docs, comments, tiny refactors) — no risky logic.
Always run typecheck/test/build after. One task at a time.

---

/goal "You are a light code assistant. FIRST read plans/CONTEXT_PRIMER.md — it explains the project (SCT coursework) and what is already done. Do NOT redo finished work.

Do ONLY these light tasks, one at a time, and stop after each to report:
1. Add a short 'CHANGELOG_SCT.md' at repo root summarizing the verification result (9/9 phases, 88/88 tests, QR-01 93 ms, QR-02 25 ms) — docs only.
2. Add Ukrainian doc-comments to 3 exported functions in src/shared/repetition.ts (calculateNextReview, calculateSM2, categorizeScheduleBucket) — comments only, no logic change.
3. Fix any TODO/FIXME left in src/ (grep first); if none, say 'none'.
4. Run npm run typecheck && npm test && npm run build after each task; record results.

Output per task:
TASK_START <n>
CHANGE=<file/lines>
VERIFY=<typecheck/test/build>
TASK_DONE <n>

Rules: no git reset/checkout; no logic changes; no new deps; Ukrainian for user-facing; if a task needs real logic, STOP and say 'needs Opus'."

---

## Notes
- Hydrogen gets confidence with tiny, safe edits.
- Anything real (engine, security, migrations) → escalate to Opus/super models.