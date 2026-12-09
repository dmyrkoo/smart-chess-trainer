"""Trainer assignments: the trainer sees the student's weakness profile and assigns a theme task;
the student sees it in Puzzles and opens the puzzles of that theme."""
import re

from playwright.sync_api import expect, sync_playwright

from _helpers import BASE, accept_trainer_requests, demo_session, overflow, wait_for_game


def run() -> None:
    errors: list[str] = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        student_ctx = browser.new_context(viewport={"width": 1280, "height": 900})
        student = demo_session(student_ctx, "player")
        # 2...Nf6?? misses 2...Bxg4: one hanging-piece puzzle for the student.
        imported = student_ctx.request.post(
            f"{BASE}/api/games/import",
            data={"pgn": "1. e4 d5 2. Qg4 Nf6", "color": "b"},
            headers={"Origin": BASE, "Content-Type": "application/json"},
        )
        assert imported.ok, imported.text()
        wait_for_game(student_ctx, imported.json()["id"])

        trainer_ctx = browser.new_context(viewport={"width": 1280, "height": 900})
        demo_session(trainer_ctx, "trainer")
        link = trainer_ctx.request.post(
            f"{BASE}/api/trainer/students",
            data={"student_id": student["id"]},
            headers={"Origin": BASE, "Content-Type": "application/json"},
        )
        assert link.status == 201, link.text()
        assert accept_trainer_requests(student_ctx) == 1  # A1-01: student confirms the link

        page = trainer_ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(BASE, wait_until="networkidle")
        page.get_by_role("button", name="Прогрес учнів").click()
        page.locator(".student-item").filter(has_text=student["name"]).first.click()
        box = page.get_by_test_id("student-assignments")
        expect(box.get_by_role("list", name="Вектор профілю учня")).to_contain_text("Незахищена фігура")
        theme = box.get_by_label("Тема вправ")
        expect(theme).to_have_value("hanging")  # preselected weakest motif
        box.get_by_label("Вправ", exact=True).fill("1")
        box.get_by_label("Коментар учню").fill("Шукайте незахищені фігури")
        box.get_by_role("button", name="Призначити").click()
        expect(box.get_by_role("status")).to_contain_text("Завдання призначено")
        expect(box.get_by_role("table", name=re.compile("Завдання"))).to_contain_text("0 / 1")
        print("PASS trainer sees the student's profile and assigns a theme task")

        spage = student_ctx.new_page()
        spage.on("pageerror", lambda e: errors.append(str(e)))
        spage.goto(BASE, wait_until="networkidle")
        spage.get_by_role("button", name="Вправи").first.click()
        mine = spage.get_by_test_id("my-assignments")
        expect(mine).to_contain_text("Незахищена фігура")
        expect(mine).to_contain_text("Шукайте незахищені фігури")
        mine.get_by_role("button", name="Розв’язувати").click()
        expect(spage.get_by_role("button", name=re.compile("Прибрати фільтр теми"))).to_be_visible()
        print("PASS student sees the task and opens its theme in Puzzles")

        spage.set_viewport_size({"width": 390, "height": 844})
        spage.wait_for_timeout(200)
        assert overflow(spage) == 0, f"overflow={overflow(spage)} at 390px"
        page.set_viewport_size({"width": 390, "height": 844})
        page.wait_for_timeout(200)
        assert overflow(page) == 0, f"overflow={overflow(page)} at 390px (trainer)"
        print("PASS 390px overflow=0 for trainer and student views")
        browser.close()
    assert not errors, errors


if __name__ == "__main__":
    run()
