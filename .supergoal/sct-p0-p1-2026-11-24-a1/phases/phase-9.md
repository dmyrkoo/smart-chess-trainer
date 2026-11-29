SUPERGOAL_PHASE_START
Phase: 9 of 9 — P2 UX polish, docs, and acceptance
Task: Make the app truthful and presentable: help modal, accurate docs, full E2E, and a measured acceptance matrix.
Mandatory commands: npm run typecheck; npm test; npm run test:api; npm run test:e2e; npm run build
Acceptance criteria: 8
Evidence required: help E2E; README grep; matrix coverage; command exits; mobile overflow measurements; perf numbers; handoff diff
Depends on phases: 1–8

# Phase 9 — P2 UX polish, docs, and acceptance

## Why
The «Довідка» button is dead (`onClick={() => {}}`). `README.md` claims a deterministic adapter, Stockfish, port 5173, and seed users that do not exist. `CODE_QUALITY_REVIEW.md`, `docs/UI_UX_AUDIT.md`, and `.supergoal/sct-mvp/STATE.md` describe a state that never existed. There is no acceptance matrix, no full E2E, and no measured QR report. This phase closes the loop.

## Work

### 1. Help modal
Add `src/app/components/HelpModal.tsx`:
- `role="dialog"`, `aria-modal="true"`, labelled by a heading.
- Sections: Імпорт PGN, Огляд партії, Пазли та повторення, Тренер, Клавіатурні скорочення, Обмеження.
- Close on Escape and backdrop click; focus the close button on open; return focus to the trigger on close.
- No external dependency; use existing CSS classes or a small scoped style.
- `App.tsx`: wire the «Довідка» button to open the modal; remove the empty `onClick`.
- E2E: open, assert content, Escape, assert focus returns.

### 2. Labels and states
- `FenAnalyzePanel.tsx`: source label from Phase 8; no false "Minimax" for a cached Lichess eval.
- `GameReviewPanel.tsx`: «Кращий хід» = `best_move`; arrow = `best_reply`; explain the distinction in a tooltip or sublabel.
- `PuzzlesPanel.tsx`: no `correct_move`; success/failure states; rating buttons call `/rate`; calendar refreshes after attempt/rating.
- `TrainerPanel.tsx`: period, trend, unlink; empty state when no students; error state for 403/400.
- `ImportPanel.tsx`: `Аналіз…` progress; error state for 413/400 with the server message.
- Search the UI for «Stockfish», «deterministic», «5173», and any `correct_move` usage; remove or correct.

### 3. README rewrite
Rewrite `README.md` to match the code:
- What SCT is; stack (React 19, Vite 8, Cloudflare Workers/Hono, D1, chess.js).
- Commands: `npm install`, `npm run dev` (port 5184), `npm run typecheck`, `npm test`, `npm run test:api`, `npm run test:e2e`, `npm run test:all`, `npm run build`, `npm run seed`, `npm run perf:qr01`.
- Demo login: local-only `/api/dev/login` + sidebar switcher; `npm run seed`.
- Architecture: worker routes, shared modules, D1 tables.
- Testing: isolated state dirs and ports.
- Limitations: no production auth provider, no admin panel, no rate limiting, live Lichess availability, `position_eval` cache growth.
- QR-03: define availability (99.5% SLO) separately from determinism (same FEN + same source/depth → same response); do not claim synthetic monitoring.
- Remove "deterministic adapter", "Stockfish", port 5173, and fake seed users.

### 4. Acceptance matrix
Create `docs/ACCEPTANCE_MATRIX.md`:
- Rows for UC-01..UC-08, FR-01..FR-15, QR-01..QR-03.
- Columns: ID, requirement, status (`PASS` / `PARTIAL` / `FAIL` / `N/A`), evidence (test file, command, transcript), notes.
- QR-01: import response and completion timings.
- QR-02: 1/10/100 student timings.
- QR-03: definition + evidence for determinism; availability marked as an SLO, not a unit test.
- Be honest about partial items (e.g., no admin panel, no rate limiting).

