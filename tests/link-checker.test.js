import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkLink, checkLinks} from '../extension/link-checker.js';
test('classifies success, missing, and inconclusive HTTP results', async () => {
  for (const [status, state] of [[200,'alive'],[204,'alive'],[404,'dead'],[410,'dead'],[401,'unknown'],[500,'unknown']]) {
    assert.equal((await checkLink('https://example.com', {fetcher: async () => ({status})})).state, state);
  }
});
test('falls back to GET and discards body without sending cookies', async () => {
  const calls = []; let cancelled = false;
  const result = await checkLink('https://example.com', {fetcher: async (url, options) => {
    calls.push(options);
    return options.method === 'HEAD' ? {status:405} : {status:200,body:{cancel:async()=>{cancelled=true;}}};
  }});
  assert.equal(result.state,'alive'); assert.equal(cancelled,true);
  assert.deepEqual(calls.map(c=>c.method),['HEAD','GET']);
  assert.ok(calls.every(c=>c.credentials==='omit' && c.redirect==='follow'));
});
test('network failures and timeouts are unknown', async () => {
  assert.equal((await checkLink('https://example.com', {fetcher:async()=>{throw Error();}})).state,'unknown');
  const result = await checkLink('https://example.com', {timeout:5,fetcher:(_, {signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error())))});
  assert.match(result.detail,/timed out/);
});
test('limits concurrency and stops scheduling after cancellation', async () => {
  let active=0, maximum=0, completed=0;
  await checkLinks(['a','b','c','d','e'], {onResult:()=>completed++, checker:async()=>{
    maximum=Math.max(maximum,++active); await new Promise(resolve=>setTimeout(resolve,5)); active--; return {};
  }});
  assert.equal(maximum,3); assert.equal(completed,5);
  const controller=new AbortController(); let started=0;
  await checkLinks(['a','b','c','d'], {signal:controller.signal,onResult:()=>assert.fail('stale result'),checker:async()=>{started++;controller.abort();return {};}});
  assert.equal(started,1);
});
test('ignores body.cancel() errors and falls back to GET on HEAD network error', async () => {
  const alive = await checkLink('https://example.com', {fetcher: async () => ({status: 200, body: {cancel: async () => { throw new Error('stream closed'); }}})});
  assert.equal(alive.state, 'alive');

  const methods = [];
  const fallback = await checkLink('https://example.com', {fetcher: async (url, options) => {
    methods.push(options.method);
    if (options.method === 'HEAD') throw new Error('reset');
    return {status: 200};
  }});
  assert.equal(fallback.state, 'alive');
  assert.deepEqual(methods, ['HEAD', 'GET']);
});
test('does not retry GET after HEAD timeout', async () => {
  const methods = [];
  const result = await checkLink('https://example.com', {
    timeout: 5,
    fetcher: (_, {method, signal}) => {
      methods.push(method);
      return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(new Error('aborted'))));
    },
  });
  assert.equal(result.state, 'unknown');
  assert.match(result.detail, /timed out/);
  assert.deepEqual(methods, ['HEAD']);
});
