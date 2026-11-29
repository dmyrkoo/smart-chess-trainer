# FETCH RECON — публічні API для власних партій

> **Правило:** імпортувати лише **власні** партії користувача. Не виконувати масове викачування чужих баз.

## 1. Lichess API
- **Ендпоінт:** `https://lichess.org/api/games/user/<username>?max=200&pgnInJson=true`
- **Ліцензія / умови:** дані партій Lichess публічні (CC0-подібний відкритий доступ, fair use).
- **Ліміти:** без токена — 1 запит за раз, до ~20–30 партій/с у потоці NDJSON; при `429` робити паузу (мін. 60 с).
- **Приклад `curl`:**
```bash
curl -sS -H "Accept: application/x-ndjson" \
  "https://lichess.org/api/games/user/<username>?max=200&pgnInJson=true" \
  -o lichess_own_games.ndjson
```

## 2. Chess.com Published Data API
- **Ендпоінт архівів:** `https://api.chess.com/pub/player/<username>/games/archives`
- **Місячний PGN:** з масиву `archives` взяти URL місяця (напр. `.../games/2026/11`) і додати `/pgn`:
  `https://api.chess.com/pub/player/<username>/games/2026/11/pgn`
- **Ліцензія / умови:** публічне API Chess.com, fair use для власних даних; обов'язково передавати `User-Agent`.
- **Ліміти:** послідовні запити (не паралелити агресивно), при `429` чекати перед повтором.
- **Приклад `curl`:**
```bash
curl -sS -A "SmartChessTrainer/0.1 (contact: local)" \
  "https://api.chess.com/pub/player/<username>/games/archives"

curl -sS -A "SmartChessTrainer/0.1 (contact: local)" \
  "https://api.chess.com/pub/player/<username>/games/2026/11/pgn" \
  -o chesscom_2026_11.pgn
```
