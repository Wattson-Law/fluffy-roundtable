import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewSettings, reviewAccess, budget, readJson, reviewHealth, liveReviewFeed } from '../src/lib/review-service.ts';
import { requestPetReply } from '../src/lib/pet-model.ts';
const site='https://room-test.onrender.com', invite='a-long-invitation-for-a-fixture-only';
const env={NODE_ENV:'production',RENDER:'true',FLUFFY_REVIEW_SERVICE:'1',RENDER_EXTERNAL_URL:site,RENDER_GIT_COMMIT:'a'.repeat(40),REVIEW_INVITE:invite,REVIEW_PROVIDER:'deepseek',REVIEW_MODEL_API_KEY:'fixture-service-key',REVIEW_MODEL_ID:'fixture-model'};
const path='/api/roundtable/chat';
const req=(method='GET', auth=true, extra={})=>new Request(site+path,{method,headers:{host:'room-test.onrender.com',...(auth?{authorization:'Basic '+Buffer.from('judge:'+invite).toString('base64')}:{}),...extra}});
test('only explicitly configured production credentials enable a hosted service; a personal plan cannot be promoted implicitly',()=>{
 assert.equal(reviewSettings(env)?.provider,'deepseek');
 assert.equal(reviewSettings({...env,REVIEW_PROVIDER:'token-plan',REVIEW_MODEL_API_KEY:'sk-sp-fixture-only'})?.provider,'token-plan');
 for(const changes of [{NODE_ENV:'development'},{FLUFFY_REVIEW_SERVICE:'0'},{REVIEW_INVITE:'short'}, {REVIEW_PROVIDER:'arbitrary-url'},{REVIEW_MODEL_ID:''},{RENDER_EXTERNAL_URL:'http://room-test.onrender.com'},{RENDER_EXTERNAL_URL:site+'/path'},{REVIEW_MODEL_API_KEY:''},{REVIEW_MODEL_API_KEY:'sk-sp-fixture-only'},{REVIEW_PROVIDER:'bailian',REVIEW_MODEL_API_KEY:'sk-sp-fixture-only'},{QWEN_TOKEN_PLAN_INDIVIDUAL_API_KEY:env.REVIEW_MODEL_API_KEY},{REVIEW_PROVIDER:'token-plan',REVIEW_MODEL_API_KEY:'sk-sp-local-only',QWEN_TOKEN_PLAN_INDIVIDUAL_API_KEY:'sk-sp-local-only'}]) assert.equal(reviewSettings({...env,...changes}),null);
 assert.equal(reviewHealth(env).revision,'a'.repeat(40)); assert.equal(reviewHealth({...env,REVIEW_INVITE:''}).ready,false);
 assert.ok(!JSON.stringify(reviewHealth(env)).includes(invite));
});
test('review access requires a judge invitation; writes additionally require the exact origin; proxies and caller-supplied URLs are not authorities',()=>{
 assert.equal(reviewAccess(req(),env),null); assert.equal(reviewAccess(req('GET',false),env)?.status,401);
 assert.equal(reviewAccess(req('POST'),env)?.status,403);
 assert.equal(reviewAccess(req('POST',true,{origin:site}),env),null);
 for(const headers of [{origin:'https://other.example'},{host:'other.example','x-forwarded-host':'room-test.onrender.com',origin:site},{origin:site,'sec-fetch-site':'cross-site'}]) assert.equal(reviewAccess(req('POST',true,headers),env)?.status,403);
 assert.equal(reviewAccess(req(),{...env,REVIEW_INVITE:''})?.status,503);
 assert.equal(reviewAccess(req('GET',false),{NODE_ENV:'development'}),null);
});
test('fixed budgets count attempted units before spending; failed reservations do not consume another slot',()=>{
 const b=budget(3,4); const t=Date.UTC(2026,10,30,10);
 assert.ok(b.take(2,t)); assert.equal(b.take(2,t),false); assert.ok(b.take(1,t)); assert.equal(b.take(1,t),false);
 assert.equal(b.take(2,t+60001),false); assert.ok(b.take(1,t+60001)); assert.equal(b.take(1,t+120001),false); assert.ok(b.take(2,t+86400000));
});
test('JSON reader rejects oversized streamed bodies without a Content-Length and rejects wrong media type',async()=>{
 const make=(text,ct='application/json')=>new Request(site,{method:'POST',headers:{'content-type':ct},body:text});
 assert.deepEqual(await readJson(make('{"ok":true}'),12),{ok:true,value:{ok:true}});
 assert.equal((await readJson(make('"一二三四"'),8)).status,413);
 assert.equal((await readJson(make('abc'),32)).status,400);
 assert.equal((await readJson(make('{}','text/plain'),32)).status,415);
});
test('a hosted pet uses only its own provider, retains persona validation and never follows a redirect',async()=>{
 const p={mode:'reader',turns:[{speaker:'user',text:'猫猫，今天就陪我坐一会吧。'}]};
 for(const [provider,endpoint] of [['deepseek','https://api.deepseek.com/chat/completions'],['bailian','https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions'],['token-plan','https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/chat/completions']]){
  const reply=await requestPetReply(p,reviewSettings({...env,REVIEW_PROVIDER:provider}),new AbortController().signal,async(url,init)=>{
   assert.equal(url,endpoint); assert.equal(init.redirect,'error'); assert.equal(init.headers.Authorization,'Bearer fixture-service-key'); assert.equal(JSON.parse(init.body).model,'fixture-model');
   return Response.json({choices:[{message:{content:JSON.stringify({speaker:'purr_cat',text:'好，那我坐你旁边。'})}}]});
  }); assert.equal(reply.speaker,'purr_cat');
 }
});

