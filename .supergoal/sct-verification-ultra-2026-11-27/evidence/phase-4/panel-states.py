from pathlib import Path
import sys,re
sys.path.insert(0,'tests/e2e')
from _helpers import BASE,demo_session,import_game
from playwright.sync_api import sync_playwright
out=Path('.supergoal/sct-verification-ultra-2026-11-27/evidence/phase-4/screens')
with sync_playwright() as pw:
 b=pw.chromium.launch(); p=b.new_page();p.set_default_timeout(6000);demo_session(p.context,'trainer')
 p.goto(BASE,wait_until='networkidle')
 def button(s):return p.get_by_role('button',name=s,exact=True)
 def shot(name,el):
  el.wait_for();p.screenshot(path=out/(name+'.png'),full_page=True);print(name,flush=True)
 def hold(url):
  q=[];p.route(url,lambda route:q.append(route));return q
 button('Мої партії').click();shot('games-empty',p.get_by_text('Немає імпортованих партій'));button('Імпортувати PGN').click()
 submit=p.locator('.import-actions button').first
 submit.click();shot('import-error',p.locator('.alert-error'))
 p.locator('textarea').fill('1. e4 e5');q=hold('**/api/games/import');submit.click();shot('import-loading',p.locator('.import-actions button:disabled'));q[0].fulfill(status=400,json={'error':'Невалідний PGN'});p.locator('.alert-error').wait_for()
 q=hold('**/api/puzzles/due');button('Вправи').click();shot('puzzles-loading',p.get_by_text('Завантаження вправ…'));q[0].fulfill(status=503,json={});shot('puzzles-error',p.locator('.alert-error'))
 button('Прогрес учнів').click();stu=demo_session(b.new_context(),'player');p.get_by_placeholder('Введіть UUID учня...').fill(stu['id']);button('Додати учня').click();p.get_by_text("успішно прив'язано").wait_for();q=hold('**/progress*');p.locator('.student-item').filter(has_text=stu['name']).first.click();shot('trainer-loading',p.locator('[aria-busy=true]'));q[0].fulfill(status=403,json={'error':'Доступ заборонено.'});shot('trainer-error',p.locator('.alert-error'))
 g=import_game(p.context,'1. c4 c5');p.goto(BASE,wait_until='networkidle');button('Мої партії').click();p.route('**/status',lambda route:route.fulfill(json={'status':'failed','positions_total':3,'positions_evaluated':0}));p.get_by_text('Партія #').first.click();shot('review-error',button('Повторити аналіз'))
 b.close()