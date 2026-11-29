# ROADMAP — SCT deep verification & 98/100 hardening

**Task:** Independently verify and harden Smart Chess Trainer across functionality, chess correctness, design/accessibility, security, performance, and documentation; fix only proven gaps; produce reproducible evidence; finish in ~150 minutes.
**Repo:** Smart Chess Trainer (SCT), brownfield.
**Classification:** `brownfield`, `verification`, `bugfix`, `ui`, `security`.
**Baseline ref:** `61d6d1ed4fbfcd08875eb741bc63185b28928c9c` (dirty worktree; do not reset).
**Baseline result:** typecheck 0; 63/63 tests; build green; 4 E2E journeys; QR-01 87 ms; QR-02 30 ms median.

## Scope

**In scope:** independent verification of every UC/FR/QR; chess-rule conformance; responsive/visual/a11y audit; IDOR/CSRF/role/data-integrity matrix; performance and failure modes; docs truth; the missing local demo UI switch and demo host guard.
**Out of scope:** real Stockfish binary, production OAuth, full admin panel, rate-limiting implementation, pagination implementation, new product features beyond verified gaps, Firefox/WebKit execution.

## Strategy

Verification-first. Each phase captures evidence before changing code. Fixes are minimal, test-backed, and limited to demonstrated gaps. The final phase re-runs everything and audits deliverables against this roadmap.

## Phases

| # | Phase | Why | Acceptance | Timebox | Depends on |
|---|---|---|---|---|---|
| 1 | Baseline freeze | Establish a reproducible starting point and evidence layout. | 6 | 10 min | none |
| 2 | Functional API/UC matrix | Prove every route and use case works, including errors and isolation. | 8 | 20 min | 1 |
| 3 | Chess conformance | Prove rules, PGN/FEN, classification, puzzles, and eval sanity. | 8 | 30 min | 1 |
| 4 | Design & responsive audit | Prove every panel is usable and visually coherent at 4 widths/themes. | 8 | 20 min | 1 |
| 5 | Accessibility & keyboard | Prove dialog, keyboard journeys, focus, and contrast. | 6 | 12 min | 4 |
| 6 | Security, roles & data | Prove IDOR/CSRF/role/demo/cascade invariants; fix demo guard/switch. | 8 | 18 min | 2, 3 |
| 7 | Performance & resilience | Re-prove budgets, boundaries, cache reuse, and failure modes. | 6 | 12 min | 2 |
| 8 | Documentation truth | Make README/report/roadmaps/guides match the evidence. | 6 | 12 min | 1–7 |
| 9 | Final regression & audit | Re-run all gates, verify deliverables, print completion. | 6 | 16 min | 1–8 |

**Total acceptance criteria:** 62.
**Mandatory commands for every code phase:** `npm run typecheck`, `npm test`, `npm run build`.
**Evidence root:** `.supergoal/sct-verification-ultra-2026-11-27/evidence/`.

## Verification strategy

- **Functional:** scripted HTTP matrix against the exported Hono app (`node:sqlite` D1) plus dev-server smoke.
- **Chess:** a dedicated conformance suite with ≥ 40 assertions over PGN/FEN/rules/classification/puzzles/eval.
- **Design:** Playwright screenshots at 1280×900, 768×1024, 390×844, 320×568; 3 themes; overflow and console-error assertions.
- **A11y:** dialog semantics/focus, keyboard journeys, focus-visible, axe-core if available, contrast spot-check.
- **Security:** IDOR/CSRF/role-escalation/demo-origin matrix; cascade and migration invariants.
- **Performance:** QR-01/QR-02 probes, 10 MB boundary, cache reuse, failure fallback, concurrency smoke.
- **Docs:** stale-claim grep plus link/path checks.
- **Final audit:** re-read this roadmap, re-run all commands, spot-check criteria, verify deliverables, print `AUDIT_COMPLETE` before `SUPERGOAL_RUN_COMPLETE`.

## Top risks

1. Shared dev DB contamination → unique demo names, explicit cleanup, record residual rows.
2. First-move-only puzzle grading → document as a known limitation; do not expand scope.
3. Timebox pressure → P0 correctness/security first; cosmetic findings may be documented with screenshots.
4. External Lichess flakiness → static eval in API tests; allow minimax fallback on the dev server.
5. E2E drift → verify 5184 readiness before every Playwright phase.

## Assumptions to correct in review

- The 150-minute window includes verification, fixes, evidence, and audit.
- The missing demo UI switch is the only known unimplemented feature.
- Chromium is sufficient for this run; other engines are documented gaps.
- 62 criteria is the audit count for this run.
