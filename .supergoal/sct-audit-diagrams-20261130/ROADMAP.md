# SCT Audit & Diagrams — Roadmap

**Source task:** `docs/SUPERGOAL_AUDIT_AND_DIAGRAMS.md`
**Run root:** `.supergoal/sct-audit-diagrams-20261130`
**Execution:** inline, phase by phase, with evidence in `evidence/` and narrative in `LOG.md`.

## Phase 0 — Baseline & recon
- Capture git state, environment, tool availability.
- Re-run typecheck, test, build, E2E, QR-01, QR-02.
- Extract docx text, tables, figure captions, PDF page count and TOC.
- Write `docs/AUDIT_BASELINE.md`.
- Evidence: command logs under `evidence/`.

## Phase 1 — Git audit
- Branch, HEAD, remote, ahead/behind.
- Staged/unstaged/untracked groups.
- Secret scan (paths only, no values).
- Large files, generated artifacts, line endings.
- Safe commit plan; no destructive commands.
- Write `docs/AUDIT_GIT.md`.

## Phase 2 — Report audit
- Extract every numeric/technical claim from the docx.
- Verify against commands, code, tests, PDF.
- Check structure, TOC, figures, tables, captions, references.
- Identify false or unsupported claims about the target stack/features.
- Write `docs/AUDIT_REPORT.md`.
- Fix confirmed discrepancies with backup and re-export.

## Phase 3 — Diagram inventory & source map
- Inventory existing images and sources.
- Map current vs target diagrams.
- Define 12+ diagram backlog with status, purpose, source-of-truth, placement, caption, alt-text.
- Write `docs/AUDIT_DIAGRAMS.md`.

## Phase 4 — Diagram generation
- Create reproducible sources under `docs/diagrams/src/`.
- Render SVG/PNG into `docs/images/`.
- Add a one-command build script.
- Ensure each diagram has source, caption, alt-text, status (`current` / `target` / `partial`).
- At least 12 diagrams.

## Phase 5 — Spec compliance matrix
- 16 functions, 3 roles, 10 quality targets, data, external systems, scope in/out.
- Statuses: `реалізовано`, `частково`, `не реалізовано`, `поза межами`.
- Evidence per row.
- Stack comparison: target vs actual.
- “Cannot claim without evidence” list.
- Write `docs/AUDIT_SPEC_MATRIX.md`.

## Phase 6 — Fixes & sync
- Fix confirmed discrepancies only.
- Backup docx before edits; re-export PDF; verify pages/TOC/captions.
- Sync README, CONTEXT_PRIMER, other current docs.
- Mark historical reports as historical.
- Write `docs/AUDIT_SUMMARY.md`.

## Phase 7 — Final verification & handoff
- Re-run typecheck, test, build, E2E, QR-01, QR-02.
- Verify PDF pages, TOC, figures, captions.
- Verify matrix completeness.
- Final verdict: PASS / PASS_WITH_NOTES / FAIL.
- Update `LOG.md`, `STATE.md`, and produce handoff notes for supermodels.

## Acceptance criteria
1. Every numeric claim in the report has evidence or is marked unverified.
2. PDF TOC matches actual heading pages; no orphan captions or clipped figures.
3. Test/suite/table/figure/page counts match commands/files.
4. Matrix covers 16 functions, 3 roles, 10 quality targets, data, external systems, scope in/out.
5. Every function has one of the four statuses with evidence.
6. At least 12 reproducible diagrams with source, caption, alt-text, status.
7. No claim that FastAPI/Celery/Redis/python-chess/local Stockfish are implemented.
8. No claim that Lichess OAuth, Opening Explorer, Study Room, endgame recommendations, Zobrist-PK, or 95% agreement are implemented without evidence.
9. Typecheck/test/build green; E2E/perf green or honestly marked unverified.
10. Git audit covers all groups, secrets, large files, safe commit plan; no destructive commands.
11. `docs/AUDIT_SUMMARY.md` is readable in 2 minutes and contains verdict, key gaps, fixes, evidence paths.
