SUPERGOAL_PHASE_START
Phase: 4 of 9 — Design & responsive audit
Task: Prove every panel is visually coherent and usable at desktop, tablet, and mobile widths; fix demonstrated layout defects.
Mandatory commands: npm run typecheck; npm test; npm run build
Acceptance criteria: 8
Evidence required: screenshot index, overflow measurements, page-error log, visual checklist
Depends on phases: 1

## Why

The app is a chess trainer, not a demo page. A broken board, clipped trainer card, or unusable mobile control is a functional defect. This phase verifies the actual rendered UI.

## Deliverables

- `tests/e2e/design.spec.py` — screenshots + overflow/console assertions.
- `evidence/phase-4/screens/` — 1280×900, 768×1024, 390×844, 320×568; 3 themes for the main panels.
- `evidence/phase-4/design-checklist.md` — pass/fail per panel and width.
- CSS/TSX fixes for demonstrated defects.

## Work

1. Ensure the dev server is ready on 5184.
2. For each panel — import, games list, review, FEN, puzzles, trainer, help — open it and wait for `networkidle`.
3. Capture screenshots at 1280×900, 768×1024, 390×844, 320×568.
4. Cycle the three board themes on the review/puzzle panels and capture at least one screenshot per theme.
5. Measure `document.documentElement.scrollWidth - clientWidth`; assert 0.
6. Record page errors and console errors; only expected 4xx API noise is allowed.
7. Check: no clipped primary controls, touch targets ≥ 44 px, readable type, consistent spacing, empty/loading/error states.
8. Fix demonstrated defects; rerun the spec.

## Acceptance criteria

1. Screenshots exist for all seven panels at all four widths.
2. At least three theme variants are captured for the board/review or puzzle surface.
3. Horizontal overflow is 0 at 1280, 768, 390, and 320 px.
4. No primary action is clipped or unreachable at any width.
5. Touch targets on mobile are ≥ 44 px (or a documented exception with a reason).
6. Empty, loading, and error states are visible and actionable on the panels that can produce them.
7. The design checklist has a pass/fail line per panel and width; every fail has a fix or a documented deferral.
8. The design spec runs with 0 page errors and only expected API 4xx console noise.

## Test plan

- New `tests/e2e/design.spec.py` using the shared `_helpers.py` session/bootstrap utilities.
- Use `page.screenshot(full_page=True)`; name files by panel and width.
- For trainer, use the demo trainer session; for review, import a small deterministic PGN first.
- Assert overflow and page errors in the same script; print a compact PASS/FAIL summary.

## Out of scope

- Redesigning the visual language.
- Pixel-perfect comparison against a design file.
- Firefox/WebKit screenshots.

## Evidence

Print the screenshot index, overflow table, page-error count, and the checklist summary.
