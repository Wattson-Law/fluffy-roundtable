"""Check journal/cabin geometry and the interruptible article opening in the assembled, offline Pages product."""
import argparse
import functools
import re
import threading
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from verify_pages import LocalPagesServer, Pages, PREFIX, ROOT

DESKTOP = {'width': 1440, 'height': 900}
PHONE = {'width': 375, 'height': 812}


def button(page, label):
    return page.get_by_role('button', name=label, exact=True)


def settle(page):
    # Chromium applies the new media query layout on the frame after a viewport resize.
    page.evaluate('() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))')


def capture(page, shots, name):
    settle(page)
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
    expect(room.locator('.bookmark-ticket q')).to_have_count(1)
    expect(room.locator('.room-footer > *')).to_have_count(1)
    expect(room.locator('.round-message[data-kind="script"]')).to_have_count(4)
    expect(room.locator('.bookmark-ticket q')).to_have_count(1)
    capture(page, shots, 'cabin-article-context')


def article_round(page, shots, *, interrupt):
    page.locator('.hot-reading-list button').filter(has_text='黄渤称几乎没戏可拍').click()
    answer = page.locator('article[data-read-index]').first
    button(answer, '逐句挑选').click()
    expect(answer).to_have_attribute('data-recorded', 'true')
    requests = []
    page.on('request', lambda r: requests.append(r.url) if '/api/' in r.url else None)
    page.evaluate("""() => {
      window.arrivals = [];
      new MutationObserver(() => {
        const rows = document.querySelectorAll('.round-message');
        for (let i = arrivals.length; i < rows.length; i++)
          arrivals.push({speaker: rows[i].dataset.speaker, at: performance.now()});
      }).observe(document.body, {childList: true, subtree: true});
    }""")
    button(page, '打开毛茸茸小屋').click()
    room = page.get_by_role('dialog', name='毛茸茸小屋')
    rows = room.locator('.round-message')
    pulse = room.locator('.opening-pulse')
    expect(room.get_by_role('button', name=re.compile('听下一句|和糯糯聊聊|把这段放上桌'))).to_have_count(0)
    expect(button(room, '不带这篇文章，自由闲聊')).to_be_visible()
    expect(rows.first).to_have_attribute('data-speaker', 'purr_cat', timeout=12000)
    expect(pulse).to_contain_text('圆咕正在接话')

    def shot(name):
        if shots:
            page.evaluate('document.fonts.ready')
            page.screenshot(path=shots / f'v7-{name}.png')

    if interrupt:
        field = room.get_by_role('textbox', name='我也说一句')
        text = '我觉得就是剧本太悬浮了'
        field.fill(text)
        expect(pulse).to_have_count(0)
        page.wait_for_timeout(1550)  # the original owl deadline passed while typing
        expect(rows).to_have_count(1)
        button(room, '发送消息').evaluate('(el) => {window.sentAt=performance.now();el.click()}')
        expect(rows.nth(1)).to_contain_text(text)
        expect(rows.nth(2)).to_contain_text('剧本')
        page.wait_for_timeout(5000)  # no previously scripted turns can land after the reply
        expect(rows).to_have_count(3)
        expect(room.locator('[data-kind="script"]')).to_have_count(1)
        expect(pulse).to_have_count(0)
        print('send → user, reply (ms):', page.evaluate('arrivals.slice(1).map(t=>Math.round(t.at-sentAt))'))
        shot('user-interrupt-pivot')
        button(room, '不带这篇文章，自由闲聊').click()
        expect(room.locator('.room-context b')).to_have_text('窗边随聊')
        expect(room.locator('.context-source')).to_have_count(0)
    else:
        expect(rows.nth(1)).to_have_attribute('data-speaker', 'owl')
        expect(pulse).to_contain_text('摇摇正在接话')
        expect(room.locator('.evidence-card')).to_be_visible()
        shot('autoplay-mid-typing-indicator')
        expect(rows).to_have_count(4, timeout=8000)
        expect(room.locator('.source-list')).to_have_count(1)
        expect(room.locator('.bench-seat[data-active="true"]')).to_have_attribute('data-speaker', 'kanshan')
        expect(pulse).to_have_count(0)
        times = page.evaluate('arrivals')
        assert [t['speaker'] for t in times] == ['purr_cat', 'owl', 'shiba', 'kanshan'], times
        intervals = [round(b['at']-a['at']) for a,b in zip(times,times[1:])]
        assert all(-60 <= measured-target < 450 for measured,target in zip(intervals, [1400,1800,1600])), intervals
        print('opening intervals (ms):', intervals)
        # Let the last incoming bubble finish its entrance before capturing the settled table.
        page.wait_for_timeout(650)
        # Frame the transcript rather than the optional post-round control card.
        rows.first.evaluate("el => el.scrollIntoView({block:'start', behavior:'instant'})")
        assert rows.evaluate_all("els => els.every(el => {const r=el.getBoundingClientRect(), view=el.closest('.room-flow').getBoundingClientRect(); return r.top >= view.top-1 && r.top < view.bottom;})")
        shot('autoplay-all-four-complete')
    assert requests == [], requests


def reduced_controls(page, shots):
    page.locator('.hot-reading-list button').first.click()
    answer = page.locator('article[data-read-index]').first
    button(answer, '逐句挑选').click()
    # Virtual time makes the 350ms boundary exact without racing a slow browser.
    page.clock.install(time='2026-01-01T10:00:00Z')
    page.clock.pause_at('2026-01-01T10:00:01Z')
    button(page, '打开毛茸茸小屋').evaluate('el => el.click()')
    room = page.get_by_role('dialog', name='毛茸茸小屋')
    rows = room.locator('.round-message[data-kind="script"]')
    expect(rows).to_have_count(1)
    button(room, '暂停').evaluate('el => el.click()')
    page.clock.run_for(1000)
    expect(rows).to_have_count(1)
    button(room, '继续').evaluate('el => el.click()')
    page.clock.run_for(349)
    expect(rows).to_have_count(1)
    page.clock.run_for(1)
    expect(rows).to_have_count(2)
    room.locator('.bench-seat[data-speaker="shiba"]').evaluate('el => el.click()')
    field = room.get_by_role('textbox', name='我也说一句')
    expect(field).to_have_value('摇摇，')
    field.fill('')
    page.clock.run_for(2000)
    expect(rows).to_have_count(2)
    expect(room.locator('.opening-pulse')).to_have_count(0)
    page.clock.resume()
    print('PASS reduced motion: 349ms unchanged, beat at 350ms; pause/resume and stage-address cancellation')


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
    settle(page)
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
                for flow in (desktop_journal, desktop_chat, reduced_controls):
                    with browser.new_context(viewport=DESKTOP, reduced_motion='reduce', locale='zh-CN') as ctx:
                        page = ctx.new_page()
                        page.goto(f'http://127.0.0.1:{server.server_port}{PREFIX}')
                        flow(page, shots)
                        print(f'PASS {flow.__name__}', flush=True)
                for interrupt in (False, True):
                    with browser.new_context(viewport=DESKTOP, reduced_motion='no-preference', locale='zh-CN') as ctx:
                        page = ctx.new_page()
                        page.goto(f'http://127.0.0.1:{server.server_port}{PREFIX}')
                        article_round(page, shots, interrupt=interrupt)
                        print(f'PASS article round (interrupt={interrupt}, 0 API requests)', flush=True)
        finally:
            server.shutdown()
            worker.join()
