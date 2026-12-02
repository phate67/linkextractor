export function cleanHistory(value) {
  return [...new Set((Array.isArray(value) ? value : []).filter(name => typeof name === 'string' && name.length > 0 && name.length <= 253))].slice(0, 10);
}

export function createHistory(storage) {
  let entries = [];
  let pending = Promise.resolve();
  return {
    get entries() { return [...entries]; },
    async load() {
      entries = cleanHistory((await storage.get('recentDomains')).recentDomains);
    },
    save(next) {
      entries = cleanHistory(next);
      const snapshot = [...entries];
      // Keep rapid selections/removals in order, even after a failed write.
      pending = pending.catch(() => {}).then(() => storage.set({recentDomains: snapshot}));
      return pending;
    },
  };
}
