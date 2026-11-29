SUPERGOAL_PHASE_START
Phase: 5 of 9 — Accessibility & keyboard
Task: Prove the help dialog, keyboard review, puzzle/import/trainer controls, focus visibility, and contrast are accessible; fix demonstrated gaps.
Mandatory commands: npm run typecheck; npm test; npm run build
Acceptance criteria: 6
Evidence required: a11y checklist, axe result or documented manual coverage, keyboard transcripts
Depends on phases: 4

## Why

Keyboard and screen-reader users must be able to import, review, solve, and use the trainer. The help dialog was already fixed once; this phase proves it and the rest of the app.

## Deliverables

- `evidence/phase-5/a11y-checklist.md` — item, expected, actual, evidence.
- `tests/e2e/a11y.spec.py` or extensions to `help.spec.py` / `analysis.spec.py`.
- Fixes for demonstrated gaps.

## Work

1. Verify the help dialog: role/name, focus trap, Escape, backdrop click, close button, focus restore.
2. Verify keyboard review: `←`/`→`, `↑`/`↓`, `Space` autoplay, focus not lost.
3. Verify keyboard access to import, puzzle board, trainer link/period/unlink controls.
4. Check `:focus-visible` on all interactive elements; no focus traps outside the dialog.
5. Run axe-core if `@axe-core/playwright` is available; otherwise run a documented manual checklist covering names, roles, labels, contrast, and reduced motion.
6. Spot-check contrast for text, badges, and primary buttons in all three themes.
7. Fix gaps; rerun the affected spec.

## Acceptance criteria

1. The help dialog has an accessible name/role and closes via Escape, backdrop, and button, restoring focus.
2. Review keyboard navigation works for arrows, Home/End, and Space, with visible focus.
3. Import, puzzle, and trainer primary controls are reachable and operable by keyboard.
4. Every interactive element shows a visible focus indicator.
5. Axe-core reports 0 critical/serious issues, or the manual checklist documents equivalent coverage and any deferral.
6. Contrast and reduced-motion spot-checks pass or are documented with evidence.

## Test plan

- Extend `tests/e2e/help.spec.py` for dialog semantics/focus.
- Extend `tests/e2e/analysis.spec.py` for review keyboard assertions (already partially present).
- Add `tests/e2e/a11y.spec.py` for form labels, focus-visible, and trainer keyboard flow.
- Use Playwright's `page.keyboard` and DOM assertions; no screenshots required beyond the design phase.

## Out of scope

- Full WCAG 2.2 AA certification.
- Screen-reader testing with NVDA/JAWS/VoiceOver.

## Evidence

Print the checklist with pass/fail, the axe summary or manual coverage note, and the keyboard transcripts.
