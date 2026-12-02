import {consolidate, domains, keyword} from './core.js';
import {createHistory} from './history.js';
import {checkLinks} from './link-checker.js';
const health = new Map(), healthLabels = new Map();
let checkRun = null;
function stopChecks() {
  checkRun?.abort(); checkRun = null;
  $('checkLinks').disabled = false; $('stopChecks').hidden = true;
}
function paintHealth(url, label) {
  const result = health.get(url) || {state: 'unknown', detail: 'Not checked'};
  label.className = `link-health ${result.state}`; label.textContent = `● ${result.detail}`;
}
const history = createHistory(browser.storage.local);
const $ = id => document.getElementById(id);
let all = [], visible = [], mode = 'all', domain = null, offset = 0, generation = 0, scanGeneration = 0;
let worker = null, timer = null, warning = '';
const selected = new Set();
function cancelRegex() { generation++; worker?.terminate(); worker = null; clearTimeout(timer); }
function status(message) { $('status').textContent = message + warning; }
function saveHistory(entries) {
  history.save(entries).then(() => { $('historyMessage').textContent = ''; }).catch(() => {
    $('historyMessage').textContent = 'Could not save history. Changes may be lost when this popup closes.';
  });
  renderHistory();
}
function chooseDomain(name) {
  domain = name; mode = 'domains';
  saveHistory([name, ...history.entries.filter(entry => entry !== name)]);
  update();
}
function renderHistory() {
  const counts = new Map(domains(all));
  $('historyList').replaceChildren();
  $('historyEmpty').hidden = history.entries.length > 0;
  $('clearHistory').disabled = history.entries.length === 0;
  for (const name of history.entries) {
    const entry = document.createElement('div'); entry.className = 'history-entry';
    const shortcut = document.createElement('button'); shortcut.className = 'history-domain';
    const count = counts.get(name) || 0;
    shortcut.textContent = `${name} (${count})`; shortcut.disabled = !count;
    shortcut.title = count ? `Show links from ${name}` : 'Not found on the current page';
    shortcut.onclick = () => chooseDomain(name);
    const remove = document.createElement('button'); remove.textContent = '×';
    remove.title = `Remove ${name} from history`; remove.setAttribute('aria-label', remove.title);
    remove.onclick = () => saveHistory(history.entries.filter(entry => entry !== name));
    entry.append(shortcut, remove); $('historyList').append(entry);
  }
}
function append() {
  const fragment = document.createDocumentFragment();
  for (const item of visible.slice(offset, offset + 100)) {
    const row = document.createElement('div'); row.className = 'row';
    const check = document.createElement('input'); check.type = 'checkbox'; check.checked = selected.has(item.url); check.setAttribute('aria-label', `Select ${item.url}`);
    check.onchange = () => check.checked ? selected.add(item.url) : selected.delete(item.url);
    const details = document.createElement('div'); details.className = 'details';
    const link = document.createElement('a'); link.className = 'url'; link.textContent = item.url; link.href = item.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
    const caption = document.createElement('span'); caption.className = 'caption'; caption.textContent = item.text || item.source;
    const copyButton = document.createElement('button');
    copyButton.type = 'button'; copyButton.className = 'copy-link';
    copyButton.title = 'Copy to clipboard'; copyButton.setAttribute('aria-label', `Copy to clipboard: ${item.url}`);
    const copyIcon = document.createElement('img'); copyIcon.src = 'icons/copy.svg'; copyIcon.alt = ''; copyIcon.width = 16; copyIcon.height = 16;
    copyButton.append(copyIcon); copyButton.onclick = () => copy([item]);
    details.append(link, caption);
    if (mode === 'domains' && domain) {
      const label = document.createElement('span'); paintHealth(item.url, label);
      healthLabels.set(item.url, label); details.append(label);
    }
    row.append(check, details, copyButton); fragment.append(row);
  }
  $('results').append(fragment); offset += 100; $('more').hidden = offset >= visible.length;
}
function render(items) {
  visible = items; offset = 0; selected.clear(); healthLabels.clear(); $('results').replaceChildren();
  status(`${items.length} unique links${domain ? ` · ${domain}` : ''}`); append();
}
function update() {
  stopChecks(); $('checkProgress').textContent = '';
  $('linkChecks').hidden = !(mode === 'domains' && domain);
  renderHistory();
  cancelRegex(); $('filter').hidden = mode !== 'filter'; $('back').hidden = !domain;
  document.querySelectorAll('[data-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === mode)));
  if (mode === 'domains' && !domain) {
    visible = []; selected.clear(); $('results').replaceChildren(); $('more').hidden = true;
    const groups = domains(all); status(`${groups.length} domains · ${all.length} unique links`);
    for (const [name, count] of groups) {
      const button = document.createElement('button'); button.className = 'domain'; button.textContent = `${name} (${count})`;
      button.onclick = () => chooseDomain(name); $('results').append(button);
    }
  } else if (mode === 'filter' && $('regex').checked) {
    render([]); status('Filtering…');
    const token = generation; worker = new Worker('regex-worker.js');
    timer = setTimeout(() => { cancelRegex(); status('Expression took too long. Please simplify it.'); }, 1000);
    worker.onmessage = ({data}) => {
      if (token !== generation) return;
      cancelRegex();
      if (data.error) status(`Invalid expression: ${data.error}`);
      else render(data.indices.map(index => all[index]));
    };
    worker.onerror = () => { cancelRegex(); status('Unable to evaluate expression.'); };
    worker.postMessage({pattern: $('query').value, urls: all.map(item => item.url)});
  } else render(domain ? all.filter(item => item.hostname === domain) : mode === 'filter' ? keyword(all, $('query').value) : all);
}
async function scan() {
  stopChecks(); health.clear(); $('linkChecks').hidden = true;
  const token = ++scanGeneration; cancelRegex(); warning = ''; all = []; domain = null; renderHistory(); render([]); status('Scanning current page…'); $('scan').disabled = true;
  try {
    const [tab] = await browser.tabs.query({active: true, currentWindow: true});
    const [result] = await browser.scripting.executeScript({target: {tabId: tab.id}, files: ['extract.js']});
    if (token !== scanGeneration) return;
    if (!result?.result) throw new Error('No page data returned');
    const data = result.result; all = consolidate(data.items, data.base); $('page').textContent = data.title || tab.url;
    warning = data.limited ? ' · Scan limit reached; results are partial.' : ''; update();
  } catch { status('Cannot read this page. Try a regular website; Firefox protects internal pages and some sites.'); }
  finally { $('scan').disabled = false; }
}
document.querySelectorAll('[data-mode]').forEach(button => button.onclick = () => { mode = button.dataset.mode; domain = null; update(); });
$('back').onclick = () => { domain = null; update(); };
$('filter').onsubmit = event => { event.preventDefault(); update(); };
$('regex').onchange = () => { document.querySelector('label[for=query]').textContent = $('regex').checked ? 'Regular expression (case-sensitive)' : 'Hostname starts with'; };
$('scan').onclick = scan; $('more').onclick = append;
async function copy(items) {
  if (!items.length) { status('No links to copy.'); return; }
  try { await navigator.clipboard.writeText(items.map(item => item.url).join('\n')); status(items.length === 1 ? 'Link copied to clipboard.' : `Copied ${items.length} links.`); }
  catch { status('Clipboard unavailable. Use Export TXT instead.'); }
}
$('copyAll').onclick = () => copy(visible);
$('copySelected').onclick = () => copy(visible.filter(item => selected.has(item.url)));
$('export').onclick = () => {
  if (!visible.length) { status('No links to export.'); return; }
  const url = URL.createObjectURL(new Blob([visible.map(item => item.url).join('\n') + '\n'], {type: 'text/plain'}));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'extracted-links.txt'; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
};
$('clearHistory').onclick = () => saveHistory([]);
$('stopChecks').onclick = () => { stopChecks(); $('checkProgress').textContent = 'Stopped. Completed results are retained.'; };
$('checkLinks').onclick = async () => {
  if (mode !== 'domains' || !domain || !visible.length || checkRun) return;
  const urls = visible.map(item => item.url);
  const origins = [...new Set(urls.map(url => { const parsed = new URL(url); return `${parsed.protocol}//${parsed.hostname}/*`; }))];
  const run = new AbortController(); checkRun = run;
  $('checkLinks').disabled = true; $('stopChecks').hidden = false;
  $('checkProgress').textContent = 'Requesting permission…';
  try {
    // Must run in this click handler to preserve Firefox's user gesture.
    const allowed = await browser.permissions.request({origins});
    if (run.signal.aborted) return;
    if (!allowed) { $('checkProgress').textContent = 'Permission declined. No links checked.'; return; }
    let completed = 0;
    $('checkProgress').textContent = `Checking 0 of ${urls.length}…`;
    await checkLinks(urls, {signal: run.signal, onResult: (url, result) => {
      health.set(url, result);
      const label = healthLabels.get(url); if (label) paintHealth(url, label);
      $('checkProgress').textContent = `Checked ${++completed} of ${urls.length}.`;
    }});
  } catch { if (!run.signal.aborted) $('checkProgress').textContent = 'Could not start checks. Permission may be unavailable.'; }
  finally { if (checkRun === run) stopChecks(); }
};
window.addEventListener('unload', () => { cancelRegex(); stopChecks(); });
async function initialize() {
  $('scan').disabled = true;
  try { await history.load(); }
  catch { $('historyMessage').textContent = 'Could not load recent domains.'; }
  renderHistory();
  await scan();
}
initialize();
