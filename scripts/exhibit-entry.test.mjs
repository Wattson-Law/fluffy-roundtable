import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { judgeReceipt, addJudgeEntrance } from '../roadshow/judge-entry.mjs';
const env = { REVIEW_ACCEPTANCE:'success', REVIEW_ACCEPTED_ARTIFACT:'3'.repeat(64), REVIEW_SITE_URL:'https://judges.example.org/', REVIEW_PUBLIC_HOST:'judges.example.org', GITHUB_REF:'refs/heads/main', GITHUB_EVENT_NAME:'push', GITHUB_SHA:'2'.repeat(40), GITHUB_RUN_ID:'1234', REVIEW_INVITE:'private-invite-must-not-leak' };

test('configuring a hostname, running a PR, or a failed release alone never promotes the judge entrance',()=>{
  assert.equal(judgeReceipt({REVIEW_SITE_URL:env.REVIEW_SITE_URL}), null);
  assert.equal(judgeReceipt({...env,REVIEW_ACCEPTANCE:'failure',REVIEW_ACCEPTED_ARTIFACT:''}),null);
  for(const patch of [{REVIEW_ACCEPTANCE:'failure'},{REVIEW_ACCEPTANCE:'skipped'},{REVIEW_ACCEPTANCE:''},{GITHUB_EVENT_NAME:'pull_request'}, {GITHUB_REF:'refs/heads/other'}, {GITHUB_SHA:'main'},{GITHUB_RUN_ID:''},{REVIEW_ACCEPTED_ARTIFACT:'bad'}, {REVIEW_PUBLIC_HOST:'elsewhere.example.org'}, {REVIEW_PUBLIC_HOST:'127.0.0.1',REVIEW_SITE_URL:'https://127.0.0.1'}, {REVIEW_SITE_URL:'https://judges.example.org/?invite=wrong'}, {REVIEW_SITE_URL:'https://user@judges.example.org'}, {REVIEW_SITE_URL:'https://judges.example.org:444'}]) assert.throws(()=>judgeReceipt({...env,...patch}));
  assert.deepEqual(judgeReceipt(env),{origin:'https://judges.example.org',revision:env.GITHUB_SHA,artifact:env.REVIEW_ACCEPTED_ARTIFACT,workflowRun:env.GITHUB_RUN_ID});
});

test('both audience pages show a plain, referrer-free verified origin or a clear non-live alternative',async()=>{
  for(const page of ['index','presenter']) {
    const template=await readFile(new URL('../roadshow/'+page+'.html',import.meta.url),'utf8');
    const live=addJudgeEntrance(template,judgeReceipt(env)), offline=addJudgeEntrance(template,null);
    assert.match(live,/<a [^>]*data-judge-entry[^>]*href="https:\/\/judges\.example\.org"[^>]*>/);
    assert.match(live,/rel="noreferrer"/);assert.ok(!live.includes(env.REVIEW_INVITE));
    assert.ok(!offline.includes('data-judge-entry') && !offline.includes('judges.example.org'));
    assert.match(offline,/公开体验/); assert.ok(!live.includes('<!-- judge-')&&!offline.includes('<!-- judge-'));
  }
});
