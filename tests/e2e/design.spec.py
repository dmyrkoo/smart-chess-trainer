"""Capture every SCT panel at the four coursework review sizes."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from _helpers import BASE, demo_session, import_game, overflow

OUT = Path("test-results/design")
PANELS = {"import": "Імпорт", "games": "Мої партії", "review": "Мої партії",
          "fen": "Аналіз FEN", "puzzles": "Вправи", "trainer": "Прогрес учнів", "help": "Довідка"}


def run():
    screens = OUT / "screens"
    screens.mkdir(parents=True, exist_ok=True)
    rows = []
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page()
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
        demo_session(page.context, "trainer")
        import_game(page.context, "1. d4 d5 2. c4 e6")
        for width, height in ((1280,900),(768,1024),(390,844),(320,568)):
            page.set_viewport_size({"width": width, "height": height})
            for panel, label in PANELS.items():
                page.goto(BASE, wait_until="networkidle")
                page.get_by_role("button", name=label, exact=True).click()
                if panel == "review":
                    page.get_by_text("Партія #").first.click()
                    page.locator(".current-move-san").wait_for()
                page.wait_for_load_state("networkidle")
                delta = overflow(page)
                buttons = page.locator("dialog[open] button" if panel=="help" else "main button").evaluate_all("""els => els.map(e=>e.getBoundingClientRect()).filter(b=>b.width&&b.height).map(b=>[b.width,b.height,b.left,b.right])""")
                small = sum(min(b[:2])<44 for b in buttons) if width<=390 else 0
                outside = sum(b[2]<-1 or b[3]>width+1 for b in buttons)
                path = f"{panel}-{width}.png"
                page.screenshot(path=screens/path, full_page=True)
                rows.append((panel,width,delta,small,outside,path))
                if panel=="review" and width==1280:
                    for theme in (1,2):
                        page.get_by_role("button",name="Змінити кольори дошки").click()
                        page.screenshot(path=screens/f"review-theme-{theme}.png",full_page=True)
        page.goto(BASE, wait_until="networkidle")
        page.get_by_role("button",name="Аналіз FEN").click()
        page.get_by_placeholder("Введіть FEN позиції...").fill("8/8/8/8/8/4k3/8/4K3 w - - 0 1")
        pending = []
        page.route("**/api/positions/analyze", lambda route: pending.append(route))
        submit = page.get_by_role("button",name="Оцінити")
        submit.click()
        page.wait_for_timeout(150)
        assert pending and submit.is_disabled()
        page.screenshot(path=screens/"fen-loading.png",full_page=True)
        pending[0].fulfill(status=200, content_type="application/json",body="invalid JSON")
        page.locator(".alert-error").wait_for()
        assert submit.is_enabled()
        page.screenshot(path=screens/"fen-error.png",full_page=True)
        browser.close()
    lines = ["# Адаптивність інтерфейсу","","| Панель | Ширина | Переповнення | Кнопки <44 px | Кнопки поза екраном | Знімок |","|---|---:|---:|---:|---:|---|"]
    for panel,width,delta,small,outside,path in rows:
        lines.append(f"| {panel} | {width} | {delta} | {small} | {outside} | [PNG](screens/{path}) |")
    lines.append(f"\nПомилки сторінки та консолі: {errors}")
    (OUT/"design-checklist.md").write_text("\n".join(lines)+"\n",encoding="utf-8")
    print("panels",len(rows),"screens",len(list(screens.glob("*.png"))),"max overflow",max(r[2] for r in rows),"outside",sum(r[4] for r in rows),"errors",errors)
    assert not errors and all(r[2]==0 and r[4]==0 for r in rows)
if __name__ == "__main__":
    run()
