"""Accept the actual production app (fixture locally, exactly one synthetic model call after a real deployment)."""
import argparse, http.client, json, os, re, secrets, socket, subprocess, time
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright
from reading_journey import check_journey
from review_origin import public_origin

ROOT = Path(__file__).resolve().parents[1]

def inspect_site(url, sha, fixture):
    site = urlsplit(url)
    def request(method, path, headers=None, body=None):
        # http.client does not follow redirects, including redirects to another credential origin.
        cls = http.client.HTTPSConnection if site.scheme == 'https' else http.client.HTTPConnection
        conn = cls(site.hostname,site.port,timeout=15)
        try:
            conn.request(method,path,body=body,headers=headers or {}); r=conn.getresponse(); return r.status,r.read()
        finally: conn.close()
    deadline = time.monotonic()+(60 if fixture else 650)
    while time.monotonic()<deadline:
        try:
            status,data=request('GET','/api/health'); health=json.loads(data)
            if status==200 and health.get('service')=='fluffy-reading' and health.get('ready') is True and health.get('revision')==sha and (fixture or not os.environ.get('REVIEW_EXPECTED_ARTIFACT') or health.get('artifact')==os.environ['REVIEW_EXPECTED_ARTIFACT']): break
        except (OSError,ValueError,http.client.HTTPException): pass
        time.sleep(0.5 if fixture else 8)
    else: raise RuntimeError('The exact configured service revision did not become ready.')
    # No credentials anywhere below: an anonymous visitor, exactly as the judges reach it.
    status,page=request('GET','/',{'Accept':'text/html,application/xhtml+xml'}); assert status==200 and b'<' in page, 'Expected the public home page'
    status,data=request('GET','/api/roundtable/chat')
    info=json.loads(data); assert status==200 and info.get('enabled') and bool(info.get('model')), 'Model is disabled'
    assert (info['model']=='fixture-model')==fixture, 'Wrong model mode for this acceptance'
    assert request('POST','/api/roundtable/chat',{'Origin':'https://unrelated.invalid','Content-Type':'application/json'},'{}')[0]==403, 'Expected a cross-site write to be refused'
    status,data=request('GET','/api/zhihu/quota'); assert status==200 and json.loads(data)=={'live':False,'items':[]}
    if fixture:
        for path in ['/api/zhihu/hot','/api/zhihu/search?q=test']:
            assert request('GET',path)[0]==404
    return site

def interact(site,channel):
    origin=site.geturl(); endpoint=origin+'/api/roundtable/chat'
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel=channel); ctx=b.new_context(viewport={'width':1280,'height':830},reduced_motion='reduce')
        try:
            # Never send a second paid chat turn if a future UI change makes one automatically.
            count=0
            def guard(route):
                nonlocal count
                if route.request.url==endpoint and route.request.method=='POST':
                    count+=1
                    if count>1: route.abort(); return
                route.continue_()
            ctx.route(endpoint,guard)
            page=ctx.new_page(); page.goto(origin+'/')
            expect(page.get_by_role('button',name='热榜',exact=True)).to_have_attribute('aria-pressed','true')
            page.locator('.hot-reading-list button').first.click()
            expect(page.locator('article[data-read-index]').nth(1)).to_be_visible()
            expect(page.get_by_role('button',name='打开毛茸茸小屋')).to_be_visible(); page.close()
            check_journey(ctx,origin+'/',live=True,hosted_pitch=True); assert count==1
        finally: ctx.close(); b.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser(); modes=parser.add_mutually_exclusive_group(required=True)
    modes.add_argument('--fixture',action='store_true'); modes.add_argument('--public',action='store_true'); parser.add_argument('--channel'); parser.add_argument('--server-entry', type=Path); a=parser.parse_args()
    proc=None
    try:
        if a.fixture:
            with socket.socket() as s: s.bind(('127.0.0.1',0)); port=s.getsockname()[1]
            origin=f'http://127.0.0.1:{port}'; invite=secrets.token_urlsafe(32)
            sha=(a.server_entry.resolve().parent/'REVISION').read_text().strip() if a.server_entry else 'a'*40
            if not re.fullmatch('[0-9a-f]{40}',sha): raise ValueError('Invalid packaged revision')
            env={k:v for k,v in os.environ.items() if not k.startswith(('RENDER','REVIEW_','ZHIHU','LLM_','QWEN_','PET_CHAT','FLUFFY_','NEXT_PUBLIC_REVIEW','NODE_OPTIONS'))}
            env.update(NODE_ENV='production',NEXT_TELEMETRY_DISABLED='1',FLUFFY_REVIEW_SERVICE='1',NEXT_PUBLIC_REVIEW_EDITION='1',REVIEW_ORIGIN=origin,REVIEW_INVITE=invite,REVIEW_PROVIDER='deepseek',REVIEW_MODEL_API_KEY='fixture-service-key',REVIEW_MODEL_ID='fixture-model',REVIEW_REVISION=sha)
            env.update(HOSTNAME='127.0.0.1',PORT=str(port))
            entry=a.server_entry.resolve() if a.server_entry else None
            run=[str(entry)] if entry else ['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',str(port)]
            proc=subprocess.Popen(['node','--require',str(ROOT/'scripts/fixtures/review-provider.cjs'),*run],cwd=entry.parent if entry else ROOT,env=env,stdout=subprocess.DEVNULL)
        else:
            origin=public_origin(os.environ['REVIEW_SITE_URL'],os.environ['REVIEW_PUBLIC_HOST']); sha=os.environ['GITHUB_SHA']
            # The workflow still passes the invitation; it now only signs the judge advisory, it never gates a reader.
            invite=os.environ.get('REVIEW_INVITE','')
            if not re.fullmatch(r'[0-9a-f]{40}',sha) or (invite and not re.fullmatch(r'[!-~]{24,160}',invite)): raise ValueError('Invalid deployment verification settings')
        site=inspect_site(origin,sha,a.fixture); interact(site,a.channel)
        print('Browser journey verified using '+('an isolated fixture, no external model' if a.fixture else 'the live service and one model reply'))
    finally:
        if proc: proc.terminate(); proc.wait(timeout=15)