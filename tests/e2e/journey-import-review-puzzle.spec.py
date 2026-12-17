"""E2E journey: import game -> review moves -> verify puzzle trainer."""
import sys
from playwright.sync_api import sync_playwright
from _helpers import BASE, guest_session


def run() -> None:
    errors: list[str] = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        page.on("pageerror", lambda err: errors.append(str(err)))

        guest_session(page.context)
        page.goto(BASE, wait_until="networkidle")

        page.get_by_role("button", name="Імпорт", exact=True).click()
        # 2...Nf6?? misses 2...Bxg4: a puzzle with a unique answer. (Fool's-mate
        # blunders like 2.g4?? have many equally good answers and are rejected.)
        page.locator("textarea").first.fill(
            '[Event "E2E Journey"]\n[White "W"]\n[Black "B"]\n[Result "*"]\n\n1. e4 d5 2. Qg4 Nf6 *'
        )
        page.locator("main button.btn-primary").first.click()

        page.get_by_role("button", name="Мої партії", exact=True).click()
        page.get_by_text("Партія #").first.wait_for(state="visible", timeout=15_000)
        page.wait_for_function("() => !document.body.innerText.includes('Аналізуємо…')", timeout=30_000)
        print("PASS game imported and analyzed")

        page.get_by_text("Партія #").first.click()
        page.locator(".current-move-san").wait_for(state="visible")
        page.keyboard.press("ArrowRight")
        print("PASS game review opened and navigated")

        page.get_by_role("button", name="Вправи", exact=True).click()
        page.locator('[aria-label^="a1"]').first.wait_for(state="visible", timeout=15_000)
        print("PASS puzzle trainer opened with generated puzzle")

        browser.close()
    assert not errors, f"page errors: {errors}"
    print("PASS full import->review->puzzle journey, 0 page errors")


if __name__ == "__main__":
    try:
        run()
    except AssertionError as err:
        print(f"FAIL {err}")
        sys.exit(1)
