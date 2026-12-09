"""E2E tests for P1 features: Admin Audit UI, Mistake Explanations, Multi-move Puzzles, and WCAG/overflow."""
from playwright.sync_api import sync_playwright, expect
from _helpers import BASE, demo_session, import_game, wait_for_game, overflow

SCHOLARS = "1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#"
MULTI_BOOK = "\n".join([
    '[Event "Multi-move E2E"]',
    '[SetUp "1"]',
    '[FEN "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"]',
    "",
    "1. e4 e5 2. Nf3 *",
])


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch()

        # 1. Player must NOT see Admin Audit tab
        player_page = browser.new_page(viewport={"width": 1280, "height": 800})
        demo_session(player_page.context, "player")
        player_page.goto(BASE, wait_until="networkidle")
        expect(player_page.get_by_role("button", name="Аудит безпеки")).to_be_hidden()

        # 2. Admin sees Audit UI, table loads, CSV works, 0 overflow on desktop & mobile
        admin_page = browser.new_page(viewport={"width": 1280, "height": 800})
        # Trigger a 403 denial first so audit log has at least 1 row
        player_page.context.request.get(f"{BASE}/api/admin/audit-log", headers={"Origin": BASE})
        demo_session(admin_page.context, "admin")
        admin_page.goto(BASE, wait_until="networkidle")
        audit_btn = admin_page.get_by_role("button", name="Аудит безпеки")
        expect(audit_btn).to_be_visible()
        audit_btn.click()
        expect(admin_page.get_by_text("Журнал безпеки (останні 100 відмов)")).to_be_visible()
        expect(admin_page.get_by_label("Системні метрики")).to_be_visible()
        expect(admin_page.get_by_text("admin_role_required").first).to_be_visible()
        assert overflow(admin_page) == 0, f"desktop audit overflow: {overflow(admin_page)}"

        admin_page.set_viewport_size({"width": 390, "height": 844})
        assert overflow(admin_page) == 0, f"mobile audit overflow: {overflow(admin_page)}"

        csv_res = admin_page.context.request.get(f"{BASE}/api/admin/audit-log?limit=100&format=csv", headers={"Origin": BASE})
        assert csv_res.ok and "text/csv" in csv_res.headers.get("content-type", "")
        print("PASS Admin Audit UI + RBAC + CSV + overflow=0")

        # 3. Mistake explanation in GameReviewPanel
        game = import_game(admin_page.context, SCHOLARS)
        wait_for_game(admin_page.context, game["id"])
        admin_page.set_viewport_size({"width": 1280, "height": 800})
        admin_page.get_by_role("button", name="Мої партії").click()
        admin_page.get_by_text("Партія #").first.click()
        # Click on Nf6 (blunder) in moves list
        admin_page.locator(".move-cell", has_text="Nf6").first.click()
        expect(admin_page.get_by_text("втрата", exact=False).first).to_be_visible()
        print("PASS Mistake explanation visible in GameReviewPanel")

        # 3b. Delete game in GamesListPanel
        admin_page.get_by_role("button", name="← До списку партій").click()
        del_btn = admin_page.get_by_role("button", name="Видалити").first
        expect(del_btn).to_be_visible()
        del_btn.click()
        expect(admin_page.get_by_text("Немає імпортованих партій")).to_be_visible()
        print("PASS Delete game in GamesListPanel")

        # 4. Multi-move puzzle in PuzzlesPanel (fresh user so only MULTI_BOOK is due)
        puzzle_page = browser.new_page(viewport={"width": 1280, "height": 800})
        demo_session(puzzle_page.context, "player")
        book_res = puzzle_page.context.request.post(
            f"{BASE}/api/puzzles/import-book",
            data={"pgn": MULTI_BOOK},
            headers={"Origin": BASE, "Content-Type": "application/json"},
        )
        assert book_res.ok
        puzzle_page.goto(BASE, wait_until="networkidle")
        puzzle_page.get_by_role("button", name="Вправи").click()
        expect(puzzle_page.locator('[aria-label^="e2"]').first).to_be_visible()
        puzzle_page.locator('[aria-label^="e2"]').first.click()
        puzzle_page.locator('[aria-label^="e4"]').first.click()
        expect(puzzle_page.get_by_text("Хід суперника виконано", exact=False)).to_be_visible()
        puzzle_page.locator('[aria-label^="g1"]').first.click()
        puzzle_page.locator('[aria-label^="f3"]').first.click()
        expect(puzzle_page.get_by_text("Блискуче!")).to_be_visible()
        print("PASS Multi-move puzzle flow")

        browser.close()


if __name__ == "__main__":
    run()
