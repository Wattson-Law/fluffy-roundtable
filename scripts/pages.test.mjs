import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const site = path.join(root, 'dist/pages');
const text = (p) => readFile(path.join(site, p), 'utf8');
const served = async (p) => assert.ok((await stat(path.join(site, p))).isFile(), p);

test('audience can go from the pitch into the actual reading room, trial or offline backup, under a repo subpath', async () => {
  const home = await text('index.html');
  for (const p of ['app/', 'trial/', 'presenter.html', 'media/walkthrough.mp4', 'downloads/window-seat.zip']) assert.ok(home.includes(p), p);
  for (const p of ['app/index.html', 'trial/index.html', 'presenter.html', 'media/walkthrough.mp4', 'downloads/window-seat.zip', '.nojekyll']) await served(p);
  for (const p of ['index.html','app/index.html','presenter.html']) {
    const html = await text(p);
    assert.doesNotMatch(html, /(?:href|src|poster)="\/(?!\/)/);
    assert.match(html, /lang="zh-CN"/);
    for(const [,url] of html.matchAll(/(?:href|src|poster)="([^"]+)"/g)) {
      const dest = new URL(url, 'https://pages.invalid/project/'+p);
      if(dest.origin!=='https://pages.invalid') continue;
      assert.ok(dest.pathname.startsWith('/project/'), url);
      const file=decodeURIComponent(dest.pathname.slice(9)); await served(!file || file.endsWith('/') ? file+'index.html' : file);
    }
  }
});
test('public exhibit is explicitly local, cannot send chat, and ships no private config, server code or logs', async () => {
  assert.match(await text('index.html'), /不调用在线模型/);
  for(const p of ['app/index.html','trial/index.html']) assert.match(await text(p), /connect-src 'none'/);
  const files = await readdir(site,{recursive:true});
  for (const f of files) assert.doesNotMatch(f, /(^|[\\/])(?:\.env(?:\.|$)|\.git(?:[\\/]|$)|api|node_modules|tmp)(?:[\\/]|$)|\.(?:log|map)$/i);
  const release=JSON.parse(await text('release.json'));
  assert.equal(release.product,'fluffy-roundtable');
  assert.match(release.revision,/^(local|[a-f0-9]{40})$/);
  const js = await text('app/assets/room.js');
  assert.doesNotMatch(js, /token-plan\.cn-beijing|sk-(?:sp-)?[A-Za-z0-9._-]{20,}|QWEN_TOKEN_PLAN_INDIVIDUAL_API_KEY/);
});
