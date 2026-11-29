# ROADMAP — Pre-Friends & Pre-Defense Mega Supergoal (SCT)

**Baseline:** `plans/CONTEXT_PRIMER_v7.md` (`114/114` tests, `0` axe critical/serious, `10 518` puzzles).

## Phases
1. **Local Stockfish UCI Bridge** — Add `scripts/local-stockfish-bridge.mjs` wrapping local Stockfish `.exe` on `127.0.0.1:8765` for `STOCKFISH_URL`.
   - **Deliverables:** `scripts/local-stockfish-bridge.mjs`
   - **Depends on:** none
2. **High-ROI Chess QoL** — Board flip (`f`), Copy FEN / Lichess link, Web Audio move/capture/check sounds + mute toggle, CC0 ECO badge.
   - **Deliverables:** `src/app/Board.tsx`, `src/app/components/GameReviewPanel.tsx`, `src/app/components/FenAnalyzePanel.tsx`, `src/app/lib/sound.ts`, `src/shared/eco.ts`
   - **Depends on:** none
3. **Complete Diagram Suite (7/7)** — Generate 4 missing diagrams (`sequence_import_eval.png`, `architecture_deployment.png`, `state_lifecycle.png`, `dfd_security.png`) in `docs/images/`.
   - **Deliverables:** `docs/images/sequence_import_eval.png`, `docs/images/architecture_deployment.png`, `docs/images/state_lifecycle.png`, `docs/images/dfd_security.png`
   - **Depends on:** Phase 1, Phase 2
4. **Screenshots & Coursework Note Sync** — Capture fresh UI screenshots and update `docs/SCT_Пояснювальна_записка.docx` + `.pdf`.
   - **Deliverables:** `docs/SCT_Пояснювальна_записка.docx`, `docs/SCT_Пояснювальна_записка.pdf`
   - **Depends on:** Phase 2, Phase 3
5. **Friends Playbook & Final Audit** — Write `docs/FRIENDS_TEST_GUIDE.md` and pass full test, E2E, a11y, and perf suite.
   - **Deliverables:** `docs/FRIENDS_TEST_GUIDE.md`, `VERIFICATION_SUMMARY.md`
   - **Depends on:** Phase 1, Phase 2, Phase 3, Phase 4
