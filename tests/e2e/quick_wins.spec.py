"""Mistakes dashboard (spec §6.13) and annotated PGN export (spec §6.16)."""
from playwright.sync_api import expect, sync_playwright

from _helpers import BASE, guest_session, overflow, wait_for_game

PGN = '[White "Я"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#'


def run() -> None:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        try:
            page = browser.new_page(viewport={"width": 1280, "height": 900})
            errors: list[str] = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            guest_session(page.context)
            # Import as Black: in this miniature only Black blunders (3...Nf6?? 4.Qxf7#).
            response = page.context.request.post(
                f"{BASE}/api/games/import",
                data={"pgn": PGN, "color": "b"},
                headers={"Origin": BASE, "Content-Type": "application/json"},
            )
            assert response.ok, response.text()
            game = response.json()
            wait_for_game(page.context, game["id"])

            page.goto(BASE, wait_until="networkidle")
            page.get_by_role("button", name="Мої партії").click()
            card = page.get_by_test_id("mistake-stats")
            expect(card.get_by_role("heading", name="Мої помилки")).to_be_visible()
            expect(card.get_by_role("table", name="За стадією партії")).to_be_visible()
            expect(card.get_by_role("table", name="За дебютами (ECO)")).to_be_visible()
            blunders = int(card.locator(".mstat-tile-blunder .mstat-num").inner_text())
            assert blunders >= 1, f"expected Black's own blunder to be counted, got {blunders}"
            print(f"PASS mistakes dashboard renders (blunders={blunders}, phase + ECO tables)")

            page.get_by_text("Партія #").first.click()
            link = page.get_by_role("link", name="Експорт PGN з анотаціями")
            expect(link).to_be_visible()
            href = link.get_attribute("href")
            with page.expect_download() as download_info:
                link.click()
            download = download_info.value
            text = open(download.path(), encoding="utf-8").read()
            assert download.suggested_filename.endswith(".pgn"), download.suggested_filename
            assert '[Annotator "Smart Chess Trainer"]' in text and "[%eval" in text, text[:300]
            print(f"PASS export link {href} downloads {download.suggested_filename} with annotations")

            page.set_viewport_size({"width": 390, "height": 844})
            page.get_by_role("button", name="Назад").first.click() if page.get_by_role("button", name="Назад").count() else None
            page.get_by_role("button", name="Мої партії").first.click()
            expect(page.get_by_test_id("mistake-stats")).to_be_visible()
            assert overflow(page) == 0, f"overflow={overflow(page)} at 390px"
            print("PASS 390px overflow=0 with the dashboard")
            assert not errors, errors
        finally:
            browser.close()


if __name__ == "__main__":
    run()
