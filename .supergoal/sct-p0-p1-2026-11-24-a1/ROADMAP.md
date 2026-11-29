# ROADMAP — SCT P0/P1 Hardening

**Task:** Close the P0/P1 defects from `docs/SCT_AI_HANDOFF.md`, add API/E2E tests, update docs, preserve the uncommitted modular refactor.

**Stack:** React 19 / TypeScript 5.9 / Vite 8 / Cloudflare Workers (Hono 4) / D1 (SQLite) / chess.js 1.4 / Node 26 / Python Playwright.

**Classification:** `brownfield`, `bugfix`, `refactor`, `ui`.

**Baseline:** HEAD `61d6d1e`; working tree contains the modular refactor; typecheck 0, unit 25/25, build OK. P0 IDOR and QR-01 reproduced on 2026-11-24.

**Execution rule:** no `git reset/checkout`; code changes only after plan confirmation; each phase ends with `SUPERGOAL_PHASE_VERIFY` + `SUPERGOAL_PHASE_DONE`.

**Phase count:** 9. **Acceptance criteria:** 57.

---

## Phase 1 — Test harness and safety net
**Why:** P0/P1 fixes need isolated API/E2E tests that do not pollute the user's D1.
**Deliverables:** fixtures (8 PGNs, 10 FENs); `tests/api/` client/DB/fixture helpers; `tests/api/smoke.test.mjs`; `tests/e2e/smoke.py`; `scripts/run-api-tests.mjs`; `scripts/run-e2e.mjs`; `vite.api.config.ts`; `vite.e2e.config.ts`; `package.json` scripts.
**Acceptance criteria:** 5
1. `npm run test:api` starts an isolated Worker/D1 on port 5185 with `.wrangler/api-test-state`, runs ≥ 5 assertions, exits 0, and kills the server plus child processes.
2. `npm run test:e2e` runs ≥ 1 Playwright smoke test on port 5186 with `.wrangler/e2e-state`, exits 0, and leaves no orphan process.
3. Fixtures exist for: 87-ply Kasparov, Scholar's Mate, Fool's Mate, Opera, Légal, multi-PGN (valid/duplicate/invalid), and FEN edge cases (start, mate, stalemate, castling, en passant, promotion, invalid, > 255 chars).
4. Baseline `npm run typecheck`, `npm test`, `npm run build` still pass.
5. No application behavior changes; the diff is limited to tests, scripts, test Vite configs, `package.json`, and docs.
**Mandatory commands:** `npm run typecheck`, `npm test`, `npm run test:api`, `npm run test:e2e`, `npm run build`
**Evidence required:** exit codes; ports/state dirs; fixture list; process-cleanup proof; `git diff --stat` showing no `src/` changes.
**Dependencies:** none.

---

## Phase 2 — P0 puzzle IDOR and answer leakage
**Why:** A stranger can solve another player's puzzle, receive `correct_move`, and pollute their own schedule.
**Deliverables:** puzzle→classification→move→game ownership check; no `correct_move` in GET/due/POST responses; owner filter in schedule/due; rating-only endpoint with same-row update; awaited denial log; UI stops using `correct_move`; regression tests.
**Acceptance criteria:** 6
1. Stranger `POST /api/puzzles/:id/attempt` → 403, body contains no `correct_move`, stranger schedule unchanged, and a row is written to `access_denial_log`.
2. `GET /api/games/:id/puzzles` and `GET /api/puzzles/due` contain no `correct_move`.
3. `POST /api/puzzles/:id/attempt` contains no `correct_move`; a legal wrong move records an attempt with `correct:false`.
4. Owner can GET/POST; a linked trainer can GET the game/puzzles but POST attempt/rate → 403; an admin can GET but attempt/rate → 403.
5. `GET /api/puzzles/schedule` and `/due` include only puzzles whose game is owned by the player.
6. Rating after a correct answer updates the latest correct attempt row (same `id`) and inserts no new row; the puzzle has exactly one attempt row for that user.
**Mandatory commands:** `npm run typecheck`, `npm test`, `npm run test:api`, `npm run build`
**Evidence required:** IDOR transcript; response keys; schedule counts before/after; denial-log row; rating row IDs before/after.
**Dependencies:** Phase 1.

---

