"""Keyboard and accessibility smoke on the normal Chromium UI."""
from pathlib import Path
import json, re
from playwright.sync_api import sync_playwright, expect
from _helpers import BASE, accept_trainer_requests, demo_session, import_game
from runpy import run_path
BOOK = run_path(str(Path(__file__).with_name("puzzle.spec.py")))["BOOK"]

def activate(page, target):
    for _ in range(300):
        if target.evaluate("e=>e===document.activeElement"):
            assert target.evaluate("e=>e.matches(':focus-visible') && getComputedStyle(e).outlineStyle!=='none'")
            page.keyboard.press("Enter")
            return
        page.keyboard.press("Tab")
    raise AssertionError("Tab could not reach " + str(target))

def run():
    with sync_playwright() as p:
        browser=p.chromium.launch()
        page=browser.new_page(reduced_motion="reduce")
        student_ctx=browser.new_context()
        student=demo_session(student_ctx,"player")
        demo_session(page.context,"trainer")
        import_game(page.context,"1. d4 d5 2. c4 e6")
        response=page.context.request.post(BASE+"/api/puzzles/import-book",data={"pgn":BOOK},headers={"Origin":BASE})
        assert response.ok
        page.goto(BASE,wait_until="networkidle")
        button=lambda name:page.get_by_role("button",name=name,exact=True)
        trigger=button("Довідка")
        activate(page,trigger)
        dialog=page.get_by_role("dialog",name="Довідка")
        for _ in range(4):
            page.keyboard.press("Tab")
            assert page.evaluate("document.activeElement===document.body || document.querySelector('dialog').contains(document.activeElement)")
        page.keyboard.press("Escape")
        expect(trigger).to_be_focused()
        trigger.click()
        page.mouse.click(2,2)
        expect(dialog).to_be_hidden()
        expect(trigger).to_be_focused()
        trigger.click()
        button("Закрити довідку").click()
        expect(trigger).to_be_focused()
        print("PASS dialog name, focus boundaries, Escape, backdrop, close, restore")
        activate(page,button("Мої партії"))
        page.get_by_text("Партія #").first.click()
        label=page.locator(".current-move-san")
        expect(label).to_contain_text("d4")
        for key, san in [("End","e6"),("Home","d4"),("ArrowRight","d5"),("ArrowLeft","d4"),("ArrowDown","e6"),("ArrowUp","d4")]:
            page.keyboard.press(key)
            expect(label).to_contain_text(san,timeout=2500)
        page.keyboard.press("Space")
        expect(label).to_contain_text("d5",timeout=2200)
        page.keyboard.press("Space")
        print("PASS review arrows, Home, End, Space autoplay")
        activate(page,button("Вправи"))
        activate(page,page.locator('[aria-label^="a1"]').first)
        activate(page,page.locator('[aria-label^="a8"]').first)
        expect(page.get_by_text("Блискуче!")).to_be_visible()
        activate(page,button("Прогрес учнів"))
        entry=page.get_by_placeholder("Введіть ідентифікатор учня…")
        entry.focus()
        page.keyboard.insert_text(student["id"])
        activate(page,button("Додати учня"))
        expect(page.get_by_text("Очікує підтвердження учня")).to_be_visible()
        assert accept_trainer_requests(student_ctx)==1
        activate(page,button("Вправи"))
        activate(page,button("Прогрес учнів"))
        activate(page,page.locator(".student-info").first)
        expect(page.get_by_role("heading",name=re.compile("Аналітика учня"))).to_be_visible()
        activate(page,button("30 днів"))
        page.on("dialog",lambda d:d.accept())
        activate(page,button("Відв’язати"))
        expect(page.get_by_text("Зв’язок з учнем завершено.")).to_be_visible()
        activate(page,button("Імпорт"))
        text=page.locator("textarea").first
        text.focus()
        page.keyboard.insert_text("1. e4 c5 2. Nf3")
        primary=page.locator("main button.btn-primary:enabled").first
        activate(page,primary)
        print("PASS keyboard puzzle submission, trainer link/period/unlink, import activation")
        assert page.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")
        for theme in range(3):
            print("theme",theme,page.locator("main h1").evaluate("e=>getComputedStyle(e).color"),page.locator("body").evaluate("e=>getComputedStyle(e).backgroundColor"))
            button("Змінити кольори дошки").click()
        print("PASS reduced-motion preference; inspected theme foregrounds")
        browser.close()
if __name__=='__main__': run()
