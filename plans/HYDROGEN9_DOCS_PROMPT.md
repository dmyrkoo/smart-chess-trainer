# Hydrogen #9 — safe mechanical work (README + docs consistency + final checks)

**Still Hydrogen. No risky logic. Make docs consistent with the real state.**

---

/goal "You are Hydrogen. Do NOT edit risky logic. FIRST read plans/CONTEXT_PRIMER.md.

TASK A — README truth:
- Update README.md: real stack (Lichess Cloud + Minimax fallback, not Stockfish), real test count (95/95), real QR (QR-01 185 ms, QR-02 p95 36 ms), puzzle bank (10518), port 5184.
- Remove stale claims (deterministic adapter, 5173, seed users that don't exist).

TASK B — docs consistency:
- Check docs/SCT_AI_HANDOFF.md, docs/UI_UX_AUDIT.md, CODE_QUALITY_REVIEW.md for stale numbers; update or mark as historical.
- Ensure every UC/FR/QR in README matches docs/SCT_VERIFICATION_REPORT.md.

TASK C — final checks:
- Run npm run typecheck && npm test && npm run build; record.
- Write plans/DOCS_CONSISTENCY.md: what changed, what is now consistent.

OUTPUT per task:
TASK_START <A/B/C>
CHANGE=<files>
VERIFY=<commands + results>
TASK_DONE <A/B/C>

Rules: no git reset/checkout; no new deps; no logic changes; Ukrainian user-facing; one task at a time; if a real bug is found, STOP and say 'needs Opus'."

---

## Why safe for Hydrogen
- Docs = text edits.
- Final checks = run commands.
- No engine/security/migration logic.