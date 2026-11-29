SUPERGOAL_PHASE_START
Phase: 8 of 11 — Help and UX states
Task: Replace the dead help button with an accessible dialog and make analysis/empty/error states usable on desktop and mobile.
Mandatory commands: npm run typecheck; npm test; npm run build
Acceptance criteria: 6
Evidence required: Playwright help/close/keyboard output; analysis-state E2E output; mobile overflow measurement; `npm test` summary
Depends on phases: 3, 5

## Why

The only browser E2E FAIL was the dead "Довідка" button. With async analysis and a richer trainer panel, the app also needs honest loading/failure states rather than a silent spinner or stale counts.

## Deliverables

- `src/app/App.tsx` — help dialog state, trigger, content, close behavior.
- `src/app/components/HelpDialog.tsx` (new) — accessible Ukrainian help content.
- `src/app/components/GamesListPanel.tsx` / `ImportPanel.tsx` — analyzing/progress/failed states.
- `src/app/components/TrainerPanel.tsx` — loading/error/empty state polish.
- `src/styles.css` — dialog, responsive layout, focus-visible adjustments.
- `tests/e2e/help.spec.py` — open/close/Escape/focus, mobile overflow, no page errors.

## Work

1. Add a native `<dialog>` or equivalent `role="dialog"` with `aria-modal="true"` and an accessible name.
2. Open from the existing "Довідка" button. Close via close button, Escape, and backdrop click; restore focus to the trigger.
3. Content: short SCT workflow, PGN/FEN/puzzles/trainer, keyboard shortcuts (arrows/Space), demo role instructions, and the actual eval sources (Lichess + minimax).
4. Show game analysis status/progress in the games list and import success path; show a retry/analysis-failed message with next steps.
5. Ensure empty/error states in trainer and puzzle panels are not silent.
6. Check 390×844 and 320×568: no horizontal overflow; dialog scrolls; focus-visible works.
7. Run the existing player journey plus the new help test in Playwright.

## Acceptance criteria

1. Clicking "Довідка" opens a visible dialog; it is no longer a no-op.
2. Dialog has an accessible name/role, closes with Escape/button/backdrop, and returns focus to the trigger.
3. Help content is Ukrainian and covers import, FEN, puzzles, trainer, shortcuts, and demo access.
4. A game in `analyzing` shows progress; on `complete` the UI refreshes; on `failed` it shows an actionable error, never an infinite spinner.
5. E2E at 390×844 and 320×568 reports horizontal overflow = 0, zero pageerrors, and only expected API 4xx console noise.
6. `npm run typecheck`, `npm test`, and `npm run build` pass; help E2E passes.

## Test plan

- Playwright: click help, assert `role=dialog`, press Escape, assert hidden and focus on trigger; reopen and close by button.
- Analysis state: use a fresh import, assert progress text appears, then complete/failure state.
- Mobile: set viewport, measure `document.documentElement.scrollWidth - clientWidth`.

## Out of scope

- Full content-management/help CMS.
- A visual redesign of every panel.

## Evidence

Print Playwright PASS lines, overflow measurements, pageerror count, and `npm test`.
