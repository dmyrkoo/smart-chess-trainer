# STATE — SCT P0/P1 remediation

> **SUPERSEDED (2026-11-27).** This remediation run is historical. The active verification sprint is [`.supergoal/sct-verification-ultra-2026-11-27/STATE.md`](../sct-verification-ultra-2026-11-27/STATE.md). Its results remain useful as baseline evidence, but do not resume it.

**Status:** IN_PROGRESS
**Current phase:** 7
**Baseline ref:** 61d6d1ed4fbfcd08875eb741bc63185b28928c9c
**Total phases:** 11 (7b inserted)
**Run root:** `.supergoal/sct-p0-p1-fixes-dfc1d2`

## Phase progress

| Phase | Name | Status |
|---|---|---|
| 1 | Test foundation | complete |
| 2 | Secure puzzle API | complete |
| 3 | Fast import QR-01 | in progress (bounded concurrency only) |
| 4 | Demo access | complete |
| 5 | Trainer progress FR-14 | in progress (API done, UI/kind/E2E pending) |
| 6 | Review and scheduling correctness | complete |
| 7 | Limits and data integrity | in progress |
| 7b | PGN puzzle book import (new) | pending |
| 8 | Help and UX states | pending |
| 9 | Documentation truth | pending |
| 10 | Polish and harden | pending |

## Notable events

- 2026-11-24 — New run namespace claimed. Old `.supergoal/sct-mvp` is historical and complete; not resumed.
- 2026-11-24 — Baseline green: typecheck 0; 25/25 tests; build OK.
- 2026-11-24 — P0 reproduced: IDOR 200 + schedule 0→1; QR-01 132 830 ms for 87 half-moves.
- 2026-11-24 — Plan drafted; waiting for explicit confirmation before any code change.
- 2026-11-24 — Prior planning-only run `.supergoal/sct-p0-p1-2026-11-24-a1` marked SUPERSEDED (never dispatched); this run is the single active plan.
- 2026-11-24 — Self-critique rewrote vague criteria and corrected dependencies: phase 5 depends on 2/3/4; phase 7 on 1/2/3; schema has 9 tables, not 8.
- 2026-11-24 — Spec validation: 10/10 phase specs pass marker/count checks; 71 declared criteria, 0 failed specs (`validate-specs.mjs`).

## Failure log

(empty)
