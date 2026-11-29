# DOCX VERIFY — перевірка `docs/SCT_Пояснювальна_записка.docx` (2026-11-29)

| Перевірка | Очікування | Факт | Статус |
|---|---|---|---|
| **TOC та сторінки** | Зміст відповідає PDF (31 стор.) | 19 пунктів TOC (`ВСТУП` = 7 … `Додаток В` = 30), PDF = **31 стор.** (`docs/SCT_Пояснювальна_записка.pdf`) | **PASS** |
| **LaTeX у прозі** | 0 `\` та 0 `$` у прозі | `BACKSLASH_PARAS = []`, `DOLLAR_PARAS = [257]` (лише 1 regex `$` у коді `puzzleAttempt.ts` в Додатку В) | **PASS** |
| **Зображення** | 8 вбудованих зображень | `IMAGES = 8` (діаграми + скріншоти `import`, `review`, `puzzles`, `fen`, `trainer`) | **PASS** |
| **Додатки коду** | 4 файли у `docs/appendix_code/` + Додатки А/Б/В | `analyzeGame.ts`, `calculateSM2.ts`, `classifyMove.ts`, `puzzleAttempt.ts` наявні та вставлені | **PASS** |
