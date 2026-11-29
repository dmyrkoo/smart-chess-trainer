SUPERGOAL_PHASE_START
Phase: 1 of 9 — Baseline freeze
Task: Capture a reproducible baseline (git state, commands, E2E, perf, route/panel inventory) without changing source code.
Mandatory commands: npm run typecheck; npm test; npm run build
Acceptance criteria: 6
Evidence required: baseline manifest, command logs with exit codes, E2E per-spec results, QR-01/QR-02 JSON, route/panel inventory
Depends on phases: none

## Why

Every later claim needs a before-state. This phase proves the starting point and creates the evidence layout, so fixes can be compared against a known baseline instead of memory.

## Deliverables

- `evidence/baseline/manifest.md` — date, HEAD, dirty files, Node/npm versions, dev-server status.
- `evidence/baseline/typecheck.log`, `test.log`, `build.log`, `e2e.log`, `perf-qr01.json`, `perf-qr02.json`.
- `evidence/baseline/inventory.md` — every API route and UI panel mapped to a UC/FR.
- No source edits.

## Work

1. Create `evidence/baseline/`.
2. Record `git rev-parse HEAD`, `git status --short`, `git diff --stat`, `node -v`, `npm -v`.
3. Run `npm run typecheck`, `npm test`, `npm run build`; tee output to logs and record exit codes.
4. Confirm the dev server is reachable at `http://127.0.0.1:5184`; if not, start it and wait for readiness.
5. Run `npm run test:e2e`; record pass/fail per spec (help, puzzle, trainer, analysis).
6. Run `node scripts/perf-qr01.mjs` and `node scripts/perf-qr02.mjs`; save JSON.
7. Inventory routes from `src/worker/routes/*.ts` and `src/worker/middleware/auth.ts`; inventory panels from `src/app/App.tsx`; map each to UC-01..UC-08 / FR / QR.
8. Re-check `git diff --stat` to prove no source edits.

## Acceptance criteria

1. `evidence/baseline/` exists and contains a manifest with HEAD, dirty-file count, Node/npm versions, and dev-server status.
2. `typecheck.log`, `test.log`, and `build.log` exist with explicit exit codes; all three exit 0.
3. `e2e.log` records the four specs and their individual pass/fail status.
4. `perf-qr01.json` and `perf-qr02.json` exist and contain the measured numbers.
5. `inventory.md` lists every API route and every UI panel, each mapped to a UC/FR or marked infrastructure.
6. `git diff --stat` after the phase is identical to the start (no source edits).

## Test plan

- Commands are the test: run them, read output, save logs.
- If the dev server is down, start it in the background and poll `/api/session` until 200 before E2E.
- If a baseline command fails, record it as a baseline failure; do not fix it in this phase unless it blocks all later phases.

## Out of scope

- Any code or CSS change.
- Fixing baseline failures (they become Phase 2–7 work).

## Evidence

Print the command matrix with exit codes, the four E2E results, QR-01/QR-02 JSON, and the inventory counts.
