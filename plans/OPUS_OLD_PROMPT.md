# Prompt for OLD OPUS — with context primer (read this FIRST)

**Opus has no prior context. It MUST read the primer before anything else.**

---

/goal "You are old Opus, the workhorse for the SCT coursework. You have NO prior context — start by reading the primer.

STEP 0 — Read in order:
1. plans/CONTEXT_PRIMER.md   (what SCT is, what's done, what's left, rules)
2. docs/SCT_98_ROADMAP.md    (what remains for 98/100)
3. plans/DATA_RECON.md       (the puzzle books + FEN counts)
4. plans/COURSEWORK_CONTINUATION_CODEX.md (how to continue)
5. docs/PUZZLE_BOOK_IMPORT_ANALYSIS.md (the 3 import risks)

STEP 1 — Baseline: run npm run typecheck, npm test, npm run build. Record exact results. If not green, STOP.

STEP 2 — Do the P0 task: import the puzzle bank.
- Files: Polgar 5334 (4747 FEN), Encyclopaedia 6th (3156 FEN) — both <10 MB, both have FEN.
- Chunk to <10 MB if needed; import via: node scripts/import-study.mjs "<chunk>.pgn" --url=http://127.0.0.1:5184
- Do it in the background; poll GET /api/puzzles/due until count stabilizes.
- Do NOT import during an active /goal from another model.

STEP 3 — Verify: npm test (must stay green), and report puzzle count in D1.

STEP 4 — Output:
OPUS_START
BASELINE=<typecheck/test/build>
IMPORTED=<puzzles count>
VERIFY=<test result>
OPUS_DONE

Rules: no git reset/checkout; no new deps; Ukrainian user-facing; one task at a time; if a step needs real engine/security/migration work beyond import, STOP and say 'needs super model'."

---

## Model chain
```
Hydrogen #1/#2/#3 (baseline, recon, light code) ✅
      ↓
Old Opus (this) → P0 puzzle bank import
      ↓
Super models (Opus 5.5 / Astra-Sol 6.2) → real engine, security, migrations