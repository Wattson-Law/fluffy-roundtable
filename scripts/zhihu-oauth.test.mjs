import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { reviewAccess, zhihuAuthRoutes, reviewBudget } from '../src/lib/review-service.ts';
import { anySignal, timeoutSignal } from '../src/lib/abort-any.ts';
import { snapshotDayLabel } from '../src/lib/hot-feed-data.ts';

// Bundle the server module without Next's server-only marker, as companion.test.mjs does.
const { outputFiles } = buildSync({ entryPoints: ['src/lib/zhihu-oauth.ts'], bundle: true, write: false,
  platform: 'node', format: 'esm', alias: { 'server-only': './scripts/fixtures/server-only.mjs' } });
const z = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);

const env = { ZHIHU_OAUTH_APP_ID: 'fixture-app', ZHIHU_OAUTH_APP_KEY: 'fixture-app-key' };
const cfg = z.oauthConfig(env);
const redirect = 'https://room-test.onrender.com/api/auth/zhihu/callback';

test('OAuth is off without app credentials; redirect URI and authorize URL follow the documented flow', () => {
  assert.equal(z.oauthConfig({}), null);
  assert.equal(z.oauthConfig({ ZHIHU_OAUTH_APP_ID: 'x' }), null);
  assert.equal(cfg.cookieKey.length, 32);
  assert.notDeepEqual(z.oauthConfig({ ...env, OAUTH_COOKIE_SECRET: 'other' }).cookieKey, cfg.cookieKey);
  assert.equal(z.redirectUriFor(cfg, 'https://room-test.onrender.com'), redirect);
  assert.equal(z.redirectUriFor(z.oauthConfig({ ...env, ZHIHU_OAUTH_REDIRECT_URI: 'https://x.example/cb' }), 'https://a'), 'https://x.example/cb');
  assert.equal(z.siteOrigin('http://10.0.0.5:10000/api/auth/zhihu/login', { RENDER_EXTERNAL_URL: 'https://room-test.onrender.com' }), 'https://room-test.onrender.com');
  assert.equal(z.siteOrigin('http://127.0.0.1:3100/x', {}), 'http://127.0.0.1:3100');
  const u = new URL(z.buildAuthorizeUrl(cfg, redirect, 'state-xyz'));
  assert.equal(u.origin + u.pathname, 'https://openapi.zhihu.com/authorize');
  assert.equal(u.searchParams.get('redirect_uri'), redirect);
  assert.equal(u.searchParams.get('app_id'), 'fixture-app');
  assert.equal(u.searchParams.get('response_type'), 'code');
  assert.equal(u.searchParams.get('state'), 'state-xyz');
  assert.ok(!u.href.includes('fixture-app-key'));
});

test('callback accepts authorization_code first and code as a fallback', () => {
  assert.equal(z.callbackCode(new URLSearchParams('authorization_code=A&code=B')), 'A');
  assert.equal(z.callbackCode(new URLSearchParams('code=B')), 'B');
  assert.equal(z.callbackCode(new URLSearchParams('')), null);
  assert.equal(z.callbackCode(new URLSearchParams('code=' + 'x'.repeat(600))), null);
});