### 5. Testing and perf docs
Create `docs/TESTING.md`:
- Unit: `npm test` (Node test runner, `tests/sct.test.ts`).
- API: `npm run test:api` (port 5185, `.wrangler/api-test-state`, isolated).
- E2E: `npm run test:e2e` (port 5186, `.wrangler/e2e-state`, Python Playwright).
- Perf: `npm run perf:qr01` (port 5187, `.wrangler/perf-state`, offline eval).
- Manual: link to the temp guide `C:\Users\dmytr\AppData\Local\Temp\opencode\sct-verify\SCT_MANUAL_TESTING.md` (or copy the relevant checklist into the repo if the user wants it tracked).
- How to reset test state without touching the user's D1.

Create `docs/PERF.md`:
- QR-01 method: cold/warm, 87 plies, `SCT_EVAL_MODE=offline`, import response + completion.
- QR-02 method: 1/10/100 students, median of 3.
- Results table with the actual numbers from this run.
- QR-03: availability vs determinism.

### 6. Historical banners
Prepend a blockquote to:
- `CODE_QUALITY_REVIEW.md`
- `docs/UI_UX_AUDIT.md`
- `.supergoal/sct-mvp/STATE.md`

Example:
```md
> **Historical document (2026-11-24).** Superseded by the current code and `docs/SCT_AI_HANDOFF.md`. Do not use the status below as current.
```
Do not delete or rewrite the historical content; the banner prevents accidental trust.

### 7. Full E2E
Add Python Playwright tests:
- `tests/e2e/player.py`: guest → import Scholar's Mate → wait for complete → open review → solve `g7g6` → schedule shows the puzzle → rate.
- `tests/e2e/trainer.py`: demo login trainer → create/link a player via API → period filter → unlink → card disappears.
- `tests/e2e/help.py`: open help, Escape, focus return.
- `tests/e2e/mobile.py`: 390×844, import/review/puzzles, assert `document.documentElement.scrollWidth <= window.innerWidth`, no `pageerror`.
- `scripts/run-e2e.mjs` runs all `tests/e2e/*.py` in sequence and returns non-zero on the first failure.
- Use the isolated E2E server and unique data per run; do not touch `.wrangler/state/v3`.

### 8. Final handoff update
`docs/SCT_AI_HANDOFF.md`:
- Add a top section «Post-fix status (2026-11-24)» with:
  - Fixed: IDOR, QR-01, demo auth, FR-14, best_move, book, counters, bucket, 10 MB, UCI, source, cascade, help.
  - Evidence: command names and key numbers.
  - Residual risks: no admin panel, no rate limiting, live Lichess availability, async analysis on tab close, `position_eval` cache growth, legacy duplicate trainer rows.
- Keep the original defect sections as history; do not rewrite them.
- Update `README`/`docs` cross-links.

## Acceptance criteria
1. Help button opens a modal; Escape and backdrop close it; focus returns to the trigger; E2E passes.
2. README matches the code: no "deterministic adapter", no "Stockfish", no port 5173, no fake seed users; commands and ports are correct.
3. `docs/ACCEPTANCE_MATRIX.md` covers UC-01..08, FR-01..15, QR-01..03 with status and evidence.
4. `npm run typecheck`, `npm test`, `npm run test:api`, `npm run test:e2e`, `npm run build` all pass.
5. No new `console.log`, `TODO`, `FIXME`, or debug prints in app code.
6. Mobile 390×844 horizontal overflow = 0; no `pageerror`; 768×1024 and 1440×900 checked.
7. QR-01/QR-02 are measured and reported; the QR-03 definition is documented.
8. `docs/SCT_AI_HANDOFF.md` is updated with post-fix status and residual risks.

## Evidence required
- Help E2E output and a screenshot (optional).
- `grep -R "deterministic adapter\|Stockfish\|5173\|hash_" README.md docs/ scripts/` → no stale claims.
- Acceptance matrix row counts and status summary.
- Exit codes for all five mandatory commands.
- Mobile overflow measurements for 390/768/1440.
- `docs/PERF.md` numbers from `npm run perf:qr01` and the QR-02 test.
- Handoff diff summary.

## Risks / notes
- Do not rewrite historical documents; add banners only.
- The acceptance matrix must be honest: mark unavailable features `PARTIAL`/`N/A`, not `PASS`.
- Playwright tests must not depend on the user's D1 or the dev server on 5184.
- If the help modal adds a focus trap, keep it simple and test Escape/return focus; do not introduce a dependency.
- The final audit runs after this phase; a clean phase 9 does not replace the audit.
