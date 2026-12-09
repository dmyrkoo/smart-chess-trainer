"""Phase 7b/10 — player imports a puzzle book and solves its first puzzle in the UI."""
import sys

from playwright.sync_api import sync_playwright

from _helpers import BASE, guest_session

BOOK = """[Event "Мат у 1: тест E2E"]
[SetUp "1"]
[FEN "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1"]
[Theme "back-rank"]
[Level "1"]

1. Ra8#"""


def run() -> None:
    errors: list[str] = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        page.on("pageerror", lambda error: errors.append(str(error)))

        guest_session(page.context)
        response = page.context.request.post(
            f"{BASE}/api/puzzles/import-book",
            data={"pgn": BOOK},
            headers={"Origin": BASE, "Content-Type": "application/json"},
        )
        assert response.ok, f"book import failed: {response.status} {response.text()}"
        payload = response.json()
        assert payload["imported_count"] == 1, payload
        print("PASS player imports a one-puzzle book")

        page.goto(BASE, wait_until="networkidle")
        page.get_by_role("button", name="Вправи").click()
        page.get_by_text("Мат у 1: тест E2E").wait_for(state="visible")
        print("PASS book puzzle is listed in the trainer")

        page.locator('[aria-label^="a1"]').click()
        page.locator('[aria-label^="a8"]').click()
        page.get_by_text("Блискуче!").wait_for(state="visible")
        print("PASS correct move is accepted and rated")

        page.close()
        browser.close()

    assert not errors, f"page errors: {errors}"
    print("PASS puzzle journey, 0 page errors")


if __name__ == "__main__":
    try:
        run()
    except AssertionError as error:
        print(f"FAIL {error}")
        sys.exit(1)
