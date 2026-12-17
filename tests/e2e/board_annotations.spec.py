"""Phase 7 — right-click square highlights and right-drag arrows on the board."""
import os

from playwright.sync_api import expect, sync_playwright

from _helpers import BASE, guest_session, import_game, wait_for_game


def square_center(page, square: str):
    # Square buttons are labelled "<square>" or "<square> <piece>"; pick the exact square.
    locator = page.locator(f'.chess-board button.square[aria-label^="{square}"]').first
    b = locator.bounding_box()
    assert b, f"no box for {square}"
    return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2, b


def right_click(page, square: str, modifiers=None):
    x, y, _ = square_center(page, square)
    page.mouse.move(x, y)
    for key in modifiers or []:
        page.keyboard.down(key)
    page.mouse.down(button="right")
    page.mouse.up(button="right")
    for key in modifiers or []:
        page.keyboard.up(key)


def right_drag(page, src: str, dst: str):
    x1, y1, _ = square_center(page, src)
    x2, y2, _ = square_center(page, dst)
    page.mouse.move(x1, y1)
    page.mouse.down(button="right")
    page.mouse.move(x2, y2, steps=5)
    page.mouse.up(button="right")


def inside(box, x, y) -> bool:
    return box["x"] <= x <= box["x"] + box["width"] and box["y"] <= y <= box["y"] + box["height"]


def check_fen_panel(playwright):
    browser = playwright.chromium.launch()
    try:
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        errors: list[str] = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        guest_session(page.context)
        page.goto(BASE, wait_until="networkidle")
        page.get_by_role("button", name="Аналіз FEN").first.click()
        page.locator(".chess-board").wait_for(state="visible")

        hl = page.get_by_test_id("annotation-highlight-e4")
        right_click(page, "e4")
        expect(hl).to_be_visible()
        right_click(page, "e4")
        expect(hl).to_have_count(0)
        print("PASS right-click e4 toggles highlight on/off")

        arrow = page.get_by_test_id("annotation-arrow-e2-e4")
        right_drag(page, "e2", "e4")
        expect(arrow).to_have_count(1)
        right_drag(page, "e2", "e4")
        expect(arrow).to_have_count(0)
        print("PASS right-drag e2->e4 toggles arrow on/off")

        right_drag(page, "e2", "e4")
        right_click(page, "d5", ["Shift"])
        expect(page.get_by_test_id("annotation-highlight-d5")).to_have_attribute("stroke", "#882020")
        x, y, _ = square_center(page, "a3")
        page.mouse.click(x, y)
        expect(page.locator(".board-annotations-layer")).to_have_count(0)
        print("PASS Shift = red highlight; left-click clears all annotations")

        right_drag(page, "e2", "e4")
        page.get_by_role("button", name="Перевернути дошку").first.click()
        expect(arrow).to_have_count(1)
        _, _, e2 = square_center(page, "e2")
        _, _, e4 = square_center(page, "e4")
        board = page.locator(".chess-board").bounding_box()

        def to_page(attr_x, attr_y):
            return (
                board["x"] + float(arrow.get_attribute(attr_x)) / 800 * board["width"],
                board["y"] + float(arrow.get_attribute(attr_y)) / 800 * board["height"],
            )

        assert e2["y"] < e4["y"], "board did not flip (e2 should be above e4 for Black)"
        assert inside(e2, *to_page("x1", "y1")), "arrow start is not on e2 after flip"
        assert inside(e4, *to_page("x2", "y2")), "arrow head is not on e4 after flip"
        print("PASS arrow stays attached to e2/e4 after flipping the board")

        prevented = page.evaluate(
            """() => {
                const fire = (el) => { const ev = new MouseEvent('contextmenu', {bubbles: true, cancelable: true}); el.dispatchEvent(ev); return ev.defaultPrevented }
                return { board: fire(document.querySelector('.chess-board')), header: fire(document.querySelector('h1, h2')) }
            }"""
        )
        assert prevented == {"board": True, "header": False}, prevented
        print("PASS context menu suppressed on the board only")
        assert not errors, errors
    finally:
        browser.close()


def check_move_clears(playwright):
    browser = playwright.chromium.launch()
    try:
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        guest_session(page.context)
        summary = import_game(page.context, '[Event "annotations"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *')
        wait_for_game(page.context, summary["id"])
        page.goto(BASE, wait_until="networkidle")
        page.get_by_role("button", name="Мої партії").click()
        page.get_by_text("Партія #").first.click()
        page.locator(".chess-board").wait_for(state="visible")
        right_drag(page, "g1", "f3")
        right_click(page, "e5", ["Shift"])
        expect(page.get_by_test_id("annotation-arrow-g1-f3")).to_have_count(1)
        page.locator(".review-main-area").screenshot(
            path=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "docs", "images", "board_annotations.png")
        )
        page.get_by_role("button", name="Наступний хід").click()
        expect(page.locator(".board-annotations-layer")).to_have_count(0)
        print("PASS a move (position change) clears annotations")
    finally:
        browser.close()


def run() -> None:
    with sync_playwright() as playwright:
        check_fen_panel(playwright)
        check_move_clears(playwright)


if __name__ == "__main__":
    run()
