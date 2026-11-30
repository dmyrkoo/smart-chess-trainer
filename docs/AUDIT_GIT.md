# AUDIT_GIT — стан репозиторію SCT на 30.11.2026

**Run:** `.supergoal/sct-audit-diagrams-20261130`
**База:** `docs/AUDIT_BASELINE.md`
**Статус:** аудит завершено; жодних destructive-команд не виконувалося, комітів не створено.

## 1. Короткий висновок

Репозиторій **брудний, але не зламаний**: гілка `main` синхронізована з `origin/main` (0/0), HEAD `b2dda2e`, тести й збірка зелені. У робочому дереві одночасно змішані п'ять різних потоків робіт:

1. незавершений/завершений feature-блок Stockfish WASM + durable analysis queue;
2. UI-правки дошки, панелей, анотацій і локального рушія;
3. оновлена пояснювальна записка та її PDF;
4. audit/bench-артефакти й попередній `.supergoal`-run;
5. backup записки та `package-lock.json`, які досі не мають визначеного місця в git.

Секретів у коді, індексі чи історії **не знайдено**. Головні ризики — не секрети, а **змішування артефактів і коду в одному майбутньому коміті**, **CRLF-шум** і **великі бінарники** (методичні PDF/DOCX, backup, Stockfish WASM).

## 2. Гілка, HEAD, remote, ahead/behind

| Параметр | Значення | Доказ |
|---|---|---|
| Поточна гілка | `main` | `git branch -vv` |
| HEAD | `b2dda2e4e1dc4de037a46ec12b814311af26750b` | `git log -1 --format=fuller` |
| Повідомлення HEAD | `chore: clean up root directory, remove prompt dumps and move coursework templates to docs/reference_materials` | `git log -1` |
| Автор/дата HEAD | Дмитро Петрунів, 30.11.2026 01:20 +02:00 | `git log -1` |
| Remote | `origin https://github.com/dmyrkoo/smart-chess-trainer.git` | `git remote -v` |
| Tracking | `main...origin/main` | `git branch -vv` |
| Ahead / behind | **0 / 0** | `git rev-list --left-right --count origin/main...HEAD` |
| Інші refs | `refs/cline/checkpoints/...`, `refs/codex/turn-diffs/...` (службові) | `git show-ref` |
| Підмодулі | немає | `git submodule status` |

## 3. Розмір і склад робочого дерева

| Група | К-сть файлів | Додано / видалено рядків | Доказ |
|---|---:|---:|---|
| Staged (`git diff --cached`) | 13 | +2598 / −11 | `git diff --cached --stat` |
| Unstaged (`git diff`) | 25 | +523 / −85 | `git diff --stat` |
| Untracked (`git ls-files --others`) | 56 | — | `git ls-files --others --exclude-standard` |
| `.git` objects | 666 | 60.62 MiB | `git count-objects -vH` |

### 3.1. Staged-групи

| Група | Файли | Ризик | Коментар |
|---|---|---|---|
| Попередній supergoal-run | `.supergoal/sct-wasm-queue-arrows-0bibxS/ROADMAP.md`, `STATE.md`, `phases/phase-6.md` | середній | Це журнал іншого run; не змішувати з поточним audit-run. |
| Верифікація | `VERIFICATION_SUMMARY.md` | низький | Перевірити, чи числа не застаріли. |
| Записка | `docs/SCT_Пояснювальна_записка.pdf` | середній | PDF staged, DOCX — ні; вони мають комітитися разом. |
| Audit prompt | `docs/SUPERGOAL_AUDIT_AND_DIAGRAMS.md` | низький | Джерело цього аудиту. |
| Bench | `docs/bench/queue-stress.md`, `docs/bench/stockfish-wasm-bench.md` | низький | Докази продуктивності; перевірити актуальність. |
| Діаграма | `docs/images/sequence_import_eval.mmd` | низький | Єдине відтворюване джерело серед старих діаграм. |
| Скрипти | `scripts/fetch-bench-fixture.mjs`, `scripts/stress-imports.mjs` | низький | Потребують перевірки на секрети/мережу. |
| Фікстура | `tests/fixtures/lichess-bench-100.json` | низький | 100 партій, синтетичне навантаження. |
| Контекст | `plans/CONTEXT_PRIMER_v7.md` | низький | Оновлений baseline. |

### 3.2. Unstaged-групи

