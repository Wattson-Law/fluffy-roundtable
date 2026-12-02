"""Exercise a real Pages chat → pick → original answer → bookmarked passage, offline."""
import functools
import json
import threading
from playwright.sync_api import expect, sync_playwright
from verify_pages import LocalPagesServer, Pages, PREFIX, ROOT


def check(browser, base, width, height):
    topics = json.loads((ROOT / 'src/data/companion-picks-snapshot.json').read_text('utf-8'))['topics']
    with browser.new_context(viewport={'width': width, 'height': height}, reduced_motion='reduce') as ctx:
        page = ctx.new_page()
        page.goto(base)
        page.get_by_role('button', name='打开毛茸茸小屋').click()
        room = page.get_by_role('dialog', name='毛茸茸小屋')
        room.get_by_role('textbox', name='我也说一句').fill('今天心情不好，被老板骂了')
        room.get_by_role('button', name='发送消息').click()
        cards = room.locator('[data-speaker="kanshan"] .pick-rec-card')
        expect(cards).to_have_count(2, timeout=12000)
        for card in cards.all():
            card.scroll_into_view_if_needed()
            rect = card.bounding_box()
            assert rect and rect['x'] >= 0 and rect['x'] + rect['width'] <= width
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        chosen = next(t for t in topics if t['id'] == cards.first.get_attribute('data-pick-id'))
        expect(cards.first).to_contain_text(chosen['title'])
        cards.first.focus()
        page.keyboard.press('Enter')
        expect(room).to_have_count(0)
        expect(page).to_have_url(base + '?pick=' + chosen['id'])
        expect(page.get_by_role('heading', level=1)).to_have_text(chosen['title'])
        page.go_back()
        expect(page.get_by_role('heading', level=1)).to_have_text('阅读广场')
        page.go_forward()
        page.reload()
        expect(page.get_by_role('heading', level=1)).to_have_text(chosen['title'])
        answers = page.locator('.answer-paper')
        assert len(chosen['answers']) >= 2
        expect(answers).to_have_count(len(chosen['answers']))
        for answer, item in zip(answers.all(), chosen['answers']):
            expect(answer).to_contain_text(item['author'])
            expect(answer.locator('.zh-vote')).to_contain_text(f"{item['voteUpCount']:,}")
            expect(answer.locator('a')).to_have_attribute('href', item['url'])
            expect(answer.get_by_role('link', name='查看原帖')).to_be_visible()
            if item['comments']:
                answer.get_by_role('button', name=f"{item['commentCount']} 条评论").click()
                expect(answer).to_contain_text(item['comments'][0])
        first = answers.first
        first.get_by_role('button', name='逐句挑选').click()
        first.locator('[data-sentence]').first.click()
        first.get_by_role('button', name='拿这句去圆桌').click()
        expect(room).to_be_visible()
        expect(room.get_by_text('这一桌只聊手边的原文。')).to_have_count(0)
        print(f'{width}px: {chosen["title"]} — {len(chosen["answers"])} exact answers; history, reload and clip OK')


if __name__ == '__main__':
    with LocalPagesServer(('127.0.0.1', 0), functools.partial(Pages, directory=str(ROOT / 'dist/pages'))) as server:
        worker = threading.Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            with sync_playwright() as pw:
                with pw.chromium.launch() as browser:
                    for size in [(1440, 900), (375, 812)]:
                        check(browser, f'http://127.0.0.1:{server.server_port}{PREFIX}', *size)
        finally:
            server.shutdown()
            worker.join()
