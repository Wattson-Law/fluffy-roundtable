import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const localCLI = process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'ZhihuCLI', 'current', 'zhihu-cli.exe');
function fetchItems(args) {
  const exe = process.env.ZHIHU_CLI_PATH || (localCLI && existsSync(localCLI) ? localCLI : 'zhihu-cli');
  try {
    const response = JSON.parse(execFileSync(exe, args, {encoding:'utf8', timeout:90000, maxBuffer:16*1024*1024, windowsHide:true, stdio:['ignore','pipe','pipe']}));
    if (response.Code === 0 && Array.isArray(response.Data?.Items)) return response.Data.Items;
  } catch { /* Never include subprocess output or auth details in logs. */ }
  throw Error(`Zhihu ${args[0]} failed; existing catalog unchanged.`);
}
const clean = text => String(text ?? '').replace(/<[^>]+>|\[(?:图片|视频)\]/gu,'').replace(/[\u0000-\u0008\u000b-\u001f]/g,' ').trim();
function canonical(raw, answer) {
  try {
    const u = new URL(raw);
    const match = (answer ? /^\/question\/(\d+)\/answer\/(\d+)\/?$/ : /^\/question\/(\d+)\/?$/).exec(u.pathname);
    if (u.protocol === 'https:' && u.hostname === 'www.zhihu.com' && match) return {qid:match[1], id:match[2] ?? match[1], url:`https://www.zhihu.com${match[0].replace(/\/$/,'')}`};
  } catch { /* Ignore unrelated results. */ }
}
function paragraphs(text) {
  return clean(text).split(/\n+/).flatMap(p => {
    const lines = []; let line = '';
    for (const sentence of p.trim().match(/[^。！？]+[。！？]*|[。！？]+/gu) ?? []) {
      if (line.length >= 120) { lines.push(line); line = ''; }
      line += sentence;
    }
    return [...lines, line.trim()].filter(Boolean);
  }).join('\n\n');
}
export function assembleTopic(raw, hits) {
  const q = canonical(raw.Url,false); if (!q) return null;
  const title = clean(raw.Title); const answers = new Map();
  for (const hit of hits) {
    const a = canonical(hit.Url,true); const contentText = paragraphs(hit.ContentText);
    if (!a || a.qid !== q.id || hit.ContentType !== 'Answer' || !(Number(hit.VoteUpCount) > 0) || contentText.length < 80 || !hit.AuthorName || answers.has(a.id)) continue;
    answers.set(a.id,{id:a.id,title,url:a.url,author:clean(hit.AuthorName),authorBadge:clean(hit.Headline),contentText,authoritylevel:Number(hit.AuthorityLevel)||0,voteUpCount:Number(hit.VoteUpCount)||0,commentCount:Number(hit.CommentCount)||0,comments:(hit.CommentInfoList ?? []).map(c=>clean(c.Content)).filter(Boolean).slice(0,3)});
  }
  const best = [...answers.values()].sort((a,b)=>b.voteUpCount-a.voteUpCount).slice(0,3);
  if (best.length < 2) return null;
  const opening = (clean(raw.Summary) || best[0].contentText).replace(/\s+/gu,' ');
  const summary = opening.match(/^.{1,145}?[。！？](?:.{1,45}?[。！？])?/u)?.[0] ?? (opening.length > 115 ? opening.slice(0,115)+'…' : opening);
  return {id:q.id,title,url:q.url,thumbnailUrl:'',summary,answers:best};
}
async function sync() {
  const ranked = fetchItems(['hot','--limit','15']); const topics = [];
  for (const raw of ranked) {
    const title = clean(raw.Title);
    if (!title || /死亡|去世|遇难|寄生虫|争夺免费食物|性侵|杀人|命案|自杀|枪击/u.test(title)) continue;
    const topic = assembleTopic(raw,fetchItems(['search','zhihu','--query',title,'--count','5']));
    if (topic && !topics.some(t=>t.id===topic.id)) topics.push(topic);
    if (topics.length === 8) break;
  }
  if (topics.length < 6) throw Error(`Only ${topics.length} eligible discussions; existing catalog unchanged.`);
  const dir = new URL('../src/data/',import.meta.url); await mkdir(dir,{recursive:true});
  const tmp = new URL('live-hot-snapshot.json.tmp',dir);
  await writeFile(tmp, JSON.stringify({syncedAt:new Date().toISOString(),topics},null,2)+'\n');
  await rename(tmp,new URL('live-hot-snapshot.json',dir));
  for (const t of topics) console.log(`${t.answers.length} 回答 · ${t.title}`);
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await sync();
