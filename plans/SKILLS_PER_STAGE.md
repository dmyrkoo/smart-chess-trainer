# Skills per stage — Hydrogen-3 → Super models

**Where skills live:** `C:\Users\dmytr\.claude\skills\` (Claude Code) and `.agents/skills/` (project).
Antigravity chat reads the same .md skills. Gemini chat has no skills system (just reads .md).

| Stage | Model | Skills to use | Output |
|---|---|---|---|
| Hydrogen #1 | Gemini (Antigravity) | `chess`, `supergoal` | baseline + HYDROGEN_HANDOFF.md |
| Hydrogen #2 | Gemini (Antigravity) | `chess`, `webapp-testing` | DATA_RECON / TEST_GUIDE / FETCH_RECON |
| Hydrogen #3 | Gemini (Antigravity) | `chess`, `docx`, `pdf` | light code + CHANGELOG + doc-comments |
| Old Opus | Antigravity chat | `chess`, `code-review`, `webapp-testing` | P0 puzzle bank import |
| Mega Opus | Claude Code | ALL 15: `chess`, `code-review-and-quality`, `webapp-testing`, `playwright-best-practices`, `vercel-react-best-practices`, `web-design-guidelines`, `hallmark`, `impeccable`, `unslop`, `unslop-ui`, `vitest`, `docx`, `pdf`, `supergoal`, `code-review` | real engine, security, migrations, WCAG |
| Coursework note | Claude Code / docx model | `docx`, `pdf` | updated docx + .md template |

## Per-skill purpose (quick)
- `chess` — PGN/FEN/puzzles domain.
- `supergoal` — structure the handoff/goal.
- `webapp-testing` — Playwright E2E.
- `playwright-best-practices` — robust E2E patterns.
- `vitest` — unit tests.
- `code-review` / `code-review-and-quality` — review diffs.
- `vercel-react-best-practices` — React perf.
- `web-design-guidelines` — a11y/UX audit.
- `hallmark` / `impeccable` — distinctive UI polish.
- `unslop` / `unslop-ui` — remove AI tells.
- `docx` / `pdf` — coursework note + reports.

## Rule
- Light stages (Hydrogen) use 1-2 skills.
- Heavy stages (Mega Opus) use the full set, but one task at a time.