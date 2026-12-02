import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../extension/popup.js', import.meta.url), 'utf8');
const handler = source.slice(source.indexOf("$('checkLinks').onclick ="), source.indexOf("window.addEventListener('unload'"));
function setup(inTab, granted) {
  const elements = new Map();
  const events = [];
  const context = {
    $: id => { if (!elements.has(id)) elements.set(id, {}); return elements.get(id); },
    mode: 'domains', domain: 'example.com', visible: [{url: 'https://example.com/a'}],
    all: [], warning: '', sourceTabId: 7, checkRun: null, checkSession: inTab ? 'session' : null,
    AbortController, URL, crypto: {randomUUID: () => 'test'},
    browser: {
      permissions: {contains: async () => { events.push('contains'); return granted; }, request: () => { events.push('request'); return Promise.resolve(granted); }},
      storage: {session: {set: async value => events.push(['save', value]), remove: async () => {}}},
      runtime: {getURL: path => `moz-extension://test/${path}`},
      tabs: {create: async value => events.push(['tab', value])},
    },
    window: {close: () => events.push('close')},
    checkLinks: async () => events.push('check'), stopChecks: () => {},
  };
  vm.runInNewContext(handler, context);
  return {click: context.$('checkLinks').onclick, events, elements};
}
test('missing permission hands results to a tab without requesting from the popup', async () => {
  const {click, events} = setup(false, false);
  await click();
  assert.deepEqual(events.map(event => Array.isArray(event) ? event[0] : event), ['contains', 'save', 'tab', 'close']);
  assert.equal(events[1][1]['check-test'].sourceTabId, 7);
  assert.equal(events[2][1].active, true);
});
test('tab requests permission synchronously in the click and checks only after approval', async () => {
  const {click, events} = setup(true, true);
  const pending = click();
  assert.deepEqual(events, ['request']);
  await pending;
  assert.deepEqual(events, ['request', 'check']);
});
test('denial does not contact links', async () => {
  const {click, events, elements} = setup(true, false);
  await click();
  assert.deepEqual(events, ['request']);
  assert.match(elements.get('checkProgress').textContent, /Permission declined/);
});
test('existing permission keeps checks in the popup', async () => {
  const {click, events} = setup(false, true);
  await click();
  assert.deepEqual(events, ['contains', 'check']);
});
