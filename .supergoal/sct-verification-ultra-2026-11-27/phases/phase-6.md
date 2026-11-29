SUPERGOAL_PHASE_START
Phase: 6 of 9 — Security, roles & data integrity
Task: Prove IDOR/CSRF/role/data invariants, add the missing local demo guard and UI switch, and archive the security matrix.
Mandatory commands: npm run typecheck; npm test; npm run build
Acceptance criteria: 8
Evidence required: security matrix, demo-origin tests, cascade/migration invariants, role-switch E2E
Depends on phases: 2, 3

## Why

The app stores per-user games, puzzles, attempts, and trainer links. A single missing owner check leaks private data. The demo endpoint is also a potential production backdoor if it is not host-gated.

## Deliverables

- `evidence/phase-6/security-matrix.md` — resource × actor × expected/actual.
- Demo host guard in `src/worker/middleware/auth.ts` (or a shared helper) + tests.
- Local-only demo role switch in `src/app/App.tsx` (or a small component) + E2E.
- Data-integrity checks for cascade, attempt preservation, and unique trainer links.
- Fixes for demonstrated gaps.

## Work

1. Build the matrix: games (detail/moves/status/analyze), puzzles (list/due/schedule/attempt/rating), trainer (link/progress/period/unlink), session/demo.
2. For each, test owner, other player, linked trainer, unlinked trainer, admin.
3. Verify foreign resources return 403/404 and do not mutate attempts or schedules.
4. Verify `correct_move`/`solution_line` never appear in GET/due responses.
5. Verify CSRF: foreign Origin 403, missing Origin + missing `Sec-Fetch-Site` 403, non-JSON 415.
6. Verify role escalation via `/api/session` JSON is ignored.
7. Demo endpoint: reject unless `APP_ORIGIN` host is `127.0.0.1` or `localhost`; return 404 to avoid advertising the route. Add a test with a non-local `APP_ORIGIN`.
8. Demo UI: show «Учень / Тренер / Адмін» only when `authEnabled === false` and the hostname is local; call `/api/demo/session`, then reload. Add a unit test for the guard and an E2E for the switch.
9. Verify cascade deletes leave 0 orphan rows; verify legacy puzzle migration preserves attempts; verify one active trainer link per pair.
10. Run the suite and archive the matrix.

## Acceptance criteria

1. Foreign game detail/moves/status/analyze return 403/404; no existence leak.
2. Foreign puzzle list/due/attempt return 403/404; no attempt/schedule mutation.
3. GET/due responses contain no `correct_move` or `solution_line`.
4. Foreign/missing Origin returns 403; non-JSON mutation returns 415.
5. A role supplied in `/api/session` JSON is ignored; role comes from D1.
6. `POST /api/demo/session` on a non-local `APP_ORIGIN` returns 404/403 and creates no user.
7. The demo role switch is visible only for local, auth-disabled sessions; guard tests cover local/production-like cases.
8. Cascade, attempt-preservation, and unique-link invariants hold with 0 orphans/duplicates; matrix archived.

## Test plan

- Extend `tests/api.test.ts`; parameterize `makeEnv` with an `appOrigin` for the non-local demo test.
- Add a small exported `isLocalDemoHost(hostname)` helper and unit-test `localhost`, `127.0.0.1`, `::1`, and `example.com`.
- E2E: local switch visible, trainer nav appears after switching, switch back to player hides it.
- Use direct D1 queries for orphan/duplicate counts.

## Out of scope

- Rate limiting and TTL (documented gaps unless a verified exploit requires them).
- Production OAuth changes.
- Full admin panel.

## Evidence

Print the matrix summary, demo-origin statuses, guard test results, E2E switch transcript, and orphan/duplicate counts.
