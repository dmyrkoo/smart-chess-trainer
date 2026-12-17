"""Shared helpers for the SCT Playwright journeys."""
import os
import random

import chess

BASE = os.environ.get("SCT_BASE_URL", "http://127.0.0.1:5184").rstrip("/")


def generate_pgn(plies: int = 87) -> str:
    """Deterministic legal, non-terminal PGN used by the QR-01 UI probe."""
    board = chess.Board()
    rng = random.Random(0x5EED1234)
    moves: list[str] = []

    def search() -> bool:
        if len(moves) == plies:
            return True
        candidates = []
        for move in board.legal_moves:
            board.push(move)
            if not board.is_game_over(claim_draw=True) and not board.is_repetition(3):
                candidates.append(move)
            board.pop()
        rng.shuffle(candidates)
        for move in candidates:
            moves.append(board.san(move))
            board.push(move)
            if search():
                return True
            board.pop()
            moves.pop()
        return False

    assert search(), "could not generate a legal line"
    parts: list[str] = []
    for index, san in enumerate(moves):
        if index % 2 == 0:
            parts.append(f"{index // 2 + 1}.")
        parts.append(san)
    parts.append("*")
    return (
        '[Event "QR-01 E2E probe"]\n[Site "local"]\n[Date "2026.01.01"]\n'
        '[White "Probe"]\n[Black "Probe"]\n[Result "*"]\n\n' + " ".join(parts)
    )


def demo_session(context, role: str) -> dict:
    response = context.request.post(
        f"{BASE}/api/demo/session",
        data={"role": role},
        headers={"Origin": BASE},
    )
    assert response.ok, f"demo session failed: {response.status} {response.text()}"
    return response.json()


def accept_trainer_requests(context) -> int:
    """Student side of A1-01: accept every pending trainer request."""
    listing = context.request.get(f"{BASE}/api/student/trainers")
    assert listing.ok, listing.text()
    accepted = 0
    for item in listing.json()["items"]:
        if item["status"] != "pending":
            continue
        res = context.request.post(
            f"{BASE}/api/student/trainers/{item['trainer_id']}/accept",
            data={},
            headers={"Origin": BASE, "Content-Type": "application/json"},
        )
        assert res.ok, res.text()
        accepted += 1
    return accepted


def guest_session(context) -> dict:
    response = context.request.post(
        f"{BASE}/api/session",
        data={},
        headers={"Origin": BASE, "Content-Type": "application/json"},
    )
    assert response.ok, f"guest session failed: {response.status} {response.text()}"
    return response.json()


def import_game(context, pgn: str) -> dict:
    response = context.request.post(
        f"{BASE}/api/games/import",
        data={"pgn": pgn, "color": "w"},
        headers={"Origin": BASE, "Content-Type": "application/json"},
    )
    assert response.ok, f"import failed: {response.status} {response.text()}"
    return response.json()


def wait_for_game(context, game_id: str, timeout_s: float = 120.0) -> dict:
    import time

    deadline = time.time() + timeout_s
    last = {}
    while time.time() < deadline:
        response = context.request.get(
            f"{BASE}/api/games/{game_id}/status",
            headers={"Origin": BASE},
        )
        last = response.json()
        if last.get("status") in ("complete", "failed"):
            return last
        time.sleep(0.25)
    raise AssertionError(f"game {game_id} did not finish: {last}")


def overflow(page) -> int:
    return page.evaluate(
        "() => document.documentElement.scrollWidth - document.documentElement.clientWidth"
    )