## Phase 3 — P0 QR-01 performance
**Why:** 87-ply import took 153 321 ms vs the ≤ 5 000 ms requirement.
**Deliverables:** cache-first analysis; bounded concurrency 8; Lichess timeout 800 ms + retry/backoff; deterministic offline mode; fast minimax fallback; progressive persistence; import budget + background/lazy continuation; UI polling for `analyzing`; `scripts/perf-qr01.mjs`.
**Acceptance criteria:** 6
1. With `SCT_EVAL_MODE=offline`, a cold 87-ply import returns HTTP 201 in ≤ 5 000 ms on an isolated DB; status reaches `complete` in ≤ 15 000 ms; `positions_total=88` and `positions_evaluated=88`.
2. A unit test with a fake evaluator processes 87 positions through the bounded-concurrency loop in ≤ 5 000 ms and never exceeds concurrency 8.
3. Warm re-analysis of the same game is ≤ 1 000 ms.
4. No sequential `for ... await evaluatePositionAsync` loop remains; the concurrency limiter is capped at 8 (unit test + grep evidence).
5. Lichess 429, timeout, or offline produces no 500; the game ends `complete` or `failed` with a JSON status payload.
6. UI shows `Аналіз…` and polls `/status` at least once per 2 s; after `complete`, the review loads. E2E asserts the progress element appears and then disappears.
**Mandatory commands:** `npm run typecheck`, `npm test`, `npm run test:api`, `npm run test:e2e`, `npm run build`, `node scripts/perf-qr01.mjs 87`
**Evidence required:** import/complete timings; status JSON; concurrency evidence; offline-mode transcript; UI polling evidence.
**Dependencies:** Phase 1.

---

## Phase 4 — P0 demo auth and seed
**Why:** Trainer/admin cannot log in locally; `seed.sql` has fake token hashes; `seed.mjs` creates only a guest.
**Deliverables:** local-only `POST /api/dev/login`; dev role switcher; `seed.mjs` creates player/trainer/admin + game + active link; `seed.sql` no fake users; README docs; tests.
**Acceptance criteria:** 6
1. `POST /api/dev/login {role:'trainer'}` → 200, session cookie, and `GET /api/session` returns `role: 'trainer'`.
2. A non-local `APP_ORIGIN` (or a production guard) makes `/api/dev/login` return 404/403; no dev auth in production.
3. `npm run seed` creates player, trainer, admin, one game with a puzzle, and one active link; it prints IDs; no `hash_%` users remain.
4. Trainer navigation is visible after demo login; admin can open the trainer panel and use the admin override.
5. README documents demo login, the local-only warning, and the seed procedure.
6. API and E2E tests for demo login/seed pass.
**Mandatory commands:** `npm run typecheck`, `npm test`, `npm run test:api`, `npm run test:e2e`, `npm run build`
**Evidence required:** login/session JSON; non-local 404/403; seed output; DB role counts; nav screenshot or E2E assertion.
**Dependencies:** Phase 1, Phase 2.

---

## Phase 5 — P1 trainer FR-14
**Why:** UC-07 lacks a period filter, real trend, correct `avg_attempts`, dedupe, and unlink UI.
**Deliverables:** `from/to` period; previous-window trend; answer-only `avg_attempts`; unique link index + dedupe migration + upsert; latest-active list; unlink UI + DELETE without body; batch aggregation for 100 students; tests.
**Acceptance criteria:** 7
1. `?from=&to=` changes games/accuracy/puzzles/attempts; an invalid range → 400; the period is echoed.
2. `improvement_trend` = current accuracy − previous equal-window accuracy (percentage points); up/down/flat cases tested.
3. One puzzle + correct answer + rating → `avg_attempts=1`.
4. Linking the same student twice → one active row, one card, no duplicate-key warning.
5. Unlink → DELETE 200, card disappears, progress → 403, denial log row.
6. Progress for 1/10/100 students completes in ≤ 3 000 ms (median of 3 runs).
7. API/E2E tests pass, including the Phase 2 IDOR regression suite.
**Mandatory commands:** `npm run typecheck`, `npm test`, `npm run test:api`, `npm run test:e2e`, `npm run build`
**Evidence required:** period/trend payloads; link row counts; unlink transcript; 100-student timings; E2E assertion.
**Dependencies:** Phase 1, Phase 2, Phase 4.

---

## Phase 6 — P1 review correctness
**Why:** Review shows the opponent's best move; early blunders are forced to `book`; counters omit the start position; `+1 day` lands in "today".
**Deliverables:** `best_move` from the before-position + `best_reply` from the after-position; `book` only on low loss; counters include the start position; calendar-day buckets in Europe/Kyiv; UI labels; tests.
**Acceptance criteria:** 6
1. For 1.e4, `best_move` is legal in the before-FEN and differs from the played move; `best_reply` is legal in the after-FEN; both are returned.
2. Fool's Mate `2.g4??` → `blunder`, and `puzzle_count >= 1`.
3. Status counters remain correct after the review changes: 7 half-moves → `positions_total=8`; evaluated + unevaluated = total (implementation landed in Phase 3).
4. `now + 1 day` at noon Europe/Kyiv → bucket `tomorrow`; boundary `±1 ms` tested.
5. UI shows `best_move` in the card and `best_reply` as the board arrow; no illegal arrow.
6. Unit + API tests pass.
**Mandatory commands:** `npm run typecheck`, `npm test`, `npm run test:api`, `npm run build`
**Evidence required:** moves payload; classifier test; status counts; bucket test output; UI assertion.
**Dependencies:** Phase 2, Phase 3.

