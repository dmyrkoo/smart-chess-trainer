"""Browser contract for the English demo and persistent language choice."""
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from _helpers import BASE, demo_session, wait_for_game


DEMO_GAME = "1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qd1 *"
ROOT = Path(__file__).resolve().parents[2]
BOOK = ROOT / "docs" / "LICHESS_DEMO_2.pgn"
if not BOOK.exists():
    BOOK = ROOT / "demo" / "lichess-mate-in-one.pgn"


def solve(page, start, end):
    page.locator(f'[aria-label^="{start}"]').first.click()
    page.locator(f'[aria-label^="{end}"]').first.click()
    expect(page.get_by_text("Correct move!", exact=True)).to_be_visible()


with sync_playwright() as playwright:
    browser = playwright.chromium.launch()
    context = browser.new_context(viewport={"width": 1280, "height": 900})
    demo_session(context, "player")
    page = context.new_page()
    page.goto(BASE, wait_until="networkidle")
    expect(page.get_by_role("button", name="Імпорт", exact=True)).to_be_visible()
    page.get_by_role("combobox", name="Language / Мова").select_option("en")
    expect(page.locator("html")).to_have_attribute("lang", "en")
    page.reload(wait_until="networkidle")
    expect(page.get_by_role("button", name="Import", exact=True)).to_be_visible()

    page.locator("textarea").first.fill(DEMO_GAME)
    page.get_by_role("button", name="White", exact=False).first.click()
    with page.expect_response(lambda response: response.url.endswith("/api/games/import")) as result:
        page.get_by_role("button", name="Import and analyse").click()
    game_id = result.value.json()["id"]
    assert wait_for_game(context, game_id)["status"] == "complete"
    page.get_by_role("button", name="Go to end", exact=True).click()
    expect(page.get_by_role("button", name="Previous move", exact=True)).to_be_visible()
    expect(page.get_by_text("Blunder", exact=True)).to_be_visible()
    page.get_by_role("button", name="Exercises", exact=True).click()
    solve(page, "h5", "f7")

    page.get_by_role("button", name="Import", exact=True).click()
    page.get_by_role("tab", name="Puzzle book (PGN)", exact=True).click()
    page.locator("textarea").first.fill(BOOK.read_text(encoding="utf-8"))
    with page.expect_response(lambda response: response.url.endswith("/api/puzzles/import-book")) as book:
        page.get_by_role("button", name="Import puzzle book", exact=True).click()
    assert book.value.json()["imported_count"] == 2
    page.get_by_role("button", name="From books", exact=True).click()
    solved = set()
    for _ in range(2):
        expect(page.locator('[aria-label^="a1"]').first).to_be_visible()
        if page.get_by_text("00QY3", exact=False).first.is_visible():
            solved.add("00QY3")
            solve(page, "h3", "f1")
        else:
            expect(page.get_by_text("00Qpu", exact=False).first).to_be_visible()
            solved.add("00Qpu")
            solve(page, "e1", "c1")
        page.get_by_role("button", name="Good", exact=False).click()
        next_button = page.get_by_role("button", name="Next exercise", exact=True)
        if next_button.is_visible():
            next_button.click()
    assert solved == {"00QY3", "00Qpu"}
    page.get_by_role("combobox", name="Language / Мова").select_option("uk")
    expect(page.locator("html")).to_have_attribute("lang", "uk")
    expect(page.get_by_role("button", name="Вправи", exact=True)).to_be_visible()
    browser.close()

print("PASS English demo, locale persistence, and two puzzles")
