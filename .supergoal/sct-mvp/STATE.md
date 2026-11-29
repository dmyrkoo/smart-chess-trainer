# STATE — SCT MVP

> **ІСТОРИЧНИЙ ДОКУМЕНТ.** Цей трекер завершено до P0/P1-ремедіації; «56 PASS» та статус нижче **не є поточним доказом**. Актуальний трекер: [`.supergoal/sct-p0-p1-fixes-dfc1d2/STATE.md`](../sct-p0-p1-fixes-dfc1d2/STATE.md), актуальний звіт: [`docs/SCT_VERIFICATION_REPORT.md`](../../docs/SCT_VERIFICATION_REPORT.md).

**Status:** SUPERGOAL_COMPLETE + MODERNIZED
**Current phase:** 8
**Baseline ref:** no-git
**Total phases:** 8

## Phase progress
| Phase | Name | Status |
|-------|------|--------|
| 1 | Database schema and auth refactor | done |
| 2 | PGN import (UC-01) | done |
| 3 | Position evaluation and classification (UC-03) | done |
| 4 | FEN analysis (UC-02) | done |
| 5 | Puzzle generation (UC-04) | done |
| 6 | Puzzle solving and repetition (UC-05/06) | done |
| 7 | Trainer progress and access control (UC-07/08) | done |
| 8 | Polish and harden | done |

## Modernization (Lichess / Chess.com-grade upgrade)
| # | Goal | Status |
|---|------|--------|
| 1 | Real analysis — Lichess Cloud Eval API + alpha-beta minimax (quiescence) fallback, cached in D1 | done |
| 2 | Game review UX — keyboard shortcuts, eval bar, best-move SVG arrow, eval chart, autoplay | done |
| 3 | Bulk import — drag-and-drop, multi-PGN parser, `scripts/import-study.mjs` CLI | done |
| 4 | Flexible spaced repetition — SM-2 (Anki) + Leitner switchable | done |
| 5 | `npm run typecheck` (0 errors) & `npm test` (25/25) | done |
| 6 | End-to-end browser/API verification | done |

## Notable events
- 2026-11-22 — Supergoal planned. 8 phases derived from 8 UCs in START_HERE_SCT.md.
- 2026-11-23 — Pre-flight green: npm run typecheck & npm run build clean.
- 2026-11-23 — Phase 1 complete: D1 schema (8 domain tables + access_denial_log) and role-based auth.
- 2026-11-23 — Phase 2 complete: PGN upload, chess.js parsing, deduplication, game/move creation.
- 2026-11-23 — Phase 3 complete: Demo eval adapter, move classification thresholds, batch analysis.
- 2026-11-23 — Phase 4 complete: FEN analysis endpoint, validation, caching in position_eval.
- 2026-11-23 — Phase 5 complete: Tactical puzzle candidate generator and game puzzles query.
- 2026-11-23 — Phase 6 complete: Puzzle solving UI, attempt history, Leitner repetition calendar.
- 2026-11-23 — Phase 7 complete: Trainer-student linking, progress aggregation, RBAC & denial log.
- 2026-11-23 — Phase 8 complete: Ukrainian copy review, empty states, demo seed, clean build.
- 2026-11-23 — Final Audit complete: All 56 criteria across all 8 phases verified PASS.
- 2026-11-23 — MODERNIZATION: Replaced demo eval with Lichess Cloud Eval + alpha-beta minimax (quiescence + MVV-LVA move ordering). Added SM-2 (ease factor, 4-grade Anki buttons) alongside Leitner. Added multi-PGN drag-and-drop import + `scripts/import-study.mjs`. Rebuilt UI shell (`App.tsx`) around 8 modular panels: ImportPanel, GamesListPanel, GameReviewPanel (keyboard/eval-bar/arrow/chart/autoplay), FenAnalyzePanel, PuzzlesPanel, TrainerPanel. Verified end-to-end: Légal's mate import → 1 blunder, 1 mistake, 2 puzzles; SM-2 attempt scheduled; FEN analysis found hanging queen (Nxe5, +7.25).

## Failure log
(empty)
