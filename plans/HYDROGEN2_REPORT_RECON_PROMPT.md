# Prompt #2 for Gemini Hydrogen (or weak Opus) — report + test guide + data recon

**Role:** still cheap, no source edits. Produce artifacts only (md/json). Good for a weak model.

---

/goal "You are a light recon/report model. Do NOT edit source code. Produce artifacts only.

STEP 1 — PGN/PDF inventory (read-only):
- List every .pgn and .pdf under 'C:\Users\dmytr\Downloads\Telegram Desktop' whose name contains puzzle/tactic/combination/mate or is one of the two big books (Polgar 5334, Encyclopaedia 6th).
- For each: path, size (MB), and for .pgn a quick FEN count:
  Select-String -Path "<file>" -Pattern '\[FEN ' | Measure-Object
- Write plans/DATA_RECON.md (table: file | type | size | FEN count | importable yes/no).

STEP 2 — Test guide:
- Read docs/SCT_VERIFICATION_REPORT.md + tests/ folder names.
- Write plans/TEST_GUIDE_HYDROGEN.md: a 1-page checklist of what to test manually (import, review, puzzles, FEN, trainer, security, mobile), with exact URLs (http://127.0.0.1:5184) and expected results. Do NOT run Playwright; just write the guide.

STEP 3 — Fetch recon (no code):
- Write plans/FETCH_RECON.md: exact public endpoints to pull a user's own games:
  - Lichess: https://lichess.org/api/games/user/<username>?max=200&pgnInJson=true (CC0-ish, fair use)
  - Chess.com: https://api.chess.com/pub/player/<username>/games/archives → monthly PGN
  - Note licence/limits and that only the user's OWN games should be imported.
- Do NOT actually fetch; just document endpoints + curl examples.

STEP 4 — Output:
HYDROGEN2_START
DATA_RECON=plans/DATA_RECON.md
TEST_GUIDE=plans/TEST_GUIDE_HYDROGEN.md
FETCH_RECON=plans/FETCH_RECON.md
HYDROGEN2_DONE

Rules: no source edits; no git reset/checkout; keep each file under 80 lines; Ukrainian for user-facing copy."

---

## Notes
- Runs on Hydrogen (cheap) or a weak Opus.
- Output = 3 md files, no code touched.
- Feeds the later P0 puzzle-bank import (DATA_RECON) and the manual test pass (TEST_GUIDE).