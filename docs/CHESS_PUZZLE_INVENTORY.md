# Chess puzzle / PGN inventory on this PC

**Scope:** keyword "puzzle" + chess, `.pgn` or `.pdf`. Checked `C:\Users\dmytr\Downloads\Telegram Desktop` (the main chess library) and `C:\Users\dmytr\Downloads`. Other drives were not scanned (no evidence of chess libraries there).

**Verdict:** you already have a **large, ready-to-import puzzle corpus** — you do NOT need to download Lichess puzzle DB for the coursework demo. Use these first.

---

## 1. Prime puzzle PGNs (import directly into SCT)

| File | Est. puzzles | Format | Notes |
|---|---|---|---|
| `(DSQÍ) Preventing Blunders in Chess Tactics course by CM Ca.pgn` | **~400+** | PGN with `[SetUp]`/`[FEN]` + comments | CLAMP framework; themed puzzles + 4 quiz levels. **Best single source.** |
| `100 Repertoires Four Knights Sicilian - GM Liem Quang Le (2).pgn` | 10+ (`Puzzle #1..#10`) | PGN with `[FEN]` | Thematic tactics, black to move |
| `1001_Chess_Endgame_Exercises_for_Beginners_IM_Thomas_Willemze (2).pgn` | 1000+ exercises | PGN | Endgame exercises (many `1. -- *` placeholders) |
| `25 Visualisation Exercises by Benedictine.pgn` / `25_Visualisation_Exercises_Chessable_2020.pgn` | ~25 | PGN | Visualisation |
| `400 Chess Strategy Puzzles - Martyn Kravtsiv.epub` | 400 | EPUB (not PGN) | Needs conversion; skip for now |

## 2. Puzzle PDFs (OCR/manual conversion needed)

| File | Notes |
|---|---|
| `3308 COMBINACIONES DE AJEDREZ-PROBLEMAS.pdf` | 3308 combinations (Spanish) |
| `3400 Tactic Combinations.pdf` | 3400 tactics |
| `0.Chess-Training-Program-U1400.pdf` | Structured training |
| `01. Chess Improvement Simplified Training Plan 7 days.pdf` | Plan |
| `04_Yusupov_Artur_Revision_and_Exam_1,_2016_Exe,_QualityChess,199p.pdf` | Revision/exam |
| `seven-questions.pdf` | Tactics ("Tactics serve the plan") |
| `211571989-2000-Basman-The-Killer-Grob.pdf`, `248666410-Michael-Basman-Chess-Openings-The-St-George.pdf`, `282288631-Grob-Article.pdf` | Opening traps (not puzzles) |

## 3. Large PGN game/repertoire library (not puzzles, but test/demo material)
- **Hundreds** of repertoire PGNs (1.e4, 1.d4, Sicilian, Caro-Kann, Ruy Lopez, etc.) from GM courses.
- **Game collections:** `25 Beauty Games of Magnus Carlsen.pgn`, `40 Years of Friendship – 100 Games of Chess.pgn`, `2024 Superbet Chess Classic.pgn`.
- **JSON+PGN pairs** (`17430.pgn`, `24313.pgn`, …) — likely Chessable course exports.

## 4. What this means for SCT
- **P0 puzzle bank:** import `(DSQÍ) Preventing Blunders…` + `Four Knights` + `1001 Endgame` → enough for a 98/100 demo without any download.
- **Test fixtures:** use the repertoire PGNs for import/analysis regression (varied lengths, real games).
- **Licence:** these are your personal study files. For a public repo, keep only a small curated fixture set; do not commit the whole library.

## 5. Recommended import command (existing script)
```bash
node scripts/import-study.mjs "C:\Users\dmytr\Downloads\Telegram Desktop\(DSQÍ) Preventing Blunders in Chess Tactics course by CM Ca.pgn"
```
Then verify puzzle count in the UI / `GET /api/puzzles/due`.

## 6. Actual P0 import counts (2026-11-29, `/api/puzzles/import-book` in 200-entry chunks)

| Book | Total entries | `[FEN]` tags | Imported | Duplicates | Invalid |
|---|---:|---:|---:|---:|---:|
| `Laszlo Polgar Chess 5334 Problems Combinations and Games.pgn` | 5335 | 4747 | **3954** | 21 | 360 |
| `Encyclopaedia_of_Chess_Combinations_6th_Edition_by_Chess_Informant.pgn` | 3158 | 3156 | **2735** | 19 | 4 |

- **Stabilized `GET /api/puzzles/due` count:** **7089** puzzles (including an earlier partial chunk in the same local D1 session).