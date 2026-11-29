# Hydrogen #8 — final report polish (TOC page numbers + LaTeX cleanup)

**Two known gaps from Hydrogen #7: TOC page numbers are stale (41/43/44 vs actual 31 pages),
and LaTeX formulas remain in paragraphs 156-164. Fix both. No SCT source changes.**

---

/goal "You are Hydrogen. Do NOT touch SCT source. FIRST read plans/CONTEXT_PRIMER.md.

TASK A — TOC page numbers:
- Open docs/SCT_Пояснювальна_записка.docx (python-docx + Word COM).
- Export to PDF, find actual page of each heading (ВСТУП, РОЗДІЛ 1/2/3, ВИСНОВКИ, ЛІТЕРАТУРА, ДОДАТКИ).
- Update the trailing page numbers in the manual TOC (paragraphs ~50-88).
- Re-export, verify numbers match.

TASK B — LaTeX cleanup:
- In paragraphs 156-164, replace LaTeX ($...$, \\, _{...}, \\times, \\Delta, \\le, \\ge, \\cdot, \\frac) with typographic Unicode (Δ, ×, ≤, ≥, ·, subscripts).
- Keep meaning; do not delete formulas.

TASK C — final verify:
- No '$' or '\\' left in the docx.
- TOC numbers match actual pages.
- Export final PDF; record page count.

OUTPUT:
HYDROGEN8_START
TOC=<old -> new numbers>
LATEX=<replacements count>
PDF=<path + pages>
VERIFY=<no $, TOC ok>
HYDROGEN8_DONE

Rules: no SCT source edits; no git reset/checkout; Ukrainian; backup in temp; if Word COM unavailable, produce a .md with the corrected TOC + formulas."

---

## Notes
- Small, mechanical, high-value: makes the report submission-ready.
- Fallback: .md with corrected TOC + Unicode formulas if Word COM fails.