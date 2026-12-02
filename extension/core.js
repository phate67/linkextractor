export function normalize(candidate, base) {
  try {
    const url = new URL(candidate, base);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}
export function consolidate(items, base) {
  const found = new Map();
  for (const item of items) {
    const url = normalize(item.url, base);
    if (!url) continue;
    const existing = found.get(url);
    if (existing) { if (!existing.text) existing.text = item.text || ''; continue; }
    found.set(url, {url, hostname: new URL(url).hostname, text: item.text || '', source: item.source});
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
