# Prompt for the INTERMEDIATE model — prepare the strong models (Opus 5.5 + Astra/Sol 6.2)

**Goal:** the intermediate model does NOT code. It reads the repo + evidence and produces a
**single handoff brief** that the strong models (Opus 5.5, Astra/Sol 6.2) can consume in one
paste. Output = `plans/STRONG_MODEL_BRIEF.md`.

---

/goal "You are an intermediate planner. Do NOT edit source code and do NOT run the verification. Read the repo and produce a handoff brief for two strong models (Opus 5.5 and Astra/Sol 6.2).

STEP 1 — Read:
- START_HERE_SCT.md
- docs/SCT_AI_HANDOFF.md
- docs/SCT_VERIFICATION_REPORT.md
- docs/SCT_98_ROADMAP.md
- docs/CHESS_PUZZLE_INVENTORY.md
- docs/PUZZLE_BOOK_IMPORT_ANALYSIS.md
- plans/COURSEWORK_CONTINUATION_CODEX.md
- plans/UPDATED_GOAL_PROMPT.md
- .supergoal/sct-verification-ultra-2026-11-27/STATE.md
- .supergoal/sct-verification-ultra-2026-11-27/ROADMAP.md

STEP 2 — Verify current baseline by running:
- npm run typecheck
- npm test
- npm run build
Record exact results (counts, exit codes). Do not fix anything.

STEP 3 — Write plans/STRONG_MODEL_BRIEF.md with EXACTLY these sections:
1. STATE: what is done (9/9 verification phases), baseline numbers, known gaps.
2. TARGET: the single next task for the strong model (P0 puzzle bank import), with the 3 risks (FEN/SetUp, 10 MB, import time) and the exact commands.
3. CONSTRAINTS: no git reset/checkout; no mass import during an active /goal; Ukrainian UI; one heavy /goal per day.
4. MODEL SPLIT: which parts are for Opus 5.5 (deep code: engine, security, migrations) vs Astra/Sol 6.2 (fast verification, research, docs).
5. READY-TO-PASTE /goal for the strong model (reuse plans/UPDATED_GOAL_PROMPT.md structure, but scoped to the single next task).
6. ACCEPTANCE: how the strong model proves done (typecheck/test/build + evidence path).

STEP 4 — Output:
PREP_START
BASELINE=<typecheck/test/build results>
BRIEF_WRITTEN=plans/STRONG_MODEL_BRIEF.md
PREP_DONE

Rules: do not modify source; do not run git reset/checkout; keep the brief under 150 lines; the brief must be self-contained so a fresh strong-model chat needs only that one file."