# Hydrogen #7 — coursework report polish (screenshots + code fragments + docx)

**Goal: make docs/SCT_Пояснювальна_записка.docx submission-ready, like a human made it:
screenshots where needed, code fragments of the most important functions, clean layout.**

---

/goal "You are Hydrogen with a large budget. Do NOT touch SCT source logic. FIRST read plans/CONTEXT_PRIMER.md and plans/COURSEWORK_NOTE_PROMPT.md.

TASK A — screenshots:
- Start dev server (npm run dev, wait 127.0.0.1:5184).
- Use Playwright (webapp-testing skill) to capture: import panel, review with eval chart, puzzles panel, FEN panel, trainer panel (desktop 1280 + mobile 390).
- Save to docs/images/ (overwrite old screenshots if present).

TASK B — code fragments:
- Pick the 4 most important functions: analyzeGame (games.ts), POST /api/puzzles/:id/attempt (puzzles.ts), calculateSM2 (repetition.ts), classifyMove (classifier.ts).
- Extract 10-20 line snippets into docs/appendix_code/ (or into the docx appendix).

TASK C — docx update:
- Use the docx skill. Insert the new screenshots at the right places (import, review, puzzles, FEN, trainer).
- Insert the code fragments into Додаток А/Б/В.
- Keep TOC page numbers correct (re-export PDF, re-check).
- Save to docs/SCT_Пояснювальна_записка.docx (backup in temp).

OUTPUT:
HYDROGEN7_START
SHOTS=<paths>
CODE=<paths>
DOCX=<path + page count>
VERIFY=<no LaTeX, TOC ok, images embedded>
HYDROGEN7_DONE

Rules: no SCT source edits; no git reset/checkout; Ukrainian; if Word COM unavailable, produce a .md report with embedded image links + code blocks instead."

---

## Notes
- Heavy but mechanical: screenshots (Playwright), code extraction (read-only), docx insert (docx skill).
- Fallback: .md report with ![](images/...) + ```code``` blocks if Word COM fails.