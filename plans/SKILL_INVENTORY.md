# Skill inventory — opencode + codex (what you actually have)

Generated 2026-11-27. Paths are absolute on this machine.

## A. Codex (`.codex/skills` + bundled plugins) — you are using Codex now

### System skills (`.codex/skills/.system/`)
| Skill | What it does |
|---|---|
| `imagegen` | Generate/edit images via image API (scripts + prompting refs) |
| `openai-docs` | Codex self-knowledge, model selection/migration, prompting guide, MCP diagnostics |
| `review-agent` | Code review subagent |
| `skill-creator` | Scaffold/validate new skills (`init_skill.py`, `quick_validate.py`) |

### Bundled plugins (`.codex/plugins/cache/openai-bundled/`)
| Plugin | What it does |
|---|---|
| `documents` | Read/write DOCX with tracked changes, comments, TOC, a11y audit, redaction |
| `pdf` | PDF read/extract/forms/merge/split/OCR |
| `spreadsheets` | Excel live control + spreadsheets skill (charts, financial/healthcare/marketing guidance) |
| `presentations` | PPTX decks |
| `template-creator` | Build reusable document templates |
| `visualize` | Dashboards: calendar, flamechart, stacktrace, waterfall widgets |
| `codex-app-tools` | MCP app tools |
| `unified-computer-use` | Browser/computer automation |

### Codex plugins (`.codex/plugins/`)
| Plugin | What it does |
|---|---|
| `code-review-plugin` | Structured code review |
| `computer-use` | Drive the computer/browser |
| `node_repl` | Node REPL |
| `pets` | (non-technical) |
| `ambient-suggestions` | Ambient workflow suggestions |

## B. opencode (`~/.config/opencode/skills`) — available if you switch back

| Skill | What it does |
|---|---|
| `supergoal` | Plan + autonomously build end-to-end; emits one `/goal` command with retry + fix-spec recovery + final audit. **This is what generated your verification run.** |
| `caveman` | Ultra-compressed output (~65% fewer tokens), keeps technical accuracy; levels lite/full/ultra/wenyan |
| `caveman-commit` / `caveman-compress` / `caveman-review` / `caveman-stats` / `caveman-help` | Caveman-family: commits, context compression, review, stats, help |
| `cavecrew` | Delegation guide for caveman subagents (investigator/builder/reviewer) to save context |
| `ponytail` | Laziest working solution (YAGNI, stdlib-first, minimal) |
| `ponytail-audit` / `ponytail-debt` / `ponytail-gain` / `ponytail-review` / `ponytail-help` | Ponytail-family: audit, tech-debt, gain, review, help |
| `thermo-nuclear-code-quality-review` | Maintainability/structure/1k-line/spaghetti/code-judo audit |
| `antivibe` | Code learning + architecture audit ("why did AI write this") |
| `control-cli` | Harness to drive/inspect/profile interactive CLIs/TUIs |
| `workflow-from-chats` | Mine recent chats into durable skills/rules |
| `python-anti-slop` | Clean Python: no filler, strict typing, fail-fast |

## C. Project skills (`.agents/skills` in this repo)

| Skill | What it does |
|---|---|
| `canvas-design` | Static visual art (PNG/PDF) with design philosophy |
| `frontend-design` | Distinctive UI/typography/aesthetic direction |
| `pptx` | Create/edit PowerPoint |
| `theme-factory` | Apply/generate themes for artifacts |
| `web-artifacts-builder` | Complex React/Tailwind/shadcn artifacts |
| `webapp-testing` | Playwright interaction/testing of local web apps |

## D. Global skills (`~/.agents/skills`)

| Skill | What it does |
|---|---|
| `docx` | Word docs/templates, tracked changes, comments, TOC |
| `pdf` | PDF read/extract/forms/merge/split/OCR |
| `find-skills` | Discover/install new skills |
| `web-design-guidelines` | Review UI against Web Interface Guidelines / a11y |

## E. Most relevant to SCT right now
1. `supergoal` (opencode) — the run you're about to dispatch.
2. `webapp-testing` (project) — Playwright E2E for phases 4–6.
3. `thermo-nuclear-code-quality-review` (opencode) — phase 8/9 quality gate.
4. `web-design-guidelines` (global) — phase 4/5 design+a11y audit.
5. `caveman` (opencode) — if you want the verification transcript compressed to save tokens.