| Група | Файли | Ризик | Коментар |
|---|---|---|---|
| Git hygiene | `.gitignore` | низький | Додано ignore для Stockfish-артефактів. |
| Документація | `README.md`, `plans/CONTEXT_PRIMER_v7.md`, `plans/SUPER_MODEL_SUBMISSION_PROMPT.md` | низький | Числа оновлені; `SUPER_MODEL` містить історичні 115 тестів. |
| Записка | `docs/SCT_Пояснювальна_записка.docx` | середній | DOCX і PDF мають бути в одному коміті. |
| Діаграма | `docs/images/sequence_import_eval.png` | низький | Оновлений експорт; джерело `.mmd` staged. |
| Конфіг | `package.json`, `vite.config.ts`, `wrangler.jsonc` | середній | Нові scripts, WASM-прапорець, cron-тригер. |
| Backend | `src/worker/index.ts`, `db/schema.ts`, `routes/{admin,games,positions}.ts`, `types.ts` | **високий** | Durable queue, міграції, RBAC, Zobrist-поле. |
| Frontend | `src/app/{App,Board}.tsx`, `components/*`, `styles.css` | середній | Анотації, локальний рушій, панелі. |
| Домен | `src/shared/{eval-adapter,sct-types}.ts` | **високий** | Каскад оцінки, типи, пороги. |
| Тести | `tests/api.test.ts`, `tests/e2e/analysis.spec.py` | середній | Мають бути разом із backend-змінами. |

### 3.3. Untracked-групи

| Група | Приклади | Ризик | Рекомендація |
|---|---|---|---|
| Поточний audit-run | `.supergoal/sct-audit-diagrams-20261130/**` | низький | Або закомітити як докази, або додати `.supergoal/` в `.gitignore`. |
| Попередній run | `.supergoal/sct-wasm-queue-arrows-0bibxS/PROTOCOL.md`, `THINKING.md`, `phases/*` | низький | Не змішувати з feature-комітом. |
| Engine/queue | `src/worker/engine/*`, `src/worker/queue/analysis-queue.ts`, `src/app/lib/stockfish-engine.ts`, `src/shared/uci.ts` | **високий** | Ядро feature-блоку; комітити з тестами. |
| UI | `src/app/components/LocalEngineToggle.tsx`, `src/app/lib/annotations.ts` | середній | Разом з UI-комітом. |
| Тести | `tests/{annotations,queue,uci,wasm-mode}.test.ts`, `tests/e2e/{board_annotations,local_engine}.spec.py` | середній | Разом з engine/queue. |
| Скрипти | `scripts/{bench-engine,copy-engine,engine-node}.mjs` | середній | `copy-engine` копіює GPL-3 Stockfish; перевірити ліцензію. |
| Ліцензія | `THIRD_PARTY_NOTICES.md` | низький | Обов'язково разом зі Stockfish-кодом. |
| Lockfile | `package-lock.json` | низький | Має бути tracked для відтворюваних `npm ci`. |
| Backup | `docs/backup/SCT_...20261130-231229.docx/.pdf` | середній | 3.4 MB; або `.gitignore`, або окремий коміт «backup». |
| Bench | `docs/bench/worker-bundle-size.md` | низький | Доказ розміру бандла. |
| Діаграма | `docs/images/board_annotations.png` | низький | Скріншот для audit, не для записки. |
| Audit docs | `docs/AUDIT_*.md`, `docs/diagrams/**` | низький | Результат цього run. |

## 4. Секрети

Перевірено:

- `API_KEY`, `TOKEN`, `SECRET`, `PASSWORD`, `CLIENT_SECRET`, `BEGIN PRIVATE KEY`, `sk-`, `ghp_`, `AKIA` у робочому дереві (без `node_modules`, `.git`, `docs/reference_materials`, `docs/backup`);
- `git grep` по дереву `HEAD` для source/config;
- `.dev.vars`, `.env*`, `wrangler.toml`, `wrangler.jsonc`.

**Результат:** реальних секретів не знайдено.

| Що перевірено | Результат | Доказ |
|---|---|---|
| `.dev.vars` / `.env*` | файлів немає; шаблонів теж немає | `Get-ChildItem -Force -Filter ".dev.vars*"` |
| `wrangler.jsonc` | placeholder `database_id` `00000000-...`; `APP_ORIGIN` локальний; токенів немає | `wrangler.jsonc` |
| `src/worker/middleware/auth.ts` | токен генерується `crypto.getRandomValues`, зберігається `token_hash`; сирого токена в БД немає | `src/worker/middleware/auth.ts` |
| `git grep` по `HEAD` | збігів на приватні ключі/провайдерські ключі немає | `evidence/git-*` |
| Generic-збіги `TOKEN` | назви змінних/полів, не значення | `src/shared/*`, `src/worker/*` |
| `freebuff-realtime/worker.js` | генерує випадкові токени, не містить секретів | файл переглянуто |

**Застереження:** `wrangler.jsonc` містить `database_id`-заглушку. Для реального деплою ID підставляється поза git; не вважати це секретом, але й не використовувати як production-конфіг.

