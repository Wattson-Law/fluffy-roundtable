"""Exercise actual new interactions on the project-prefixed static build (no fixtures or APIs)."""
import argparse
import functools
import re
import struct
import threading
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from verify_pages import LocalPagesServer, Pages, PREFIX, ROOT


def journey(browser, base, width, shots=None):
    ctx = browser.new_context(viewport={'width': width, 'height': 830}, reduced_motion='reduce')
    page = ctx.new_page()
    page.set_default_timeout(6000)
    bad = []
    page.on('pageerror', lambda e: bad.append(str(e)))
    page.on('response', lambda r: bad.append(r.url) if r.status >= 400 else None)
    btn = lambda name: page.get_by_role('button', name=name, exact=True)
    def capture(key):
        if shots:
            page.screenshot(path=shots/f'{key}-{width}.png')
    try:
        page.goto(base+'?sample=weekend-notebook')
        btn('逐句挑选').click()
        page.locator('[data-sentence]').first.click()
        quote = page.locator('.clip-action q').inner_text()
        btn('摘进手账').click()
        capture('clip')
        btn('拿这句去圆桌').click()
        room = page.get_by_role('dialog', name='毛茸茸小屋')
        room.locator('.bench-seat[data-speaker="purr_cat"]').click()
        expect(page.get_by_label('我也说一句')).to_have_value('糯糯，')
        btn('选择贴纸').click()
        for pet in ('看山', '圆咕', '糯糯', '摇摇'):
            page.locator('.sticker-tabs').get_by_role('button',name=pet).click()
            images = page.locator('.sticker-grid img'); expect(images).to_have_count(6)
            images.evaluate_all('imgs => Promise.all(imgs.map(i => i.decode()))')
        page.locator('.sticker-grid button').first.click()
        expect(room.locator('.round-message[data-kind="script"] .sticker-message img')).to_have_count(2)
        room.get_by_role('button',name='♪ 汪呜 · 啪嗒').last.click()
        btn('坐一会儿').click(); expect(room.locator('.room-flow')).not_to_be_visible()
        room.get_by_role('button', name='静音', exact=True).click(); capture('rest')
        btn('← 返回圆桌').click(); expect(room.get_by_role('button',name='开启声音')).to_be_visible()
        expect(page.get_by_label('我也说一句')).to_have_value('糯糯，')
        capture('panel'); btn('收进手账').click()
        expect(page.locator('.diary-clip').first).to_contain_text(quote)
        btn('#被哄好了').click(); btn('＋ 自定义').click(); page.get_by_label('自定义情绪').fill('踏实');btn('添加').click()
        page.get_by_label('当天一句话读后感').fill('留一点时间慢慢读。')
        btn('前一天').click(); btn('后一天').click(); expect(page.get_by_label('当天一句话读后感')).to_have_value('留一点时间慢慢读。')
        expect(btn('#踏实')).to_have_attribute('aria-pressed','true');capture('diary')
        with page.expect_download() as download:
            btn('下载 4:5 高清 PNG 日记卡').click()
        raw=Path(download.value.path()).read_bytes()
        assert raw[:8] == b'\x89PNG\r\n\x1a\n' and struct.unpack('>II',raw[16:24])==(1080,1350)
        page.reload(); page.get_by_role('button',name=re.compile('^猫咖手账')).click()
        expect(btn('#被哄好了')).to_have_attribute('aria-pressed','true')
        assert not bad, bad
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
        print(f'{width}px: clips, seat, all 24 stickers, rest/mute, persisted diary and real 1080x1350 PNG passed')
    finally:
        ctx.close()


if __name__ == '__main__':
    cli = argparse.ArgumentParser(); cli.add_argument('--channel');cli.add_argument('--shots',type=Path);args=cli.parse_args()
    if args.shots: args.shots.mkdir(parents=True, exist_ok=True)
    with LocalPagesServer(('127.0.0.1',0),functools.partial(Pages,directory=str(ROOT/'dist/pages'))) as server:
        worker=threading.Thread(target=server.serve_forever,daemon=True);worker.start()
        try:
            with sync_playwright() as pw:
                browser=pw.chromium.launch(channel=args.channel)
                try:
                    for w in (1280,375): journey(browser,f'http://127.0.0.1:{server.server_port}'+PREFIX,w,args.shots)
                finally: browser.close()
        finally: server.shutdown();worker.join()