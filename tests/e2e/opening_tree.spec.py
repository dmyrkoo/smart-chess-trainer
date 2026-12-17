"""Opening tree over the player's own games (Zobrist-64 transpositions) + chessdb.cn column."""
import re
from playwright.sync_api import expect, sync_playwright

from _helpers import BASE, guest_session, overflow, wait_for_game

GAMES = [
    '[Result "1-0"]\n\n1. Nf3 Nf6 2. g3 d5 3. Bg2 1-0',
    '[Result "0-1"]\n\n1. g3 Nf6 2. Nf3 e6 0-1',
]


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
            for pgn in GAMES:
                response = page.context.request.post(
                    f"{BASE}/api/games/import",
                    data={"pgn": pgn, "color": "w"},
                    headers={"Origin": BASE, "Content-Type": "application/json"},
                )
                assert response.ok, response.text()
                wait_for_game(page.context, response.json()["id"])

            page.goto(BASE, wait_until="networkidle")
            page.get_by_role("button", name="Дебюти").click()
            tree = page.get_by_test_id("opening-tree")
            expect(move(tree, "Nf3")).to_be_visible()
            expect(move(tree, "g3")).to_be_visible()

            # 1.Nf3 Nf6 2.g3 — the second game reached the same position via 1.g3 Nf6 2.Nf3.
            move(tree, "Nf3").click()
            move(tree, "Nf6").click()
            move(tree, "g3").click()
            expect(tree.locator("caption")).to_contain_text("Мої партії (2)")
            expect(move(tree, "d5")).to_be_visible()
            expect(move(tree, "e6")).to_be_visible()
            print("PASS transposed games merge into one position (2 games, d5 + e6)")

            cloud = page.get_by_test_id("opening-cloud")
            expect(cloud.locator("tbody tr").first).not_to_contain_text("Завантаження", timeout=15000)
            print(f"PASS chessdb.cn column settled: {cloud.locator('tbody tr').first.inner_text()!r}")

            masters = page.get_by_test_id("opening-masters")
            expect(masters).not_to_contain_text("Завантаження", timeout=20000)
            heading = masters.get_by_role("heading").first.inner_text()
            print(f"PASS masters block settled: {heading[:70]!r}, novelties shown: {page.get_by_test_id('novelties').count()}")

            page.get_by_role("button", name="На початок").click()
            expect(page.get_by_role("navigation", name="Поточна лінія")).to_contain_text("Початкова позиція")
            page.get_by_role("button", name="Чорними").click()
            expect(tree).to_contain_text("цієї позиції немає")
            print("PASS colour filter and reset")

            # A network failure must keep the current line and allow a retry.
            page.route("**/api/openings/tree?*", lambda route: route.abort(), times=1)
            page.route("**/api/openings/cloud?*", lambda route: route.fulfill(json={
                "available": True, "moves": [{"san": "Nf3", "uci": "g1f3", "score_cp": 1}],
            }))
            page.get_by_role("button", name="Білими").click()
            expect(page.get_by_role("alert")).to_contain_text("Немає зв’язку")
            page.get_by_role("button", name="Спробувати ще раз").click()
            expect(move(tree, "Nf3")).to_be_visible()
            expect(cloud).to_contain_text("+0,01")
            expect(page.get_by_role("alert")).to_have_count(0)
            print("PASS opening tree retry and decimal comma")

            page.set_viewport_size({"width": 390, "height": 844})
            page.wait_for_timeout(200)
            assert overflow(page) == 0, f"overflow={overflow(page)} at 390px"
            print("PASS 390px overflow=0 on the opening tree")
            assert not errors, errors
        finally:
            browser.close()


if __name__ == "__main__":
    run()