## 5. Великі файли

| Файл | Розмір | Статус | Що робити |
|---|---:|---|---|
| `docs/reference_materials/1. Приклад 1 (ГА).docx` | 15.03 MB | tracked | Методичні матеріали; залишити, за потреби — Git LFS. |
| `docs/reference_materials/2. Приклад 2 (ЛО).docx` | 10.72 MB | tracked | те саме. |
| `docs/reference_materials/3. Приклад як не робити (КО).docx` | 8.70 MB | tracked | те саме. |
| `docs/SCT_Пояснювальна_записка.docx` | 2.07 MB | tracked, modified | Комітити разом із PDF. |
| `docs/backup/SCT_...20261130-231229.docx` | 1.82 MB | untracked | Backup; вирішити: ignore чи окремий коміт. |
| `docs/backup/SCT_...20261130-231229.pdf` | ~1.57 MB | untracked | те саме. |
| `docs/SCT_Пояснювальна_записка.pdf` | 1.57 MB | tracked, staged | Комітити разом із DOCX. |
| `public/engine/stockfish-*.wasm` | ~1.76 MB | **ignored** | Не комітити; копіюється `scripts/copy-engine.mjs`. |
| `src/worker/engine/generated/stockfish.js` | ~1.76 MB | **ignored** | Не комітити; генерується. |
| `session-7979ddcb-...md` | 1.88 MB | **ignored** | Локальний session dump; не комітити. |
| `tests/fixtures/lichess-bench-100.json` | ~? | staged | Синтетична фікстура; перевірити розмір і ліцензію. |

**Висновок:** великі файли в git є, але це переважно методичні матеріали та сама записка. Вони не ламають репозиторій, але роздувають клон. WASM/engine-артефакти правильно виключені. Backup і lockfile потребують рішення.

## 6. Line endings

| Показник | Значення |
|---|---|
| `core.autocrlf` | `true` |
| `.gitattributes` | **відсутній** |
| Індекс: `i/lf` | 312 файлів |
| Індекс: `i/-text` | 73 файли (бінарні) |
| Індекс: `i/none` | 3 файли |
| `git diff --check` | лише CRLF-попередження, помилок whitespace немає |

Попередження виникають для `.gitignore`, `package.json`, `plans/SUPER_MODEL_SUBMISSION_PROMPT.md`, `src/app/components/GamesListPanel.tsx`, `src/styles.css`, `tests/e2e/analysis.spec.py` та інших файлів, які зараз мають LF у робочій копії, а git при наступному checkout перетворить їх на CRLF.

**Ризик:** майбутній коміт може показати whole-file diff через зміну line endings, а не зміст. Це не помилка, а шум.

**Рекомендація:** додати `.gitattributes`:

```gitattributes
* text=auto eol=lf
*.docx binary
*.pdf binary
*.png binary
*.jpg binary
*.wasm binary
*.exe binary
```

Після цього — окремий `chore: normalize line endings` коміт, бажано після основного feature-коміту, щоб не змішувати зміст і форматування.

## 7. Що закомічено зайвого / що ігнорується

| Перевірка | Результат |
|---|---|
| `dist/` у git | **ні**, ігнорується |
| `node_modules/` у git | **ні**, ігнорується |
| `.wrangler/` у git | **ні**, ігнорується |
| `public/engine/` у git | **ні**, ігнорується |
| `src/worker/engine/generated/*` у git | **ні**, ігнорується (окрім `stockfish.d.mts`) |
| `docs/backup/` у git | **ні**, untracked, **не ігнорується** |
| `.supergoal/` у git | частково staged (попередній run), решта untracked, **не ігнорується** |
| `package-lock.json` у git | **ні**, untracked |
| `session-*.md` | ігнорується |
| `*.log` | ігнорується |
| `docs/reference_materials/` | tracked, 8 файлів |

`CODE_QUALITY_REVIEW.md` і `freebuff-realtime/*` **вже tracked і чисті**; вони не є untracked, попри те що не згадані в README. `CODE_QUALITY_REVIEW.md` містить історичні 17/17 тестів і не є актуальним джерелом фактів.

## 8. Безпечний план комітів (не виконано)

Умова: спочатку зелений baseline (`typecheck`, `test`, `build`, E2E/perf), потім коміти. Нічого не робити без підтвердження користувача.

### Коміт 1 — `feat(engine): durable analysis queue + optional Stockfish WASM`

Файли:

