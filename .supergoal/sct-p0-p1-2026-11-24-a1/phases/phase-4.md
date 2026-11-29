SUPERGOAL_PHASE_START
Phase: 4 of 9 — P0 demo auth and seed
Task: Add local-only demo login, a dev role switcher, and a truthful seed script.
Mandatory commands: npm run typecheck; npm test; npm run test:api; npm run test:e2e; npm run build
Acceptance criteria: 6
Evidence required: login/session JSON; non-local 404/403; seed output; DB role counts; nav assertion
Depends on phases: 1, 2

# Phase 4 — P0 demo auth and seed

## Why
Locally, every new session is a `player` because `FREEBUFF_CLIENT_ID` is unset. Trainer/admin cannot log in, so UC-07/UC-08 cannot be demonstrated. `scripts/seed.sql` contains fake `hash_student_01` / `hash_trainer_01` / `hash_admin_01` rows, and `seed.mjs` creates only a guest plus one game. This blocks trainer E2E and the defense demo.

## Work

### 1. Local-only dev login endpoint
Add `src/worker/routes/dev.ts` (or a small section in `auth.ts`):

`POST /api/dev/login`
```json
{ "role": "player" | "trainer" | "admin", "name": "optional" }
```
- Guard with `isLocalOrigin(c.env.APP_ORIGIN)`:
  - `http://127.0.0.1:<port>` or `http://localhost:<port>` only.
  - Anything else → 404 (do not reveal the endpoint).
- Validate `role`; invalid → 400 `invalid_role`.
- Create a fresh user:
  - `id = crypto.randomUUID()`.
  - `token = 64 hex chars`; `token_hash = await hash(token)`.
  - `expires_at = Date.now() + 30 days`; `sub = 'demo:' + role`.
  - Default name: `Демо-гравець`, `Демо-тренер`, `Демо-адмін`.
- Set the same cookie as `/api/session` (`sct-local` on http).
- Return `{ id, name, role }`.

Update `authMiddleware`:
- Exempt `/api/dev/login` from the 401-on-missing-session rule, alongside `/api/session`.
- Keep the origin check and JSON content-type check.
- The dev route still runs `initialize(c.env.DB)`.

Export `isLocalOrigin` for a unit test.

### 2. Dev role switcher
In `src/app/App.tsx` (or a small `DevRoleSwitcher.tsx`):
- Render only when `import.meta.env.DEV`.
- Three buttons: Гравець / Тренер / Адмін.
- On click: `POST /api/dev/login` with the role, then `window.location.reload()`.
- Keep the UI unobtrusive (small footer/sidebar block); do not show it in production builds.
- After reload, the existing session fetch populates the role and the trainer nav appears.

### 3. Seed script
Rewrite `scripts/seed.mjs`:
1. Player: `POST /api/dev/login {role:'player'}`.
2. Import Scholar's Mate as the player; poll `/api/games/:id/status` until `complete` (Phase 3 may return `analyzing`).
3. Read puzzles (no `correct_move`; print ids/difficulty only).
4. Trainer: `POST /api/dev/login {role:'trainer'}`; link the player via `POST /api/trainer/students {student_id: player.id}`.
5. Admin: `POST /api/dev/login {role:'admin'}`.
6. Print a compact summary with IDs, roles, game id, puzzle count, link status.
7. Support an origin argument: `node scripts/seed.mjs http://127.0.0.1:5185`.
8. Fail loudly on unexpected statuses; do not swallow the error as the old script does.

Replace `scripts/seed.sql` with a comment-only legacy note:
```sql
-- Legacy seed file intentionally contains no users.
-- Use `npm run seed` with the local dev server; it creates real demo tokens.
```
Do not keep any `hash_%` rows or fake users.

### 4. README section
Add a short "Demo login" section:
- `npm run dev`, then `npm run seed`.
- Or use the dev role switcher in the sidebar.
- The endpoint is local-only and returns 404 when `APP_ORIGIN` is not localhost.
- Warn that demo users are disposable and local-only.

Phase 9 will rewrite the full README; this section only needs to be accurate.

### 5. Tests
- `tests/api/dev-auth.test.mjs`:
  - `POST /api/dev/login {role:'trainer'}` → 200; `GET /api/session` → `role:'trainer'`.
  - Player/admin roles.
  - Invalid role → 400.
  - `Origin: https://evil.example` → 403 (auth middleware).
- Unit test for `isLocalOrigin`: `http://127.0.0.1:5184` true; `http://localhost:5186` true; `https://example.com` false; `http://127.0.0.1.evil.com` false.
- Seed test: run `node scripts/seed.mjs <isolated-origin>` from the API test runner or as a separate evidence step; assert the output contains player/trainer/admin IDs and the DB has one active link and a game with a puzzle.
- E2E: dev switcher → trainer → nav contains the trainer entry.

## Acceptance criteria
1. `POST /api/dev/login {role:'trainer'}` → 200, session cookie, and `GET /api/session` returns `role: 'trainer'`.
2. A non-local `APP_ORIGIN` (or a production guard) makes `/api/dev/login` return 404/403; no dev auth in production.
3. `npm run seed` creates player, trainer, admin, one game with a puzzle, and one active link; it prints IDs; no `hash_%` users remain.
4. Trainer navigation is visible after demo login; admin can open the trainer panel and use the admin override.
5. README documents demo login, the local-only warning, and the seed procedure.
6. API and E2E tests for demo login/seed pass.

## Evidence required
- Login/session JSON for all three roles.
- Invalid role and non-local-origin responses.
- Seed stdout with IDs and counts.
- `SELECT role, COUNT(*) FROM users GROUP BY role` on the isolated DB.
- E2E assertion/screenshot of the trainer nav.
- `grep -R "hash_" scripts/` returns nothing.

## Risks / notes
- Do not enable dev login based on `NODE_ENV` alone; the Worker does not have a reliable `NODE_ENV`. Use `APP_ORIGIN`.
- Do not let `/api/dev/login` accept a caller-supplied user id or token; always generate.
- Creating a new user per login is intentional. It keeps demo roles clean and avoids stale role data.
- The auth middleware's hardcoded 5173/5184 origins remain for local dev; the test configs override `APP_ORIGIN`. Do not widen the allowlist for production.
