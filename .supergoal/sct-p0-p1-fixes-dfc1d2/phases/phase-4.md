SUPERGOAL_PHASE_START
Phase: 4 of 11 — Demo access
Task: Make student, trainer, and admin roles demonstrable locally through a real seed and a local-only session switch.
Mandatory commands: npm run typecheck; npm test; npm run build
Acceptance criteria: 6
Evidence required: seed output with three roles and student/trainer IDs; demo endpoint tests; E2E smoke output; `npm test` summary
Depends on phases: 1

## Why

The handoff could only show the trainer panel by manually editing D1. A coursework demo must not depend on hidden DB surgery, and fake `token_hash` values must never be presented as usable accounts.

## Deliverables

- `src/worker/routes/demo.ts` (or a small section in the auth router) — `POST /api/demo/session` with `{ role }`, local-only.
- `src/worker/middleware/auth.ts` — cookie creation reusable for demo users; no production role escalation.
- `src/app/App.tsx` — dev-only demo role switch visible only when `authEnabled === false` and hostname is local; hidden in production.
- `scripts/seed.mjs` — creates/uses demo student, trainer, admin, imports a demo game as student, links trainer→student, prints IDs and roles.
- `scripts/seed.sql` — replace fake-hash users with an explicit historical/unsupported note or real demo guidance.
- `tests/api.test.ts` — role-gate and seed-path tests.
- `tests/e2e/` — Playwright bootstrap and role-login smoke.

## Work

1. Add a demo session endpoint:
   - reject unless `APP_ORIGIN` host is `127.0.0.1` or `localhost`; return 404 for non-local to avoid advertising the route;
   - accept `role` in `player|trainer|admin`;
   - upsert stable demo users (`demo-student`, `demo-trainer`, `demo-admin`) with random 64-hex tokens hashed in D1;
   - set the normal httpOnly session cookie and return the session payload.
2. Ensure auth middleware still reads role from D1 on every request; no role claim from JSON is trusted beyond the local endpoint.
3. Add UI demo buttons (`Учень`, `Тренер`, `Адмін`) behind the local/auth-disabled guard; reload the app after switching.
4. Rewrite `seed.mjs` to use the API (or D1) for real demo identities, a Scholar's Mate game, puzzles, and a trainer-student link; it must be idempotent.
5. Remove or clearly deprecate the fake `hash_*` seed rows. Document that `seed.sql` is not a login source.
6. Add Playwright bootstrap (`tests/e2e/run.py` or `conftest.py`) that starts from a clean-ish local DB and drives the demo role switch.

## Acceptance criteria

1. `POST /api/demo/session` with a valid role on a local origin returns 200, sets a session cookie, and a follow-up `/api/session` reports that role.
2. The same endpoint on a non-local `APP_ORIGIN` returns 404/403 and creates no user.
3. The demo role switch is visible only for local, auth-disabled sessions; it is absent in production-like rendering.
4. `npm run seed` creates a student, trainer, admin, a game with a puzzle, and one active trainer-student link; rerunning it does not duplicate links or users.
5. No fake `hash_student_01` / `hash_trainer_01` / `hash_admin_01` account is presented as usable; docs point to the demo endpoint/seed.
6. `npm run typecheck`, `npm test`, and `npm run build` pass; the E2E role-login smoke passes.

## Test plan

- API: local vs non-local origin; invalid role; cookie round-trip; role persistence; seed idempotency.
- E2E: open app, click demo trainer, assert trainer nav appears; click admin, assert trainer nav remains; switch back to student, assert hidden.
- Verify no role escalation by calling a trainer-only endpoint with a forged JSON role.

## Out of scope

- Real OAuth production login. The existing Freebuff auth path remains unchanged.
- Trainer period/trend UI (phase 5).

## Evidence

Print seed output IDs/roles, local-vs-remote statuses, and the E2E smoke result. Include `npm test`.
