SUPERGOAL_PHASE_START
Phase: 7 of 8 — Board right-click annotations
Task: Lichess-style analysis UX: right-click highlights and right-drag arrows, cleared by left-click or a move.
Type: brownfield, ui
Mandatory commands: npm run typecheck, npm test, npm run build, npm run test:e2e, python tests/e2e/axe_audit.spec.py, python tests/e2e/mobile-overflow.spec.py, python tests/e2e/a11y.spec.py, python tests/e2e/p1_features.spec.py
Acceptance criteria: 7
Evidence required: board_annotations.spec.py output, annotation unit test names, axe + overflow summary, screenshot path of board with arrow + highlight
Depends on phases: none

## Why

Lichess-style analysis UX: right-click highlights and right-drag arrows, cleared by left-click or a move.

## Deliverables

- `src/app/lib/annotations.ts` — pure helpers (toggle highlight/arrow, square→board coordinates with orientation)
- `src/app/Board.tsx` — contextmenu/right-drag handling + SVG overlay (aria-hidden, pointer-events none)
- `tests/annotations.test.ts` — unit tests, added to `npm test`
- `tests/e2e/board_annotations.spec.py` — E2E, added to `test:e2e`

## Work

- Right mouse down on a square starts; right mouse up on the same square toggles a highlight; on a different square toggles an arrow from→to. Colours: plain = green, Shift = red, Alt = blue (Lichess convention); re-drawing an identical highlight/arrow removes it.
- Suppress the browser context menu only inside the board element.
- Clear all annotations on any left-click on the board and whenever the displayed position (FEN) changes; board flip (`f`) keeps annotations attached to their squares.
- Render in the existing SVG overlay (or a sibling) with `aria-hidden="true"` and `pointer-events: none`; give elements `data-testid` `annotation-highlight-<sq>` / `annotation-arrow-<from>-<to>`. Arrow geometry: from square centre to target centre minus head length, stroke scaled to square size; viewBox in board units so it never overflows.
- No new focusable elements; existing keyboard move entry untouched.

## Acceptance criteria (all must pass — verify each in transcript)

- E2E: right-click e4 → `annotation-highlight-e4` visible; right-click e4 again → not present.
- E2E: right-drag e2→e4 → `annotation-arrow-e2-e4` visible; repeating the drag → not present.
- E2E: a left-click on the board clears all annotations; making a legal move clears all annotations; pressing `f` keeps the arrow attached to e2/e4 (bounding boxes of the arrow endpoints fall inside the flipped e2/e4 squares).
- E2E: `contextmenu` events on the board are defaultPrevented; on the page header they are not.
- `tests/annotations.test.ts` has >= 5 passing tests (toggle add/remove highlight, toggle add/remove arrow, distinct colours coexist, orientation mapping white vs black, clear).
- `python tests/e2e/axe_audit.spec.py` = 0 critical/serious, `python tests/e2e/mobile-overflow.spec.py` overflow=0, and all pre-existing E2E specs (`npm run test:e2e`, `a11y.spec.py`, `p1_features.spec.py`) still pass.
- `npm run typecheck` = 0, `npm test` all pass, `npm run build` OK.

## Mandatory commands (run each, surface last ~10 lines + exit code)

- npm run typecheck
- npm test
- npm run build
- npm run test:e2e
- python tests/e2e/axe_audit.spec.py
- python tests/e2e/mobile-overflow.spec.py
- python tests/e2e/a11y.spec.py
- python tests/e2e/p1_features.spec.py

## Evidence required in transcript

- board_annotations.spec.py output
- annotation unit test names
- axe + overflow summary
- screenshot path of board with arrow + highlight

## Notes

Use Playwright `page.mouse.down({button:'right'})` / `up` for drags. Keep Board.tsx readable: logic in annotations.ts, rendering in Board.tsx.

## Global rules (apply to every phase)

- NEVER run `git reset`, `git checkout`, `git stash`, `git clean`. No commits unless the user asks. The worktree is the deliverable.
- No paid dependencies/services. The `stockfish` npm package (GPL-3) is allowed ONLY as a separate, unmodified asset with notice (user decision 2026-11-30).
- All user-facing copy is Ukrainian. Code identifiers and comments may be English.
- `EVAL_MODE=static` must stay deterministic; `EvalResult.source` union stays exactly `'lichess' | 'stockfish' | 'minimax'`.
- Keep the baseline green after every phase: `npm run typecheck` = 0, `npm test` all pass (count >= 115 and never lower than the previous phase), `npm run build` OK.
- E2E runs need the dev server on `http://127.0.0.1:5184` (`npm run dev`, run in background; stop it when done). Python Playwright specs live in `tests/e2e/`.
- Read `.agents/skills/chess/SKILL.md` invariants before touching chess logic (UCI format, FEN normalization, correct_move never leaked, IDOR checks).
- Run long commands (dev server, benchmarks, stress) in the background and wait on them; never poll with sleep loops longer than needed.

---

The agent will, during execution, print SUPERGOAL_PHASE_START (above),
do the work, then print SUPERGOAL_PHASE_VERIFY, MEMORY_SAVED, and
SUPERGOAL_PHASE_DONE in order. On failure, the agent follows the
3-strike recovery protocol in .supergoal/sct-wasm-queue-arrows-0bibxS/PROTOCOL.md without further
instruction needed here.