import { deployURL, validatedSite } from './deploy-review.mjs';
test('release only the tested revision to the Render hook; never send a judge password to an arbitrary URL',()=>{
 const sha='b'.repeat(40); const hook='https://api.render.com/deploy/srv-example123?key=fixture';
 assert.equal(deployURL(hook,sha).searchParams.get('ref'),sha); assert.throws(()=>deployURL(hook,'main'));
 assert.throws(()=>deployURL(hook.replace('api.render.com','invalid.example'),sha));
 assert.equal(validatedSite(site+'/'),site);
 for(const bad of ['https://fake.onrender.com.evil.test','http://example.onrender.com','https://user@example.onrender.com','https://example.onrender.com/a']) assert.throws(()=>validatedSite(bad));
});

test('an explicitly invited loopback rehearsal works without granting any hosted model or feed access',()=>{
 const origin='http://127.0.0.1:3100';
 const rehearsal={...env,RENDER:'',RENDER_EXTERNAL_URL:'',REVIEW_ORIGIN:origin,REVIEW_PREVIEW_ONLY:'1',REVIEW_MODEL_API_KEY:'',NEXT_PUBLIC_REVIEW_FEED:'live',ZHIHU_ACCESS_SECRET:'fixture'};
 const local=(auth=true)=>new Request(origin+'/',{headers:{host:'127.0.0.1:3100',...(auth?{authorization:'Basic '+Buffer.from('judge:'+invite).toString('base64')}: {})}});
 assert.equal(reviewAccess(local(false),rehearsal)?.status,401); assert.equal(reviewAccess(local(),rehearsal),null);
 assert.equal(reviewHealth(rehearsal).preview,true);assert.equal(reviewHealth(rehearsal).ready,false);
 assert.equal(reviewSettings({...rehearsal,REVIEW_MODEL_API_KEY:'fixture-service-key'}),null);
 assert.equal(liveReviewFeed(rehearsal),false);
 for(const changes of [{REVIEW_INVITE:''},{REVIEW_ORIGIN:site},{REVIEW_PREVIEW_ONLY:''}]) assert.equal(reviewAccess(local(),{...rehearsal,...changes})?.status,503);
 assert.equal(reviewAccess(req(),rehearsal)?.status,403);
});