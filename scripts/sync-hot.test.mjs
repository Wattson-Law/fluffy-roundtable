import test from 'node:test';
import assert from 'node:assert/strict';
import { assembleTopic } from './sync-zhihu-hot.mjs';

const question = {Title:'一个问题？', Url:'https://www.zhihu.com/question/120?utm_source=tracking', ThumbnailUrl:'https://invalid.example/img', Summary:'[图片]'};
const answer = (n, votes, q=120) => ({ContentType:'Answer', Url:`https://www.zhihu.com/question/${q}/answer/${n}?utm_source=tracking`, AuthorName:'作者', Headline:'读者', VoteUpCount:votes, CommentCount:4, ContentText:'这是这篇回答中的一句原话。'.repeat(14), CommentInfoList:[{Content:'第一条评论。'}]});
test('only distinct substantial answers on this exact question are published, by vote', () => {
  assert.equal(assembleTopic(question,[answer(1,20),answer(1,20),answer(2,99,42)]),null);
  const topic = assembleTopic(question,[answer(1,20), answer(2,80),answer(3,999,42)]);
  assert.equal(topic.thumbnailUrl,''); assert.match(topic.summary,/^这是/);
  assert.deepEqual(topic.answers.map(a=>a.voteUpCount),[80,20]);
  assert.deepEqual(topic.answers[0].comments,['第一条评论。']);
  assert.equal(topic.answers[0].url,'https://www.zhihu.com/question/120/answer/2');
  assert.doesNotMatch(JSON.stringify(topic), /tracking|invalid\.example/);
});
