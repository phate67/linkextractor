// Injected only when the user opens the toolbar popup or requests a rescan.
(() => {
  const items = [];
  const seen = new Set();
  let limited = false;
  let scanned = 0;
  const add = (url, text, source) => {
    if (items.length >= 20000) { limited = true; return; }
    if (!seen.has(url)) { seen.add(url); items.push({url, text: (text || '').trim().slice(0, 300), source}); }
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
      add(match[0].replace(/[),.;\]}]+$/, ''), '', source);
    }
  };
  const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT | NodeFilter.SHOW_COMMENT);
  let node = walker.currentNode;
  let nodes = 0;
  while (node) {
    if (++nodes > 100000 || items.length >= 20000) { limited = true; break; }
    if (node.nodeType === Node.ELEMENT_NODE) {
      if (node.matches('a[href], area[href]')) add(node.href, node.textContent || node.getAttribute('alt'), 'hyperlink');
      for (const attribute of node.attributes) scan(attribute.value, 'attribute');
    } else scan(node.nodeValue, node.nodeType === Node.COMMENT_NODE ? 'comment' : 'text/script');
    node = walker.nextNode();
  }
  return {items, base: document.baseURI, title: document.title, limited};
})();
