SUPERGOAL_PHASE_START
Phase: 8 of 9 — Documentation truth
Task: Make README, verification report, roadmaps, dataset guidance, PGN-book design, and self-test guide match the final evidence; remove stale claims.
Mandatory commands: npm run typecheck; npm test; npm run build
Acceptance criteria: 6
Evidence required: stale-claim grep, updated docs, link check, historical banners
Depends on phases: 1–7

## Why

Stale docs are a defect: they claim ports, engines, test counts, or features that no longer exist. The final report must be the single source of truth.

## Deliverables

- Updated `README.md` — commands, port, stack, test counts, E2E scenarios, demo instructions, known limits.
- Updated `docs/SCT_VERIFICATION_REPORT.md` — final numbers, security matrix, residual risks.
- Updated `docs/SCT_98_ROADMAP.md`, `docs/CHESS_DATASETS.md`, `docs/PGN_PUZZLE_BOOK_DESIGN.md`, `SCT_SELF_TEST_GUIDE.md`.
- Historical banners on `CODE_QUALITY_REVIEW.md`, `docs/UI_UX_AUDIT.md`, `docs/SCT_AI_HANDOFF.md`, `.supergoal/sct-mvp/STATE.md`.
- `evidence/phase-8/stale-claims.txt` — grep output with context.

## Work

1. Update counts and measurements from Phases 1–7.
2. Add evidence links to the verification report.
3. Document the demo switch and host guard from Phase 6.
4. Mark the old remediation run and audits as historical; point to the new report.
5. Grep for `5173`, `Stockfish` (as current engine), `56/56`, `17/17`, `25/25`, `детермінован`, and fake `hash_*` seed users. Fix every non-historical hit.
6. Check every relative link and file path mentioned in the updated docs.
7. Ensure all user-facing copy is Ukrainian.

## Acceptance criteria

1. README commands, port (5184), stack, test count, and E2E scenarios match the final evidence.
2. The verification report contains final baseline/fix/test/E2E/perf/security numbers and residual risks.
3. The 98/100 roadmap, dataset guidance, PGN-book design, and self-test guide are updated and consistent.
4. Historical documents have banners and point to the current verification report.
5. The stale-claim grep has no non-historical hits.
6. Every relative link/path in the updated docs resolves.

## Test plan

- Run the stale-claim grep and save the output.
- Use a small PowerShell/Node link checker for relative Markdown links.
- Re-read the changed docs for contradictions with the measured numbers.

## Out of scope

- Rewriting historical audits beyond adding banners.
- Marketing copy or a new visual identity.

## Evidence

Print the stale-claim grep summary, the updated file list, and the link-check result.
