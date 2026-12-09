"""Phase 5 — trainer journey: link, progress, period filter, trend, unlink."""
import re
import sys

from playwright.sync_api import sync_playwright

from _helpers import BASE, demo_session


def run() -> None:
    errors: list[str] = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()

        student_context = browser.new_context()
        student = demo_session(student_context, "player")
        student_id = student["id"]

        page = browser.new_page(viewport={"width": 1280, "height": 900})
        page.on("pageerror", lambda error: errors.append(str(error)))
        demo_session(page.context, "trainer")
        page.goto(BASE, wait_until="networkidle")

        page.get_by_role("button", name="Прогрес учнів").click()
        page.get_by_role("heading", name=re.compile("Кабінет тренера")).wait_for(state="visible")
        print("PASS demo trainer opens the trainer cabinet")

        page.get_by_placeholder("Введіть ідентифікатор учня…").fill(student_id)
        page.get_by_role("button", name="Додати учня").click()
        page.get_by_text("Запит надіслано учню").wait_for(state="visible")
        page.locator(".student-item").filter(has_text=student["name"]).get_by_text("Очікує підтвердження учня").wait_for(state="visible")
        denied = page.context.request.get(f"{BASE}/api/trainer/students/{student_id}/progress")
        assert denied.status == 403, denied.status
        print("PASS trainer request stays pending and gives no access (A1-01)")

        spage = student_context.new_page()
        spage.on("pageerror", lambda error: errors.append(str(error)))
        spage.goto(BASE, wait_until="networkidle")
        spage.get_by_role("button", name="Вправи").first.click()
        card = spage.get_by_test_id("my-trainers")
        card.get_by_text(student_id).wait_for(state="visible")
        card.get_by_role("button", name="Прийняти").click()
        card.get_by_text("тепер бачить вашу статистику").wait_for(state="visible")
        card.get_by_role("button", name="Завершити зв’язок").wait_for(state="visible")
        spage.close()
        print("PASS student sees own id and accepts the trainer request")

        page.reload(wait_until="networkidle")
        page.get_by_role("button", name="Прогрес учнів").click()

        page.locator(".student-item").filter(has_text=student["name"]).first.click()
        page.get_by_role("heading", name=re.compile("Аналітика учня")).wait_for(state="visible")
        page.get_by_text("Середня точність").first.wait_for(state="visible")
        print("PASS progress card loads metrics")

        page.get_by_role("button", name="30 днів").click()
        trend = page.get_by_text(re.compile("Динаміка:")).first
        trend.wait_for(state="visible")
        assert "відс. пункт." in trend.inner_text()
        print("PASS period preset refreshes the honest trend")

        page.on("dialog", lambda dialog: dialog.accept())
        page.get_by_role("button", name="Відв’язати").click()
        page.get_by_text("Зв’язок з учнем завершено.").wait_for(state="visible")
        page.get_by_text("У вас ще немає закріплених учнів.").wait_for(state="visible")
        print("PASS unlink removes the active link")

        roles = page.get_by_role("combobox", name="Демо-роль")
        for value, trainer_visible in (("player", False), ("trainer", True), ("admin", True)):
            with page.expect_navigation(wait_until="networkidle"):
                roles.select_option(value)
            assert roles.input_value() == value
            assert page.get_by_role("button",name="Прогрес учнів").is_visible() == trainer_visible
        print("PASS local player/trainer/admin role switch and session reload")
        page.close()
        student_context.close()
        browser.close()

    assert not errors, f"page errors: {errors}"
    print("PASS trainer journey, 0 page errors")


if __name__ == "__main__":
    try:
        run()
    except AssertionError as error:
        print(f"FAIL {error}")
        sys.exit(1)
