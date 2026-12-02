// Injected only when the user opens the toolbar popup or requests a rescan.
(() => {
  if (!document.documentElement) {
    return {items: [], base: document.baseURI, title: document.title, limited: false};
  }
  const items = [];
  const seen = new Set();
  let limited = false;
  let scanned = 0;
  const bracketPairs = new Map([[')', '('], [']', '['], ['}', '{']]);
  const extractHref = node => {
    const raw = typeof node.href === 'string'
      ? node.href
      : (typeof node.href?.baseVal === 'string' ? node.href.baseVal : '');
    if (!raw) return '';
    if (typeof URL === 'function') {
      try {
        const parsed = new URL(raw, document.baseURI);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : '';
      } catch {
        return '';
      }
    }
    return /^https?:\/\//i.test(raw) ? raw : '';
  };
  const trimTrailing = raw => {
    let url = raw;
    while (url.length > 0) {
      const last = url[url.length - 1];
      if (last === ',' || last === '.' || last === ';') {
        url = url.slice(0, -1);
        continue;
      }
      const opener = bracketPairs.get(last);
      if (!opener) break;
      let opens = 0;
      let closes = 0;
      for (const ch of url) {
        if (ch === opener) opens++;
        else if (ch === last) closes++;
      }
      if (closes <= opens) break;
      url = url.slice(0, -1);
    }
    return url;
  };
  const add = (url, text, source) => {
    if (!url || seen.has(url)) return;
    if (items.length >= 20000) { limited = true; return; }
    seen.add(url);
    items.push({url, text: (text || '').trim().slice(0, 300), source});
  };
  const scan = (value, source) => {
    if (!value) return;
    const remaining = 5000000 - scanned;
    if (remaining <= 0) { limited = true; return; }
    if (value.length > remaining) limited = true;
    value = value.slice(0, remaining); scanned += value.length;
    // Handle common slash escaping used in JSON and inline scripts.
    value = value.replace(/\\\//g, '/');
    for (const match of value.matchAll(/https?:\/\/[^\s<>"'`\\]+/gi)) {
      add(trimTrailing(match[0]), '', source);
    }
  };
  const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT | NodeFilter.SHOW_COMMENT);
  let node = walker.currentNode;
  let nodes = 0;
  while (node) {
    if (limited) break;
    if (++nodes > 100000) { limited = true; break; }
    if (node.nodeType === Node.ELEMENT_NODE) {
      const isLink = node.matches('a[href], area[href]');
      if (isLink) {
        const href = extractHref(node);
        if (href) add(href, node.textContent || node.getAttribute?.('alt'), 'hyperlink');
      }
      for (const attribute of node.attributes) {
        if (isLink && attribute.name?.toLowerCase() === 'href') continue;
        scan(attribute.value, 'attribute');
      }
    } else scan(node.nodeValue, node.nodeType === Node.COMMENT_NODE ? 'comment' : 'text/script');
    node = walker.nextNode();
  }
  return {items, base: document.baseURI, title: document.title, limited};
})();
