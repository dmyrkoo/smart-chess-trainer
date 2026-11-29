SUPERGOAL_PHASE_START
Phase: 2 of 5 — High-ROI Chess QoL
Task: Add board flip (f key), Copy FEN / Open in Lichess, Web Audio move/capture/check sounds + mute toggle, and CC0 ECO opening badge.
Mandatory commands: npm run typecheck && npm test && npm run build
Acceptance criteria: 5
Evidence required: typecheck=0, npm test pass, build ok, axe_audit.spec.py 0 critical/serious, mobile-overflow.spec.py overflow=0
Depends on phases: none

## Work
- Add `src/app/lib/sound.ts` using browser Web Audio API (`AudioContext` synthesized subtle click/capture/check tones; mute persisted in `localStorage`, safe no-op in SSR/headless).
- Add board flip state (`flipped` prop / `f` shortcut + accessible button with `aria-label="Перевернути дошку"`) in `Board.tsx` / `GameReviewPanel.tsx` / `FenAnalyzePanel.tsx` / `PuzzlesPanel.tsx`.
- Add `Копіювати FEN` button + `Відкрити в Lichess` external link (`https://lichess.org/analysis/...`) in `GameReviewPanel.tsx` and `FenAnalyzePanel.tsx`.
- Add compact CC0 ECO opening lookup (`src/shared/eco.ts`) for top standard openings and display ECO code + Ukrainian/standard name badge in `GameReviewPanel.tsx`.
- Add unit tests for `src/shared/eco.ts` in `tests/sct.test.ts` (or new small test).

## Acceptance Criteria
1. Board flip toggles orientation cleanly via button and `f` key (ignoring when typing in `<input>`/`<textarea>`).
2. `Копіювати FEN` and `Відкрити в Lichess` work without console errors.
3. Sound effects play on move/capture/check when unmuted and stay silent when muted.
4. ECO badge renders for known openings (e.g., Sicilian / Ruy Lopez / Italian) and omits cleanly when unknown.
5. `npm run typecheck`, `npm test`, `npm run build`, and mobile overflow/a11y checks pass with 0 regressions.

[Agent will print SUPERGOAL_PHASE_VERIFY and SUPERGOAL_PHASE_DONE here during execution]
