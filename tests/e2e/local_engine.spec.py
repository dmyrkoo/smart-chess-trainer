"""Phase 2 — opt-in in-browser Stockfish (Web Worker) with zero server load."""
import re

from playwright.sync_api import expect, sync_playwright

from _helpers import BASE, guest_session

# White to move, mate in 1 (Qxf7#).
MATE_FEN = "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4"


def open_fen_panel(page):
    page.goto(BASE, wait_until="networkidle")
    page.get_by_role("button", name="Аналіз FEN").first.click()
    return page.get_by_role("checkbox", name="Локальний рушій (Stockfish у браузері)")


def analyse(page, fen: str):
    field = page.get_by_label("Позиція FEN")
    field.fill(fen)
    page.get_by_role("button", name="Оцінити").click()


def check_local_analysis(playwright):
    browser = playwright.chromium.launch()
    try:
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        console_errors: list[str] = []
        page.on("pageerror", lambda error: console_errors.append(str(error)))
        guest_session(page.context)

        toggle = open_fen_panel(page)
        expect(toggle).not_to_be_checked()
        toggle.check()
        page.reload(wait_until="networkidle")
        toggle = open_fen_panel(page)
        expect(toggle).to_be_checked()
        print("PASS toggle defaults off and persists across reload (localStorage sct.localEngine)")

        api_requests: list[str] = []
        engine_requests: list[str] = []

        def on_request(request):
            if "/api/" in request.url:
                api_requests.append(request.url)
            if "/engine/" in request.url:
                engine_requests.append(request.url)

        page.on("request", on_request)
        analyse(page, MATE_FEN)
        source = page.get_by_text("Stockfish (локально, у браузері)")
        expect(source).to_be_visible(timeout=30000)
        depth_text = page.locator(".eval-metric-box").nth(2).locator(".box-val").inner_text()
        depth = int(re.search(r"\d+", depth_text).group(0))
        best = page.locator(".eval-metric-box").nth(1).locator(".box-val").inner_text().strip()
        page.remove_listener("request", on_request)
        assert depth >= 14, f"depth {depth} < 14"
        assert best == "h5f7", f"unexpected best move {best}"
        assert api_requests == [], f"server calls during local analysis: {api_requests}"
        print(f"PASS local analysis depth={depth} best={best}; /api/ requests=0, engine asset requests={len(engine_requests)}")

        toggle.uncheck()
        server_calls: list[str] = []
        page.on("request", lambda r: server_calls.append(r.url) if "/api/positions/analyze" in r.url else None)
        analyse(page, MATE_FEN)
        expect(page.get_by_text("Stockfish (локально, у браузері)")).to_have_count(0, timeout=15000)
        assert server_calls, "server path was not used with the toggle off"
        print("PASS toggle off -> server /api/positions/analyze used again")
        assert not console_errors, console_errors
    finally:
        browser.close()


def check_failure_fallback(playwright):
    browser = playwright.chromium.launch()
    try:
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        console_errors: list[str] = []
        page.on("pageerror", lambda error: console_errors.append(str(error)))
        guest_session(page.context)
        page.route("**/engine/stockfish.wasm", lambda route: route.fulfill(status=404, body="missing"))
        page.route("**/engine/stockfish.js", lambda route: route.fulfill(status=404, body="missing"))
        toggle = open_fen_panel(page)
        toggle.check()
        analyse(page, MATE_FEN)
        expect(page.get_by_text("Локальний рушій недоступний — використано серверний аналіз.")).to_be_visible(timeout=30000)
        expect(page.get_by_text("Результат оцінки")).to_be_visible(timeout=30000)
        assert not console_errors, console_errors
        print("PASS engine 404 -> Ukrainian fallback notice + server eval rendered, 0 page errors")
    finally:
        browser.close()


def run() -> None:
    with sync_playwright() as playwright:
        check_local_analysis(playwright)
        check_failure_fallback(playwright)


if __name__ == "__main__":
    run()
