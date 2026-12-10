import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewSettings, reviewAccess, budget, readJson, reviewHealth, liveReviewFeed, clientIp, ipBudget, reviewBudget, takeChatQuota } from '../src/lib/review-service.ts';
import { requestPetReply } from '../src/lib/pet-model.ts';
const site='https://room-test.onrender.com', invite='a-long-invitation-for-a-fixture-only';
const env={NODE_ENV:'production',RENDER:'true',FLUFFY_REVIEW_SERVICE:'1',RENDER_EXTERNAL_URL:site,RENDER_GIT_COMMIT:'a'.repeat(40),REVIEW_INVITE:invite,REVIEW_PROVIDER:'deepseek',REVIEW_MODEL_API_KEY:'fixture-service-key',REVIEW_MODEL_ID:'fixture-model'};
const path='/api/roundtable/chat';
const judge={authorization:'Basic '+Buffer.from('judge:'+invite).toString('base64')};
const req=(method='GET', auth=true, extra={})=>new Request(site+path,{method,headers:{host:'room-test.onrender.com',...(auth?judge:{}),...extra}});
const home=(extra={})=>new Request(site+'/',{headers:{host:'room-test.onrender.com',accept:'text/html,application/xhtml+xml',...extra}});
test('only explicitly configured production credentials enable a hosted service; a personal plan cannot be promoted implicitly',()=>{
 assert.equal(reviewSettings(env)?.provider,'deepseek');
 assert.equal(reviewSettings({...env,REVIEW_PROVIDER:'token-plan',REVIEW_MODEL_API_KEY:'sk-sp-fixture-only'})?.provider,'token-plan');
 assert.equal(reviewSettings({...env,REVIEW_PROVIDER:'fortytwo',REVIEW_MODEL_ID:'deepseek/deepseek-v4.1-flash-1017:free'})?.model,'deepseek/deepseek-v4.1-flash-1017:free');
 for(const changes of [{NODE_ENV:'development'},{FLUFFY_REVIEW_SERVICE:'0'},{REVIEW_INVITE:'short'}, {REVIEW_PROVIDER:'arbitrary-url'},{REVIEW_MODEL_ID:''},{REVIEW_MODEL_ID:'../bad'},{REVIEW_MODEL_ID:'a/b/c'},{RENDER_EXTERNAL_URL:'http://room-test.onrender.com'},{RENDER_EXTERNAL_URL:site+'/path'},{REVIEW_MODEL_API_KEY:''},{REVIEW_MODEL_API_KEY:'sk-sp-fixture-only'},{REVIEW_PROVIDER:'bailian',REVIEW_MODEL_API_KEY:'sk-sp-fixture-only'},{QWEN_TOKEN_PLAN_INDIVIDUAL_API_KEY:env.REVIEW_MODEL_API_KEY},{REVIEW_PROVIDER:'token-plan',REVIEW_MODEL_API_KEY:'sk-sp-local-only',QWEN_TOKEN_PLAN_INDIVIDUAL_API_KEY:'sk-sp-local-only'}]) assert.equal(reviewSettings({...env,...changes}),null);
 assert.equal(reviewHealth(env).revision,'a'.repeat(40)); assert.equal(reviewHealth({...env,REVIEW_INVITE:''}).ready,false);
 assert.ok(!JSON.stringify(reviewHealth(env)).includes(invite));
});
test('only an explicit REVIEW_REQUIRE_INVITE keeps the judge gate; writes still require the exact origin; proxies and caller-supplied URLs are not authorities',()=>{
 const strict={...env,REVIEW_REQUIRE_INVITE:'1'};
 assert.equal(reviewAccess(req(),strict),null); assert.equal(reviewAccess(req('GET',false),strict)?.status,401);
 assert.equal(reviewAccess(home(),strict)?.status,401); assert.match(reviewAccess(home(),strict).headers.get('content-type'),/text\/html/);
 assert.ok(reviewAccess(home(),strict).headers.get('www-authenticate'));
 assert.equal(reviewAccess(req('POST'),strict)?.status,403);
 assert.equal(reviewAccess(req('POST',true,{origin:site}),strict),null);
 for(const headers of [{origin:'https://other.example'},{host:'other.example','x-forwarded-host':'room-test.onrender.com',origin:site},{origin:site,'sec-fetch-site':'cross-site'}]) assert.equal(reviewAccess(req('POST',true,headers),strict)?.status,403);
 assert.equal(reviewAccess(req(),{...env,REVIEW_INVITE:''})?.status,503);
 assert.equal(reviewAccess(req('GET',false),{NODE_ENV:'development'}),null);
});
test('the default public roundtable admits anonymous readers and still refuses the wrong host, a foreign origin and cross-site writes',()=>{
 assert.equal(reviewAccess(home(),env),null); assert.equal(reviewAccess(req('GET',false),env),null);
 assert.equal(reviewAccess(req('GET',false,{accept:'text/html'}),env),null);
 for(const r of [home({host:'other.example'}),req('GET',false,{host:'other.example','x-forwarded-host':'room-test.onrender.com'})]) assert.equal(reviewAccess(r,env)?.status,403);
 for(const extra of [{origin:'https://unrelated.invalid'},{origin:site,'sec-fetch-site':'cross-site'},{}]) assert.equal(reviewAccess(req('POST',false,extra),env)?.status,403);
 assert.equal(reviewAccess(req('POST',false,{origin:site}),env),null);
 assert.equal(reviewAccess(req('DELETE',false,{origin:'https://unrelated.invalid'}),env)?.status,403);
 assert.equal(reviewAccess(req('DELETE',false,{origin:site}),env),null,'the route itself owns the method');
 assert.equal(reviewAccess(req('GET',false,{'sec-fetch-site':'cross-site'}),env)?.status,403);
 // Zhihu's authorization page returns as a top-level cross-site GET; nothing else may.
 assert.equal(reviewAccess(new Request(site+'/api/auth/zhihu/callback?authorization_code=x',{headers:{host:'room-test.onrender.com','sec-fetch-site':'cross-site'}}),env),null);
 assert.equal(reviewAccess(home({accept:'text/html'}),{...env,REVIEW_PREVIEW_ONLY:'1'})?.status,503);
});
test('a per-address allowance is isolated, bounded and never charged for a turn that was refused',()=>{
 const t=Date.UTC(2026,11,1,10);
 assert.equal(clientIp(new Request(site,{headers:{'cf-connecting-ip':'  203.0.113.7  '}})),'203.0.113.7');
 assert.equal(clientIp(new Request(site,{headers:{'cf-connecting-ip':'203.0.113.7','x-forwarded-for':'198.51.100.9, 10.0.0.1'}})),'203.0.113.7');
 assert.equal(clientIp(new Request(site,{headers:{'x-forwarded-for':'198.51.100.9, 10.0.0.1'}})),'198.51.100.9');
 assert.equal(clientIp(new Request(site,{headers:{'x-real-ip':'192.0.2.4'}})),'192.0.2.4');
 assert.equal(clientIp(new Request(site)),'anonymous');
 assert.equal(clientIp(new Request(site,{headers:{'cf-connecting-ip':'x'.repeat(200)}})).length,64);
 const per=ipBudget(2,3);
 assert.ok(per.take('a',1,t)&&per.take('a',1,t)); assert.equal(per.take('a',1,t),false);
 assert.ok(per.take('b',1,t),'a neighbour at the cap leaves every other address untouched');
 assert.ok(per.take('a',1,t+60_001)); assert.equal(per.peek('a',1,t+60_001),false);
 const capped=ipBudget(1,1,2), now=Date.UTC(2026,11,1,11);
 assert.ok(capped.take('old',1,now)); assert.ok(capped.take('fresh',1,now));
 assert.equal(capped.take('old',1,now),false); assert.equal(capped.size(),2);
 assert.ok(capped.take('third',1,now)); assert.equal(capped.size(),2,'the table never grows past its cap');
 assert.equal(capped.peek('old',1,now),false,'the address that just spoke survives; the idle one is evicted');
 const ipReq=(ip,extra={})=>req('POST',false,{'cf-connecting-ip':ip,...extra});
 const a=Date.UTC(2026,11,2,9);
 for(let i=0;i<80;i++) assert.ok(takeChatQuota(ipReq('198.51.100.1'),env,a+Math.floor(i/12)*60_000),'one visitor may still send 80 turns a day');
 assert.equal(takeChatQuota(ipReq('198.51.100.1'),env,a+10*60_000),false,'the 81st turn is refused for that address alone');
 assert.equal(reviewBudget.chatPerIp.peek('198.51.100.1',1,a+10*60_000),false);
 assert.equal(takeChatQuota(ipReq('198.51.100.2'),env,a+10*60_000),true,'a different visitor still walks straight in');
 assert.equal(takeChatQuota(req('POST',true),env,a+10*60_000),true,'the same spent address with the invitation is served by the reserve pool');
});
test('a shared pool running dry never costs a judge a live turn and never charges an address for a refused one',()=>{
 const t=Date.UTC(2026,11,3,0), later=t+50*60_000;
 for(let m=0;m<50;m++) assert.ok(reviewBudget.chat.take(60,t+m*60_000));
 assert.equal(reviewBudget.chat.peek(1,later),false);
 assert.equal(takeChatQuota(req('POST',false,{'cf-connecting-ip':'203.0.113.9'}),env,later),false);
 assert.equal(reviewBudget.chatPerIp.peek('203.0.113.9',1,later),true,'a refused turn is never charged to the address');
 assert.equal(takeChatQuota(req('POST',true),env,later),true,'the invitation still opens the reserve pool after the public pool is gone');
 assert.equal(reviewBudget.chat.take(1,t+86400000),true,'the public pool refills with the next UTC day');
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
 for(const [provider,endpoint,model] of [['deepseek','https://api.deepseek.com/chat/completions','fixture-model'],['bailian','https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions','fixture-model'],['token-plan','https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/chat/completions','fixture-model'],['fortytwo','https://api.fortytwo.network/v1/chat/completions','deepseek/deepseek-v4.1-flash-1017:free']]){
  const reply=await requestPetReply(p,reviewSettings({...env,REVIEW_PROVIDER:provider,REVIEW_MODEL_ID:model}),new AbortController().signal,async(url,init)=>{
   assert.equal(url,endpoint); assert.equal(init.redirect,'error'); assert.equal(init.headers.Authorization,'Bearer fixture-service-key'); assert.equal(JSON.parse(init.body).model,model);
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
 const rehearsal={...env,RENDER:'',RENDER_EXTERNAL_URL:'',REVIEW_ORIGIN:origin,REVIEW_PREVIEW_ONLY:'1',REVIEW_REQUIRE_INVITE:'1',REVIEW_MODEL_API_KEY:'',NEXT_PUBLIC_REVIEW_FEED:'live',ZHIHU_ACCESS_SECRET:'fixture'};
 const local=(auth=true)=>new Request(origin+'/',{headers:{host:'127.0.0.1:3100',...(auth?{authorization:'Basic '+Buffer.from('judge:'+invite).toString('base64')}: {})}});
 assert.equal(reviewAccess(local(false),rehearsal)?.status,401); assert.equal(reviewAccess(local(),rehearsal),null);
 assert.equal(reviewHealth(rehearsal).preview,true);assert.equal(reviewHealth(rehearsal).ready,false);
 assert.equal(reviewSettings({...rehearsal,REVIEW_MODEL_API_KEY:'fixture-service-key'}),null);
 assert.equal(liveReviewFeed(rehearsal),false);
 for(const changes of [{REVIEW_INVITE:''},{REVIEW_ORIGIN:site},{REVIEW_PREVIEW_ONLY:''}]) assert.equal(reviewAccess(local(),{...rehearsal,...changes})?.status,503);
 assert.equal(reviewAccess(req(),rehearsal)?.status,403);
});