test('token exchange posts the form fields and treats business code 20000 as success', async () => {
  let seen;
  const send = async (url, init) => { seen = { url, init }; return Response.json({ code: 20000, data: { access_token: 'user-token', expires_in: 7200 } }); };
  const t = await z.exchangeAuthorizationCode(cfg, 'the-code', redirect, send);
  assert.deepEqual(t, { accessToken: 'user-token', expiresIn: 7200 });
  assert.equal(seen.url, 'https://openapi.zhihu.com/access_token');
  assert.equal(seen.init.method, 'POST');
  assert.equal(seen.init.headers['Content-Type'], 'application/x-www-form-urlencoded');
  const form = new URLSearchParams(seen.init.body);
  assert.deepEqual(Object.fromEntries(form), { app_id: 'fixture-app', app_key: 'fixture-app-key', grant_type: 'authorization_code', redirect_uri: redirect, code: 'the-code' });
  assert.deepEqual(await z.exchangeAuthorizationCode(cfg, 'c', redirect, async () => Response.json({ code: 20000, access_token: 'flat' })), { accessToken: 'flat', expiresIn: 3600 });
  assert.deepEqual(await z.exchangeAuthorizationCode(cfg, 'c', redirect, async () => Response.json({ Code: 20000, Data: { access_token: 'cap', expires_in: 1800 } })), { accessToken: 'cap', expiresIn: 1800 });
  await assert.rejects(z.exchangeAuthorizationCode(cfg, 'c', redirect, async () => Response.json({ code: 40001, message: 'bad' })));
  await assert.rejects(z.exchangeAuthorizationCode(cfg, 'c', redirect, async () => Response.json({ access_token: 'x' }, { status: 500 })));
});

test('profile prefers official accessSecret + X-OAuth-Token headers, falls back to Bearer token, and tolerates envelopes', async () => {
  const seen = [];
  const p = await z.fetchZhihuOAuthProfile('tok', async (url, init) => {
    seen.push({ url, h: init.headers });
    return Response.json({ Code: 20000, Data: { Fullname: '官方资料', AvatarUrl: 'https://pic.zhimg.com/b.jpg', Headline: '爱看知乎', UrlToken: 'official' } });
  }, 'access-sec');
  assert.deepEqual(p, { name: '官方资料', avatar: 'https://pic.zhimg.com/b.jpg', headline: '爱看知乎', urlToken: 'official' });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].h.Authorization, 'Bearer access-sec');
  assert.equal(seen[0].h['X-OAuth-Token'], 'tok');
  const p2 = await z.fetchZhihuOAuthProfile('tok', async (url, init) => {
    assert.equal(url, 'https://openapi.zhihu.com/user'); assert.equal(init.headers.Authorization, 'Bearer tok');
    return Response.json({ code: 20000, data: { fullname: '小读者', avatar_url: 'https://pic.zhimg.com/a.jpg', headline: '爱读书', url_token: 'reader' } });
  });
  assert.deepEqual(p2, { name: '小读者', avatar: 'https://pic.zhimg.com/a.jpg', headline: '爱读书', urlToken: 'reader' });
  assert.deepEqual(await z.fetchZhihuOAuthProfile('tok', async () => new Response('nope', { status: 404 })), { name: '知乎读者' });
  assert.deepEqual(await z.fetchZhihuOAuthProfile('tok', async () => { throw new Error('down'); }), { name: '知乎读者' });
});

test('library always carries the reader token and never falls back to the Access Secret owner', async () => {
  const calls = [];
  const items = [{ ContentType: 'answer', Url: 'https://www.zhihu.com/question/1/answer/2', Title: '<em>标题</em> &amp; 副题', Summary: '<p>第一段</p><script>x()</script>摘要', LikeCount: 12, Author: { Name: '答主' } },
    { ContentType: 'answer', Url: 'javascript:alert(1)', Title: 'bad', Summary: 'bad' }];
  const ok = async (url, init) => { calls.push({ url, h: init.headers }); return Response.json({ Code: 0, Data: { Items: items } }); };
  const lib = await z.fetchZhihuUserLibrary('reader-token', 'access-secret', ok);
  assert.equal(lib.expired, false);
  assert.equal(lib.collections.length, 1);
  assert.deepEqual({ ...lib.collections[0], id: undefined }, { id: undefined, title: '标题 & 副题', summary: '第一段\n摘要', url: 'https://www.zhihu.com/question/1/answer/2', contentType: 'answer', likeCount: 12, author: '答主' });
  assert.deepEqual(calls.map(c => c.url).sort(), ['https://developer.zhihu.com/api/v1/user/collections?Limit=20', 'https://developer.zhihu.com/api/v1/user/contents?ContentType=all&Limit=10']);
  for (const c of calls) {
    assert.equal(c.h.Authorization, 'Bearer access-secret'); assert.equal(c.h['X-OAuth-Token'], 'reader-token');
    assert.match(c.h['X-Request-Timestamp'], /^\d{10}$/); assert.equal(c.h['Content-Type'], 'application/json');
  }
  for (const expired of [async () => new Response('', { status: 401 }), async () => new Response('', { status: 403 }), async () => Response.json({ Code: 20001, Message: 'auth' })]) {
    const seen = [];
    const r = await z.fetchZhihuUserLibrary('reader-token', 'access-secret', async (url, init) => { seen.push(init.headers['X-OAuth-Token']); return expired(); });
    assert.deepEqual(r, { expired: true, collections: [], contents: [] });
    assert.ok(seen.every(t => t === 'reader-token') && seen.length === 2, 'no retry without the reader token');
  }
  assert.deepEqual(await z.fetchZhihuUserLibrary('', 'access-secret', ok), { expired: true, collections: [], contents: [] });
});

