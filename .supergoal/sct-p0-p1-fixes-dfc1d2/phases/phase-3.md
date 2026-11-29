SUPERGOAL_PHASE_START
Phase: 3 of 11 — Fast import QR-01
Task: Make cold import of an 87-half-move PGN respond in ≤5 s and analyze reliably in the background.
Mandatory commands: npm run typecheck; npm test; npm run build
Acceptance criteria: 7
Evidence required: `node scripts/perf-qr01.mjs` output with elapsed_ms ≤ 5000 and eventual `complete`; status-poll output; `npm test` summary
Depends on phases: 1

## Why

QR-01 is a hard coursework requirement. The current synchronous loop is O(n) network/minimax work inside the request and measured 132.8 s. Concurrency alone cannot fix the worst case; the request must stop owning the full analysis.

## Deliverables

- `src/worker/routes/games.ts` — fast import path, `waitUntil` background analysis, cache preflight, bounded concurrency, retry/timeout, chunked persistence, progress counters.
- `src/shared/eval-adapter.ts` — configurable Lichess timeout/retry helper; no behavior change for FEN deep analysis.
- `src/app/App.tsx` / `src/app/components/GamesListPanel.tsx` / `ImportPanel.tsx` — poll `/api/games/:id/status` while `analyzing`; refresh games when complete; show progress/failure.
- `scripts/perf-qr01.mjs` — deterministic 87-half-move probe that measures import response and polls to completion.
- API/unit tests for the fast response contract, background completion, cache reuse, and failure handling.

## Work

1. Split game creation from analysis:
   - create game/moves/positions with status `analyzing`;
   - return 201 immediately with `{ id, status: 'analyzing', move_count, progress }`;
   - schedule `analyzeGame` with `c.executionCtx.waitUntil(...)`.
2. In `analyzeGame`:
   - prefetch cached `position_eval` rows for all position IDs before external calls;
   - evaluate only uncached positions with `mapWithConcurrency` (default 6, configurable);
   - Lichess timeout default 800 ms, bounded retries for 429/5xx, then minimax fallback;
   - persist evaluated positions in chunks and update game progress/status;
   - classify and generate puzzles after all positions are available;
   - set `complete` on success, `failed` on unrecoverable error, never leave `analyzing` forever.
3. Status endpoint must report `positions_total` including the starting position (full D-07 fix lands in phase 6, but the field must be usable here).
4. UI polls every ~1 s while any visible game is `analyzing`; stops on `complete`/`failed`; shows counts and a clear error.
5. Keep small imports safe: even a short game must not exceed 5 s in the response path. If analysis finishes before the response, return the final summary; otherwise return analyzing.
6. Add a deterministic PGN generator in `scripts/perf-qr01.mjs` (legal, non-terminal, 87 half-moves) and print `elapsed_ms`, `within_5s`, `status`, `positions`, `puzzles`.

## Acceptance criteria

1. Cold `POST /api/games/import` for 87 half-moves returns 201 in ≤5 000 ms against the real dev server.
2. The immediate response contains a game id and `status: 'analyzing'` (or `complete` if analysis already finished).
3. Polling `/api/games/:id/status` reaches `complete`; positions_total = 88, positions_evaluated = 88, move_count = 87, and puzzle_count > 0.
4. A second generated game that reuses already-evaluated positions completes, and those `position_eval` rows keep their original `evaluated_at`/`source` values (cache reuse is observable in D1, not just asserted in prose).
5. Lichess timeout/429/5xx does not produce a 500; the game either completes via minimax fallback or becomes `failed` with partial data.
6. The UI shows an analyzing state, progress, completion refresh, and a failure message; no infinite spinner.
7. `npm run typecheck`, `npm test`, and `npm run build` pass; the perf probe passes.

## Test plan

- API test with static eval: import returns before analysis completes; mock `waitUntil` collects the promise and asserts eventual complete.
- Unit test for concurrency helper: limit respected, order independent, errors surfaced.
- Perf probe against dev server: 87 cold half-moves; assert response ≤5 s; poll for completion; write JSON artifact.
- Failure test: evaluator throws for every position → status `failed`, no 500.

## Out of scope

- Changing classification thresholds or puzzle generation rules (phase 6).
- Docs updates (phase 9).

## Evidence

Print the perf probe JSON summary and the status-poll transition sequence. Include `npm test`.
