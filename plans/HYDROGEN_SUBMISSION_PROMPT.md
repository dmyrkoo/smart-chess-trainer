# HYDROGEN SUBMISSION PROMPT — New Chat (Docs Sync + Diagrams + QoL Polish)

/supergoal "Read `plans/CONTEXT_PRIMER_v7.md`, `plans/AUDIT_2026_11_30.md`, `.agents/skills/docx/SKILL.md`, `.agents/skills/pdf/SKILL.md`, and `.agents/skills/chess/SKILL.md`.
Baseline: `114/114` tests, `0` axe critical/serious violations, `10 518` puzzles in D1.

Execute ONE AT A TIME:

## 1. High-ROI Chess QoL (Optional before Friends Demo, keep 114+ tests green)
- Board flip (`f` key + button) + `Copy FEN` + `Lichess Analysis` link on `GameReviewPanel` / `FenAnalyzePanel`.
- Lightweight Web Audio move/capture/check sounds with mute toggle (no heavy external audio packs).
- Optional local UCI bridge `scripts/local-stockfish-bridge.mjs` wrapping `STOCKFISH_BIN` (`stockfish-windows-x86-64-universal.exe`) on `127.0.0.1:8765` for `STOCKFISH_URL`.

## 2. Generate 4 Missing Coursework & Diploma Diagrams (`docs/images/`)
- Render clean PNG diagrams (Mermaid/Playwright or SVG->PNG, Ukrainian labels):
  1. `sequence_import_eval.png` — `Import -> waitUntil/Queue -> Lichess -> Stockfish -> Minimax -> D1 -> UI Poll`.
  2. `architecture_deployment.png` — `React 19 SPA -> Hono Worker (RateLimit + Auth) -> D1 + Eval Chain`.
  3. `state_lifecycle.png` — `Game (importing->analyzing->complete/failed)` + `Puzzle SM-2/Leitner buckets`.
  4. `dfd_security.png` — `Guest/Player/Trainer/Admin` trust boundaries, `canAccessGame`, `correct_move` strip.

## 3. Fresh Screenshots + Finish `docs/SCT_Пояснювальна_записка.docx` & `.pdf` (`/docx` + `/pdf`)
- Capture updated PNGs (`GamesListPanel`, `GameReviewPanel` with Ukrainian `explanation`, `PuzzlesPanel` with `origin` filter, `AdminAuditPanel` with 5-metric strip + `access_denial_log`).
- Update Table 3.1 + subsections `2.2` / `2.3` / `3.4` in `.docx` (pagination <= 200ms, `429` rate limit, Admin Audit, live eval chain, multi-move puzzles, new diagrams + screenshots), refresh TOC, export `.pdf`, visually verify PDF pages.

## 4. Final Pre-Defense & Friends Gate
- Run `npm run typecheck && npm test && npm run build && npm run test:e2e`.
- Verify `VERIFICATION_SUMMARY.md`, `docs/SCT_Пояснювальна_записка.docx`, `docs/SCT_Пояснювальна_записка.pdf` exist.

Rules: no `git reset`/`git checkout`; no commits unless asked; Ukrainian for UI & coursework prose; caveman-terse status output."
Rules: no `git reset`/`git checkout`; no commits unless asked; Ukrainian for UI & coursework prose; caveman-terse status output."
