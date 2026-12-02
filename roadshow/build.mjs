import { mkdir, readFile, writeFile, cp, copyFile, mkdtemp, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
import prefix from 'autoprefixer';
import { unzipSync, strFromU8 } from 'fflate';
import { exhibitOriginals } from './sketchbook.mjs';
import { judgeReceipt, addJudgeEntrance } from './judge-entry.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = path.resolve(here, '..');
process.chdir(root); // Tailwind globs and the same TS path aliases as the real app.
const resolveHere = createRequire(import.meta.url);
const dist = path.join(root,'dist');
await mkdir(dist,{recursive:true});
const stage = await mkdtemp(path.join(dist,'pages-stage-'));
const out = p => path.join(stage,p);
const src = p => path.join(root,p);
for(const p of ['app/assets','trial','downloads','media']) await mkdir(out(p),{recursive:true});
await cp(src('public/companions'), out('companions'), {recursive:true});
const compiled = await build({
  absWorkingDir:root, nodePaths:[path.join(here,'node_modules')], entryPoints:{room:path.join(here,'room.tsx')},
  // The launcher and the real component tree must use the same React even in a full dev checkout.
  alias:Object.fromEntries(['react','react-dom'].map(p=>[p,path.dirname(resolveHere.resolve(p+'/package.json'))])),
  bundle:true, minify:true, metafile:true, charset:'utf8', legalComments:'eof', target:'es2022',
  outdir:out('app/assets'),assetNames:'art/[hash]',publicPath:'./app/assets',
  define:{'process.env.NODE_ENV':'"production"',__FLUFFY_PUBLIC_EXHIBIT__:'true'},
  plugins:[{name:'approved-art',setup(b){
    b.onResolve({filter:/\.(png|webp)$/}, a => a.namespace==='art-wrapper' ? {path:a.path,namespace:'art-file'} : {path:path.resolve(a.resolveDir,a.path),namespace:'art-wrapper'});
    b.onLoad({filter:/.*/,namespace:'art-wrapper'}, a => ({contents:`import url from ${JSON.stringify(a.path)}; export default {src:url}`,loader:'js'}));
    b.onLoad({filter:/.*/,namespace:'art-file'}, async a=>({contents:await readFile(a.path),loader:'file'}));
  }}],
});
if(Object.keys(compiled.metafile.inputs).some(p=>/(?:^|[/\\])(?:app[/\\]api|lib[/\\](?:llm|pet-model|zhihu[^/\\]*)\.ts)/.test(p))) throw Error('Server module in public build');
const styleText=(await Promise.all(['globals.css','reading-room.css','community-feed.css','companions.css'].map(p=>readFile(src('src/app/'+p),'utf8')))).join('\n');
const {css}=await postcss([tailwind(src('tailwind.config.ts')),prefix]).process(styleText,{from:src('src/app/globals.css')});
await writeFile(out('app/assets/base.css'),css);
const policy = `default-src 'none'; script-src 'self'; img-src 'self' data:; media-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'`;
const head = `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="${policy}">`;
await writeFile(out('index.html'),`<!doctype html><html lang="zh-CN"><head>${head}<link rel="icon" href="./media/fox.webp"><meta name="description" content="逛热榜，读不同人的回答。把在意的一句带到窗边，和看山、糯糯、圆咕、摇摇聊聊。"><title>毛茸茸圆桌 · 窗边阅读与伙伴陪伴</title><link rel="stylesheet" href="./app/assets/base.css"><link rel="stylesheet" href="./app/assets/room.css"><script defer src="./app/assets/room.js"></script></head><body class="font-sans antialiased"><div id="window-seat"></div><noscript>阅读与互动需要 JavaScript。<a href="./roadshow.html">查看产品路演</a>也能观看演示影片。</noscript></body></html>`);
// Preserve older /app/?sample=... bookmarks on project Pages and custom domains, without a second store or app.
await writeFile(out('app/index.html'),`<!doctype html><html lang="zh-CN"><head>${head}<link rel="icon" href="../media/fox.webp"><title>前往阅读广场</title><script defer src="./legacy-entry.js"></script></head><body><a href="../">进入阅读广场</a></body></html>`);
await writeFile(out('app/legacy-entry.js'),`const home = new URL('../', location.href); home.search = location.search; home.hash = location.hash; location.replace(home);`);
const review=judgeReceipt(process.env);
const pitch=await exhibitOriginals(await readFile(path.join(here,'index.html'),'utf8'),src,out);
await writeFile(out('roadshow.html'),addJudgeEntrance(pitch,review));
await writeFile(out('presenter.html'),addJudgeEntrance(await readFile(path.join(here,'presenter.html'),'utf8'),review));
for(const p of ['roadshow.css','sketchbook-viewer.js']) await copyFile(path.join(here,p),out(p));
const mediaHome='docs/visual-target-v6.1';
const media={'room.webp':`${mediaHome}/source/assets/小屋/room.webp`,'table.webp':'assets/cabin-v2/round-table-watercolor.webp','cabin.png':`${mediaHome}/media/cabin.png`,'walkthrough.mp4':`${mediaHome}/media/walkthrough.mp4`};
for(const pet of ['cat','owl','dog','fox']) media[`${pet}.webp`]=`${mediaHome}/source/assets/对话/${pet}0.webp`;
for(const [dest,file] of Object.entries(media)) await copyFile(src(file),out('media/'+dest));
// This separate anonymous trial is the already-reviewed, portable reader kit, served unchanged.
const kit=await readFile(src('docs/reader-trial/window-seat.zip'));
const trial=unzipSync(kit,{filter:f=>f.name==='window-seat.html' && f.originalSize < 20_000_000})['window-seat.html'];
if(!trial || !strFromU8(trial.subarray(0,1600)).includes("connect-src 'none'")) throw Error('Missing the verified offline trial');
await writeFile(out('trial/index.html'),trial); await writeFile(out('downloads/window-seat.zip'),kit);
await writeFile(out('.nojekyll'),'');
// Public provenance makes it possible to verify a specific release without account/API access.
const sha=process.env.GITHUB_SHA ?? process.env.ROADSHOW_REVISION ?? 'local';
const run=process.env.GITHUB_RUN_ID;
await writeFile(out('release.json'),JSON.stringify({
  product:'fluffy-roundtable', review, revision:/^[a-f0-9]{40}$/.test(sha)?sha:'local',
  workflowRun:run && /^\d+$/.test(run) ? run : null,
})+'\n');
// Only replace this generated folder, never the repo, dist root, or the approved reader kit.
const destination=path.resolve(dist,'pages');
if(path.dirname(destination)!==dist || path.basename(destination)!=='pages') throw Error('Invalid output');
await rm(destination,{recursive:true,force:true}); await rename(stage,destination);
console.log('Published files ready in dist/pages: pitch, presenter, real app, trial, video and offline kit.');
