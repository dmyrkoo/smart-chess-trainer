# Old Opus #2 — P1 hardening (pagination + rate limit + admin audit)

**Puzzle bank done (7089). Next P1 from docs/SCT_98_ROADMAP.md: pagination, rate limiting,
admin audit UI. Real logic → Old Opus, one task at a time.**

---

/goal "You are Old Opus (Antigravity). FIRST read plans/CONTEXT_PRIMER.md. Puzzle bank is done (7089 puzzles, 91/91 tests). Do NOT redo it.

Skills: chess, code-review, webapp-testing.

STEP 0 — Baseline: npm run typecheck && npm test && npm run build. Record. If not green, STOP.

STEP 1 — Do ONE P1 task (pick the first that applies), test-first:
  A. Pagination: add limit/offset (or cursor) to GET /api/games and GET /api/puzzles/due; indexes under sort. Acceptance: 1000 games → first render <= 500 ms, API <= 200 ms.
  B. Rate limiting: per-user/IP limits on /api/games/import, /api/positions/analyze, /api/puzzles/attempt, /api/demo/session. Acceptance: 429 after N/min, E2E still green.
  C. Admin audit UI: a page listing last 100 access_denial_log rows (admin only), CSV export. Acceptance: player 403, admin sees rows.

STEP 2 — Verify: npm test (green), plus a new test for the chosen task.

STEP 3 — Output:
OPUS2_START <task>
BASELINE=<...>
CHANGE=<files>
TEST=<new test + result>
VERIFY=<typecheck/test/build>
OPUS2_DONE <task>

Rules: no git reset/checkout; no new paid deps; Ukrainian user-facing; one task at a time; if it needs the real engine (Stockfish) → STOP, 'needs Mega Opus'."

---

## Model chain
```
Hydrogen #1-4 ✅ (baseline, recon, light code, puzzle bank 7089)
      ↓
Old Opus #2 (this) → P1: pagination / rate limit / admin audit
      ↓
Mega Opus → real engine (Stockfish), WCAG AA, final hardening