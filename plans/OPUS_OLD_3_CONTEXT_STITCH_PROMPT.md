# Old Opus #3 — FINAL context stitch (write the super-model context yourself)

**When Hydrogen is low, run this on Old Opus. It reads the handoff + repo and PRODUCES the
updated context + the super-model prompt, so the super models need only one paste.**

---

/supergoal "You are Old Opus (Antigravity). FIRST read plans/CONTEXT_PRIMER.md and plans/HANDOFF_TO_OPUS.md (written by Hydrogen #10). Do NOT edit SCT source.

STEP 1 — Read: plans/CONTEXT_PRIMER.md, plans/HANDOFF_TO_OPUS.md, plans/DELIVERABLES.md, docs/SCT_VERIFICATION_REPORT.md, docs/SCT_98_ROADMAP.md.

STEP 2 — Write plans/CONTEXT_PRIMER_v2.md: the SAME structure as CONTEXT_PRIMER.md but updated with the real current state (9/9 verification, 95/95 tests, 10518 puzzles, QR-01 185 ms, QR-02 p95 36 ms, docx 31 pages, 15 skills). Keep it under 60 lines.

STEP 3 — Write plans/SUPER_MODEL_PROMPT_v2.md: a self-contained prompt for Opus 5.5 / Astra-Sol 6.2 that:
- tells it to read CONTEXT_PRIMER_v2.md first;
- lists the remaining tasks (real engine, rate limit, admin audit, WCAG) with acceptance;
- has the output markers (SUPER_START/BASELINE/CHANGE/TEST/VERIFY/SUPER_DONE);
- has the rules (no reset, no paid deps, Ukrainian, one task per run).

STEP 4 — Output:
OPUS3_START
CONTEXT=plans/CONTEXT_PRIMER_v2.md
SUPER_PROMPT=plans/SUPER_MODEL_PROMPT_v2.md
OPUS3_DONE

Rules: no SCT source edits; no git reset/checkout; Ukrainian; keep both files self-contained."

---

## Why this is the final step
- Old Opus converts Hydrogen's handoff into the v2 context + super prompt.
- After this, the super models need only ONE paste (SUPER_MODEL_PROMPT_v2.md).
- No further Hydrogen tasks needed.