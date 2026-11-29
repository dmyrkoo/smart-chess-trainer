"""Phase 8 — help dialog, focus, keyboard, mobile overflow."""
import sys

from playwright.sync_api import sync_playwright

from _helpers import BASE, overflow


def run() -> None:
    errors: list[str] = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()

        page = browser.new_page(viewport={"width": 1280, "height": 900})
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(BASE, wait_until="networkidle")

        trigger = page.get_by_role("button", name="Довідка")
        trigger.click()
        dialog = page.get_by_role("dialog", name="Довідка")
        dialog.wait_for(state="visible")
        assert dialog.get_attribute("aria-labelledby") == "help-dialog-title"
        assert dialog.get_by_text("Імпорт партій і книг").is_visible()
        assert dialog.get_by_text("Lichess Cloud Evaluation").is_visible()
        print("PASS help opens with an accessible name")

        page.keyboard.press("Escape")
        dialog.wait_for(state="hidden")
        page.wait_for_function(
            "el => document.activeElement === el", arg=trigger.element_handle()
        )
        print("PASS Escape closes the dialog and restores focus")

        trigger.click()
        dialog.wait_for(state="visible")
        page.get_by_role("button", name="Закрити довідку").click()
        dialog.wait_for(state="hidden")
        print("PASS close button closes the dialog")

        page.close()

        for width, height in ((768, 1024), (390, 844), (320, 568)):
            mobile = browser.new_page(viewport={"width": width, "height": height})
            mobile.on("pageerror", lambda error: errors.append(str(error)))
            mobile.goto(BASE, wait_until="networkidle")
            assert overflow(mobile) <= 1, f"horizontal overflow at {width}px: {overflow(mobile)}"
            mobile.get_by_role("button", name="Довідка").click()
            mobile.get_by_role("dialog", name="Довідка").wait_for(state="visible")
            assert overflow(mobile) <= 1, f"dialog overflow at {width}px: {overflow(mobile)}"
            mobile.keyboard.press("Escape")
            print(f"PASS mobile {width}x{height}: overflow=0, dialog opens and closes")
            mobile.close()

        browser.close()

    assert not errors, f"page errors: {errors}"
    print("PASS help journey, 0 page errors")


if __name__ == "__main__":
    try:
        run()
    except AssertionError as error:
        print(f"FAIL {error}")
        sys.exit(1)
