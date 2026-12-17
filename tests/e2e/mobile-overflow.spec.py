"""E2E check: mobile 390px viewport has zero horizontal overflow across panels."""
import sys
from playwright.sync_api import sync_playwright
from _helpers import BASE, guest_session, import_game, overflow

PANELS = ["Імпорт", "Мої партії", "Дебюти", "Репертуар", "Аналіз FEN", "Вправи", "Довідка"]


def run() -> None:
    errors: list[str] = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={"width": 390, "height": 844})
        page.on("pageerror", lambda err: errors.append(str(err)))

        guest_session(page.context)
        import_game(page.context, "1. d4 d5 2. c4 e6")
        page.goto(BASE, wait_until="networkidle")

        for label in PANELS:
            page.get_by_role("button", name=label, exact=True).click()
            page.wait_for_load_state("networkidle")
            delta = overflow(page)
            assert delta == 0, f"overflow {delta}px on panel {label} at 390px"
            print(f"PASS 390px overflow=0 on {label}")
            if label == "Довідка":
                page.keyboard.press("Escape")

        browser.close()
    assert not errors, f"page errors: {errors}"
    print("PASS mobile 390px overflow==0 across all panels, 0 page errors")


if __name__ == "__main__":
    try:
        run()
    except AssertionError as err:
        print(f"FAIL {err}")
        sys.exit(1)
