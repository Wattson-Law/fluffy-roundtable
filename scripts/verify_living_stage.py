"""Run the real local Pages relay; optionally capture its five V3 acceptance frames."""
import argparse
import functools
import threading
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from verify_pages import LocalPagesServer, Pages, ROOT, PREFIX


ANGRY = '今天心情不好，被老板骂了'


def exercise(browser, base, width, height, shots):
    with browser.new_context(viewport=dict(width=width, height=height), locale='zh-CN') as ctx:
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda exc: errors.append(str(exc)))
        page.goto(base)
        page.get_by_role('button', name='打开毛茸茸小屋').click()
        stage = page.locator('.room-scene')
        seats = stage.locator('.bench-seat')
        log = page.get_by_role('log')
        field = page.get_by_role('textbox', name='我也说一句')
        expect(stage.locator('video[data-playing="true"]')).to_be_visible()
        expanded = stage.evaluate('el => el.offsetHeight')
        stage.evaluate('''el => {
          const video = el.querySelector('video');
          video.addEventListener('ended', () => { window.arrivedAt = performance.now(); }, {once:true});
          new MutationObserver(() => {
            if (el.dataset.compact === 'true' && window.arrivedAt && !window.collapseLag)
              window.collapseLag = Math.round(performance.now() - window.arrivedAt);
          }).observe(el, {attributes:true,attributeFilter:['data-compact']});
          window.relay = []; new MutationObserver(() => {
            const s = el.querySelector('[data-speaking="true"]')?.dataset.speaker;
            if (s && window.relay.at(-1) !== s) window.relay.push(s);
          }).observe(el, {attributes:true,subtree:true,attributeFilter:['data-speaking']});
        }''')

        def say(text):
            field.fill(text)
            field.press('Enter')

        def looks(expected):
            assert seats.evaluate_all('ss => ss.map(s=>s.dataset.look)') == expected

        def frame(name):
            if shots:
                page.screenshot(path=shots / (name + '.png'))

        def geometry():
            return stage.evaluate('''el => {
              const r=el.getBoundingClientRect();
              const chairs=[...el.querySelectorAll('.bench-seat')].map(s=>{
                const b=s.getBoundingClientRect(); return { name:s.dataset.speaker,
                  hit:s.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),
                  headInside:b.y>=r.y && b.y+b.height*.65<=r.bottom && b.x>=r.x && b.right<=r.right };
              });
              return {chairs,overflow:document.documentElement.scrollWidth-innerWidth,
                flow:el.closest('dialog').querySelector('.room-flow').clientHeight,
                modal:el.closest('dialog').clientHeight};
            }''')

        if width > 760:  # natural playback, then explicitly peek into the expanded room
            expect(stage).to_have_attribute('data-compact', 'true', timeout=7000)
            lag = page.evaluate('window.collapseLag')
            assert lag is not None and 260 <= lag <= 650, f'natural media completion → collapse: {lag}ms'
            print(f'Natural film end → compact request: {lag}ms', flush=True)
            page.wait_for_timeout(600)
            page.get_by_role('button', name='展开小屋').click()
            expect(stage.locator('.stage-toggle')).to_have_attribute('aria-expanded', 'true')
            page.wait_for_timeout(600)
            assert stage.evaluate('el => el.offsetHeight') == expanded
            assert all(s['headInside'] for s in geometry()['chairs'])
        say(ANGRY)  # sending also compacts a manually expanded room or skips a running arrival
        expect(stage).to_have_attribute('data-compact', 'true')
        expect(log.locator('.sticker-message img')).to_have_count(3)
        looks(['right','right','center','left'])
        assert page.evaluate('window.relay.slice(0,3)') == ['shiba','purr_cat','owl']
        sources = log.locator('.sticker-message img').evaluate_all('ss=>ss.map(s=>s.getAttribute("src"))')
        assert sources == [f'./companions/{f}.webp' for f in ('yaoyao-fierce','nuonuo-comfort','yuangu-smirk')]
        page.wait_for_timeout(1200)  # let the final pet finish its second sentence before photographing it
        metrics = geometry()
        assert metrics['overflow'] == 0 and all(s['hit'] and s['headInside'] for s in metrics['chairs']), metrics
        compact = stage.evaluate('el => el.offsetHeight')
        share = metrics['flow'] / metrics['modal']
        print(f'{width}x{height}: stage {expanded}→{compact}px; chat {metrics["flow"]}/{metrics["modal"]}={share:.1%}; four hits, heads inside, no overflow', flush=True)
        assert .67 <= share <= .75 and compact == (152 if width > 760 else 130)
        if width <= 760:
            frame('v5-mobile-cabin-compact')
            return
        # Replay the first sticker to spotlight its speaker with the entire completed relay in view.
        log.locator('.sticker-message button').first.click()
        looks(['right','right','right','center'])
        expect(page.get_by_role('button', name='把这事交出去')).to_be_in_viewport()
        page.wait_for_timeout(225)
        frame('v5-cabin-compact-yaoyao-speaking')
        say('有什么办法吗')
        expect(log.locator('.sticker-message img')).to_have_count(6)
        expect(log.locator('.round-message').last).to_contain_text('时间线')
        assert not log.locator('img[src*="cheer"]').count()
        page.wait_for_timeout(1200)
        frame('v5-cabin-followup-advice')
        seats.first.click()
        looks(['center','left','left','left'])
        expect(stage.locator('.stage-interjection')).to_have_count(2)
        page.wait_for_timeout(240)
        frame('v5-cabin-kanshan-looking')
        field.fill('')
        page.get_by_role('button', name='把这事交出去').first.click()
        page.get_by_role('button', name='🐾 给摇摇叼走').click()
        expect(page.locator('.worry-flight')).to_have_count(1)
        expect(page.get_by_text('🐾 已被摇摇叼出窗外')).to_be_in_viewport()
        expect(stage.get_by_text('叼走扔窗外啦！')).to_be_visible()
        looks(['right','right','right','center'])
        page.wait_for_timeout(640)
        frame('v5-cabin-worry-tossed')
        # The other target under reduced motion must settle immediately, with no flying glyph.
        page.get_by_role('button', name='关闭小屋').click()
        page.emulate_media(reduced_motion='reduce')
        page.get_by_role('button', name='打开毛茸茸小屋').click()
        say('被背刺了')
        page.get_by_role('button', name='把这事交出去').last.click()
        page.get_by_role('button', name='🏷️ 给圆咕归档').click()
        expect(page.get_by_text('🏷️ 圆咕已归档 · 不配占脑容量')).to_be_visible()
        expect(stage.get_by_text('已归档·不配占脑容量')).to_be_visible()
        looks(['right','right','center','left'])
        assert page.locator('.worry-flight').count() == 0
        page.get_by_role('button', name='关闭小屋').click()
        page.get_by_role('button', name='打开毛茸茸小屋').click()
        expect(page.locator('.worry-stamp')).to_have_count(2)
        assert not errors, errors


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--shots', type=Path); args = ap.parse_args()
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
    with LocalPagesServer(('127.0.0.1', 0), functools.partial(Pages, directory=str(ROOT/'dist/pages'))) as server:
        worker = threading.Thread(target=server.serve_forever, daemon=True); worker.start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch()
                try:
                    for width, height in [(1440,900),(375,812)]:
                        exercise(browser, f'http://127.0.0.1:{server.server_port}'+PREFIX, width, height, args.shots)
                finally:
                    browser.close()
        finally:
            server.shutdown(); worker.join()
