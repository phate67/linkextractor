function parseHttpUrl(candidate, base) {
  try {
    const url = new URL(candidate, base);
    return ['http:', 'https:'].includes(url.protocol) ? url : null;
  } catch { return null; }
}
export function normalize(candidate, base) {
  return parseHttpUrl(candidate, base)?.href ?? null;
}
export function consolidate(items, base) {
  const found = new Map();
  for (const item of items) {
    const parsed = parseHttpUrl(item.url, base);
    if (!parsed) continue;
    const url = parsed.href;
    const existing = found.get(url);
    if (existing) {
      if (!existing.text) existing.text = item.text || '';
      if (item.source === 'hyperlink') existing.source = 'hyperlink';
      continue;
    }
    found.set(url, {url, hostname: parsed.hostname, text: item.text || '', source: item.source});
  }
  return [...found.values()];
}
export function domains(items) {
  const counts = new Map();
  for (const item of items) counts.set(item.hostname, (counts.get(item.hostname) || 0) + 1);
  return [...counts].sort((a, b) => a[0].localeCompare(b[0]));
}
export function keyword(items, input) {
  const prefix = input.trim().toLowerCase();
  return items.filter(item => item.hostname.toLowerCase().startsWith(prefix));
}
