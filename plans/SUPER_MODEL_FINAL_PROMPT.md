# FINAL super-model handoff — for the last attempt (Opus 5.5 / Astra-Sol 6.2)

**Use this on the LAST attempt. It bundles context + the exact remaining work so the
super model needs only this one paste.**

---

/goal "You are a super model (Opus 5.5 / Astra-Sol 6.2). FIRST read plans/CONTEXT_PRIMER.md — it explains SCT, what's done, and the rules. Do NOT redo finished work.

STATE (already done, do not touch):
- Verification 9/9 phases complete; 95/95 unit+API tests; 10518 puzzles imported; QR-01 185 ms; QR-02 p95 36 ms; coursework docx 31 pages with screenshots + code appendix.

REMAINING (docs/SCT_98_ROADMAP.md), do ONE per run, test-first:
  A. Real engine: Stockfish WASM or UCI service behind evaluatePositionAsync (keep Lichess cache + minimax fallback). Acceptance: 100-position suite, best_move correlation >= 90%, depth >= 12.
  B. Rate limiting: per-user/IP on import/analyze/attempt/demo. Acceptance: 429 after N/min, E2E green.
  C. Admin audit UI: last 100 access_denial_log (admin only) + CSV. Acceptance: player 403, admin sees rows.
  D. WCAG 2.2 AA: axe-core 0 critical/serious, contrast >= 4.5, keyboard, reduced motion.

STEP 0 — Baseline: npm run typecheck && npm test && npm run build. Record. If not green, STOP.
STEP 1 — Pick ONE task (A first). Write a failing test, implement, prove green.
STEP 2 — Output:
SUPER_START <task>
BASELINE=<...>
CHANGE=<files>
TEST=<new test + result>
VERIFY=<typecheck/test/build>
SUPER_DONE <task>

Rules: no git reset/checkout; no new paid deps; Ukrainian user-facing; one task at a time; if too big for one run, split and say so."

---

## Why this is the last-attempt prompt
- Self-contained: context + state + remaining + acceptance.
- One task per run = safe for a single big attempt.
- A (real engine) is the highest-value remaining item.