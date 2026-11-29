# Hydrogen #12 — FINAL (last 12%): write context + verify coursework note

**Last task on this account. No risky logic. Produce the v2 context and verify the docx.**

---

/goal "You are Hydrogen. Do NOT edit risky logic. FIRST read plans/CONTEXT_PRIMER.md and plans/HANDOFF_TO_OPUS.md.

TASK A — write v2 context:
- Create plans/CONTEXT_PRIMER_v2.md (same structure as CONTEXT_PRIMER.md, updated): 9/9 verification, 95/95 tests, 10518 puzzles, QR-01 390 ms, QR-02 p95 184 ms, E2E 8/8, docx 31 pages, 15 skills. Under 60 lines.

TASK B — verify coursework note:
- Open docs/SCT_Пояснювальна_записка.docx (python-docx). Check: TOC page numbers match actual (31 pages), no LaTeX in prose (only 1 regex $ in code appendix is OK), images embedded (8), code appendix present (4 files).
- Write plans/DOCX_VERIFY.md: pass/fail per check.

TASK C — final:
- npm run typecheck && npm test && npm run build; record.

OUTPUT:
HYDROGEN12_START
CONTEXT=plans/CONTEXT_PRIMER_v2.md
DOCX_VERIFY=plans/DOCX_VERIFY.md
VERIFY=<typecheck/test/build>
HYDROGEN12_DONE

Rules: no git reset/checkout; no new deps; no logic changes; Ukrainian; one task at a time."

---

## After this
- This account is done.
- Next: the unused Opus account gets the big P1 supergoal (plans/OPUS_BIG_P1_SUPERGOAL.md).
- Then super models get CONTEXT_PRIMER_v2.md + SUPER_MODEL_PROMPT_v2.md (written by Old Opus #3).