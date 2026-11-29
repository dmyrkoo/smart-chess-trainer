# MEGA OPUS prompt (Claude Code) — the strongest model, biggest hopes

**Mega Opus = Claude Code with 15 skills installed. It gets the hardest work: real engine, security, migrations, final hardening.**

---

/goal "You are Mega Opus (Claude Code, 15 skills available). FIRST read plans/CONTEXT_PRIMER.md — it explains SCT, what's done (9/9 verification, 88/88 tests), and what's left (98/100). Do NOT redo finished work.

Use your skills: chess, code-review-and-quality, webapp-testing, playwright-best-practices, vercel-react-best-practices, web-design-guidelines, hallmark, impeccable, unslop, docx, pdf.

STEP 0 — Baseline: npm run typecheck && npm test && npm run build. Record exact results. If not green, STOP.

STEP 1 — Pick the hardest remaining task from docs/SCT_98_ROADMAP.md, in order:
  A. Real engine: integrate Stockfish WASM or a UCI service behind the existing evaluatePositionAsync interface (keep Lichess cache + minimax fallback). Acceptance: 100-position suite, best_move correlation >= 90%, depth >= 12.
  B. Security hardening: rate limiting on import/analyze/attempt/demo; admin audit UI for access_denial_log.
  C. Migrations: source/kind/cascade already done — verify on a copy of the dirty D1, no orphans.
  D. WCAG 2.2 AA: axe-core 0 critical/serious, contrast >= 4.5, keyboard, reduced motion.

STEP 2 — For the chosen task: write a failing test first, then implement, then prove green. One task at a time.

STEP 3 — Output per task:
MEGA_START <task>
BASELINE=<typecheck/test/build>
CHANGE=<files>
TEST=<new test + result>
VERIFY=<typecheck/test/build>
MEGA_DONE <task>

Rules: no git reset/checkout; no new paid deps; Ukrainian user-facing; one task at a time; if a task is too big for one run, split it and say so."

---

## Model chain
```
Hydrogen #1/#2/#3 (baseline, recon, light code) ✅
      ↓
Old Opus (Antigravity) → P0 puzzle bank import
      ↓
MEGA OPUS (Claude Code, this) → real engine, security, migrations, WCAG