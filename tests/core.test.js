import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalize, consolidate, domains, keyword} from '../extension/core.js';
test('resolves URLs without losing meaningful components', () => {
  assert.equal(normalize('../file?q=1#part', 'https://example.com/a/b/'), 'https://example.com/a/file?q=1#part');
  assert.equal(normalize('//example.org/a', 'https://example.com'), 'https://example.org/a');
  assert.equal(normalize('javascript:alert(1)', 'https://example.com'), null);
});
test('deduplicates and groups exact hostnames', () => {
  const items = consolidate(['https://gofile.io/a', 'https://gofile.io/a', 'https://gofile.io/b', 'https://www.gofile.io/a', 'mailto:x@y'].map(url => ({url})), 'https://example.com');
  assert.equal(items.length, 3);
  assert.deepEqual(domains(items), [['gofile.io', 2], ['www.gofile.io', 1]]);
  assert.equal(keyword(items, ' GOF ').length, 2);
});
test('upgrades duplicate source to hyperlink and fills missing text', () => {
  const items = consolidate([
    {url: 'https://example.com/a', text: '', source: 'attribute'},
    {url: 'https://example.com/a', text: 'Example', source: 'hyperlink'},
  ], 'https://example.com');
  assert.deepEqual(items, [{url: 'https://example.com/a', hostname: 'example.com', text: 'Example', source: 'hyperlink'}]);
});