test('sealed cookies round-trip, reject tampering, the wrong key and expiry', () => {
  const now = Date.now();
  const s = { accessToken: 'secret-token', expiresAt: now + 60_000, user: { name: '读者' } };
  const sealed = z.sealSession(s, cfg.cookieKey);
  assert.ok(!sealed.includes('secret-token') && !Buffer.from(sealed, 'base64url').toString('latin1').includes('secret-token'));
  assert.deepEqual(z.openSession(sealed, cfg.cookieKey, now), s);
  const raw = Buffer.from(sealed, 'base64url'); raw[raw.length - 1] ^= 1;
  assert.equal(z.openSession(raw.toString('base64url'), cfg.cookieKey, now), null);
  assert.equal(z.openSession(sealed, z.oauthConfig({ ...env, OAUTH_COOKIE_SECRET: 'other' }).cookieKey, now), null);
  assert.equal(z.openSession(sealed, cfg.cookieKey, now + 61_000), null);
  assert.equal(z.openSession('garbage', cfg.cookieKey), null);
  assert.deepEqual(z.publicUser(s), { name: '读者' });
  const { state, cookie: nonce } = z.createInitChallenge(cfg.cookieKey, now);
  assert.ok(z.validInitNonce(nonce, cfg.cookieKey, now + 1000));
  assert.ok(z.validInitNonce(nonce, cfg.cookieKey, now + 1000, state));
  assert.equal(z.validInitNonce(nonce, cfg.cookieKey, now + 1000, 'wrong-state'), false);
  assert.equal(z.validInitNonce(nonce, cfg.cookieKey, now + 601_000), false);
  assert.equal(z.validInitNonce(undefined, cfg.cookieKey, now), false);
  assert.equal(z.validInitNonce(z.seal({ n: 'short', exp: now + 9e5 }, cfg.cookieKey), cfg.cookieKey, now), false);
});

const site = 'https://room-test.onrender.com', invite = 'a-long-invitation-for-a-fixture-only';
const renv = { NODE_ENV: 'production', RENDER: 'true', FLUFFY_REVIEW_SERVICE: '1', RENDER_EXTERNAL_URL: site, REVIEW_INVITE: invite, REVIEW_REQUIRE_INVITE: '1', REVIEW_PROVIDER: 'deepseek', REVIEW_MODEL_API_KEY: 'fixture-service-key', REVIEW_MODEL_ID: 'fixture-model' };
const auth = { authorization: 'Basic ' + Buffer.from('judge:' + invite).toString('base64') };
const rq = (path, headers = {}, method = 'GET') => new Request(site + path, { method, headers: { host: 'room-test.onrender.com', ...headers } });

