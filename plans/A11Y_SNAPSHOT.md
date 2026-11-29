# A11Y SNAPSHOT — Smart Chess Trainer (2026-11-29)

**Команда:** `python tests/e2e/a11y.spec.py` (проти `http://127.0.0.1:5184`)  
**Результат:** **PASS** (exit code `0`)

## Перевірено в `a11y.spec.py`
- `PASS dialog name, focus boundaries, Escape, backdrop, close, restore`
- `PASS review arrows, Home, End, Space autoplay`
- `PASS keyboard puzzle submission, trainer link/period/unlink, import activation`
- `PASS reduced-motion preference; inspected theme foregrounds` (`theme 0/1/2`: `rgb(50, 57, 47)` на `rgba(0, 0, 0, 0)`)

## Примітка щодо `axe-core`
- У `tests/e2e/a11y.spec.py` не підключений `axe-core` (додаткові залежності не встановлювалися згідно з правилом `no new deps`), тому окремий автоматичний список `axe-core violations` не формувався. Усі клавіатурні та фокусні перевірки `a11y.spec.py` пройшли без помилок.
