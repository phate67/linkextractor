import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const extraction = readFileSync(new URL('../extension/extract.js', import.meta.url), 'utf8');
test('extracts hyperlink, comment and JSON-escaped URL candidates', () => {
  const nodes = [
    {nodeType: 1, matches: () => true, href: 'https://example.com/a?q=1#x', textContent: 'Label', attributes: []},
    {nodeType: 8, nodeValue: 'https://example.org/comment'},
    {nodeType: 3, nodeValue: '{"url":"https:\\/\\/gofile.io\\/file"}'},
  ];
  let index = 0;
  const result = vm.runInNewContext(extraction, {
    NodeFilter: {SHOW_ELEMENT: 1, SHOW_TEXT: 4, SHOW_COMMENT: 128},
    Node: {ELEMENT_NODE: 1, COMMENT_NODE: 8},
    document: {baseURI: 'https://example.com', title: 'Fixture', documentElement: nodes[0], createTreeWalker: () => ({currentNode: nodes[0], nextNode: () => nodes[++index]})},
  });
  assert.deepEqual(Array.from(result.items, item => item.url), ['https://example.com/a?q=1#x', 'https://example.org/comment', 'https://gofile.io/file']);
  assert.equal(result.limited, false);
});
test('regex worker reports matches and invalid syntax', () => {
  let result;
  const self = {postMessage: value => { result = value; }};
  vm.runInNewContext(readFileSync(new URL('../extension/regex-worker.js', import.meta.url), 'utf8'), {self});
  self.onmessage({data: {pattern: '^https?://gof.*', urls: ['https://gofile.io/a', 'https://example.com/gof']}});
  assert.deepEqual(Array.from(result.indices), [0]);
  self.onmessage({data: {pattern: '[', urls: []}});
  assert.ok(result.error);
});
