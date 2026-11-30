"""Optional live integration: public Zhihu search -> real answer -> dock -> model with one approved excerpt.
Does not store or print an answer, use personal Zhihu content, or publish anything. One model turn.
"""
import argparse
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright
from reading_journey import btn, say
from round_chat_locators import latest_pet

def verify(browser, base):
    ctx=browser.new_context(viewport={'width':1280,'height':850},reduced_motion='reduce'); p=ctx.new_page(); requests=[]
    p.on('request',lambda r: requests.append(urlsplit(r.url).path) if r.method=='POST' and r.url.startswith(base) else None)
    try:
        with p.expect_response(lambda r:'/api/zhihu/hot?' in r.url and r.ok):
            p.goto(base,wait_until='domcontentloaded')
        expect(p.locator('.feed-heading')).to_contain_text('实时书单',timeout=20000)
        term=p.get_by_role('textbox',name='搜索知乎问题'); term.fill('读书笔记')
        with p.expect_response(lambda r:'/api/zhihu/search?' in r.url) as found: btn(p,'搜索').click()
        hits=found.value.json(); assert hits.get('degraded') is False and len(hits['items'])>0
        item=hits['items'][0]; assert urlsplit(item['url']).hostname and item.get('origin')!='sample'
        paper=p.locator('article[data-read-index]').first
        expect(paper.get_by_text('看山已记下',exact=True)).to_be_visible(timeout=16000)
        btn(p,'打开毛茸茸小屋').click(); room=p.get_by_role('dialog', name='毛茸茸小屋')
        expect(room.locator('.room-context b')).to_have_text(item['title']); expect(room.locator('.pet-test-floor')).to_be_visible()
        segment=room.locator('.table-reading q, .gather-note p').first.inner_text().strip()
        assert segment and segment in item['contentText']
        btn(room,'把这段放上桌').click(); assert not requests, requests
        with p.expect_response(lambda r:r.request.method=='POST' and urlsplit(r.url).path=='/api/roundtable/chat',timeout=45000) as call:
            say(room,'猫头鹰，作者在这段写了什么？')
        r=call.value; body=r.json(); packet=r.request.post_data_json
        assert r.ok and body.get('source')=='model' and body['reply']['speaker']=='owl',(r.status,body.get('error'))
        assert set(packet)=={'mode','turns','reading'} and set(packet['reading'])=={'title','excerpt'}
        assert packet['reading']['excerpt']==segment and packet['reading']['title'] in item['title']
        answer=body['reply']['text']; expect(latest_pet(room)).to_contain_text(answer)
        # A real evidence answer must quote the material, not just display a model badge.
        assert '「' in answer and answer.split('「',1)[1].rsplit('」',1)[0] in segment, 'No verifiable quote in the reply'
        print(f'Live public search: {len(hits["items"])} results; actual source read, authorised {len(segment)}-character excerpt and verified model quote ({body["model"]}).')
    finally: ctx.close()

if __name__=='__main__':
    ap=argparse.ArgumentParser(); ap.add_argument('--base',default='http://127.0.0.1:3100'); ap.add_argument('--channel'); a=ap.parse_args()
    assert urlsplit(a.base).hostname in ('127.0.0.1','localhost','::1')
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel=a.channel)
        try: verify(b,a.base.rstrip('/'))
        finally: b.close()
