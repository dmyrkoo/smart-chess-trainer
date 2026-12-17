"""Repertoire (chess.ceo-style SM-2 drills), opponent scouting and Lichess import UI."""
import re

from playwright.sync_api import expect, sync_playwright

from _helpers import BASE, guest_session, overflow, wait_for_game


def square(page, name: str):
    return page.get_by_role("button", name=re.compile(rf"^{name}(, |$)"))


def move(table, san: str):
    """A move button in the tree; chessdb.cn's best move carries a trailing star."""
    return table.get_by_role("button", name=re.compile(rf"^{re.escape(san)}( ★)?$"))


def run() -> None:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        try:
            page = browser.new_page(viewport={"width": 1280, "height": 900})
            errors: list[str] = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            guest_session(page.context)
            response = page.context.request.post(
                f"{BASE}/api/games/import",
                data={"pgn": '[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 1-0', "color": "w"},
                headers={"Origin": BASE, "Content-Type": "application/json"},
            )
            assert response.ok, response.text()
            wait_for_game(page.context, response.json()["id"])

            # Lichess import form is part of the import panel.
            page.goto(BASE, wait_until="networkidle")
            expect(page.get_by_role("heading", name="Синхронізація акаунта")).to_be_visible()
            expect(page.get_by_role("button", name="Імпортувати з Lichess")).to_be_visible()
            page.get_by_role("button", name="Chess.com", exact=True).click()
            expect(page.get_by_role("button", name="Імпортувати з Chess.com")).to_be_visible()
            print("PASS account import form: Lichess and Chess.com")

            # Build a two-move repertoire from the opening tree.
            page.get_by_role("button", name="Дебюти").click()
            tree = page.get_by_test_id("opening-tree")
            tree.get_by_role("button", name="Додати e4 у репертуар").click()
            expect(page.get_by_role("status").filter(has_text="e4 додано в репертуар")).to_be_visible()
            expect(tree.get_by_text("✓ репертуар")).to_be_visible()
            move(tree, "e4").click()
            move(tree, "e5").click()
            tree.get_by_role("button", name="Додати Nf3 у репертуар").click()
            expect(page.get_by_text("Ваш хід у репертуарі: Nf3")).to_be_visible()
            print("PASS repertoire moves added from the tree (1.e4, 2.Nf3)")

            # Drill: answer the first position correctly, the second one wrongly.
            page.get_by_role("button", name="Репертуар").first.click()
            expect(page.get_by_test_id("rep-due")).to_contain_text("До повторення: 2 з 2")
            page.get_by_role("button", name="Тренувати").click()
            expect(page.locator(".rep-prompt")).to_be_visible()
            line = page.locator(".rep-line").inner_text()
            if line == "Початкова позиція":
                square(page, "e2").click()
                square(page, "e4").click()
                expected_ok = True
            else:
                square(page, "d2").click()
                square(page, "d4").click()
                expected_ok = False
            result = page.locator(".rep-result")
            expect(result).to_contain_text("Правильно" if expected_ok else "у репертуарі Nf3")
            page.get_by_role("button", name="Далі").click()
            expect(page.locator(".rep-prompt")).to_be_visible()
            if expected_ok:
                square(page, "d2").click()
                square(page, "d4").click()
                expect(page.locator(".rep-result")).to_contain_text("у репертуарі Nf3")
            else:
                square(page, "e2").click()
                square(page, "e4").click()
                expect(page.locator(".rep-result")).to_contain_text("Правильно")
            page.get_by_role("button", name="Далі").click()
            expect(page.get_by_test_id("rep-due")).to_contain_text("Сесію завершено")
            expect(page.get_by_test_id("rep-list-w")).to_contain_text("помилка")
            print("PASS SM-2 drill: one correct, one wrong answer, session finished")

            page.set_viewport_size({"width": 390, "height": 844})
            page.wait_for_timeout(200)
            assert overflow(page) == 0, f"overflow={overflow(page)} at 390px on the repertoire"
            page.set_viewport_size({"width": 1280, "height": 900})

            # Opponent scouting against a real public Lichess account.
            page.get_by_role("button", name="Дебюти").first.click()
            page.get_by_role("button", name="Суперник").click()
            page.get_by_label("Суперник на Lichess").fill("thibault")
            page.get_by_role("button", name="Підготуватися").click()
            scout = page.get_by_test_id("scout-openings")
            alert = page.get_by_role("alert")
            # Allow three 15 s Lichess attempts, backoff and PGN parsing.
            expect(scout.or_(alert)).to_be_visible(timeout=60000)
            if scout.is_visible():
                expect(scout.locator("caption")).to_contain_text("thibault білими")
                expect(page.get_by_test_id("opening-tree").locator("caption")).to_contain_text("Партії thibault")
                print(f"PASS opponent scouting: {scout.locator('caption').inner_text()!r}")
            else:
                print(f"SKIP opponent scouting, Lichess unavailable: {alert.inner_text()!r}")

            page.set_viewport_size({"width": 390, "height": 844})
            page.wait_for_timeout(200)
            assert overflow(page) == 0, f"overflow={overflow(page)} at 390px on scouting"
            print("PASS 390px overflow=0 on repertoire and scouting")
            assert not errors, errors
        finally:
            browser.close()


if __name__ == "__main__":
    run()
