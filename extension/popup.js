import {consolidate, domains, keyword} from './core.js';
const $ = id => document.getElementById(id);
let all = [], visible = [], mode = 'all', domain = null, offset = 0, generation = 0, scanGeneration = 0;
let worker = null, timer = null, warning = '';
const selected = new Set();
function cancelRegex() { generation++; worker?.terminate(); worker = null; clearTimeout(timer); }
function status(message) { $('status').textContent = message + warning; }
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
    details.append(link, caption); row.append(check, details, copyButton); fragment.append(row);
  }
  $('results').append(fragment); offset += 100; $('more').hidden = offset >= visible.length;
}
function render(items) {
  visible = items; offset = 0; selected.clear(); $('results').replaceChildren();
  status(`${items.length} unique links${domain ? ` · ${domain}` : ''}`); append();
}
function update() {
  cancelRegex(); $('filter').hidden = mode !== 'filter'; $('back').hidden = !domain;
  document.querySelectorAll('[data-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === mode)));
  if (mode === 'domains' && !domain) {
    visible = []; selected.clear(); $('results').replaceChildren(); $('more').hidden = true;
    const groups = domains(all); status(`${groups.length} domains · ${all.length} unique links`);
    for (const [name, count] of groups) {
      const button = document.createElement('button'); button.className = 'domain'; button.textContent = `${name} (${count})`;
      button.onclick = () => { domain = name; update(); }; $('results').append(button);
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
  const token = ++scanGeneration; cancelRegex(); warning = ''; all = []; domain = null; render([]); status('Scanning current page…'); $('scan').disabled = true;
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
window.addEventListener('unload', cancelRegex); scan();
