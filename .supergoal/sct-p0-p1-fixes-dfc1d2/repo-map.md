# Repo map — SCT

## Runtime shape

- `src/app/` — React 19 UI (`App.tsx`, `Board.tsx`, panels under `src/app/components/`).
- `src/worker/index.ts` — Hono app, body limit, auth middleware, routers.
- `src/worker/middleware/auth.ts` — guest session cookie, D1-backed roles, Origin/JSON checks.
- `src/worker/routes/` — `games.ts` (import/analysis/review), `positions.ts` (FEN), `puzzles.ts` (attempts/due/schedule), `trainer.ts` (links/progress).
- `src/worker/db/schema.ts` — idempotent schema bootstrap, currently missing migrations for source/cascade/kind.
- `src/shared/` — domain types, classifier, repetition, eval adapter, PGN parser, puzzle generator.
- `tests/sct.test.ts` — 25 unit tests only; no real Worker/D1/HTTP coverage.
- `scripts/` — `seed.mjs`, `seed.sql`, `postbuild.mjs`, `import-study.mjs`, `smoke.ts` (stale Rook-era smoke test).

## Known hotspots

| Area | File | Current issue |
|---|---|---|
| Import/analysis | `src/worker/routes/games.ts` | sequential evaluation, synchronous import, wrong `best_move` source, position counter excludes start |
| Puzzle security | `src/worker/routes/puzzles.ts` | no owner check, `correct_move` leak in GET/due, no UCI validation, schedule unscoped |
| Trainer | `src/worker/routes/trainer.ts` | no period, hardcoded trend, inflated avg attempts, duplicate links, no UI unlink |
| Schema | `src/worker/db/schema.ts` | no `source`, no `kind`, puzzle FK lacks cascade |
| Repetition | `src/shared/repetition.ts` | ms-floor bucket bug |
| Classifier | `src/shared/classifier.ts` | first 5 half-moves forced `book` |
| UI | `src/app/App.tsx`, panels | dead help button, no analysis polling, schedule stale after rating |
| Docs | `README.md`, `CODE_QUALITY_REVIEW.md`, `docs/UI_UX_AUDIT.md`, old `STATE.md` | stale/contradictory claims |

## Test seams

- Hono app is exported from `src/worker/index.ts`; `app.fetch(request, env, ctx)` can be driven directly.
- D1 surface is small (`prepare/bind/first/all/run/batch/exec`); `node:sqlite` can back a test adapter.
- Auth uses a 64-hex cookie hashed into `users.token_hash`, so test clients can keep cookies exactly like the browser.
- E2E target: `http://127.0.0.1:5184`; Playwright Python is installed and working.
