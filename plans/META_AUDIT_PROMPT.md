# Preliminary (meta-)audit — independent re-check of the verification

**Purpose:** a SECOND strong model (Opus 5.5 or Astra/Sol 6.2) independently re-verifies
the completed verification, without trusting the report. Output: `plans/META_AUDIT_REPORT.md`.

---

/goal "You are an independent meta-auditor. Do NOT trust docs/SCT_VERIFICATION_REPORT.md or evidence/final/audit.md — re-derive facts yourself. Do NOT edit source code.

STEP 1 — Read:
- docs/SCT_VERIFICATION_REPORT.md
- .supergoal/sct-verification-ultra-2026-11-27/evidence/final/audit.md
- .supergoal/sct-verification-ultra-2026-11-27/ROADMAP.md
- .supergoal/sct-verification-ultra-2026-11-27/STATE.md

STEP 2 — Re-run independently:
- npm run typecheck
- npm test
- npm run build
Record exact exit codes and counts. Compare to the report (88/88, 0, OK).

STEP 3 — Re-check a sample of 10 criteria from evidence/final/audit.md against the actual code/tests (pick a spread across UC/FR/QR/security/chess). For each: CONFIRMED / MISMATCH / UNVERIFIABLE + evidence.

STEP 4 — Check the 2 'visual' criteria: open the screenshots in evidence/phase-4/screens/ and confirm they exist and match the claim.

STEP 5 — Output:
META_START
BASELINE_RECHECK=<typecheck/test/build>
SAMPLE=<10 criteria: CONFIRMED/MISMATCH/UNVERIFIABLE>
VISUAL=<confirmed/mismatch>
VERDICT: PASS / PASS_WITH_NOTES / FAIL
NOTES=<only real discrepancies>
META_DONE

Rules: no source edits; no git reset/checkout; be skeptical; a single real MISMATCH makes the verdict FAIL."

---

## What to do with Codex vs Claude

| Tool | Role | When |
|---|---|---|
| **Codex** | Main executor for coursework (P0 puzzle bank, engine, migrations) | Now — give it `plans/STRONG_MODEL_BRIEF.md` (or `plans/COURSEWORK_CONTINUATION_CODEX.md`) |
| **Claude Code** | Meta-audit + code review + docs (15 skills installed) | After the meta-audit prompt above; also for `code-review-and-quality`, `hallmark`, `impeccable` |
| **Intermediate model** | Prep briefs, research, inventory | Before each strong-model run (see `plans/INTERMEDIATE_PREP_GOAL.md`) |

## Recommended order
1. **Meta-audit** (this prompt) → confirm the verification is real.
2. **Codex** → P0 puzzle bank import (after meta-audit PASS).
3. **Claude** → code review of the import + docs truth.
4. **Intermediate** → prep the next brief.