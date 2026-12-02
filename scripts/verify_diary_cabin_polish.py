"""Check the V3.2 journal/cabin geometry in the assembled, offline Pages product."""
import argparse
import functools
import threading
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from verify_pages import LocalPagesServer, Pages, PREFIX, ROOT

DESKTOP = {'width': 1440, 'height': 900}
PHONE = {'width': 375, 'height': 812}


def button(page, label):
    return page.get_by_role('button', name=label, exact=True)


def capture(page, shots, name):
    # Chromium applies the new media query layout on the frame after a viewport resize.
    page.evaluate('() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    dialog = page.locator('dialog[open]')
    assert dialog.evaluate('e => e.scrollWidth <= e.clientWidth + 1')
    if shots:
        page.evaluate('document.fonts.ready')
        page.screenshot(path=shots / f'after-{name}.png', animations='disabled')


def desktop_journal(page, shots):
    button(page, '打开糯糯手账').click()
    dialog = page.get_by_role('dialog', name='猫咖手账')
    expect(dialog).to_be_focused()
    expect(dialog.locator('.saved-cards')).to_have_count(0)
    expect(dialog.locator('canvas')).to_be_visible()
    capture(page, shots, 'journal-empty')
    page.keyboard.press('Tab')
    expect(button(dialog, '前一天')).to_be_focused()
    button(dialog, '关闭手账').click()

    page.locator('.hot-reading-list button').first.click()
    answers = page.locator('article[data-read-index]')
    for answer in (answers.first, answers.nth(1)):
        button(answer, '逐句挑选').click()
        answer.locator('[data-sentence]').first.click()
        button(answer, '摘进手账').click()
        expect(button(answer, '已摘进手账 ✓')).to_be_visible()
    page.locator('button[aria-label^="猫咖手账"]').click()
    expect(dialog.locator('.diary-read')).to_have_count(1)
    expect(dialog.locator('.diary-clip')).to_have_count(2)
    expect(dialog.locator('.day-summary')).to_contain_text('翻过 1 篇')
    expect(dialog.locator('.diary-clip small span').first).to_have_css('white-space', 'nowrap')
    button(dialog, '#被哄好了').click()
    capture(page, shots, 'journal-filled')
    page.set_viewport_size(PHONE)
    capture(page, shots, 'mobile-journal')
    page.set_viewport_size(DESKTOP)
    button(dialog, '关闭手账').click()
    answers.first.get_by_role('button', name='拿这句去圆桌').click()
    room = page.get_by_role('dialog', name='毛茸茸小屋')
    invite = room.locator('.article-invite').get_by_role('button', name='和糯糯聊聊 →')
    expect(invite).to_be_enabled()
    assert invite.bounding_box()['width'] <= 200
    expect(room.locator('.room-footer > *')).to_have_count(1)
    expect(room.locator('.room-scene')).to_have_attribute('data-compact', 'true', timeout=12000)
    capture(page, shots, 'cabin-article-context')
    invite.click()
    expect(room.get_by_role('button', name='听下一句')).to_be_visible()


def desktop_chat(page, shots):
    button(page, '打开毛茸茸小屋').click()
    room = page.get_by_role('dialog', name='毛茸茸小屋')
    expect(room.locator('.vibe-pill')).to_have_text('小屋很安静')
    expect(room.locator('.room-scene')).to_have_attribute('data-compact', 'true', timeout=12000)
    capture(page, shots, 'cabin-empty')
    field = room.get_by_role('textbox', name='我也说一句')
    field.fill('今天心情不好，被老板骂了')
    button(room, '发送消息').click()
    cards = room.locator('.pick-rec-card')
    expect(cards).to_have_count(2, timeout=12000)
    expect(room.locator('.round-message')).to_have_count(4)
    assert abs(cards.first.bounding_box()['y'] - cards.last.bounding_box()['y']) < 1
    assert room.locator('.round-message').evaluate_all('''rows => {
      const view = rows[0].closest('.room-flow').getBoundingClientRect();
      return rows.every(e => {const r = e.getBoundingClientRect(); return r.top >= view.top && r.bottom <= view.bottom;});
    }''')
    capture(page, shots, 'cabin-active-and-picks')
    page.set_viewport_size(PHONE)
    assert cards.first.bounding_box()['y'] < cards.last.bounding_box()['y']
    cards.last.scroll_into_view_if_needed()
    capture(page, shots, 'mobile-cabin')
    trigger = button(room, '选择贴纸')
    sheet = room.locator('.sticker-sheet')
    trigger.click()
    rect = sheet.bounding_box()
    assert rect['x'] >= 0 and rect['y'] + rect['height'] <= trigger.bounding_box()['y']
    page.keyboard.press('Escape')
    expect(sheet).to_have_count(0)
    trigger.click()
    field.click()
    expect(sheet).to_have_count(0)
    expect(room).to_be_visible()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--shots', type=Path)
    shots = parser.parse_args().shots
    if shots:
        shots.mkdir(parents=True, exist_ok=True)
    handler = functools.partial(Pages, directory=str(ROOT / 'dist/pages'))
    with LocalPagesServer(('127.0.0.1', 0), handler) as server:
        worker = threading.Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            with sync_playwright() as pw, pw.chromium.launch() as browser:
                for flow in (desktop_journal, desktop_chat):
                    with browser.new_context(viewport=DESKTOP, reduced_motion='reduce', locale='zh-CN') as ctx:
                        page = ctx.new_page()
                        page.goto(f'http://127.0.0.1:{server.server_port}{PREFIX}')
                        flow(page, shots)
                        print(f'PASS {flow.__name__} (1440x900 and 375x812)', flush=True)
        finally:
            server.shutdown()
            worker.join()