---

## Phase 7 — P1 input limits and validation
**Why:** 10 MB−1 returns 500 HTML; UCI garbage is accepted; the API lacks a clear 413/400 contract.
**Deliverables:** JSON 413 for body/PGN limits; 10 MB PGN boundary; UCI format + legality validation; no DB write on invalid input; tests.
**Acceptance criteria:** 7
1. 10 MB−1 valid PGN → 201; 10 MB → 413 JSON; 10 MB+1 → 413 JSON; no HTML 500.
2. `answer:"zzzz"` → 400 `invalid_uci`; `e2-e4`/`E2E4` → 400; an illegal move → 400 `illegal_move`; a legal wrong move → 200 `correct:false`; promotion UCI (`e7e8q`) works.
3. Invalid UCI writes no `puzzle_attempt` row.
4. The PGN limit is measured in UTF-8 bytes of the PGN text, not only `Content-Length`.
5. API tests cover every boundary above.
6. `npm run typecheck`, `npm test`, `npm run test:api`, `npm run build` pass.
7. No HTML error page for 400/413 responses.
**Mandatory commands:** `npm run typecheck`, `npm test`, `npm run test:api`, `npm run build`
**Evidence required:** boundary status/body; DB row count; promotion test; content-type assertions.
**Dependencies:** Phase 1, Phase 2.

---

## Phase 8 — P1 data integrity and cascade
**Why:** Cached FEN lies about `source`; the puzzle→classification cascade is incomplete; there is no owner-scoped game delete to prove cleanup.
**Deliverables:** `position_eval.source` DDL + additive migration; source returned from cache; UI label; `puzzle.classification_id` `ON DELETE CASCADE` + idempotent trigger; `DELETE /api/games/:id`; tests.
**Acceptance criteria:** 6
1. Fresh and cached FEN both return `source`; the cached value equals the original source; the UI label matches (`Lichess` / `Minimax` / `кеш`).
2. Deleting a game leaves zero orphans in `game_move`, `move_classification`, `puzzle`, and `puzzle_attempt`; shared `position_eval` rows may remain and are documented.
3. An existing D1 gets the `source` column and cascade trigger via an idempotent migration; running `initialize()` twice causes no data loss.
4. `DELETE /api/games/:id` is owner-only; a stranger → 403; a missing game → 404.
5. API tests cover cascade and source.
6. `npm run typecheck`, `npm test`, `npm run test:api`, `npm run build` pass.
**Mandatory commands:** `npm run typecheck`, `npm test`, `npm run test:api`, `npm run build`
**Evidence required:** source payloads; orphan counts; migration-twice output; delete statuses.
**Dependencies:** Phase 1, Phase 2, Phase 3.

---

## Phase 9 — P2 UX polish, docs, and acceptance
**Why:** Dead help button, stale docs, misleading labels, no full E2E or acceptance matrix.
**Deliverables:** help modal; README rewrite; acceptance matrix; testing guide; handoff update; historical banners; UI labels; full Playwright player/trainer/help/mobile journeys; perf report.
**Acceptance criteria:** 8
1. Help button opens a modal; Escape and backdrop close it; focus returns to the trigger; E2E passes.
2. README matches the code: no "deterministic adapter", no "Stockfish", no port 5173, no fake seed users; commands and ports are correct.
3. `docs/ACCEPTANCE_MATRIX.md` covers UC-01..08, FR-01..15, QR-01..03 with status and evidence.
4. `npm run typecheck`, `npm test`, `npm run test:api`, `npm run test:e2e`, `npm run build` all pass.
5. No new `console.log`, `TODO`, `FIXME`, or debug prints in app code.
6. Mobile 390×844 horizontal overflow = 0; no `pageerror`; 768×1024 and 1440×900 checked.
7. QR-01/QR-02 are measured and reported; the QR-03 definition is documented.
8. `docs/SCT_AI_HANDOFF.md` is updated with post-fix status and residual risks.
**Mandatory commands:** `npm run typecheck`, `npm test`, `npm run test:api`, `npm run test:e2e`, `npm run build`
**Evidence required:** help E2E; README grep; matrix coverage; command exits; mobile overflow measurements; perf numbers; handoff diff.
**Dependencies:** Phases 1–8.

---

## Final audit
Re-read this ROADMAP, verify every phase has `SUPERGOAL_PHASE_DONE`, re-run the aggregated mandatory commands, spot-check criteria, check deliverables against `git diff`/`git status`, and print `AUDIT_COMPLETE` before `SUPERGOAL_RUN_COMPLETE`.
