# Hydrogen #4 — HEAVY but safe (82% budget): P0 puzzle bank + tests + docs

**Hydrogen has plenty of budget. Give it the highest-value mechanical work: import the puzzle
bank (P0 value), add API tests, update docs. No risky logic.**

---

/goal "You are Hydrogen with a large budget. Do NOT edit risky logic. FIRST read plans/CONTEXT_PRIMER.md.

TASK A — P0 puzzle bank import (highest value):
- Files: 'C:\Users\dmytr\Downloads\Telegram Desktop\Laszlo Polgar Chess 5334 Problems Combinations and Games.pgn' (4747 FEN) and '...\Encyclopaedia_of_Chess_Combinations_6th_Edition_by_Chess_Informant.pgn' (3156 FEN). Both <10 MB, both have [FEN].
- Start dev server if needed (npm run dev, wait for 127.0.0.1:5184).
- Import in background: node scripts/import-study.mjs "<file>.pgn" --url=http://127.0.0.1:5184
- Poll GET /api/puzzles/due until the count stabilizes. Record final puzzle count.
- Do NOT import while another /goal is active.

TASK B — add API tests (tests/api.test.ts):
- Add 3 tests: (1) puzzle count > 0 after import, (2) GET /api/puzzles/due returns no correct_move, (3) cross-user attempt returns 403.
- Run npm test; must stay green.

TASK C — docs:
- Update docs/CHESS_PUZZLE_INVENTORY.md with the actual imported counts.
- Add a short 'VERIFICATION_SUMMARY.md' at repo root: 9/9 phases, 88/88 tests, QR-01/QR-02, puzzle count.

OUTPUT per task:
TASK_START <A/B/C>
CHANGE=<files>
VERIFY=<typecheck/test/build + counts>
TASK_DONE <A/B/C>

Rules: no git reset/checkout; no new deps; Ukrainian user-facing; one task at a time; if a step needs real engine/security/migration logic, STOP and say 'needs Opus'."

---

## Why this is safe for Hydrogen
- Import = running an existing script + polling (mechanical).
- Tests = copy existing patterns in tests/api.test.ts.
- Docs = text edits.
- No engine/security/migration logic.