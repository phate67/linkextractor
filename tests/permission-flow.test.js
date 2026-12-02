import {test} from 'node:test';
import assert from 'node:assert/strict';
import {originsForUrls, runCheckFlow} from '../extension/check-flow.js';

function createFlowHarness({inTab, granted, failTabCreate = false}) {
  const events = [];
  const removed = [];
  const options = {
    urls: ['https://example.com/a', 'http://example.com/b'],
    checkSession: inTab ? 'check-session' : null,
    snapshot: {all: [{url: 'https://example.com/a'}], domain: 'example.com', warning: '', sourceTabId: 7, page: 'Example'},
    permissions: {
      contains: async ({origins}) => { events.push(['contains', origins]); return granted; },
      request: ({origins}) => { events.push(['request', origins]); return Promise.resolve(granted); },
    },
    storageSession: {
      set: async value => events.push(['save', value]),
      remove: async key => removed.push(key),
    },
    tabs: {
      create: async value => {
        if (failTabCreate) throw new Error('tab create failed');
        events.push(['tab', value]);
      },
    },
    runtime: {getURL: path => `moz-extension://test/${path}`},
    closeWindow: () => events.push('close'),
    runChecks: async () => events.push('check'),
    createId: () => 'test',
  };
  return {events, removed, run: () => runCheckFlow(options)};
}

test('originsForUrls deduplicates scheme and hostname pairs', () => {
  assert.deepEqual(
    originsForUrls(['https://example.com/a', 'https://example.com/b', 'http://example.com/c']),
    ['https://example.com/*', 'http://example.com/*'],
  );
});

test('missing permission hands results to a tab without requesting from the popup', async () => {
  const {events, run} = createFlowHarness({inTab: false, granted: false});
  const outcome = await run();
  assert.equal(outcome, 'handed-off');
  assert.deepEqual(events.map(event => Array.isArray(event) ? event[0] : event), ['contains', 'save', 'tab', 'close']);
  assert.equal(events[1][1]['check-test'].sourceTabId, 7);
  assert.equal(events[2][1].url, 'moz-extension://test/popup.html#check=check-test');
  assert.equal(events[2][1].active, true);
});

test('tab requests permission synchronously in the click and checks only after approval', async () => {
  const {events, run} = createFlowHarness({inTab: true, granted: true});
  const pending = run();
  assert.deepEqual(events.map(event => Array.isArray(event) ? event[0] : event), ['request']);
  const outcome = await pending;
  assert.equal(outcome, 'completed');
  assert.deepEqual(events.map(event => Array.isArray(event) ? event[0] : event), ['request', 'check']);
});

test('denial does not contact links', async () => {
  const {events, run} = createFlowHarness({inTab: true, granted: false});
  const outcome = await run();
  assert.equal(outcome, 'declined');
  assert.deepEqual(events.map(event => Array.isArray(event) ? event[0] : event), ['request']);
});

test('existing permission keeps checks in the popup', async () => {
  const {events, run} = createFlowHarness({inTab: false, granted: true});
  const outcome = await run();
  assert.equal(outcome, 'completed');
  assert.deepEqual(events.map(event => Array.isArray(event) ? event[0] : event), ['contains', 'check']);
});

test('failed tab creation cleans up saved session snapshot', async () => {
  const {removed, run} = createFlowHarness({inTab: false, granted: false, failTabCreate: true});
  await assert.rejects(run, /tab create failed/);
  assert.deepEqual(removed, ['check-test']);
});
