SUPERGOAL_PHASE_START
Phase: 9 of 11 — Documentation truth
Task: Replace stale/contradictory docs with measured behavior, runnable commands, and a current UC/FR/QR matrix.
Mandatory commands: npm run typecheck; npm test; npm run build
Acceptance criteria: 6
Evidence required: updated README sections; verification report path; matrix rows with evidence; grep for stale claims; `npm test` summary
Depends on phases: 1–8

## Why

The handoff explicitly says `README.md`, `CODE_QUALITY_REVIEW.md`, `docs/UI_UX_AUDIT.md`, and `.supergoal/sct-mvp/STATE.md` cannot be used as current evidence. Shipping code without fixing them repeats the same failure the audit found.

## Deliverables

- `README.md` — actual stack, commands, port 5184, eval sources, seed/demo roles, test/E2E/perf commands, QR definitions.
- `docs/SCT_VERIFICATION_REPORT.md` (new) — baseline, P0 reproduction, fixes, API/E2E/perf evidence, residual risks.
- `CODE_QUALITY_REVIEW.md` — historical banner + corrected current metrics, or a clear pointer to the verification report.
- `docs/UI_UX_AUDIT.md` — historical banner and current help/a11y status.
- `.supergoal/sct-mvp/STATE.md` — historical banner; do not present 56 PASS as current.
- `docs/SCT_AI_HANDOFF.md` — add a short "status after remediation" section or a pointer to the new report; keep the original findings as history.

## Work

1. Verify every command in `package.json` and document only real ones. Remove the `localhost:5173` claim; use 5184.
2. Describe eval as Lichess Cloud Eval + minimax fallback. Remove "Stockfish" unless a Stockfish binary is actually integrated.
3. Document demo access: `npm run seed`, roles/IDs, local-only endpoint, no production role switch.
4. Document tests: unit + API (`npm test`), E2E (`npm run test:e2e` if added), perf (`node scripts/perf-qr01.mjs`).
5. Update the UC/FR/QR matrix from measured results; mark P2/open items honestly.
6. State QR-03 as the 99.5% availability target from `START_HERE_SCT.md`; explain that determinism is not claimed and source is recorded per eval. Do not silently redefine the requirement.
7. Add a "residual risks / not done" section: rate limiting, admin panel, real production auth, availability monitoring.
8. Add historical banners to stale audits so future agents do not treat them as current.

## Acceptance criteria

1. README commands all run as documented; port and stack match the code; no Stockfish/deterministic-adapter claim.
2. A new `docs/SCT_VERIFICATION_REPORT.md` contains baseline, P0 before/after, P1 fix list, test/E2E/perf evidence, and residual risks.
3. The UC/FR/QR matrix reflects the actual post-fix status with evidence references.
4. Historical audits/STATE are clearly marked historical and point to the current report.
5. QR-03 is documented as availability 99.5% (not determinism), with the source-label behavior explained.
6. `npm run typecheck`, `npm test`, and `npm run build` pass; a grep for known stale claims (5173, Stockfish, 56/56 PASS as current, fake seed users) returns only historical context.

## Test plan

- Run each README command verbatim (where safe) or verify the script target.
- Grep for stale terms and inspect each hit.
- Cross-check every matrix row against a test name or command output.

## Out of scope

- Writing the coursework PDF/Word report.
- Marketing copy.

## Evidence

Print the README command list, matrix row count, grep results, and the verification report path.
