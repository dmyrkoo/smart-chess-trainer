# Hydrogen #10 — final safe task (git status + deliverable inventory + handoff note)

**Last Hydrogen task. No risky logic. Produce a clean handoff for Old Opus / super models.**

---

/goal "You are Hydrogen. Do NOT edit risky logic. FIRST read plans/CONTEXT_PRIMER.md.

TASK A — git + deliverable inventory:
- Run git status --short and git diff --stat; record in plans/GIT_STATE.md.
- List every deliverable: docs/, plans/, tests/, evidence/, VERIFICATION_SUMMARY.md, CHANGELOG_SCT.md, docs/SCT_Пояснювальна_записка.docx/pdf.
- Write plans/DELIVERABLES.md: path + one-line purpose + status.

TASK B — handoff note:
- Write plans/HANDOFF_TO_OPUS.md (max 60 lines): what is done (9/9, 95/95, 10518 puzzles, docx 31p), what is left (real engine, rate limit, admin audit, WCAG), and the exact next command for Old Opus.

TASK C — final verify:
- npm run typecheck && npm test && npm run build; record.

OUTPUT:
HYDROGEN10_START
GIT=<status summary>
DELIVERABLES=<count>
HANDOFF=plans/HANDOFF_TO_OPUS.md
VERIFY=<typecheck/test/build>
HYDROGEN10_DONE

Rules: no git reset/checkout; no new deps; no logic changes; Ukrainian; one task at a time."

---

## Why safe for Hydrogen
- git status + file listing + docs.
- No engine/security/migration logic.
- Produces the handoff that Old Opus will use to write the super-model context.