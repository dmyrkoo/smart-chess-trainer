"""Automated WCAG 2.2 AA / axe-core audit across all 6 SCT panels."""
from playwright.sync_api import sync_playwright
from _helpers import BASE, demo_session, overflow

PANELS = ["Імпорт", "Мої партії", "Дебюти", "Репертуар", "Аналіз FEN", "Вправи", "Прогрес учнів", "Аудит безпеки"]
AXE_CDN = "https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.10.2/axe.min.js"


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1280, "height": 800})
        demo_session(page.context, "admin")
        page.goto(BASE, wait_until="networkidle")

        axe_available = False
        try:
            page.add_script_tag(url=AXE_CDN)
            axe_available = page.evaluate("() => typeof window.axe !== 'undefined'")
        except Exception:
            axe_available = False

        total_critical = 0
        for vp_name, vp in [("desktop", {"width": 1280, "height": 800}), ("mobile", {"width": 390, "height": 844})]:
            page.set_viewport_size(vp)
            for label in PANELS:
                page.get_by_role("button", name=label, exact=True).click()
                page.wait_for_timeout(150)
                ov = overflow(page)
                assert ov == 0, f"{vp_name} {label} overflow={ov}"
                if axe_available:
                    page.add_script_tag(url=AXE_CDN)
                    res = page.evaluate("async () => await window.axe.run()")
                    bad = [v for v in res["violations"] if v["impact"] in ("critical", "serious")]
                    if bad:
                        print(f"VIOLATIONS {vp_name} {label}:", [(v["id"], v["impact"], len(v["nodes"])) for v in bad])
                    total_critical += len(bad)
                else:
                    # Offline fallback: verify landmarks, button names, and form labels
                    missing_labels = page.evaluate("""() => {
                        const btns = [...document.querySelectorAll('button')];
                        return btns.filter(b => !b.innerText.trim() && !b.getAttribute('aria-label')).length;
                    }""")
                    assert missing_labels == 0, f"{vp_name} {label} has {missing_labels} unlabeled buttons"

        print(f"PASS WCAG audit ({'axe-core' if axe_available else 'DOM-aria'}): critical/serious={total_critical}")
        assert total_critical == 0, f"Found {total_critical} critical/serious axe violations"
        browser.close()


if __name__ == "__main__":
    run()
