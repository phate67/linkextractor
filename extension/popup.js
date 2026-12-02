import {consolidate, domains, keyword} from './core.js';
import {createHistory} from './history.js';
import {checkLinks} from './link-checker.js';
import {runCheckFlow} from './check-flow.js';
const health = new Map(), healthLabels = new Map();
let checkRun = null;
function stopChecks() {
  checkRun?.abort(); checkRun = null;
  $('checkLinks').disabled = false; $('stopChecks').hidden = true;
}
function paintHealth(url, label) {
  const result = health.get(url) || {state: 'unknown', detail: 'Not checked'};
  label.className = `link-health ${result.state}`;
  label.textContent = health.has(url) ? {alive: '✓ Reachable', dead: '× Not found', unknown: '? Unknown'}[result.state] : 'Not checked';
  label.title = result.detail;
}
const history = createHistory(browser.storage.local);
const $ = id => document.getElementById(id);
const hasCheckHash = location.hash.startsWith('#check=');
const checkSession = hasCheckHash ? location.hash.slice(7) : null;
let sourceTabId = null;
let all = [], visible = [], mode = 'all', domain = null, offset = 0, generation = 0, scanGeneration = 0;
let worker = null, timer = null, warning = '', regexWorkerSynced = false;
const selected = new Set();
let feedbackTimer;
function feedback(message) {
  clearTimeout(feedbackTimer); $('feedback').textContent = message; $('feedback').hidden = false;
  feedbackTimer = setTimeout(() => { $('feedback').hidden = true; }, 3000);
}
function updateActions() {
  $('actions').hidden = !visible.length;
  $('copySelected').hidden = !selected.size;
  $('copySelected').textContent = `Copy selected (${selected.size})`;
  $('copyAll').classList.toggle('primary', !selected.size);
  $('copyAll').textContent = mode === 'filter' ? `Copy ${visible.length} results` : 'Copy all results';
}
function cancelRegex(terminate = false) {
  generation++; clearTimeout(timer);
  if (terminate) { worker?.terminate(); worker = null; regexWorkerSynced = false; }
}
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
  $('history').hidden = mode !== 'domains';
  const counts = new Map(domains(all));
  $('historyList').replaceChildren();
  $('historyEmpty').hidden = history.entries.length > 0;
  $('clearHistory').disabled = history.entries.length === 0;
  for (const name of history.entries) {
    const entry = document.createElement('div'); entry.className = 'history-entry';
    const shortcut = document.createElement('button'); shortcut.type = 'button'; shortcut.className = 'history-domain';
    const count = counts.get(name) || 0;
    shortcut.textContent = `${name} (${count})`; shortcut.disabled = !count;
    shortcut.title = count ? `Show links from ${name}` : 'Not found on the current page';
    shortcut.onclick = () => chooseDomain(name);
    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = '×';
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
    check.onchange = () => { check.checked ? selected.add(item.url) : selected.delete(item.url); updateActions(); };
    const details = document.createElement('div'); details.className = 'details';
    const link = document.createElement('a'); link.className = 'url'; link.href = item.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
    const parsed = new URL(item.url);
    link.title = `${item.url}${item.text ? `\n${item.text}` : ''}\nSource: ${item.source || 'link'}`;
    link.setAttribute('aria-label', item.url);
    const hostname = document.createElement('span'); hostname.className = 'hostname'; hostname.textContent = parsed.host;
    const path = document.createElement('span'); path.className = 'path'; path.textContent = parsed.pathname + parsed.search + parsed.hash;
    link.append(hostname, path);
    const copyButton = document.createElement('button');
    copyButton.type = 'button'; copyButton.className = 'copy-link';
    copyButton.title = 'Copy to clipboard'; copyButton.setAttribute('aria-label', `Copy to clipboard: ${item.url}`);
    const copyIcon = document.createElement('img'); copyIcon.src = 'icons/copy.svg'; copyIcon.alt = ''; copyIcon.width = 16; copyIcon.height = 16;
    copyButton.append(copyIcon); copyButton.onclick = () => copy([item]);
    details.append(link); row.append(check, details);
    if (mode === 'domains' && domain) {
      const label = document.createElement('span'); paintHealth(item.url, label);
      healthLabels.set(item.url, label); row.append(label);
    }
    row.append(copyButton); fragment.append(row);
  }
  $('results').append(fragment); offset += 100; $('more').hidden = offset >= visible.length;
}
function render(items) {
  visible = items; offset = 0; selected.clear(); healthLabels.clear(); $('results').replaceChildren();
  status(mode === 'filter' ? `${items.length} of ${all.length} links` : `${items.length} unique links`);
  $('emptyResults').hidden = items.length > 0; $('resultScroll').scrollTop = 0;
  updateActions(); append();
}
function update() {
  $('filterError').textContent = ''; $('query').removeAttribute('aria-invalid');
  $('domainToolbar').hidden = !domain; $('domainTitle').hidden = !domain;
  $('domainTitle').textContent = domain || ''; $('domainTitle').title = domain || '';
  stopChecks(); $('checkProgress').textContent = '';
  $('linkChecks').hidden = !(mode === 'domains' && domain);
  renderHistory();
  cancelRegex(); $('filter').hidden = mode !== 'filter'; $('back').hidden = !domain;
  document.querySelectorAll('[data-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === mode)));
  if (mode === 'domains' && !domain) {
    visible = []; selected.clear(); healthLabels.clear(); updateActions(); $('results').replaceChildren(); $('more').hidden = true;
    $('emptyResults').hidden = all.length > 0;
    const groups = domains(all); status(`${groups.length} domains · ${all.length} unique links`);
    for (const [name, count] of groups) {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'domain';
      const title = document.createElement('span'); title.className = 'domain-name'; title.textContent = name;
      const badge = document.createElement('span'); badge.className = 'domain-count'; badge.textContent = `${count} links ›`;
      button.title = name; button.append(title, badge);
      button.onclick = () => chooseDomain(name); $('results').append(button);
    }
  } else if (mode === 'filter' && $('regex').checked) {
    const pattern = $('query').value;
    if (!pattern) { render(all); return; }
    status('Filtering…');
    if (!worker) { worker = new Worker('regex-worker.js'); regexWorkerSynced = false; }
    const token = generation;
    const activeWorker = worker;
    timer = setTimeout(() => {
      if (token !== generation) return;
      cancelRegex(true);
      render([]); $('emptyResults').hidden = true;
      $('filterError').textContent = 'Expression took too long. Please simplify it.';
      status('Filter not applied');
    }, 1000);
    worker.onmessage = ({data}) => {
      if (data.token !== generation) return;
      clearTimeout(timer);
      if (data.error) {
        render([]); $('emptyResults').hidden = true;
        $('filterError').textContent = `Invalid expression: ${data.error}`;
        $('query').setAttribute('aria-invalid', 'true');
        status('Filter not applied');
      } else {
        render(data.indices.map(index => all[index]));
      }
    };
    worker.onerror = () => {
      if (activeWorker !== worker) return;
      cancelRegex(true);
      render([]); $('emptyResults').hidden = true;
      $('filterError').textContent = 'Unable to evaluate expression.';
      status('Filter not applied');
    };
    const payload = {pattern, token};
    if (!regexWorkerSynced) { payload.urls = all.map(item => item.url); regexWorkerSynced = true; }
    worker.postMessage(payload);
  } else render(domain ? all.filter(item => item.hostname === domain) : mode === 'filter' ? keyword(all, $('query').value) : all);
}
function currentStatusText() {
  if (mode === 'filter') return `${visible.length} of ${all.length} links`;
  if (mode === 'domains' && !domain) return `${domains(all).length} domains · ${all.length} unique links`;
  return `${visible.length} unique links`;
}
async function scan() {
  const hadData = all.length > 0;
  const token = ++scanGeneration;
  stopChecks(); cancelRegex();
  if (!hadData) {
    $('unavailable').hidden = true; $('workspace').hidden = false;
    $('domainToolbar').hidden = true; $('domainTitle').hidden = true; $('feedback').hidden = true;
    health.clear(); $('linkChecks').hidden = true;
    warning = ''; all = []; domain = null; renderHistory(); render([]);
    $('emptyResults').hidden = true; $('page').textContent = 'Current page';
  }
  status('Scanning current page…'); $('scan').disabled = true;
  try {
    const tab = sourceTabId === null
      ? (await browser.tabs.query({active: true, currentWindow: true}))[0]
      : await browser.tabs.get(sourceTabId);
    if (!tab) throw new Error('No active tab');
    sourceTabId = tab.id;
    const [result] = await browser.scripting.executeScript({target: {tabId: tab.id}, files: ['extract.js']});
    if (token !== scanGeneration) return;
    if (!result?.result) throw new Error('No page data returned');
    const data = result.result;
    health.clear();
    all = consolidate(data.items, data.base);
    regexWorkerSynced = false;
    domain = null;
    warning = data.limited ? ' · Scan limit reached; results are partial.' : '';
    $('unavailable').hidden = true; $('workspace').hidden = false; $('feedback').hidden = true;
    $('page').textContent = data.title || tab.url || 'Current page';
    update();
  } catch {
    if (token !== scanGeneration) return;
    if (checkSession && hadData) {
      feedback('Could not rescan the original tab. Keeping existing results.');
      status(currentStatusText());
    } else {
      showUnavailable('Links unavailable on this page', [
        'Firefox restricts extensions on some pages.',
        'Open a regular website and try again.',
      ]);
    }
  } finally {
    if (token === scanGeneration) $('scan').disabled = false;
  }
}
document.querySelectorAll('[data-mode]').forEach(button => button.onclick = () => { mode = button.dataset.mode; domain = null; update(); });
$('back').onclick = () => { domain = null; update(); };
$('filter').onsubmit = event => { event.preventDefault(); update(); };
$('regex').onchange = () => {
  $('queryLabel').textContent = $('regex').checked ? 'Regular expression (case-sensitive)' : 'Hostname starts with';
  $('keywordMode').setAttribute('aria-pressed', String(!$('regex').checked));
  $('regexMode').setAttribute('aria-pressed', String($('regex').checked)); update();
};
$('keywordMode').onclick = () => { $('regex').checked = false; $('regex').onchange(); };
$('regexMode').onclick = () => { $('regex').checked = true; $('regex').onchange(); };
$('query').oninput = () => update();
$('clearQuery').onclick = () => { $('query').value = ''; update(); $('query').focus(); };
$('scan').onclick = scan; $('more').onclick = append;
async function copy(items) {
  if (!items.length) { status('No links to copy.'); return; }
  try { await navigator.clipboard.writeText(items.map(item => item.url).join('\n')); feedback(items.length === 1 ? 'Link copied to clipboard.' : `${items.length} links copied.`); }
  catch { feedback('Clipboard unavailable. Use Export TXT instead.'); }
}
$('copyAll').onclick = () => copy(visible);
$('copySelected').onclick = () => copy(visible.filter(item => selected.has(item.url)));
$('export').onclick = () => {
  if (!visible.length) { status('No links to export.'); return; }
  const url = URL.createObjectURL(new Blob([visible.map(item => item.url).join('\n') + '\n'], {type: 'text/plain'}));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'extracted-links.txt'; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
};
$('clearHistory').onclick = () => { saveHistory([]); document.querySelector('.history-menu').open = false; };
$('stopChecks').onclick = () => { stopChecks(); $('checkProgress').textContent = 'Stopped. Completed results are retained.'; };
$('checkLinks').onclick = async () => {
  if (mode !== 'domains' || !domain || !visible.length || checkRun) return;
  const urls = visible.map(item => item.url);
  const run = new AbortController(); checkRun = run;
  $('checkLinks').disabled = true; $('stopChecks').hidden = false;
  $('checkProgress').textContent = 'Preparing checks…';
  try {
    let completed = 0;
    const outcome = await runCheckFlow({
      urls,
      checkSession,
      snapshot: {all, domain, warning, sourceTabId, page: $('page').textContent},
      permissions: browser.permissions,
      storageSession: browser.storage.session,
      tabs: browser.tabs,
      runtime: browser.runtime,
      closeWindow: () => window.close(),
      runChecks: checkLinks,
      signal: run.signal,
      onProgress: () => { $('checkProgress').textContent = `Checking 0 of ${urls.length}…`; },
      onResult: (url, result) => {
        health.set(url, result);
        const label = healthLabels.get(url); if (label) paintHealth(url, label);
        $('checkProgress').textContent = `Checked ${++completed} of ${urls.length}.`;
      },
    });
    if (outcome === 'declined') $('checkProgress').textContent = 'Permission declined. No links checked.';
  } catch { if (!run.signal.aborted) $('checkProgress').textContent = 'Could not start checks. Permission may be unavailable.'; }
  finally { if (checkRun === run) stopChecks(); }
};
document.addEventListener('click', event => {
  const menu = document.querySelector('.history-menu');
  if (menu?.open && !menu.contains(event.target)) menu.open = false;
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    const menu = document.querySelector('.history-menu');
    if (menu?.open) menu.open = false;
  }
});
window.addEventListener('pagehide', () => { cancelRegex(true); stopChecks(); });
function showUnavailable(title, lines) {
  $('unavailableTitle').textContent = title;
  const message = $('unavailableMessage');
  message.replaceChildren();
  lines.forEach((line, index) => {
    if (index > 0) message.append(document.createElement('br'));
    message.append(document.createTextNode(line));
  });
  $('workspace').hidden = true; $('actions').hidden = true; $('unavailable').hidden = false;
}
async function initialize() {
  $('scan').disabled = true;
  if (checkSession) document.body.classList.add('check-tab');
  try { await history.load(); }
  catch { $('historyMessage').textContent = 'Could not load recent domains.'; }
  renderHistory();
  if (checkSession) {
    try {
      if (!/^check-[0-9a-f-]+$/i.test(checkSession)) throw new Error('Invalid check session');
      const snapshot = (await browser.storage.session.get(checkSession))[checkSession];
      await browser.storage.session.remove(checkSession);
      if (!snapshot) throw new Error('Missing check session');
      ({all, domain, warning, sourceTabId} = snapshot);
      regexWorkerSynced = false;
      mode = 'domains'; $('page').textContent = snapshot.page;
      update(); $('scan').disabled = false;
      $('checkProgress').textContent = 'Click Check links to allow access in Firefox and start checking. Keep this tab open for results.';
    } catch {
      showUnavailable('Check session expired', [
        'This check session has expired.',
        'Open Page Link Scout from the original page to start again.',
      ]);
    }
    return;
  }
  await scan();
}
initialize();
