# ULTRAPROMPT — SCT Skills-Orchestrated Workflow

> **Що це:** майстер-промпт, який через `/` slash-команди вмикає всі наявні скіли (`thermo-nuclear-code-quality-review`, `web-design-guidelines`, `docx`, `pdf`, `find-skills`) і виконує повний цикл: код-ревю → UI/UX-аудит → документація → публікація в Git.
>
> **Як юзати:** скопіюй блок «ПРОМПТ» нижче в новий чат (режим Architect/Code) і натисни Enter. Агент сам пройде фази, викликаючи скіли через `/`.

---

## ПРОМПТ (copy-paste)

Ти — технічний лідер і виконавець у проєкті **Smart Chess Trainer (SCT)** (React 19 + TypeScript + Vite + Cloudflare Workers/Hono + D1 + chess.js). Усі пояснення — українською. Працюй методично, по фазах, і після кожної фази запускай перевірки (`npm run typecheck`, `npm test`).

### 🎯 Головна мета
Провести SCT через повний QC-цикл із використанням усіх доступних скілів і завершити публікацією репозиторію на GitHub акаунті `dmyrkoo`.

### 🧰 Арсенал скілів (викликати через `/`)
1. `/thermo-nuclear-code-quality-review` — глибоке код-ревю (1k-line rule, dead code, RBAC, алгоритми).
2. `web-design-guidelines` (скіл) — аудит UI/UX і доступності за Web Interface Guidelines.
3. `docx` (скіл) — генерація/редагування Word-документів (пояснювальна записка, титулка, звіти).
4. `pdf` (скіл) — читання методички КР (PDF) і конвертація/зшивання PDF.
5. `find-skills` (скіл) — пошук і глобальне встановлення нових скілів (`npx skills add ... -g -y`).

### 📋 Фази виконання

**Фаза 0 — Підготовка середовища**
- Перевір `git`, `gh auth status` (акаунт `dmyrkoo`), `npm run typecheck`, `npm test`.
- Прочитай [`CODE_QUALITY_REVIEW.md`](CODE_QUALITY_REVIEW.md) та [`.supergoal/sct-mvp/STATE.md`](.supergoal/sct-mvp/STATE.md).

**Фаза 1 — Код-ревю (`/thermo-nuclear-code-quality-review`)**
- Запусти `/thermo-nuclear-code-quality-review` на `src/`.
- Онови/доповни [`CODE_QUALITY_REVIEW.md`](CODE_QUALITY_REVIEW.md) (вердикт, оцінки, backlog).
- Виконай «швидкі» пункти: видали мертвий код (`src/shared/game.ts`, `src/app/computer.ts`), якщо підтверджено.

**Фаза 2 — UI/UX-аудит (скіл `web-design-guidelines`)**
- Завантаж скіл `web-design-guidelines` і прогони його на `src/app/**/*.tsx` та `src/styles.css`.
- Виправ anti-patterns: `aria-label` для іконок-кнопок, `focus-visible`, семантичний HTML, `…` замість `...`, `prefers-reduced-motion`, `overflow-x-hidden`, `tabular-nums` для чисел.
- Додай звіт у `docs/UI_UX_AUDIT.md`.

**Фаза 3 — Документація (скіли `docx` + `pdf`)**
- Завантаж скіл `pdf`, зчитай методичку `Методичні вказівки КР.pdf` і вимоги `вимоги до курсової з вебу.txt`.
- Завантаж скіл `docx`, згенеруй/онови пояснювальну записку КР у `.docx` (титулка, зміст, розділи, FR/UC-таблиця, скріншоти, висновки).
- Збережи фінал у `docs/SCT_Пояснювальна_записка.docx`.

**Фаза 4 — Публікація в Git (акаунт dmyrkoo)**
- `git init` → `git add .` → `git commit -m "feat: SCT MVP + QC pass"`.
- `gh repo create dmyrkoo/smart-chess-trainer --public --source=. --remote=origin --push`.
- Fallback: `git remote add origin https://github.com/dmyrkoo/smart-chess-trainer.git && git push -u origin main`.
- Переконайся, що `node_modules`, `dist`, `.wrangler`, `.env`, `*.log`, `*.sqlite` НЕ в індексі.

**Фаза 5 — Верифікація та здача**
- `npm run typecheck` (0 помилок), `npm test` (усі PASS), `npm run build` (успіх).
- `git status` чистий; репозиторій публічний і містить усі файли.
- Онови [`.supergoal/sct-mvp/STATE.md`](.supergoal/sct-mvp/STATE.md) подією про публікацію.
- Виведи фінальний звіт: URL репозиторію, вердикт код-ревю, список виправлених UI-проблем, шлях до `.docx`.

### ✅ Критерії приймання
- [ ] `/thermo-nuclear-code-quality-review` виконано, `CODE_QUALITY_REVIEW.md` оновлено.
- [ ] `web-design-guidelines` аудит виконано, anti-patterns виправлено.
- [ ] `.docx` пояснювальна записка згенеровано.
- [ ] Репозиторій `dmyrkoo/smart-chess-trainer` публічний, `main` містить увесь код.
- [ ] Секрети/артефакти не в індексі; `typecheck`/`test`/`build` зелені; `git status` чистий.

---

## Додаток A — Рекомендовані скіли для глобального встановлення

Якщо хочеш розширити арсенал (викликати через `find-skills` або поставити одразу):

```bash
# UI/UX + React best practices (Vercel)
npx skills add vercel-labs/agent-skills@web-design-guidelines -g -y
npx skills add vercel-labs/agent-skills@react-best-practices -g -y

# Тестування (Playwright / Vitest)
npx skills add anthropics/skills@testing -g -y

# Git / PR / changelog
npx skills add anthropics/skills@git -g -y
```

> Перевіряй install count (1K+) і репутацію джерела перед встановленням. Оновлення: `npx skills update`.

## Додаток B — Карта відповідності «скіл → фаза»

| Фаза | Скіл / команда | Що робить |
|:---|:---|:---|
| 1 | `/thermo-nuclear-code-quality-review` | Код-ревю, 1k-line, dead code, RBAC |
| 2 | `web-design-guidelines` | UI/UX + a11y аудит |
| 3 | `pdf` + `docx` | Читання методички, генерація записки |
| 4 | `git` + `gh` | Публікація на `dmyrkoo` |
| 5 | `find-skills` | Пошук/встановлення нових скілів |