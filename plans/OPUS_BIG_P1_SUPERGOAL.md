# BIG P1 SUPERGOAL — for the unused Opus account (100%)

**A large, multi-task P1 run for the fresh Opus. After it, write the super-model context.**

---

/supergoal "You are Old Opus (Antigravity) with a full budget. FIRST read plans/CONTEXT_PRIMER.md and plans/HANDOFF_TO_OPUS.md. Do NOT redo finished work (verification 9/9, 95/95 tests, 10518 puzzles, docx 31p).

Do these P1 tasks ONE AT A TIME, test-first, each with typecheck/test/build green:
1. Pagination: limit/offset (or cursor) on GET /api/games and GET /api/puzzles/due + indexes. Acceptance: 1000 games → first render <= 500 ms, API <= 200 ms.
2. Rate limiting: per-user/IP on import/analyze/attempt/demo. Acceptance: 429 after N/min, E2E green.
3. Admin audit UI: last 100 access_denial_log (admin only) + CSV. Acceptance: player 403, admin sees rows.
4. Error states: ensure import/analyze failures show a JSON error + UI message (no 500 HTML).

After all 4:
5. Write plans/CONTEXT_PRIMER_v2.md (updated state) and plans/SUPER_MODEL_PROMPT_v2.md (self-contained prompt for Opus 5.5 / Astra-Sol 6.2: read v2 context, remaining = real engine + WCAG, output markers, rules).

OUTPUT per task:
P1_START <n>
CHANGE=<files>
TEST=<new test + result>
VERIFY=<typecheck/test/build>
P1_DONE <n>
Then:
CONTEXT=plans/CONTEXT_PRIMER_v2.md
SUPER_PROMPT=plans/SUPER_MODEL_PROMPT_v2.md

Rules: no git reset/checkout; no new paid deps; Ukrainian user-facing; one task at a time; if a task needs the real engine (Stockfish) → STOP, 'needs super model'."

---

## Model chain
```
Hydrogen #1-12 ✅ (baseline, recon, light code, puzzle bank, E2E, docs, docx, context)
      ↓
Old Opus (this, 100%) → P1: pagination, rate limit, admin audit, error states → writes v2 context + super prompt
      ↓
Super models (Opus 5.5 / Astra-Sol 6.2) → real engine + WCAG + final hardening