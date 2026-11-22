# NEXT SESSION PROMPT — SCT: Git init + GitHub publish (dmyrkoo)

> Скопіюй увесь блок нижче в новий чат наступної сесії. Він самодостатній: містить контекст, команди й критерії приймання.

---

## ПРОМПТ ДЛЯ НАСТУПНОЇ СЕСІЇ (copy-paste)

Ти працюєш у проєкті **Smart Chess Trainer (SCT)** — курсовий вебзастосунок (React 19 + TypeScript + Vite + Cloudflare Workers/Hono + D1 + chess.js). Код уже готовий і пройшов код-ревю (див. [`CODE_QUALITY_REVIEW.md`](CODE_QUALITY_REVIEW.md)). Поточна папка — корінь проєкту.

**Мета цієї сесії:** зафіксувати кодову базу в Git і опублікувати репозиторій на GitHub акаунті `dmyrkoo` для подальшої роботи.

### Крок 0. Перевірка середовища
- Переконайся, що встановлені `git` і GitHub CLI (`gh`), і що `gh auth status` показує залогінений акаунт `dmyrkoo`. Якщо `gh` не авторизований — виконай `gh auth login` і попроси користувача завершити в браузері.
- Переконайся, що ти в корені проєкту (є `package.json`, `src/`, `README.md`).

### Крок 1. Перевірка перед комітом
- `git status` — має бути чисто або лише очікувані зміни.
- Перевір, що `.gitignore` містить `node_modules`, `dist`, `.wrangler`, `.env*`, `*.log` (вже є).
- Переконайся, що в індекс НЕ потрапляють: `node_modules/`, `dist/`, `.wrangler/`, `.env`, `.dev.vars`, `*.log`, `*.sqlite`, `freebuff-realtime/.wrangler/`.
- Запусти фінальні перевірки: `npm run typecheck` (0 помилок) і `npm test` (усі тести PASS). Якщо є `npm run build` — він теж має бути зелений.

### Крок 2. Ініціалізація Git
```bash
git init
git add .
git status   # уважно переглянь список — жодних секретів і важких артефактів
git commit -m "chore: initial commit — Smart Chess Trainer (SCT) MVP"
```

### Крок 3. Створення репозиторію на GitHub (акаунт dmyrkoo) і пуш
```bash
gh repo create dmyrkoo/smart-chess-trainer --public --source=. --remote=origin --push
```

Якщо `gh repo create` з якоїсь причини не спрацює (немає `gh` або авторизації), виконай вручну:
```bash
git branch -M main
git remote add origin https://github.com/dmyrkoo/smart-chess-trainer.git
git push -u origin main
```

### Крок 4. Верифікація
- `git remote -v` — має вказувати на `https://github.com/dmyrkoo/smart-chess-trainer.git`.
- `git log --oneline -1` — має бути коміт «initial commit».
- Відкрий `https://github.com/dmyrkoo/smart-chess-trainer` і переконайся, що файли на місці, а `node_modules`, `dist`, `.wrangler`, `.env` — відсутні.
- Виконай `git status` — має бути «nothing to commit, working tree clean».

### Крок 5. Підсумок
- Виведи URL репозиторію та підтвердь успішну публікацію.
- Зафіксуй у `.supergoal/sct-mvp/STATE.md` подію: `2026-11-23 — Repo published to github.com/dmyrkoo/smart-chess-trainer`.

### Критерії приймання
- [ ] Репозиторій `dmyrkoo/smart-chess-trainer` існує і є публічним.
- [ ] Усі файли проєкту запушені в `main`.
- [ ] Секрети та важкі артефакти (`node_modules`, `dist`, `.wrangler`, `.env`, `*.log`, `*.sqlite`) НЕ в індексі.
- [ ] `npm run typecheck` і `npm test` зелені.
- [ ] `git status` чистий.

---

## Що вже зроблено в попередній сесії (контекст)
- Код-ревю створено: [`CODE_QUALITY_REVIEW.md`](CODE_QUALITY_REVIEW.md) — вердикт **APPROVED WITH REFACTORING BACKLOG**.
- Ключові точки: `src/worker/index.ts` (1371 рядків) і `src/app/App.tsx` (1028 рядків) перевищують 1k-line rule; мертвий код `src/shared/game.ts`, `src/app/computer.ts`.
- Supergoal завершено: усі 8 фаз `done` (див. [`.supergoal/sct-mvp/STATE.md`](.supergoal/sct-mvp/STATE.md)).

## Рекомендований порядок подальшої роботи (після публікації)
1. Виконати рефакторинг із `CODE_QUALITY_REVIEW.md` (Розділ 5, Кроки 1–3).
2. Видалити мертвий код (`src/shared/game.ts`, `src/app/computer.ts`).
3. Декомпозувати `src/worker/index.ts` на роутери Hono.
4. Декомпозувати `src/app/App.tsx` на підкомпоненти.
5. Після кожного кроку — `npm run typecheck` + `npm test` + коміт.