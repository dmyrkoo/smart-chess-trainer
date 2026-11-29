SUPERGOAL_PHASE_START
Phase: 5 of 5 — Friends Playbook & Final Audit
Task: Create docs/FRIENDS_TEST_GUIDE.md and run complete engineering, E2E, accessibility, and performance verification.
Mandatory commands: npm run typecheck && npm test && npm run build && npm run test:e2e
Acceptance criteria: 5
Evidence required: docs/FRIENDS_TEST_GUIDE.md exists, all unit/API/E2E/axe/perf commands pass 100%, VERIFICATION_SUMMARY.md updated
Depends on phases: 1, 2, 3, 4

## Work
- Create `docs/FRIENDS_TEST_GUIDE.md` (Ukrainian, concise) with 4 tracks:
  1. **Self pre-flight (5 min)** before sending link/build.
  2. **Non-chess friends ("wow" tour):** Demo login, sample PGN import, EvalBar/Chart, Ukrainian mistake explanation, mobile layout.
  3. **Chess friends:** 10 518 puzzles (`З книг` vs `З партій`), multi-move tactics, FEN analyzer, board flip (`f`), sound, ECO badge, Lichess link.
  4. **Geek friends (break it!):** IDOR (`404`/`403`), `correct_move` leak check in Network tab, `429` rate limit spam, `413` >=10MB PGN, `415` non-JSON POST, local Stockfish `.exe` bridge (`scripts/local-stockfish-bridge.mjs`), `AdminAuditPanel` CSV export.
- Run full suite: `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`, `axe_audit.spec.py`, `mobile-overflow.spec.py`, `p1_features.spec.py`, `node scripts/perf-qr01.mjs`, `node scripts/perf-qr02.mjs`.
- Update `VERIFICATION_SUMMARY.md` and `plans/CONTEXT_PRIMER_v7.md` with final counts.

## Acceptance Criteria
1. `docs/FRIENDS_TEST_GUIDE.md` exists and covers all 4 tracks clearly.
2. `npm run typecheck` = 0, `npm test` = 100% pass, `npm run build` = OK.
3. All Playwright E2E + `axe_audit.spec.py` (0 critical/serious) + `mobile-overflow.spec.py` (overflow=0) pass.
4. `QR-01` <= 5000 ms and `QR-02` <= 3000 ms.
5. `VERIFICATION_SUMMARY.md` matches actual observed command outputs.

[Agent will print SUPERGOAL_PHASE_VERIFY and SUPERGOAL_PHASE_DONE here during execution]
