import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cleanHistory, createHistory} from '../extension/history.js';

test('history rejects malformed data, deduplicates and keeps ten newest domains', () => {
  assert.deepEqual(cleanHistory(null), []);
  assert.deepEqual(cleanHistory(['a.com', null, '', 'a.com', 'b.com']), ['a.com', 'b.com']);
  assert.equal(cleanHistory(Array.from({length: 12}, (_, i) => `${i}.com`)).length, 10);
});

test('selection ordering, removals and clear persist across popup instances', async () => {
  let saved = {};
  const storage = {get: async () => saved, set: async value => { saved = structuredClone(value); }};
  const history = createHistory(storage);
  await history.load();
  await history.save(['a.com', 'b.com']);
  await history.save(['b.com', ...history.entries]);
  const reopened = createHistory(storage); await reopened.load();
  assert.deepEqual(reopened.entries, ['b.com', 'a.com']);
  await reopened.save(reopened.entries.filter(name => name !== 'a.com'));
  assert.deepEqual(saved.recentDomains, ['b.com']);
  await reopened.save([]);
  const cleared = createHistory(storage); await cleared.load();
  assert.deepEqual(cleared.entries, []);
});

test('rapid writes stay ordered and failed writes do not block later changes', async () => {
  const writes = [];
  const history = createHistory({set: async value => {
    if (value.recentDomains[0] === 'fail.com') throw Error('unavailable');
    writes.push(value.recentDomains);
  }});
  await assert.rejects(history.save(['fail.com']));
  await Promise.all([history.save(['a.com']), history.save([])]);
  assert.deepEqual(writes, [['a.com'], []]);
});