- `src/worker/engine/**` (крім ignored generated)
- `src/worker/queue/analysis-queue.ts`
- `src/worker/index.ts`, `src/worker/db/schema.ts`
- `src/shared/uci.ts`, `src/shared/eval-adapter.ts`, `src/shared/sct-types.ts`
- `src/app/lib/stockfish-engine.ts`, `src/app/components/LocalEngineToggle.tsx`
- `src/app/lib/annotations.ts`, `src/app/Board.tsx`, `src/app/components/*`, `src/styles.css` (UI частина)
- `tests/{annotations,queue,uci,wasm-mode}.test.ts`
- `tests/e2e/{board_annotations,local_engine}.spec.py`
- `scripts/{bench-engine,copy-engine,engine-node}.mjs`
- `THIRD_PARTY_NOTICES.md`
- `package.json`, `package-lock.json`, `vite.config.ts`, `wrangler.jsonc`
- `docs/bench/stockfish-wasm-bench.md`, `docs/bench/queue-stress.md`, `docs/bench/worker-bundle-size.md`

Ризик: високий; комітити лише після повторного green baseline.

### Коміт 2 — `feat(ui): board annotations, local engine toggle, review improvements`

Файли: `src/app/App.tsx`, `src/app/Board.tsx`, `src/app/components/{FenAnalyzePanel,GameReviewPanel,GamesListPanel}.tsx`, `src/styles.css`, `tests/e2e/analysis.spec.py`.

Якщо Коміт 1 уже включає UI — об'єднати, щоб не розривати залежності.

### Коміт 3 — `docs(coursework): refresh explanatory note, diagrams and verified metrics`

Файли:

- `docs/SCT_Пояснювальна_записка.docx`
- `docs/SCT_Пояснювальна_записка.pdf`
- `docs/images/*` (оновлені діаграми/скріншоти)
- `docs/SUPERGOAL_AUDIT_AND_DIAGRAMS.md`
- `README.md`, `plans/CONTEXT_PRIMER_v7.md`
- `docs/AUDIT_*.md`, `docs/diagrams/**`

Перед комітом: backup, Word COM export, перевірка 33 сторінок/TOC/16 рисунків.

### Коміт 4 — `chore(git): normalize line endings and ignore audit artifacts`

Файли:

- `.gitattributes`
- `.gitignore` (додати `docs/backup/`, `.supergoal/`, за потреби `docs/bench/` — але bench є доказами, краще не ignore)
- за потреби `package-lock.json` (якщо не в Коміті 1)

Окремо, після підтвердження:

- `docs/backup/**` — або ignore, або окремий `chore(backup)` коміт;
- `.supergoal/**` — або ignore, або окремий `chore(audit)` коміт.

### Що не комітити ніколи

- `node_modules/`, `dist/`, `.wrangler/`, `public/engine/`, `src/worker/engine/generated/*` (окрім `.d.mts`), `session-*.md`, `*.log`, `.dev.vars*`.

## 9. Ризики

| Ризик | Рівень | Пояснення | Пом'якшення |
|---|---|---|---|
| Змішування feature і docs в одному коміті | високий | 25 unstaged файлів різних потоків | Коміти 1–3 окремо. |
| DOCX і PDF розсинхронізовані | середній | PDF staged, DOCX unstaged | Комітити разом, після експорту. |
| CRLF whole-file diff | середній | немає `.gitattributes`, `autocrlf=true` | Окремий chore-коміт. |
| Великий backup у git | середній | 3.4 MB на кожну версію | Ignore або LFS. |
| `package-lock.json` не tracked | середній | невідтворювані install | Додати в Коміт 1. |
| GPL-3 Stockfish | **високий** | `stockfish` npm + WASM | `THIRD_PARTY_NOTICES.md`, не комітити generated assets; перевірити сумісність ліцензії. |
| Історичні документи зі старими числами | низький | `CODE_QUALITY_REVIEW.md` 17/17, `SCT_VERIFICATION_REPORT.md` 88/88 | Позначити «історичний». |
| Секрети | низький | не знайдено | Продовжувати не комітити `.dev.vars`. |

## 10. Докази

```
.supergoal/sct-audit-diagrams-20261130/evidence/
  git-status.txt
  git-log.txt
  git-remote.txt
  git-diff-stat.txt
  git-staged-names.txt
  git-unstaged-names.txt
  git-untracked.txt
  git-eol.txt
  git-reference-materials-tracked.txt
  git-count-objects.txt
  git-submodules.txt
```

## 11. Висновок

`AUDIT_GIT: PASS_WITH_NOTES`

- Гілка синхронізована, історія не переписана, секретів немає.
- Робоче дерево брудне й потребує розділення на логічні коміти.
- Головні дії: не змішувати feature/docs/backup; додати `.gitattributes`; вирішити долю `docs/backup/`, `.supergoal/`, `package-lock.json`; перевірити GPL-3 notices.
- Жодних `reset`, `checkout`, `clean`, `push` не виконувалося.
