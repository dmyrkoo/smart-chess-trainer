"""Defence demo inside SCT, offline: missed mate -> retry as own puzzle ->
trainer assigns two unfamiliar mate puzzles -> student solves them -> trainer sees 2 / 2."""
import re
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from _helpers import BASE, demo_session, wait_for_game

# 4.Qd1?? misses 4.Qxf7# (the bishop on c4 protects the queen on f7).
DEMO_GAME = "1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qd1 *"
BOOK = (Path(__file__).resolve().parents[2] / "docs" / "LICHESS_DEMO_2.pgn").read_text(encoding="utf-8")
# Solution squares per puzzle, keyed by text shown on the card; None = own game puzzle.
SOLUTIONS = {"00QY3": ("h3", "f1"), "00Qpu": ("e1", "c1"), None: ("h5", "f7")}
JSON = {"Origin": BASE, "Content-Type": "application/json"}


def expect_board(page, selector):
    area = page.locator(selector)
    expect(area.locator(".board-frame")).to_be_visible()
    expect(area).to_be_focused()
    expect(area).to_be_in_viewport(ratio=1)


def solve_current(page, rate=True) -> str | None:
    """Plays the mating move of the puzzle on screen and returns its key."""
    expect(page.locator('[aria-label^="a1"]').first).to_be_visible()
    key = next((k for k in ("00QY3", "00Qpu") if page.get_by_text(k).first.is_visible()), None)
    src, dst = SOLUTIONS[key]
    page.locator(f'[aria-label^="{src}"]').first.click()
    page.locator(f'[aria-label^="{dst}"]').first.click()
    expect(page.get_by_text("Блискуче! Хід правильний.")).to_be_visible()
    if rate and page.get_by_role("button", name=re.compile("^Добре")).is_visible():
        page.get_by_role("button", name=re.compile("^Добре")).click()
    return key


