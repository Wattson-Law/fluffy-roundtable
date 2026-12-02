import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * 看山「知乎相关帖子推荐」数据同步。
 *
 * 只保留同题多回答、真实高赞、可安全公开展示的知乎内容：
 * - 输出结构与 src/data/live-hot-snapshot.json 完全同构；
 * - 仅额外增加 themes / keywords 两个匹配字段；
 * - thumbnailUrl 永远为空，静态 Pages 不发任何外链图片请求；
 * - 子进程按主题、按查询串行执行，且绝不打印鉴权信息。
 */

const MIN_VOTES = 10;
const MAX_ANSWERS = 3;

const SCENARIOS = [
  {
    theme: 'boss_scolded',
    slug: 'boss',
    label: '被老板/领导骂了、职场甩锅委屈',
    queries: ['被老板骂 委屈 怎么办', '领导甩锅 职场 怎么办'],
    keywords: ['老板', '领导', '挨骂', '批评', '背锅', '甩锅', '委屈', '职场'],
  },
  {
    theme: 'betrayed',
    slug: 'betray',
    label: '被同事/朋友/闺蜜背刺、打小报告',
    queries: ['同事 背后打小报告 怎么办', '朋友 背叛 背刺 怎么处理', '被朋友背叛 怎么走出来'],
    keywords: ['背刺', '背叛', '小报告', '打小报告', '同事', '朋友', '假朋友', '职场'],
  },
  {
    theme: 'partner_cold',
    slug: 'partner',
    label: '对象敷衍、只回嗯、冷淡、不爱了',
    queries: ['对象 敷衍 回消息冷淡 怎么办', '恋爱 敷衍 变冷淡', '如何高情商处理男朋友的冷淡'],
    keywords: ['对象', '男朋友', '女朋友', '恋爱', '冷淡', '敷衍', '回消息', '感情'],
  },
  {
    theme: 'anxious_burnout',
    slug: 'anxious',
    label: '心情不好、工作内耗、焦虑迷茫',
    queries: ['心情不好 精神内耗 怎么办', '精神内耗 严重 怎么办', '上班 焦虑 想辞职 怎么办'],
    keywords: ['焦虑', '内耗', '迷茫', '压力', '心情不好', '上班', '职场', '失眠'],
  },
];

const SENSITIVE = /自杀|轻生|身亡|去世|遇难|死亡|命案|凶杀|杀人|枪击|性侵|强奸|猥亵|家暴|虐待|割腕|跳楼|坠楼|坠下|绝笔|遗书|抑郁|精神分裂|tiao楼/iu;
// 历史典故里的「兵败自杀」不是风险内容，先剔除这几种用法再判敏感。
const HISTORICAL_SAFE = /兵败自杀|自刎|殉国|自缢/gu;
// 搜索接口偶尔返回从半句开始的截断摘要；这种段落无法独立阅读，直接丢弃。
const TRUNCATED = /^(?:但|但是|可是|不过|然而|所以|因此|于是|而且|另外|还有|同时|反之|总之|做完|做到|说完|讲到|回到|过了|这样一来|换句话说|也就是说)/u;
const AD = /加微信|加\s*[vV]|微信号|vx|扫码|二维码|公众号|公主号|付费|收费|课程咨询|课程报名|付费课程|买课|报课|代写|兼职|刷单|私信我|联系我|咨询请|咨询加|包过/iu;
const AD_LINE = /微信|weixin|vx|v[：:]|加我|扫码|二维码|公众号|公主号|私信|课程学习|付费|咨询请|咨询指导|联系我|关注我|关注可|找我聊|[：:]\s*[A-Za-z][A-Za-z0-9_-]{3,}/iu;
const SUMMARY_FILLER = /^(?:不请自来|谢邀|匿了|先说结论|利益相关|人在.{0,12}刚下飞机)/u;

const localCLI = process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'ZhihuCLI', 'current', 'zhihu-cli.exe');

function search(query) {
  return fetchItems(['search', 'zhihu', '--query', query, '--count', '8']);
}

function fetchItems(args) {
  const exe = process.env.ZHIHU_CLI_PATH || (localCLI && existsSync(localCLI) ? localCLI : 'zhihu-cli');
  try {
    const response = JSON.parse(execFileSync(exe, args, {
      encoding: 'utf8', timeout: 90000, maxBuffer: 16 * 1024 * 1024, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    }));
    if (response.Code === 0 && Array.isArray(response.Data?.Items)) return response.Data.Items;
  } catch {
    /* 永不把子进程输出或鉴权细节写进日志。 */
  }
  throw Error(`Zhihu ${args[0]} failed; existing companion picks unchanged.`);
}