test('a missing invitation shows a warm HTML guide to pages, but keeps JSON for APIs', async () => {
  const page = reviewAccess(rq('/', { accept: 'text/html,application/xhtml+xml' }), renv);
  assert.equal(page.status, 401);
  assert.match(page.headers.get('www-authenticate'), /^Basic realm="Fluffy reading room"/);
  assert.match(page.headers.get('content-type'), /text\/html/);
  const html = await page.text();
  assert.match(html, /在系统浏览器中打开/); assert.match(html, /judge/); assert.match(html, /wattson-law\.github\.io\/fluffy-roundtable/);
  assert.ok(!html.includes(invite));
  for (const r of [rq('/api/roundtable/chat', { accept: 'text/html' }), rq('/', { accept: 'application/json' }), rq('/')]) {
    const res = reviewAccess(r, renv);
    assert.equal(res.status, 401); assert.deepEqual(await res.json(), { error: 'invite_required' });
    assert.ok(res.headers.get('www-authenticate'));
  }
});

test('only the Zhihu callback GET may arrive cross-site; other APIs and methods stay same-site', () => {
  const cross = { ...auth, 'sec-fetch-site': 'cross-site' };
  assert.equal(reviewAccess(rq('/api/auth/zhihu/callback?authorization_code=x', cross), renv), null);
  assert.equal(reviewAccess(rq('/api/auth/zhihu/callback', cross, 'POST'), renv)?.status, 403);
  for (const p of ['/api/auth/zhihu/me', '/api/auth/zhihu/login', '/api/roundtable/chat']) assert.equal(reviewAccess(rq(p, cross), renv)?.status, 403);
  assert.equal(reviewAccess(rq('/api/auth/zhihu/callback', { 'sec-fetch-site': 'cross-site' }), renv)?.status, 401);
  assert.equal(reviewAccess(rq('/api/auth/zhihu/logout', { ...auth, origin: site }, 'POST'), renv), null);
});

test('proxy whitelists exactly the four Zhihu auth routes and budgets were raised', async () => {
  assert.deepEqual(zhihuAuthRoutes, ['/api/auth/zhihu/login', '/api/auth/zhihu/callback', '/api/auth/zhihu/me', '/api/auth/zhihu/logout']);
  const { readFile } = await import('node:fs/promises');
  const proxy = await readFile(new URL('../src/proxy.ts', import.meta.url), 'utf8');
  assert.match(proxy, /zhihuAuthRoutes\.includes\(p\)/);
  const t = Date.UTC(2026, 11, 4, 10);
  assert.ok(reviewBudget.chat.take(30, t), 'a judge can send 30 turns in a minute');
  const svc = await readFile(new URL('../src/lib/review-service.ts', import.meta.url), 'utf8');
  for (const raised of [/chat: budget\(60, 3000\)/, /chatPerIp: ipBudget\(12, 80\)/, /chatVip: budget\(30, 500\)/, /catalog: budget\(60, 1200\)/]) assert.match(svc, raised);
});

test('anySignal and timeoutSignal work without the native AbortSignal.any/timeout', async () => {
  for (const native of [true, false]) {
    const a = new AbortController(), b = new AbortController();
    const s = anySignal([a.signal, b.signal], native);
    assert.equal(s.aborted, false);
    b.abort('why'); assert.equal(s.aborted, true); assert.equal(s.reason, 'why');
    const pre = new AbortController(); pre.abort('early');
    assert.equal(anySignal([new AbortController().signal, pre.signal], native).reason, 'early');
    const t = timeoutSignal(10, native);
    await new Promise(r => setTimeout(r, 40));
    assert.equal(t.aborted, true); assert.equal(t.reason.name, 'TimeoutError');
  }
});

test('the hot feed labels its snapshot by the Beijing day it was synced', () => {
  assert.equal(snapshotDayLabel('2026-12-02T02:56:26.143Z'), '12月2日实采快照');
  assert.equal(snapshotDayLabel('2026-12-01T17:00:00.000Z'), '12月2日实采快照');
  assert.equal(snapshotDayLabel(undefined), '实采快照');
});