def run(width: int, height: int) -> None:
    print(f"Viewport {width}x{height}")
    errors: list[str] = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        student_ctx = browser.new_context(viewport={"width": width, "height": height})
        trainer_ctx = browser.new_context(viewport={"width": width, "height": height})
        student = demo_session(student_ctx, "player")
        demo_session(trainer_ctx, "trainer")

        # 1. Student imports the game with the missed mate through the UI.
        spage = student_ctx.new_page()
        spage.on("pageerror", lambda e: errors.append(str(e)))
        spage.goto(BASE, wait_until="networkidle")
        pgn = spage.locator("#pgn-textarea")
        bad_pgn = "1. e4 e5 2. Qz9 *"
        pgn.fill(bad_pgn)
        spage.get_by_role("button", name="Імпортувати та проаналізувати").click()
        expect(spage.get_by_role("alert")).to_contain_text("Приклад коректного PGN")
        expect(pgn).to_have_value(bad_pgn)
        pgn.fill(DEMO_GAME)
        spage.get_by_role("button", name=re.compile("Білі")).click()
        with spage.expect_response(re.compile(r"/api/games/import$")) as imported:
            spage.get_by_role("button", name="Імпортувати та проаналізувати").click()
        game_id = imported.value.json()["id"]
        assert wait_for_game(student_ctx, game_id)["status"] == "complete"
        moves = student_ctx.request.get(f"{BASE}/api/games/{game_id}/moves").json()
        moves = moves.get("moves", moves) if isinstance(moves, dict) else moves
        qd1 = next(m for m in moves if m.get("san") == "Qd1")
        assert qd1["category"] == "blunder" and qd1["best_move"] == "h5f7", qd1
        print("PASS 4.Qd1 is a blunder; the engine's best move is Qxf7#")

        card = spage.locator(".current-move-card")
        spage.get_by_text("Nf6", exact=True).first.click()
        expect(card).to_contain_text("Хід білих")
        expect(card).to_contain_text("мат в 1 хід", timeout=10000)
        spage.get_by_text("Qd1", exact=True).first.click()
        expect(card).to_contain_text("Хід чорних")
        expect(card).to_contain_text("Пропущено мат в 1 хід — Qxf7#")
        expect(card).not_to_contain_text("с.п.")

        if width == 390:
            spage.get_by_role("button", name="До позиції").click()
            expect_board(spage, ".review-position")
            expect(spage.locator(".mobile-position-label")).to_have_text("4. Qd1")

        expect(spage.get_by_role("button", name="d1, білий ферзь")).to_be_visible()
        expect(spage.get_by_role("button", name="a8, чорна тура")).to_be_visible()
        spage.get_by_role("button", name="Імпорт", exact=True).click()
        pgn.fill(DEMO_GAME)
        spage.get_by_role("button", name="Імпортувати та проаналізувати").click()
        spage.get_by_role("button", name="Відкрити розбір").click()
        expect(spage.get_by_text("Qd1", exact=True).first).to_be_visible()
        print("PASS invalid PGN, duplicate review and Ukrainian board labels")

        # 2. Retry: the missed mate comes back as the student's own puzzle.
        spage.get_by_role("button", name=re.compile("^Тренувати тактику")).click()
        expect_board(spage, ".puzzle-board-area")
        spage.get_by_role("button", name="Партія №1 · до ходу №4 білих").click()
        expect(card).to_contain_text("3... Nf6")
        expect_board(spage, ".review-position")
        expect(spage.get_by_role("button", name="h5, білий ферзь")).to_be_visible()
        spage.get_by_role("button", name=re.compile("^Тренувати тактику")).click()
        expect_board(spage, ".puzzle-board-area")
        assert solve_current(spage, rate=False) is None, "expected the own-game puzzle first"
        print("PASS student finds 4.Qxf7# as a puzzle from their own game")

        # 3. Two unfamiliar mate puzzles go into the student's account (book import).
        book = student_ctx.request.post(f"{BASE}/api/puzzles/import-book", data={"pgn": BOOK}, headers=JSON)
        assert book.ok and book.json()["imported_count"] == 2, book.text()

        # 4. Trainer requests the link; the student accepts it in the UI.
        spage.get_by_role("button", name="Мої партії", exact=True).click()
        spage.get_by_role("button", name="Аналіз", exact=True).first.click()
        link = trainer_ctx.request.post(f"{BASE}/api/trainer/students", data={"student_id": student["id"]}, headers=JSON)
        assert link.status == 201 and link.json()["status"] == "pending", link.text()
        spage.evaluate("window.dispatchEvent(new Event('focus'))")
        spage.get_by_role("button", name="Запит від тренера").click()
        expect(spage.get_by_test_id("my-trainers").get_by_role("button", name="Прийняти")).to_be_in_viewport()
        spage.get_by_test_id("my-trainers").get_by_role("button", name="Прийняти").click()
        expect(spage.get_by_test_id("my-trainers")).to_contain_text("тепер бачить вашу статистику")
        print("PASS student confirms the trainer link")

        spage.get_by_role("button", name="Імпорт", exact=True).click()

        # 5. Trainer assigns «Мат» × 2 in the trainer cabinet.
        tpage = trainer_ctx.new_page()
        tpage.on("pageerror", lambda e: errors.append(str(e)))
        tpage.goto(BASE, wait_until="networkidle")
        tpage.get_by_role("button", name="Прогрес учнів").click()
        tpage.locator(".student-item").filter(has_text=student["name"]).first.click()
        box = tpage.get_by_test_id("student-assignments")
        box.get_by_label("Тема вправ").select_option("mate")
        box.get_by_label("Вправ", exact=True).fill("2")
        box.get_by_label("Коментар учню").fill("Той самий мотив, нові позиції")
        box.get_by_role("button", name="Призначити").click()
        expect(box.get_by_role("status")).to_contain_text("Завдання призначено")
        expect(box.get_by_role("table", name=re.compile("Завдання"))).to_contain_text("0 / 2")
        print("PASS trainer assigns two mate puzzles")

        # 6. Student opens the task and solves both unfamiliar positions.
        spage.evaluate("window.dispatchEvent(new Event('focus'))")
        spage.get_by_role("button", name="Завдання від тренера").click()
        mine = spage.get_by_test_id("my-assignments")
        expect(mine).to_contain_text("Мат")
        mine.get_by_role("button", name="Розв’язувати").click()
        solved = set()
        for count in (1, 2):
            expect(spage.locator(".puzzle-index")).to_contain_text(f"Вправа {count} з 2")
            expect_board(spage, ".puzzle-board-area")
            solved.add(solve_current(spage, rate=width == 1280))
            expect(mine).to_contain_text(f"{count} / 2")
            next_btn = spage.get_by_role("button", name=re.compile("Наступна вправа"))
            if next_btn.is_visible():
                next_btn.click()
        assert solved == {"00QY3", "00Qpu"}, solved
        print("PASS student solves Qf1# and Rc1# from the assigned task")

        # 7. Trainer sees the result.
        expect(mine).to_contain_text("виконано")
        expect(mine.get_by_role("button", name="Розв’язувати")).to_have_count(0)
        tpage.evaluate("window.dispatchEvent(new Event('focus'))")
        for page in (spage, tpage):
            expect(page.locator("vite-error-overlay")).to_have_count(0)
        table = tpage.get_by_test_id("student-assignments").get_by_role("table", name=re.compile("Завдання"))
        expect(table).to_contain_text("2 / 2")
        expect(table).to_contain_text("виконано")
        if width == 390:
            tpage.set_viewport_size({"width": 320, "height": 844})
            tpage.evaluate("window.scrollTo(0, 0)")
            expect(tpage.locator(".sidebar .selected")).to_be_in_viewport(ratio=1)
            table.scroll_into_view_if_needed()
            expect(table).to_be_in_viewport(ratio=1)
            expect(table.get_by_role("button", name=re.compile("Видалити завдання"))).to_be_in_viewport(ratio=1)
            assert tpage.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print("PASS trainer sees the task done: 2 / 2")
        browser.close()

    assert not errors, f"page errors: {errors}"
    print("PASS defence demo, 0 page errors")


if __name__ == "__main__":
    try:
        run(1280, 900)
        run(390, 844)
    except AssertionError as error:
        print(f"FAIL {error}")
        sys.exit(1)
