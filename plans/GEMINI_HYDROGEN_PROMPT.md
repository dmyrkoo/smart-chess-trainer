# Prompt for Gemini Hydrogen (light first pass) → then Opus → then super models

**Role of Gemini Hydrogen:** cheap first pass. Do NOT code. Do NOT run the full verification.
Just re-check baseline, confirm the repo is clean, and write a short handoff note for Opus.

---

/goal "You are a light pre-check model (Gemini Hydrogen). Do NOT edit source code. Keep it short and cheap.

STEP 1 — Run and record exact results:
- npm run typecheck
- npm test
- npm run build

STEP 2 — Read only:
- docs/SCT_VERIFICATION_REPORT.md
- .supergoal/sct-verification-ultra-2026-11-27/STATE.md
- plans/COURSEWORK_CONTINUATION_CODEX.md

STEP 3 — Write plans/HYDROGEN_HANDOFF.md (max 40 lines) with:
1. BASELINE: typecheck/test/build results (exact numbers).
2. STATE: 9/9 verification phases complete (yes/no), 88/88 tests (yes/no).
3. NEXT_TASK: the single next task for Opus (P0 puzzle bank import) + the 3 risks (FEN/SetUp, 10 MB, import time).
4. READY_FOR_OPUS: one sentence telling Opus to read plans/COURSEWORK_CONTINUATION_CODEX.md and plans/STRONG_MODEL_BRIEF.md.

STEP 4 — Output:
HYDROGEN_START
BASELINE=<results>
HYDROGEN_DONE

Rules: no source edits; no git reset/checkout; if baseline is not green, say so and stop."

---

## Chain
```
Gemini Hydrogen  → plans/HYDROGEN_HANDOFF.md (baseline + state)
      ↓
Old Opus         → reads HYDROGEN_HANDOFF + COURSEWORK_CONTINUATION_CODEX → does P0 puzzle bank
      ↓
Super models     → Opus 5.5 / Astra-Sol 6.2 → deep code (engine, security, migrations)
```

## Notes
- Hydrogen is intentionally dumb/cheap: only baseline + state + handoff.
- Opus (old) is the workhorse for the P0 import.
- Super models only for the hardest parts (real engine, security, migrations).