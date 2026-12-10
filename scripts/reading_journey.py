"""One synthetic reader: public homepage -> article -> pet -> a real new tab -> correct/forget.
If --live is used, verify one real model response to a reader-approved draft on localhost only.
"""
import argparse
import re
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright
from round_chat_locators import latest_pet

TITLE = '第一份工作的面试，要不要去试一试？'
ORIGINAL = '找工作时有些焦虑'
CORRECTION = '下周准备去第二次面试'
ROOM = '毛茸茸小屋'

def btn(page, name):
    return page.get_by_role('button', name=name, exact=True)

def say(room, text):
    room.get_by_role('textbox', name='我也说一句').fill(text)
    btn(room, '发送消息').click()

def check_journey(ctx, base, *, live=False, shots=None, width=1280, hosted_pitch=False):
    errors = []
    posts = []
    def visit():
        p = ctx.new_page()
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.on('request', lambda r: posts.append(r.post_data_json) if r.method=='POST' and urlsplit(r.url).path.endswith('/roundtable/chat') else None)
        p.goto(base, wait_until='domcontentloaded'); return p
    p = visit()
    expect(p.get_by_role('heading', level=1)).to_have_text('阅读广场')
    if hosted_pitch:
        pitch=p.get_by_role('link',name='产品路演',exact=True)
        expect(pitch).to_have_attribute('href','https://wattson-law.github.io/fluffy-roundtable/roadshow.html')
        expect(pitch).to_have_attribute('referrerpolicy','no-referrer')
    dock = btn(p, '打开毛茸茸小屋'); expect(dock).to_be_visible()
    bounds = dock.bounding_box(); assert bounds and bounds['x'] > width/2
    btn(p, '编辑推荐').click()
    btn(p, TITLE).click()
    expect(p.get_by_text('看山已记下', exact=True)).to_be_visible(timeout=15000)
    btn(p, '我的伴读档案').click()
    profile = p.get_by_role('dialog', name='阅读记录与聊天')
    expect(profile.get_by_role('heading', name='我的伴读档案')).to_be_visible()
    expect(profile.locator('.memory-row')).to_have_count(0)
    btn(profile, '关闭记录').click(); dock.click()
    room = p.get_by_role('dialog', name=ROOM)
    expect(room.locator('.room-context b')).to_have_text(TITLE)
    # Explicit memory capture is local, even in live mode. A synthetic utterance, not the article author's story.
    say(room, '帮我记住，我最近在找工作，有点焦虑。')
    expect(room.locator('.memory-slip')).to_contain_text(ORIGINAL)
    btn(room, '关闭小屋').click(); p.close()
    p = visit(); dock = btn(p, '打开毛茸茸小屋'); dock.click()
    room = p.get_by_role('dialog', name=ROOM)
    expect(room.locator('.room-context b').filter(has_text=TITLE)).to_have_count(0)
    expect(room.get_by_role('log')).not_to_contain_text(ORIGINAL)
    say(room, '猫猫，还记得我上次找工作的事吗？')
    expect(latest_pet(room)).to_contain_text(ORIGINAL)
    btn(room, '关闭小屋').click(); btn(p, '我的伴读档案').click()
    profile = p.get_by_role('dialog', name='阅读记录与聊天'); row = profile.locator('.memory-row')
    expect(row).to_have_count(1); btn(row, '更正').click()
    row.get_by_role('textbox').fill(CORRECTION); btn(row, '保存更正').click()
    btn(row, '不再主动问').click(); expect(row).to_contain_text('不会主动问')
    if shots: profile.screenshot(path=shots/f'profile-{width}.png')
    btn(row, '接着聊这件事').click(); box=room.get_by_role('textbox',name='我也说一句')
    expect(box).to_have_value(re.compile(CORRECTION)); expect(room.get_by_role('log')).not_to_contain_text(CORRECTION)
    # Closing an unsent memory draft must not replay it on the next dock visit.
    btn(room, '关闭小屋').click(); dock.click(); expect(box).to_have_value('')
    btn(room, '关闭小屋').click(); btn(p, '我的伴读档案').click(); btn(row, '接着聊这件事').click()
    assert not posts, 'Reading, profile actions, and recalling a note must not contact the model.'
    if live:
        expect(room.locator('.pet-test-floor')).to_be_visible(timeout=15000)
        box.fill(box.input_value()+' 猫猫，陪我说两句就好。')
        with p.expect_response(lambda r: r.request.method=='POST' and urlsplit(r.url).path=='/api/roundtable/chat',timeout=60000) as response:
            btn(room,'发送消息').click()
        res=response.value; data=res.json(); assert res.ok and data.get('source')=='model', (res.status,data.get('error'))
        expect(latest_pet(room)).to_contain_text(data['reply']['text']); assert len(posts)==1 and set(posts[0])=={'mode','turns'},posts
        assert len(posts[0]['turns'])==1 and CORRECTION in posts[0]['turns'][0]['text'],posts
        print('Verified model reply from', data.get('model'), 'as', data['reply']['speaker'], flush=True)
    else:
        peer=ctx.new_page(); peer.goto(base); btn(peer,'我的伴读档案').click()
        btn(peer.locator('.memory-row'),'忘了这件事').click(); peer.close()
        expect(box).to_have_value(''); expect(btn(room,'发送消息')).to_be_disabled()
    btn(room,'关闭小屋').click(); btn(p,'我的伴读档案').click()
    if live: btn(row,'忘了这件事').click()
    expect(row).to_have_count(0); btn(profile,'关闭记录').click(); p.close()
    p=visit(); btn(p,'打开毛茸茸小屋').click(); room=p.get_by_role('dialog',name=ROOM)
    say(room,'狗狗，还记得我上次找工作的事吗？'); expect(latest_pet(room)).to_contain_text('没有记下')
    assert not errors,errors
    p.close(); print(f'{width}px: read != profile; session released on close; shared recall, correct, mute, draft and forget verified',flush=True)

if __name__=='__main__':
    ap=argparse.ArgumentParser(); ap.add_argument('--base',default='http://127.0.0.1:3100/'); ap.add_argument('--live',action='store_true'); ap.add_argument('--channel'); args=ap.parse_args()
    if args.live: assert urlsplit(args.base).hostname in ('127.0.0.1','localhost','::1')
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel=args.channel); ctx=b.new_context(viewport={'width':1280,'height':830},reduced_motion='reduce')
        try: check_journey(ctx,args.base,live=args.live)
        finally: b.close()
