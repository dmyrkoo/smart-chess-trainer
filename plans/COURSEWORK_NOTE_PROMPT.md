# Coursework note (пояснювальна записка) — finish the script + intermediate template

**Context:** a previous agent was updating `docs/SCT_Пояснювальна_записка.docx` with current
data. The full transcript is `session-7979ddcb-342a-43c1-b7b4-a93cf771f015.md` (24k lines).
It already: replaced stale numbers (9 tables, 88 tests, Lichess+Minimax, SM-2), fixed TOC page
numbers, fixed pagination, swapped diagrams, fixed LaTeX→Unicode. The work is ~90% done but
was cut off by limits.

---

/goal "You are a docx/python assistant. Do NOT touch SCT source code. Read the session transcript to recover context, then finish the coursework note.

STEP 1 — Read (selectively, it is 24k lines):
- session-7979ddcb-342a-43c1-b7b4-a93cf771f015.md — search for 'edit_report.py', 'fix_layout.py', 'update_toc.py', 'fix_math.py', 'fix_formula.py', 'fix_table_header.py', 'fix_usecase_fit.py', 'SCT_Пояснювальна_записка_updated.docx', 'saved', 'TOC', 'page'.
- docs/SCT_VERIFICATION_REPORT.md — current numbers (88/88, QR-01 93 ms, QR-02 25 ms).
- The example docx in the repo root (1./2./3. Приклад ...) — formatting reference only.

STEP 2 — Recover the scripts:
- Reconstruct the final `edit_report.py` + the fix_*.py scripts into scripts/docx/ (or a temp dir), based on the transcript. If a script is incomplete, complete it.
- The target output is docs/SCT_Пояснювальна_записка.docx (update in place; keep a backup in temp).

STEP 3 — Finish the remaining items (from the transcript's TODO):
- Confirm TOC page numbers match actual pagination (re-export PDF, re-check).
- Confirm no leftover LaTeX ($...$, \\, _{...}) remains.
- Confirm tables repeat header rows; figures have captions on same page.
- Produce an INTERMEDIATE template: docs/SCT_Пояснювальна_записка_TEMPLATE.md — a 1-page skeleton (ВСТУП, Розділ 1/2/3, ВИСНОВКИ, ДОДАТКИ) with placeholders, so the user can fill/verify.

STEP 4 — Output:
DOCX_START
SCRIPTS=<paths>
DOCX_UPDATED=<path + page count>
TEMPLATE=docs/SCT_Пояснювальна_записка_TEMPLATE.md
VERIFY=<no LaTeX, TOC ok, tables ok>
DOCX_DONE

Rules: no SCT source edits; no git reset/checkout; keep a backup; Ukrainian content; if a step is blocked by missing Word COM, say so and produce the .md template instead."

---

## Notes
- The heavy lifting (docx edits) is mostly done in the transcript; this run finishes + verifies + adds a .md template.
- If Word COM is unavailable, the .md template is the fallback deliverable.