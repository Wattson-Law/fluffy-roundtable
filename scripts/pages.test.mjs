import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const site = path.join(root, 'dist/pages');
const text = (p) => readFile(path.join(site, p), 'utf8');
const served = async (p) => assert.ok((await stat(path.join(site, p))).isFile(), p);

test('the project root mounts the reading product, with a separate pitch and backwards-compatible article links', async () => {
  const home = await text('index.html');
  assert.match(home, /id="window-seat"/);
  assert.ok(home.includes("<title>毛茸茸圆桌 · 窗边阅读与伙伴陪伴</title>"));
  const pitch = await text('roadshow.html');
  for (const p of ['trial/', 'presenter.html', 'media/walkthrough.mp4', 'downloads/window-seat.zip']) assert.ok(pitch.includes(p), p);
  const alias = await text('app/index.html');
  assert.match(alias, /legacy-entry\.js/);
  for (const p of ['index.html','app/index.html','roadshow.html','presenter.html']) {
    const html = await text(p);
    assert.doesNotMatch(html, /(?:href|src|poster)="\/(?!\/)/);
    assert.match(html, /lang="zh-CN"/);
    for (const [,url] of html.matchAll(/(?:href|src|poster)="([^"]+)"/g)) {
      const dest = new URL(url, 'https://pages.invalid/project/'+p);
      if(dest.origin!=='https://pages.invalid') continue;
      assert.ok(dest.pathname.startsWith('/project/'), url);
      const file=decodeURIComponent(dest.pathname.slice(9)); await served(!file || file.endsWith('/') ? file+'index.html' : file);
    }
  }
  await served('.nojekyll');
});
test('public exhibit is explicitly local, cannot send chat, and ships no private config, server code or logs', async () => {
  assert.match(await text('roadshow.html'), /不调用在线模型/);
  for(const p of ['index.html','app/index.html','trial/index.html']) assert.match(await text(p), /connect-src 'none'/);
  const files = await readdir(site,{recursive:true});
  for (const f of files) assert.doesNotMatch(f, /(^|[\\/])(?:\.env(?:\.|$)|\.git(?:[\\/]|$)|api|node_modules|tmp)(?:[\\/]|$)|\.(?:log|map)$/i);
  const release=JSON.parse(await text('release.json'));
  assert.equal(release.product,'fluffy-roundtable');
  assert.match(release.revision,/^(local|[a-f0-9]{40})$/);
  const js = await text('app/assets/room.js');
  assert.doesNotMatch(js, /token-plan\.cn-beijing|sk-(?:sp-)?[A-Za-z0-9._-]{20,}|QWEN_TOKEN_PLAN_INDIVIDUAL_API_KEY/);
});

// The same component graph is also built as the file:// reader trial, which has no Node global.
test('the normal standalone client does not require process or silently enter exhibit mode', async () => {
  const {build}=await import('esbuild');
  const {runInNewContext}=await import('node:vm');
  for(const exhibit of [false,true]) {
    const r=await build({entryPoints:[path.join(root,'src/lib/public-exhibit.ts')],write:false,bundle:true,
      format:'iife',globalName:'voice',platform:'browser', define:exhibit?{__FLUFFY_PUBLIC_EXHIBIT__:'true'}:{}});
    const scope={}; runInNewContext(r.outputFiles[0].text,scope);
    assert.equal(scope.voice.publicExhibit,exhibit);
    assert.equal(scope.voice.readingHref('/?sample=test'),exhibit?'?sample=test':'/?sample=test');
  }
});

test('the introduction visibly indexes the four approved design sheets, twelve actions and three original transitions', async () => {
  const pitch = await text('roadshow.html');
  assert.ok(pitch.includes('id="artbook"'), 'the character art is missing from the introduction');
  assert.ok(pitch.includes('href="#artbook"'), 'the gallery must be reachable from the introduction navigation');
  const same = async (published, original) => assert.ok((await readFile(path.join(site,published))).equals(await readFile(path.join(root,original))),original);
  for (const pet of ['liukanshan','ginger-cat','owl','shiba']) {
    for (const [kind, original] of [['views',`assets/turnarounds/${pet}-turnaround-sheet.png`],['actions',`assets/action-poses/v1/previews/${pet}.png`]]) {
      const png=`media/sketchbook/${pet}-${kind}.png`, preview=`media/sketchbook/${pet}-${kind}.webp`;
      assert.ok(pitch.includes(`href="${png}"`) && pitch.includes(`src="${preview}"`), 'missing preview or original: '+pet+' '+kind);
      await same(png,original); const statInfo=await stat(path.join(site,preview)); assert.ok(statInfo.size<110_000,preview);
    }
  }
  for (const pose of ['liukanshan-writing','liukanshan-magnifier','liukanshan-reading','ginger-cat-sleeping','ginger-cat-walking','ginger-cat-chasing-butterfly','owl-flying','owl-thinking','owl-laughing','shiba-laughing','shiba-chasing-ball','shiba-resting']) {
    const url=`media/sketchbook/${pose}.png`; assert.ok(pitch.includes(`href="${url}"`),pose);
    await same(url,`assets/action-poses/v1/poses/${pose}.png`);
  }
  for (const name of ['01-open','03-speaker-handoff','02-card-and-close']) {
    const url=`media/sketchbook/${name}.gif`; assert.ok(pitch.includes(`href="${url}"`));
    assert.ok(!pitch.includes(`src="${url}"`),'motion must only play on request');
    await same(url,`docs/visual-target-v6.1/media/${name}.gif`);
  }
});

test('all companion art is served unchanged under a project subpath', async () => {
  assert.match(await text('index.html'), /media-src 'self';/);
  const sheet = await readFile(path.join(site,'companions/nuonuo-wake-sheet.webp'));
  assert.equal(sheet.toString('ascii',8,12), 'WEBP');
  assert.ok(sheet.length < 110_000);
  const art = ['nuonuo-wake-sheet.webp','cabin-arrival.mp4','cabin-arrival-poster.webp','afternoon-cabin-stage.webp','rainy-night-stage.webp'];
  const stage = ['cabin-empty-stage','cabin-table-front','yaoyao-fierce','nuonuo-comfort','yuangu-smirk','kanshan-note',
    ...['kanshan','nuonuo','yuangu','yaoyao'].map(pet => `seat-${pet}-gaze`)];
  for (const name of stage) {
    const file = name + '.webp';
    const data = await readFile(path.join(site,'companions',file));
    assert.equal(data.toString('ascii',8,12), 'WEBP');
    assert.ok(data.length < 110_000, file);
    art.push(file);
  }
  for(const pet of ['kanshan','nuonuo','yaoyao','yuangu']) for(const mood of ['wave','listen','cheer','offer','sleepy','curious']) art.push(`stickers/${pet}_${mood}.webp`);
  for(const file of art) {
    assert.deepEqual(await readFile(path.join(site,'companions',file)), await readFile(path.join(root,'public/companions',file)));
  }
});
