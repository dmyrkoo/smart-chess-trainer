"""Syzygy tablebase verdict in the FEN panel and the "what to train next" recommendations."""
from playwright.sync_api import expect, sync_playwright

from _helpers import BASE, guest_session, overflow, wait_for_game

LUCENA = "1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1"
# chess.com-style PGN: clocks, 3+2 time control; Black blunders 3...Nf6?? with 12 s left.
SCHOLARS = (
    '[White "opp"]\n[Black "Я"]\n[TimeControl "180+2"]\n[ECO "C20"]\n\n'
    '1. e4 {[%clk 0:03:01]} 1... e5 {[%clk 0:02:58]} 2. Bc4 {[%clk 0:03:00]} 2... Nc6 {[%clk 0:00:40]} '
    '3. Qh5 {[%clk 0:02:59]} 3... Nf6 {[%clk 0:00:12]} 4. Qxf7# {[%clk 0:02:58]} 1-0'
)


def run() -> None:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        try:
            page = browser.new_page(viewport={"width": 1280, "height": 900})
            errors: list[str] = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            guest_session(page.context)

            # Tablebase: the Lucena position is an exact win for White.
            page.goto(BASE, wait_until="networkidle")
            page.get_by_role("button", name="Аналіз FEN").first.click()
            fen_input = page.get_by_label("Позиція FEN")
            fen_input.fill(LUCENA)
            fen_input.press("Enter")
            tb = page.get_by_test_id("tablebase-result")
            alert = page.get_by_role("alert")
            expect(tb.or_(alert).or_(page.get_by_text("Глибина аналізу"))).to_be_visible(timeout=20000)
            if tb.is_visible():
                expect(tb).to_contain_text("Виграш білих")
                expect(tb).to_contain_text("Syzygy")
                print(f"PASS tablebase verdict: {tb.inner_text()!r}")
            else:
                print("SKIP tablebase verdict: tablebase.lichess.org unavailable, fallback eval shown")

            # Recommendations under the mistakes dashboard (Black blunders in this miniature).
            response = page.context.request.post(
                f"{BASE}/api/games/import",
                data={"pgn": SCHOLARS, "color": "b"},
                headers={"Origin": BASE, "Content-Type": "application/json"},
            )
            assert response.ok, response.text()
            wait_for_game(page.context, response.json()["id"])
            page.get_by_role("button", name="Мої партії").first.click()
            recs = page.get_by_test_id("recommendations")
            expect(recs.get_by_role("heading", name="Що тренувати далі")).to_be_visible()
            expect(recs.locator("li").first).to_be_visible()
            clock = page.get_by_test_id("time-trouble")
            expect(clock).to_contain_text("У цейтноті")
            print("PASS time-trouble tile shown for a clocked game")
            themes = page.get_by_test_id("theme-stats")
            expect(themes.get_by_role("rowheader", name="Мат", exact=True)).to_be_visible()
            print("PASS theme table lists the allowed mate (3...Nf6?? 4.Qxf7#)")
            for_you = page.get_by_test_id("for-you")
            expect(for_you.get_by_role("list", name="Вектор профілю")).to_be_visible()
            expect(for_you.get_by_test_id("rec-metrics")).to_contain_text("різноманітність")
            print("PASS content-based recommender card: profile vector + quality metrics")
            print(f"PASS recommendations rendered: {recs.locator('li b').all_inner_texts()!r}")

            page.set_viewport_size({"width": 390, "height": 844})
            page.wait_for_timeout(200)
            assert overflow(page) == 0, f"overflow={overflow(page)} at 390px with recommendations"
            page.set_viewport_size({"width": 1280, "height": 900})

            recs.get_by_role("button", name="До вправ").click()
            expect(page.get_by_role("heading", name="Вправи").first).to_be_visible()
            print("PASS recommendation button opens the puzzles panel; 390px overflow=0")
            assert not errors, errors
        finally:
            browser.close()


if __name__ == "__main__":
    run()
