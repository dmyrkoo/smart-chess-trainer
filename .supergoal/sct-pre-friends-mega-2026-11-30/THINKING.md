# THINKING — Pre-Friends & Pre-Defense Mega Supergoal

## Goals
1. Enable optional local Stockfish `.exe` usage via zero-dependency Node UCI-to-HTTP bridge (`STOCKFISH_URL`), without breaking Cloudflare Workers or `EVAL_MODE=static`.
2. Add high-ROI chess QoL (board flip, Web Audio sounds + mute, Copy FEN / Lichess link, ECO badge) without UI bloat or a11y regressions.
3. Complete all 7 architecture/UML/DFD diagrams in `docs/images/` suitable for both coursework defense and future diploma thesis.
4. Sync `docs/SCT_Пояснювальна_записка.docx` + `.pdf` with P1/P2 features, new screenshots, and diagrams.
5. Produce `docs/FRIENDS_TEST_GUIDE.md` and pass full engineering + a11y + perf gate.

## Top 3 Risks & Mitigations
1. **Local `.exe` path breaks in CI / friends' machines:** Bridge is strictly opt-in via `STOCKFISH_URL` env var; Workers default to `Lichess Cloud -> stockfish.online -> Minimax` (`EVAL_MODE=static` in tests).
2. **UI QoL breaks mobile `overflow=0` or `axe-core`:** Every new button/control uses existing styles, `aria-label`, and runs `axe_audit.spec.py` + `mobile-overflow.spec.py`.
3. **DOCX/PDF formatting drift:** Use `.agents/skills/docx/SKILL.md` + `.agents/skills/pdf/SKILL.md`, refresh TOC, and visually inspect rendered PDF pages.
