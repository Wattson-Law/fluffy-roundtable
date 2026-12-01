// Loaded only by the loopback acceptance subprocess (--require), never by the app or its build.
if (process.env.REVIEW_MODEL_ID !== 'fixture-model' || process.env.RENDER === 'true' ||
    !/^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.REVIEW_ORIGIN || '')) throw Error('loopback fixture only');
const original = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  if (url.origin === process.env.REVIEW_ORIGIN) return original(input, init);
  if (url.href !== 'https://api.deepseek.com/chat/completions' ||
      new Headers(init?.headers || input.headers).get('authorization') !== 'Bearer fixture-service-key') throw Error('unexpected fixture transport');
  return Response.json({choices:[{message:{content:JSON.stringify({speaker:'purr_cat',text:'面试的事可以慢慢说，我在旁边听。'})}}]});
};
