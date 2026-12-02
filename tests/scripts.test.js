import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const extraction = readFileSync(new URL('../extension/extract.js', import.meta.url), 'utf8');

function runExtract(nodes, extra = {}) {
  let index = 0;
  return vm.runInNewContext(extraction, {
    URL,
    NodeFilter: {SHOW_ELEMENT: 1, SHOW_TEXT: 4, SHOW_COMMENT: 128},
    Node: {ELEMENT_NODE: 1, COMMENT_NODE: 8},
    document: {
      baseURI: 'https://example.com',
      title: 'Fixture',
      documentElement: nodes[0] || null,
      createTreeWalker: () => ({currentNode: nodes[0] || null, nextNode: () => nodes[++index] || null}),
    },
    ...extra,
  });
}

test('extracts hyperlink, comment and JSON-escaped URL candidates', () => {
  const result = runExtract([
    {nodeType: 1, matches: () => true, href: 'https://example.com/a?q=1#x', textContent: 'Label', attributes: []},
    {nodeType: 8, nodeValue: 'https://example.org/comment'},
    {nodeType: 3, nodeValue: '{"url":"https:\\/\\/gofile.io\\/file"}'},
  ]);
  assert.deepEqual(Array.from(result.items, item => item.url), ['https://example.com/a?q=1#x', 'https://example.org/comment', 'https://gofile.io/file']);
  assert.equal(result.limited, false);
});

test('extracts SVGAnimatedString hrefs and skips non-HTTP links', () => {
  const result = runExtract([
    {nodeType: 1, matches: () => true, href: {baseVal: '/svg-target', animVal: '/svg-target'}, textContent: 'SVG link', attributes: [{name: 'href', value: '/svg-target'}]},
    {nodeType: 1, matches: () => true, href: 'javascript:alert(1)', textContent: 'JS', attributes: [{name: 'href', value: 'javascript:alert(1)'}]},
    {nodeType: 1, matches: () => true, href: 'data:text/plain;base64,SGVsbG8=', textContent: 'Data', attributes: [{name: 'href', value: 'data:text/plain;base64,SGVsbG8='}]},
  ]);
  assert.deepEqual(Array.from(result.items, item => item.url), ['https://example.com/svg-target']);
});

test('preserves balanced parentheses on links and in text while trimming outer punctuation', () => {
  const wiki = 'https://en.wikipedia.org/wiki/Rust_(programming_language)';
  const result = runExtract([
    {nodeType: 1, matches: () => true, href: wiki, textContent: 'Rust', attributes: [{name: 'href', value: wiki}]},
    {nodeType: 3, nodeValue: '(see https://example.org/a_(b)). and url(https://example.org/bg.png)'},
  ]);
  assert.deepEqual(
    Array.from(result.items, item => item.url),
    [wiki, 'https://example.org/a_(b)', 'https://example.org/bg.png'],
  );
});

test('does not mark exactly 20000 unique links as limited, but marks 20001', () => {
  const exact = Array.from({length: 20000}, (_, i) => ({
    nodeType: 1,
    matches: () => true,
    href: `https://example.com/${i}`,
    textContent: `Link ${i}`,
    attributes: [],
  }));
  exact.push({nodeType: 3, nodeValue: 'trailing text without urls'});
  const exactResult = runExtract(exact);
  assert.equal(exactResult.items.length, 20000);
  assert.equal(exactResult.limited, false);

  const overflow = [...exact, {nodeType: 1, matches: () => true, href: 'https://example.com/20000', textContent: 'Extra', attributes: []}];
  const overflowResult = runExtract(overflow);
  assert.equal(overflowResult.items.length, 20000);
  assert.equal(overflowResult.limited, true);
});

test('regex worker caches urls, echoes token, and reports invalid syntax', () => {
  let result;
  const self = {postMessage: value => { result = value; }};
  vm.runInNewContext(readFileSync(new URL('../extension/regex-worker.js', import.meta.url), 'utf8'), {self});
  self.onmessage({data: {token: 1, pattern: '^https?://gof.*', urls: ['https://gofile.io/a', 'https://example.com/gof']}});
  assert.equal(result.token, 1);
  assert.deepEqual(Array.from(result.indices), [0]);
  self.onmessage({data: {token: 2, pattern: 'example\\.com'}});
  assert.equal(result.token, 2);
  assert.deepEqual(Array.from(result.indices), [1]);
  self.onmessage({data: {token: 3, pattern: '['}});
  assert.equal(result.token, 3);
  assert.ok(result.error);
});