const clean = text => String(text ?? '')
  .replace(/<[^>]+>|\[(?:图片|视频)\]/gu, '')
  .replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ')
  .replace(/([\u4e00-\u9fff”’）])\s*,\s*/gu, '$1，')
  .replace(/([\u4e00-\u9fff”’）])\s*\?\s*/gu, '$1？')
  .replace(/([\u4e00-\u9fff”’）])\s*:\s*/gu, '$1：')
  .replace(/([\u4e00-\u9fff”’）])\s*;\s*/gu, '$1；')
  .trim();

const isSensitive = text => SENSITIVE.test(String(text ?? '').replace(HISTORICAL_SAFE, ''));

function titleOf(text) {
  return clean(text)
    .replace(/\s*-\s*知乎\s*$/u, '')
    .replace(/\s+/g, ' ')
    .replace(/([\u4e00-\u9fff”’）])\s*,\s*/gu, '$1，')
    .replace(/([\u4e00-\u9fff”’）])\s*\?\s*/gu, '$1？')
    .replace(/([\u4e00-\u9fff”’）])\s*:\s*/gu, '$1：')
    .replace(/([\u4e00-\u9fff”’）])\s*;\s*/gu, '$1；')
    .trim();
}

function canonical(raw, answer) {
  try {
    const u = new URL(raw);
    const match = (answer ? /^\/question\/(\d+)\/answer\/(\d+)\/?$/ : /^\/question\/(\d+)\/?$/).exec(u.pathname);
    if (u.protocol === 'https:' && u.hostname === 'www.zhihu.com' && match) {
      return { qid: match[1], id: match[2] ?? match[1], url: `https://www.zhihu.com${match[0].replace(/\/$/, '')}` };
    }
  } catch {
    /* 忽略站外或畸形链接。 */
  }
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

function badgeOf(text) {
  const lines = clean(text)
    .split(/\n+/)
    .map(line => line.replace(/\s+/g, ' ').trim())
    .filter(line => line && !AD_LINE.test(line));
  const seen = new Set();
  const unique = lines.filter(line => {
    const key = line.slice(0, 8);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const joined = unique.join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  return joined.length > 70 ? `${joined.slice(0, 70)}…` : joined;
}

function answerFrom(hit, topicTitle) {
  const a = canonical(hit.Url, true);
  if (!a || hit.ContentType !== 'Answer') return null;
  const author = clean(hit.AuthorName).replace(/\s+/g, ' ');
  const contentText = paragraphs(hit.ContentText);
  const authorBadge = badgeOf(hit.Headline);
  const voteUpCount = Number(hit.VoteUpCount) || 0;
  if (!author || contentText.length < 80 || voteUpCount < MIN_VOTES) return null;
  if (TRUNCATED.test(contentText)) return null;
  if (isSensitive(`${topicTitle} ${contentText} ${authorBadge}`) || AD.test(contentText)) return null;
  const comments = (hit.CommentInfoList ?? [])
    .map(c => clean(c.Content))
    .filter(c => c.length >= 4 && !isSensitive(c) && !AD.test(c))
    .slice(0, 3);
  return {
    id: a.id,
    title: topicTitle,
    url: a.url,
    author,
    authorBadge,
    contentText,
    authoritylevel: Number(hit.AuthorityLevel) || 0,
    voteUpCount,
    commentCount: Number(hit.CommentCount) || 0,
    comments,
  };
}

function collect(scenario) {
  const groups = new Map();
  for (const query of scenario.queries) {
    for (const hit of search(query)) {
      if (hit.ContentType !== 'Answer') continue;
      const a = canonical(hit.Url, true);
      const title = titleOf(hit.Title);
      if (!a || !title || isSensitive(title)) continue;
      if (!groups.has(a.qid)) groups.set(a.qid, { qid: a.qid, title, summarySource: clean(hit.Summary), hits: new Map() });
      const group = groups.get(a.qid);
      const previous = group.hits.get(a.id);
      if (!previous || String(hit.ContentText ?? '').length > String(previous.ContentText ?? '').length) group.hits.set(a.id, hit);
    }
  }
  return [...groups.values()].map(group => {
    const answers = new Map();
    for (const hit of group.hits.values()) {
      const answer = answerFrom(hit, group.title);
      if (answer) answers.set(answer.id, answer);
    }
    const sorted = [...answers.values()].sort((a, b) => b.voteUpCount - a.voteUpCount);
    return { ...group, answers: sorted };
  }).filter(group => group.answers.length >= 1);
}

function score(scenario, candidate) {
  const top = candidate.answers.slice(0, 2).reduce((sum, a) => sum + a.voteUpCount, 0);
  const relevance = scenario.keywords.filter(word => candidate.title.includes(word)).length;
  return top + relevance * 100 + candidate.answers.length * 5 + (candidate.answers.length >= MAX_ANSWERS ? 20 : 0);
}

function augment(candidate) {
  const known = new Set(candidate.answers.map(a => a.id));
  for (const hit of search(candidate.title)) {
    if (hit.ContentType !== 'Answer') continue;
    const a = canonical(hit.Url, true);
    if (!a || a.qid !== candidate.qid || known.has(a.id)) continue;
    const answer = answerFrom(hit, candidate.title);
    if (!answer) continue;
    candidate.answers.push(answer);
    known.add(answer.id);
  }
  candidate.answers.sort((a, b) => b.voteUpCount - a.voteUpCount);
}

function pickFor(scenario, used) {
  const candidates = collect(scenario).sort((a, b) => score(scenario, b) - score(scenario, a));
  const chosen = [];
  for (const candidate of candidates) {
    if (used.has(candidate.qid)) continue;
    if (process.env.DEBUG_ZHIHU_PICKS) console.log(`[${scenario.theme}] ${candidate.answers.length} 条可用回答 · ${candidate.title}`);
    if (candidate.answers.length < MAX_ANSWERS) augment(candidate);
    if (candidate.answers.length < 2) continue;
    chosen.push(candidate);
    used.add(candidate.qid);
    if (chosen.length === 2) return chosen;
  }
  throw Error(`Only ${chosen.length} eligible discussions for ${scenario.theme}; existing companion picks unchanged.`);
}

function summaryOf(candidate, best) {
  const source = candidate.summarySource && !/^\[(?:图片|视频)\]$/u.test(candidate.summarySource)
    ? candidate.summarySource
    : best.contentText;
  const opening = source.replace(/\s+/g, ' ').trim();
  const sentences = opening.match(/[^。！？]+[。！？]?/gu) ?? [];
  let out = '';
  let used = 0;
  for (const sentence of sentences) {
    const text = sentence.trim();
    if (!text || SUMMARY_FILLER.test(text)) continue;
    if (used >= 2) break;
    if (out && out.length + text.length > 145) break;
    out += text;
    used += 1;
    if (out.length >= 45) break;
  }
  if (out.length < 20) out = opening.slice(0, 115);
  return out.length > 145 ? `${out.slice(0, 145)}…` : out;
}

function themesFor(primary) {
  return [primary];
}

function keywordsFor(scenario, candidate) {
  const present = scenario.keywords.filter(word => candidate.title.includes(word));
  return [...new Set([...present, ...scenario.keywords])].slice(0, 10);
}

function topicFor(scenario, candidate, slot) {
  const answers = candidate.answers.slice(0, MAX_ANSWERS);
  const summary = summaryOf(candidate, answers[0]);
  return {
    id: `pick-${scenario.slug}-${slot}`,
    title: candidate.title,
    url: `https://www.zhihu.com/question/${candidate.qid}`,
    thumbnailUrl: '',
    summary,
    themes: themesFor(scenario.theme),
    keywords: keywordsFor(scenario, candidate),
    answers,
  };
}

async function sync() {
  const used = new Set();
  const topics = [];
  for (const scenario of SCENARIOS) {
    for (const [index, candidate] of pickFor(scenario, used).entries()) {
      topics.push(topicFor(scenario, candidate, index + 1));
    }
  }
  const dir = new URL('../src/data/', import.meta.url);
  await mkdir(dir, { recursive: true });
  const tmp = new URL('companion-picks-snapshot.json.tmp', dir);
  await writeFile(tmp, `${JSON.stringify({ syncedAt: new Date().toISOString(), topics }, null, 2)}\n`);
  await rename(tmp, new URL('companion-picks-snapshot.json', dir));
  for (const topic of topics) {
    console.log(`${topic.answers.length} 回答 · ${topic.answers.reduce((sum, a) => sum + a.voteUpCount, 0)} 赞 · [${topic.themes.join('+')}] ${topic.title}`);
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await sync();