# Context — SCT deep verification sprint

**Repo:** Smart Chess Trainer (SCT), brownfield.
**Working tree:** `C:\Users\dmytr\.config\freebuff-desktop\local-projects\650f7fb9-a22d-41e2-88da-d5bdb6416f4d`
**Baseline commit:** `61d6d1ed4fbfcd08875eb741bc63185b28928c9c` plus an uncommitted modular-remediation refactor.
**Do not** run `git reset` or `git checkout`; the dirty tree is the deliverable.

## Stack

| Layer | Tech |
|---|---|
| Runtime | Cloudflare Workers (Vite plugin), `workerd` |
| API | Hono, D1 (SQLite), `@freebuff/auth` |
| Client | React 19, Vite, TypeScript, lucide-react |
| Chess | `chess.js` (rules, PGN, FEN), custom classifier, Lichess Cloud + Minimax fallback |
| Tests | `node:test` + `node:sqlite` D1 adapter, Python Playwright (Chromium) |
| Dev server | `http://127.0.0.1:5184` (fixed port in `vite.config.ts`) |

## Commands

```bash
npm run dev          # http://127.0.0.1:5184
npm run typecheck    # tsc --noEmit
npm test             # unit + API
npm run build        # worker + client
npm run test:e2e     # help, puzzle, trainer, analysis (needs dev server)
npm run perf         # QR-01
node scripts/perf-qr02.mjs
npm run seed         # demo student/trainer/admin + game
```

## Current verified state (start of this run)

- `npm run typecheck` — 0 errors.
- `npm test` — 63/63, 20 suites.
- `npm run build` — green.
- E2E — 4 journeys pass (help, puzzle book, trainer, analysis).
- QR-01 — 87 ms response, 88/88 positions, `complete`.
- QR-02 — median 30 ms, max 32 ms.
- Security API tests cover IDOR, answer leak, invalid UCI, CSRF/Origin, role escalation, cascade, migration.

## Known gaps / risks

1. Demo role switch is documented in phase 4 but **not present in the UI**; `POST /api/demo/session` also lacks an explicit non-local host guard.
2. Chess grading checks only the **first move** of a puzzle line; multi-move lines are stored but not graded.
3. No real Stockfish binary; evaluation is Lichess Cloud + Minimax.
4. No rate limiting or TTL for `position_eval`; no pagination for large lists.
5. E2E is Chromium-only; Firefox/WebKit not verified.
6. Some historical docs are stale by design; current truth must live in `docs/SCT_VERIFICATION_REPORT.md`.

## Environment notes

- `EVAL_MODE=static` is used in API tests; the dev server uses live Lichess + Minimax fallback.
- Tests use a hermetic `node:sqlite` D1 helper with `PRAGMA foreign_keys = ON`.
- `ctx.waitUntil` in tests resolves without blocking `app.fetch`; poll `/api/games/:id/status`.
- Local legacy D1 has been migrated; demo sessions work.
