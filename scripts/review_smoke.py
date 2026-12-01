"""Accept the actual production app (fixture locally, exactly one synthetic model call after a real deployment)."""
import argparse, base64, http.client, json, os, re, secrets, socket, subprocess, time
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
from reading_journey import check_journey

ROOT = Path(__file__).resolve().parents[1]

def inspect_site(url, invite, sha, fixture):
    site = urlsplit(url); auth = 'Basic ' + base64.b64encode(('judge:' + invite).encode()).decode()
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
            if status==200 and health.get('service')=='fluffy-reading' and health.get('ready') is True and health.get('revision')==sha: break
        except (OSError,ValueError,http.client.HTTPException): pass
        time.sleep(0.5 if fixture else 8)
    else: raise RuntimeError('The exact configured service revision did not become ready.')
    assert request('GET','/')[0]==401 and request('GET','/api/roundtable/chat')[0]==401, 'Expected the invitation gate'
    headers={'Authorization':auth}; status,data=request('GET','/api/roundtable/chat',headers)
    info=json.loads(data); assert status==200 and info.get('enabled') and bool(info.get('model')), 'Model is disabled'
    assert (info['model']=='fixture-model')==fixture, 'Wrong model mode for this acceptance'
    assert request('POST','/api/roundtable/chat',{**headers,'Origin':'https://unrelated.invalid','Content-Type':'application/json'},'{}')[0]==403
    status,data=request('GET','/api/zhihu/quota',headers); assert status==200 and json.loads(data)=={'live':False,'items':[]}
    if fixture:
        for path in ['/api/zhihu/hot','/api/zhihu/search?q=test']:
            assert request('GET',path,headers)[0]==404
    return site

def interact(site,invite,channel):
    origin=site.geturl(); endpoint=origin+'/api/roundtable/chat'
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel=channel); ctx=b.new_context(viewport={'width':1280,'height':830},reduced_motion='reduce',http_credentials={'username':'judge','password':invite,'origin':origin})
        try:
            # Never send a second paid chat turn if a future UI change makes one automatically.
            count=0
            def guard(route):
                nonlocal count
                if route.request.url==endpoint and route.request.method=='POST':
                    count+=1
                    if count>1: route.abort(); return
                route.continue_()
            ctx.route(endpoint,guard); check_journey(ctx,origin+'/',live=True); assert count==1
        finally: ctx.close(); b.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser(); modes=parser.add_mutually_exclusive_group(required=True)
    modes.add_argument('--fixture',action='store_true'); modes.add_argument('--public',action='store_true'); parser.add_argument('--channel'); a=parser.parse_args()
    proc=None
    try:
        if a.fixture:
            with socket.socket() as s: s.bind(('127.0.0.1',0)); port=s.getsockname()[1]
            origin=f'http://127.0.0.1:{port}'; invite=secrets.token_urlsafe(32); sha='a'*40
            env={k:v for k,v in os.environ.items() if not k.startswith(('RENDER','REVIEW_','ZHIHU','LLM_','QWEN_','PET_CHAT','FLUFFY_','NEXT_PUBLIC_REVIEW','NODE_OPTIONS'))}
            env.update(NODE_ENV='production',NEXT_TELEMETRY_DISABLED='1',FLUFFY_REVIEW_SERVICE='1',NEXT_PUBLIC_REVIEW_EDITION='1',REVIEW_ORIGIN=origin,REVIEW_INVITE=invite,REVIEW_PROVIDER='deepseek',REVIEW_MODEL_API_KEY='fixture-service-key',REVIEW_MODEL_ID='fixture-model',REVIEW_REVISION=sha)
            proc=subprocess.Popen(['node','--require','./scripts/fixtures/review-provider.cjs','node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',str(port)],cwd=ROOT,env=env,stdout=subprocess.DEVNULL)
        else:
            origin=os.environ['REVIEW_SITE_URL'].rstrip('/'); invite=os.environ['REVIEW_INVITE']; sha=os.environ['GITHUB_SHA']
            if not re.fullmatch(r'https://[a-z0-9-]+\.onrender\.com',origin) or not re.fullmatch(r'[0-9a-f]{40}',sha) or len(invite)<24: raise ValueError('Invalid deployment verification settings')
        site=inspect_site(origin,invite,sha,a.fixture); interact(site,invite,a.channel)
        print('Browser journey verified using '+('an isolated fixture, no external model' if a.fixture else 'the live service and one model reply'))
    finally:
        if proc: proc.terminate(); proc.wait(timeout=15)
