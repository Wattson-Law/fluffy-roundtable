"""Exercise the actual assembled Pages artifact under a repository subpath, no mocked HTTP."""
import argparse
import functools
import http.server
import re
import threading
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright
from verify_bookmarks import save_card
from reading_journey import check_journey

ROOT = Path(__file__).resolve().parents[1]
PREFIX = '/fluffy-roundtable/'
class LocalPagesServer(http.server.ThreadingHTTPServer):
    # A cold browser opens parallel sockets for the character art. Python 3.12's
    # default queue of five can refuse a burst before any HTTP handler sees it.
    request_queue_size = 64

class Pages(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if not self.path.startswith(PREFIX):
            self.send_error(404); return
        self.path = '/' + self.path[len(PREFIX):]; super().do_GET()
    def log_message(self,*args): pass

def check_wake_cycle(browser, base):
    page = browser.new_page(viewport={'width': 1440, 'height': 900}, reduced_motion='no-preference')
    try:
        page.goto(base)
        dock = page.locator('.diary-dock'); pet = dock.locator('.diary-pet')
        guide = dock.get_by_role('button', name=re.compile('翻开手账'))
        middle = re.compile(r'^(?:[1-9]|1[0-4])$')
        expect(dock).to_have_attribute('data-frame', '0'); pet.hover()
        expect(dock).to_have_attribute('data-frame', middle); expect(dock).to_have_attribute('data-frame', '15')
        guide.hover(); expect(guide).to_be_visible(); page.mouse.move(100, 100)
        expect(dock).to_have_attribute('data-frame', middle); pet.hover()
        expect(dock).to_have_attribute('data-sleep-state', 'awake'); page.mouse.move(100, 100)
        expect(dock).to_have_attribute('data-sleep-state', 'sleeping'); expect(guide).to_be_hidden()
        expect(dock).to_have_attribute('data-frame', '0')
    finally: page.close()

def check(browser, base, width, shots):
    ctx = browser.new_context(viewport={'width':width,'height':830}, reduced_motion='reduce')
    page = ctx.new_page(); errors=[]; bad=[]; requests=[]
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append((m.text,m.location)) if m.type=='error' else None)
    ctx.on('request', lambda r: requests.append((r.method,r.url)))
    ctx.on('response', lambda r: bad.append((r.status,r.url)) if r.status>=400 else None)
    release=ctx.request.get(base+'release.json',max_redirects=0); assert release.ok
    metadata=release.json(); assert metadata.get('product')=='fluffy-roundtable' and 'review' in metadata
    receipt=metadata['review']; expected_url=receipt['origin'] if receipt else None
    if receipt: assert receipt['revision']==metadata['revision'] and receipt['workflowRun']==metadata['workflowRun'] and re.fullmatch('[0-9a-f]{64}',receipt['artifact'])
    def entry_on(p):
        entry=p.locator('a[data-judge-entry]'); expect(entry).to_have_count(1 if receipt else 0)
        if receipt:
            expect(entry).to_have_attribute('href',expected_url); expect(entry).to_have_attribute('rel','noreferrer')
            expect(entry).to_have_attribute('referrerpolicy','no-referrer')
    page.goto(base); expect(page.get_by_role('heading',level=1)).to_have_text('阅读广场')
    expect(page.get_by_role('button', name='打开毛茸茸小屋')).to_be_visible()
    diary, cabin = page.locator('.diary-dock'), page.locator('.window-dock')
    guide = diary.get_by_role('button', name=re.compile('翻开手账'))
    pet = diary.get_by_role('button', name='打开糯糯手账')
    expect(diary).to_have_attribute('data-frame','0')
    expect(diary).to_have_attribute('data-sleep-state','sleeping')
    expect(guide).to_be_hidden(); expect(cabin.locator('.toast-enter')).to_be_visible()
    d, c = diary.bounding_box(), cabin.bounding_box()
    assert c['x'] > width / 2
    if width > 768:
        assert d['x'] > width / 2 and d['y'] + d['height'] < c['y']
        pet.focus(); expect(diary).to_have_attribute('data-frame','15'); expect(guide).to_be_visible()
        page.keyboard.press('Tab'); expect(guide).to_be_focused(); page.keyboard.press('Enter')
    else:
        assert d['x'] + d['width'] + 24 <= c['x'] and d['y'] > 415
        pet.click()
    expect(diary).to_have_count(0); expect(cabin).to_have_count(0)
    # Opening the diary left focus on a dock control. Chromium restores that focus on
    # reload (version dependent), and the dock legitimately wakes on focus, so a fresh
    # load would render data-frame="15" instead of the sleeping 0 this step asserts.
    # On the narrow layout the opening click also parks the pointer on the dock, and a
    # pointer resting there wakes it just as legitimately after the reload; overlay
    # scrollbars (Linux) and classic ones (~15px, Windows) shift the dock enough that
    # only one platform lands on it. Park the pointer so both assert the sleeping dock.
    page.evaluate('document.activeElement instanceof HTMLElement && document.activeElement.blur()')
    page.mouse.move(1, 1)
    page.reload(); expect(diary).to_have_attribute('data-frame','0')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    if shots: page.screenshot(path=shots/f'feed-{width}.png')
    expect(page.get_by_role('button',name='热榜',exact=True)).to_have_attribute('aria-pressed','true')
    page.locator('.hot-reading-list button').first.click()
    articles = page.locator('article[data-read-index]')
    expect(articles.nth(1)).to_be_visible()
    comments = articles.first.get_by_role('button',name=re.compile('条评论'))
    comments.click(); expect(articles.first.get_by_text('精选评论')).to_be_visible()
    sources = articles.get_by_role('link',name='查看原帖').evaluate_all('(links) => links.map(link => link.href)')
    topic_id = page.url.split('?topic=')[-1]
    assert 2 <= len(sources) <= 3 and all(re.fullmatch(r'https://www\.zhihu\.com/question/'+topic_id+r'/answer/\d+', u) for u in sources)
    page.reload(); expect(articles).to_have_count(len(sources))
    assert articles.get_by_role('link',name='查看原帖').evaluate_all('(links) => links.map(link => link.href)') == sources
    page.go_back(); page.get_by_role('button',name='编辑推荐',exact=True).click()
    page.get_by_role('button',name='一页笔记，什么时候才算读完？',exact=True).click()
    expect(page).to_have_url(base+'?sample=weekend-notebook'); page.reload()
    expect(page.get_by_role('heading',level=1)).to_have_text('一页笔记，什么时候才算读完？')
    page.go_back(); expect(page.get_by_role('heading',level=1)).to_have_text('阅读广场')
    page.get_by_role('link',name='产品路演').click()
    expect(page.get_by_role('heading',level=1)).to_contain_text('来窗边坐坐')
    entry_on(page); presenter=ctx.new_page(); presenter.goto(base+'presenter.html'); entry_on(presenter); presenter.close()
    if shots: page.screenshot(path=shots/f'pitch-{width}.png')
    page.get_by_role('link',name='角色原画',exact=True).click()
    gallery=page.locator('#artbook'); expect(gallery.locator('article')).to_have_count(4)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    first=gallery.locator('article').first; first.locator('summary').click()
    expect(first.locator('details[open]')).to_be_visible(); expect(first.get_by_role('link',name='查看刘看山伏案写字原图')).to_be_visible()
    for img in gallery.locator('img:visible').all():
        img.scroll_into_view_if_needed(); expect(img).to_have_js_property('complete',True); assert img.evaluate('img=>img.naturalWidth')>0
    if shots: gallery.screenshot(path=shots/f'artbook-{width}.png')
    assert not [url for _,url in requests if '/media/sketchbook/' in url and url.endswith(('.png','.gif'))], 'originals/motion must load only on request'
    opener=first.get_by_role('link',name='放大刘看山三视图'); opener.click()
    preview=page.get_by_role('dialog',name='画稿与动效预览'); expect(preview).to_be_visible()
    expect(preview.locator('img')).to_have_js_property('naturalWidth',2048)
    expect(page).to_have_url(base+'roadshow.html#artbook'); page.keyboard.press('Escape'); expect(preview).to_have_count(0); expect(opener).to_be_focused()
    page.get_by_role('link',name='看山开屋，伙伴入场',exact=False).click(); expect(preview).to_be_visible()
    expect(preview.locator('img')).to_have_js_property('naturalWidth',432); preview.get_by_role('button',name='回到简介').click()
    expect(page.locator('#sheet-viewer img')).not_to_have_attribute('src',re.compile('.+'))
    page.get_by_role('link',name='带一句话去圆桌').click()
    article=page.locator('article[data-read-index]').first
    article.get_by_role('button',name='逐句挑选',exact=True).click()
    quote = '最后那张只有铅笔写的一行字：下次翻到这一页，我想记起哪一件事？'
    article.get_by_role('button',name=quote,exact=True).click()
    article.get_by_role('button',name='拿这句去圆桌').click()
    room=page.get_by_role('dialog',name='毛茸茸小屋'); expect(room.locator('.bookmark-ticket q')).to_have_text(quote)
    box=room.get_by_role('textbox',name='我也说一句'); box.fill('猫猫，我现在只想有人听。'); room.get_by_role('button',name='发送消息').click()
    expect(room.locator('.round-message[data-speaker="purr_cat"]').last).to_be_visible()
    if shots: room.screenshot(path=shots/f'cabin-{width}.png')
    save_card(page)
    room.get_by_role('button',name='关闭小屋').click(); page.reload()
    page.get_by_role('button',name=re.compile('^猫咖手账')).click(); page.get_by_role('button',name='回到原段').click()
    expect(page.get_by_role('dialog',name='书签原段').locator('mark')).to_have_text(quote)
    page.goto(base+'?sample=interview-last-bus'); expect(page.get_by_role('heading',level=1)).to_have_text('先去见见那个以后要带你的人')
    page.goto(base+'app/?sample=two-bookmarks'); expect(page.get_by_role('heading',level=1)).to_have_text('两张书签，留下两种读法'); expect(page).to_have_url(base+'?sample=two-bookmarks')
    page.goto(base+'app/'); page.get_by_role('textbox',name='搜索试读文章').fill('笔记'); page.get_by_role('button',name='搜索',exact=True).click(); expect(page.locator('article[data-read-index]').first).to_be_visible()
    source=page.locator('article[data-read-index] a').first.get_attribute('href'); assert source.startswith('?sample='),source
    page.goto(base+'trial/'); expect(page.get_by_role('button',name=re.compile('开始试聊'))).to_be_visible()
    # Separate, fresh visitor with no seeded storage, sharing an origin only across their own tabs.
    visitor = browser.new_context(viewport={'width':width,'height':830},reduced_motion='reduce')
    visitor.on('request',lambda r: requests.append((r.method,r.url)))
    visitor.on('response',lambda r: bad.append((r.status,r.url)) if r.status>=400 else None)
    try: check_journey(visitor, base, shots=shots, width=width)
    finally: visitor.close()
    assert not bad and not errors,(bad,errors)
    assert all(m=='GET' and u.startswith(base) and '/api/' not in u for m,u in requests), [r for r in requests if r[0]!='GET' or not r[1].startswith(base) or '/api/' in r[1]]
    ctx.close(); print(f'{width}px: product home and legacy links -> article -> chat -> journal -> source; separate pitch/trial; no external/API requests')

if __name__=='__main__':
    ap=argparse.ArgumentParser(); ap.add_argument('--channel',default=None); ap.add_argument('--shots', type=Path); ap.add_argument('--base', help='Test the already published project URL instead of a local server'); args=ap.parse_args()
    if args.shots: args.shots.mkdir(parents=True,exist_ok=True)
    def run(base):
        with sync_playwright() as pw:
            b=pw.chromium.launch(channel=args.channel,headless=True)
            try:
                check_wake_cycle(b,base)
                for w in (1280,375): check(b,base.rstrip('/')+'/',w,args.shots)
            finally: b.close()
    if args.base:
        run(args.base)
    else:
        with LocalPagesServer(('127.0.0.1',0),functools.partial(Pages,directory=str(ROOT/'dist/pages'))) as server:
            worker=threading.Thread(target=server.serve_forever,daemon=True); worker.start()
            try: run(f'http://127.0.0.1:{server.server_port}'+PREFIX)
            finally: server.shutdown(); worker.join()
