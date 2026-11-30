import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { configuredZhihuCli, publicReadArgs, cliData } from '../src/lib/zhihu-local-reader.ts';

test('a local reader can use an explicitly selected official CLI; production and missing or relative paths cannot', () => {
  const path=resolve('zhihu-cli');
  assert.equal(configuredZhihuCli('development',path),path);
  for(const [env,file] of [['production',path],['test',path],['development','zhihu-cli'],['development',undefined]]) assert.equal(configuredZhihuCli(env,file),null);
});
test('only supported public reads are mapped to literal arguments; count, query and response are bounded', () => {
  assert.deepEqual(publicReadArgs('/api/v1/content/hot_list',{Limit:90}),['hot','--limit','30']);
  assert.deepEqual(publicReadArgs('/api/v1/content/zhihu_search',{Query:'读书 空间',Count:9}),['search','zhihu','--query=读书 空间','--count','9']);
  assert.deepEqual(publicReadArgs('/api/v1/content/global_search',{Query:'窗边',Count:30}),['search','global','--query=窗边','--count','20','--search-db','all']);
  assert.ok(publicReadArgs('/api/v1/quota',{}).includes('quota'));
  assert.throws(()=>publicReadArgs('/api/v1/me',{}));
  assert.throws(()=>publicReadArgs('/api/v1/content/zhihu_search',{Query:'a'.repeat(501)}));
  assert.deepEqual(cliData('{"Code":0,"Data":{"Items":[]}}'),{Items:[]});
  for(const raw of ['{"Code":10,"Message":"private diagnostic"}', 'not json', '{}']) assert.throws(()=>cliData(raw),e=>!e.message.includes('private diagnostic'));
});
