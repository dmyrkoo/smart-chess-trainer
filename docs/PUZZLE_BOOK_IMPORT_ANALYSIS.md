# How to import the two big puzzle books into SCT

**Books (found by you):**
- `C:\Users\dmytr\Downloads\Telegram Desktop\Laszlo Polgar Chess 5334 Problems Combinations and Games.pgn`
- `C:\Users\dmytr\Downloads\Telegram Desktop\Encyclopaedia_of_Chess_Combinations_6th_Edition_by_Chess_Informant.pgn`

**Good news:** both are **PGN**, and SCT already has a puzzle-book parser
([`src/shared/puzzle-book.ts`](src/shared/puzzle-book.ts)) + a CLI importer
([`scripts/import-study.mjs`](scripts/import-study.mjs)). No new code is strictly required —
but there are 3 real risks to check first.

---

## 1. How the import pipeline works (what will happen)

```
PGN file
  → splitMultiPgn()            // split into records
  → parsePuzzleBook()          // per record: FEN + mainline/Solution
  → POST /api/games/import     // per record (CLI importer)
  → analyzeGame()              // Lichess/minimax eval + classify + generate puzzles
  → puzzle rows in D1
```

- **Graded answer** = first move of the solution line.
- **`solution_line`** = up to 20 plies (multi-move support already exists).
- **Difficulty** from `[Level]`/`[Difficulty]` or solution length.
- **Theme** from `[Theme]`/`[ECO]`/`[Opening]`.

## 2. Three risks to check BEFORE mass import

### Risk A — Do these books use `[SetUp "1"]` + `[FEN "…"]`?
`parsePuzzleBook` **requires** a `[FEN]` header on every record; otherwise the record is
skipped as `missing_fen`. Polgar/Encyclopaedia records sometimes start from the **initial
position** with a long move sequence instead of a FEN.

**Check (1 command):**
```powershell
Select-String -Path "C:\Users\dmytr\Downloads\Telegram Desktop\Laszlo Polgar Chess 5334 Problems Combinations and Games.pgn" -Pattern '\[FEN ' | Measure-Object
Select-String -Path "C:\Users\dmytr\Downloads\Telegram Desktop\Encyclopaedia_of_Chess_Combinations_6th_Edition_by_Chess_Informant.pgn" -Pattern '\[FEN ' | Measure-Object
```
- If FEN count ≈ record count → import works as-is.
- If FEN count is low → most records will be skipped. Fix: use the **game-import** path
  (below), not the puzzle-book path.

### Risk B — Size vs 10 MB limit
5334 problems + Encyclopaedia (~6000) may exceed the 10 MB PGN limit
([`src/worker/routes/games.ts`](src/worker/routes/games.ts) `pgn.length > 10MB` → 413).

**Fix:** split into chunks of ~500–1000 records before import, or import per-chapter.

### Risk C — Import time (QR-01)
Each record triggers full analysis. 5000+ records × ~100 ms = **8+ minutes**, and the CLI
importer is sequential. This is fine for a one-time background import, but do **not** run it
while the verification `/goal` is active (it will pollute the DB and skew perf numbers).

## 3. Recommended import procedure (after the verification run finishes)

### Option 1 — Puzzle-book path (if Risk A is fine)
```powershell
# chunk the file first (PowerShell, ~800 records per chunk)
# then for each chunk:
node scripts/import-study.mjs "<chunk>.pgn" --url=http://127.0.0.1:5184
```

### Option 2 — Game-import path (if records lack FEN)
The CLI importer already posts to `/api/games/import`, which accepts a normal PGN game and
generates puzzles from the owner's blunders. For a puzzle book where each record is a
position + solution, this is wrong (it would treat the solution as a game).

**Better for Option 2:** write a tiny one-off script that calls `parsePuzzleBook` and posts
each puzzle to a new `POST /api/puzzles/import` endpoint — **but that endpoint does not exist
yet**. Add it only if Risk A fails.

## 4. What to update in docs/prompts (I will do this)
- `docs/CHESS_PUZZLE_INVENTORY.md` — add the two books + the 3 risks + the chunking rule.
- `.agents/skills/chess/SKILL.md` — add "puzzle-book import" section with the FEN/SetUp check.
- `plans/COMPETITOR_RESEARCH_PLAN.md` — note that the local library covers the P0 puzzle bank.
- `plans/UPDATED_GOAL_PROMPT.md` — add a line: "Do NOT mass-import puzzle books while the
  verification run is active; the local library is for post-verification demo data."

## 5. Bottom line
- **No new code needed** if the books have `[FEN]` (check with Risk A).
- **Chunk** to stay under 10 MB and to keep import time sane.
- **Do it after** the verification `/goal` finishes, not during.
- The local library means you **do not need** to download Lichess puzzle DB for the demo.