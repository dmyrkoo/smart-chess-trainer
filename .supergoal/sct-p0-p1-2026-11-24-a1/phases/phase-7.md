SUPERGOAL_PHASE_START
Phase: 7 of 9 — P1 input limits and validation
Task: Return JSON 413/400 for oversized PGNs and invalid UCI answers, with no bad writes.
Mandatory commands: npm run typecheck; npm test; npm run test:api; npm run build
Acceptance criteria: 7
Evidence required: boundary status/body; DB row count; promotion test; content-type assertions
Depends on phases: 1, 2

# Phase 7 — P1 input limits and validation

## Why
The handoff reproduces `10 MB−1 → 500 HTML`, `10 MB → 413`, and `10 MB+1 → 413`; the 500 is a non-JSON error page. `POST /api/puzzles/:id/attempt` accepts `answer: "zzzz"` with `200 {"correct":false}` and writes a garbage attempt. The API needs a single, testable contract: JSON 413 for size, JSON 400 for malformed/illegal UCI, and no DB write on invalid input.

## Work

### 1. Body limit with JSON errors
`src/worker/index.ts`:
- Keep `bodyLimit` on `/api/*` but set `maxSize` to `10 * 1024 * 1024 + 64 * 1024` (10 MB + 64 KB) so a 10 MB PGN plus JSON envelope fits.
- Keep/verify `onError: (c) => c.json({ error: 'Запит занадто великий.', field: 'body', reason: 'payload_too_large' }, 413)`.
- Add an `HTTPException` branch to `app.onError`:
  ```ts
  if (error instanceof HTTPException) {
    return c.json({ error: error.message || 'Помилка запиту.' }, error.status)
  }
  ```
  This prevents Hono's default text/HTML responses for 413/400.
- Add a final catch-all JSON response for unknown errors (already present); never return HTML for `/api/*`.

### 2. PGN byte limit
`src/worker/routes/games.ts`:
- Add a shared helper:
  ```ts
  const MAX_PGN_BYTES = 10 * 1024 * 1024
  function pgnBytes(pgn: string) { return new TextEncoder().encode(pgn).length }
  ```
- Use it in both `/api/games/import` and `/api/games/import-batch` before parsing.
- Over limit → 413 `{ error: 'Розмір PGN перевищує ліміт 10 МБ.', field: 'pgn', reason: 'max_size_exceeded' }`.
- Remove the old `pgn.length > 10 * 1024 * 1024` check (UTF-16 code units, not bytes).
- The 10 MB limit is on the PGN text, not the whole HTTP body; the body limit is 10 MB + 64 KB. Document this in the response/README.

### 3. UCI validation
`src/worker/routes/puzzles.ts` `POST /api/puzzles/:id/attempt`:
- Normalize `answer = body.answer?.trim().toLowerCase()`.
- Format check: `/^[a-h][1-8][a-h][1-8][qrbn]?$/`; otherwise 400 `{ field: 'answer', reason: 'invalid_uci' }`.
- Load the puzzle's `fen` and `correct_move` after the ownership check.
- `const chess = new Chess(puzzle.fen)`.
- Try `chess.move({ from: answer.slice(0, 2), to: answer.slice(2, 4), promotion: answer[4] })`.
  - On throw → 400 `{ field: 'answer', reason: 'illegal_move' }`.
  - If `move.promotion` exists but `answer.length !== 5` → 400 `invalid_uci`.
  - If the move is legal, compare `move.from + move.to + (move.promotion ?? '')` with `puzzle.correct_move.toLowerCase()`.
- Do not insert a `puzzle_attempt` row for invalid format or illegal moves.
- Keep the Phase 2 ownership check before parsing the answer; a stranger still gets 403, not 400.
- `POST /api/puzzles/:id/rate` keeps its Phase 2 rating validation.

### 4. Tests
`tests/api/limits.test.mjs`:
- Build a valid PGN with a long comment so the UTF-8 PGN size is:
  - `10 MB − 1` → 201.
  - `10 MB` → 413 JSON, `reason: max_size_exceeded`.
  - `10 MB + 1` → 413 JSON.
- Assert `content-type: application/json` for every error.
- UCI:
  - `zzzz` → 400 `invalid_uci`.
  - `e2-e4` → 400 `invalid_uci`.
  - `E2E4` → normalized to `e2e4`; if legal, 200; if not legal in the puzzle FEN, 400 `illegal_move` (assert the actual puzzle FEN).
  - A legal wrong move → 200 `correct:false`, one attempt row.
  - A promotion puzzle: insert a game/move/classification/puzzle with a promotion FEN and `correct_move: 'e7e8q'`; `e7e8q` → 200 `correct:true`; `e7e8` → 400 `invalid_uci`.
  - Count `puzzle_attempt` rows before/after each invalid request; no increase.
- A `10 MB` body with `text/plain` → 415 (auth middleware) or 413; assert JSON either way.
- No HTML in any error body.

## Acceptance criteria
1. 10 MB−1 valid PGN → 201; 10 MB → 413 JSON; 10 MB+1 → 413 JSON; no HTML 500.
2. `answer:"zzzz"` → 400 `invalid_uci`; `e2-e4`/`E2E4` → 400; an illegal move → 400 `illegal_move`; a legal wrong move → 200 `correct:false`; promotion UCI (`e7e8q`) works.
3. Invalid UCI writes no `puzzle_attempt` row.
4. The PGN limit is measured in UTF-8 bytes of the PGN text, not only `Content-Length`.
5. API tests cover every boundary above.
6. `npm run typecheck`, `npm test`, `npm run test:api`, `npm run build` pass.
7. No HTML error page for 400/413 responses.

## Evidence required
- Boundary table: size, status, content-type, body reason.
- DB attempt counts before/after invalid UCI.
- Promotion success and missing-promotion 400.
- `grep` showing no `pgn.length > 10 * 1024 * 1024` remains.
- `HTTPException` branch test output.

## Risks / notes
- A 10 MB JSON body is heavy; generate it in memory in the test, do not commit a 10 MB fixture.
- `TextEncoder` is available in Workers and Node 26.
- `chess.js` may default a missing promotion to queen; explicitly reject a missing promotion char to keep the UCI contract strict.
- Do not validate UCI before the ownership check; that would let a stranger distinguish existing puzzles from missing ones.
- The body limit is a defense-in-depth layer; the PGN byte check is the product limit. Keep both.
