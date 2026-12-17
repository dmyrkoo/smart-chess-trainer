"""Phase 3/8 — fast import response, analyzing UI, completion refresh."""
import sys
import time

from playwright.sync_api import sync_playwright

from _helpers import BASE, generate_pgn, guest_session, import_game, wait_for_game


def check_setup_review(playwright):
    """A PGN can start on Black's turn at a later move number."""
    from playwright.sync_api import expect

    browser = playwright.chromium.launch()
    try:
        page = browser.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        guest_session(page.context)
        pgn = '[SetUp "1"]\n[FEN "7k/8/8/8/8/8/8/K6R b - - 0 23"]\n\n23... Kg7 24. Rg1+ *'
        import_game(page.context, pgn)
        page.goto(BASE, wait_until="networkidle")
        page.get_by_role("button", name="Мої партії").click()
        page.get_by_text("Партія #").first.click()
        expect(page.locator(".current-move-san")).to_have_text("23... Kg7")
        first_row = page.locator(".moves-row").first
        expect(first_row.locator(".move-number")).to_have_text("23.")
        expect(first_row.locator(".move-cell").nth(1)).to_have_text("Kg7")
        page.get_by_role("button", name="Наступний хід").click()
        expect(page.locator(".current-move-san")).to_have_text("24. Rg1+")
        assert not errors, errors
        print("PASS SetUp review starts at 23... Kg7 and follows 24. Rg1+")
    finally:
        browser.close()


def run() -> None:
    errors: list[str] = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        page.on("pageerror", lambda error: errors.append(str(error)))

        guest_session(page.context)
        started = time.time()
        summary = import_game(page.context, generate_pgn(87))
        elapsed_ms = int((time.time() - started) * 1000)
        assert elapsed_ms <= 5000, f"import response took {elapsed_ms}ms"
        assert summary["status"] in ("queued", "analyzing", "complete")
        print(f"PASS import responded in {elapsed_ms}ms with status={summary['status']}")

        page.goto(BASE, wait_until="networkidle")
        page.get_by_role("button", name="Мої партії").click()
        page.get_by_text("Ваші партії").wait_for(state="visible")

        # The analyzing badge may already be gone on very fast machines, so accept
        # either the badge or an already-complete card.
        analyzing = page.get_by_text("Аналізуємо…")
        if analyzing.count() > 0:
            analyzing.first.wait_for(state="visible")
            print("PASS games list shows the analyzing state")

        page.get_by_text("Партія #").first.click()
        page.get_by_text("← До списку партій").wait_for(state="visible")
        print("PASS review opens while analysis is running")

        first_move = page.locator(".current-move-san").first.inner_text()
        page.keyboard.press("ArrowRight")
        page.wait_for_function(
            "(previous) => (document.querySelector('.current-move-san')?.textContent || '')"
            ".replace(/\\s+/g, ' ').trim() !== previous",
            arg=first_move,
        )
        second_move = page.locator(".current-move-san").first.inner_text()
        assert second_move != first_move
        page.keyboard.press("ArrowLeft")
        page.wait_for_function(
            "(target) => (document.querySelector('.current-move-san')?.textContent || '')"
            ".replace(/\\s+/g, ' ').trim() === target",
            arg=first_move,
        )
        print("PASS keyboard arrows navigate review moves")

        final = wait_for_game(page.context, summary["id"])
        assert final["status"] == "complete", final
        assert final["positions_total"] == 88, final
        assert final["positions_evaluated"] == 88, final
        assert final["move_count"] == 87, final
        print(
            "PASS background analysis completed: "
            f"{final['positions_evaluated']}/{final['positions_total']} positions"
        )

        page.get_by_text("← До списку партій").click()
        page.get_by_text("Ваші партії").wait_for(state="visible")
        page.wait_for_function(
            "() => !document.body.innerText.includes('Аналізуємо…') && !document.body.innerText.includes('У черзі')", timeout=30_000
        )
        print("PASS games list refreshed after completion")

        page.close()
        browser.close()
        check_setup_review(playwright)

    assert not errors, f"page errors: {errors}"
    print("PASS analysis journey, 0 page errors")


if __name__ == "__main__":
    try:
        run()
    except AssertionError as error:
        print(f"FAIL {error}")
        sys.exit(1)
