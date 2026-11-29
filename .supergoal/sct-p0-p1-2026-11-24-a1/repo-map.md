# Repo map — SCT P0/P1 run

```text
src/
  main.tsx
  app/
    App.tsx                 # shell, nav, dead help button
    Board.tsx               # chessboard, drag/click, promotion, best-move arrow
    Piece.tsx
    components/
      ImportPanel.tsx       # PGN/FEN import, samples incl. Kasparov 87 plies
      GamesListPanel.tsx
      GameReviewPanel.tsx   # moves, eval bar/chart, best move arrow
      FenAnalyzePanel.tsx   # FEN analyze, source label
      PuzzlesPanel.tsx      # solve, SM-2, schedule (uses correct_move)
      TrainerPanel.tsx      # link, cards, progress (no period/unlink)
      EvalBar.tsx, EvalChart.tsx
  shared/
    sct-types.ts            # domain types, thresholds, intervals
    pgn-parser.ts           # splitMultiPgn, parsePgnHeaders
    eval-adapter.ts         # Lichess Cloud + minimax, DEMO_ADAPTER flag
    classifier.ts           # book/blunder/mistake/inaccuracy
    puzzle-generator.ts     # suitability, difficulty, candidate
    repetition.ts           # Leitner, SM-2, buckets
  worker/
    index.ts                # Hono app, bodyLimit 10MB, routes, error handler
    types.ts                # Env, Player, Context, RBAC, hash, logDenial, batchAll
    db/schema.ts            # DDL + additive migrations
    middleware/auth.ts      # session, cookie, origin, JSON checks
    routes/games.ts         # import, analyzeGame, moves, status, analyze
    routes/positions.ts     # FEN analyze/cache
    routes/puzzles.ts       # puzzles, attempt, due, schedule
    routes/trainer.ts       # link/list/delete/progress
tests/
  sct.test.ts               # 25 unit tests (node:test)
scripts/
  seed.mjs                  # guest + Scholar's Mate only
  seed.sql                  # fake token hashes (P0)
  import-study.mjs          # CLI multi-PGN importer
  smoke.ts                  # old template smoke test (not SCT)
  postbuild.mjs
docs/
  SCT_AI_HANDOFF.md         # authoritative audit (staged)
  UI_UX_AUDIT.md            # stale, do not trust
  images/
.supergoal/
  sct-mvp/                  # stale previous run, do not touch
  sct-p0-p1-2026-11-24-a1/  # this run
```

## Commands
```powershell
npm run dev
npm run typecheck
npm test
npm run build
npm run seed
```
