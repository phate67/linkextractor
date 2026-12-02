export function originsForUrls(urls) {
  return [...new Set(urls.map(url => {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.hostname}/*`;
  }))];
}

export async function runCheckFlow({
  urls,
  checkSession,
  snapshot,
  permissions,
  storageSession,
  tabs,
  runtime,
  closeWindow,
  runChecks,
  signal,
  onProgress,
  onResult,
  createId = () => crypto.randomUUID(),
}) {
  const origins = originsForUrls(urls);
  // Must run in this click handler to preserve Firefox's user gesture.
  // In the regular tab there must be no await before this request.
  const requestPromise = checkSession ? permissions.request({origins}) : null;
  if (!checkSession) {
    const allowed = await permissions.contains({origins});
    if (signal?.aborted) return 'aborted';
    if (!allowed) {
      // A toolbar panel can cover Firefox's permission prompt. Move the
      // current results into a regular tab before requesting permission.
      const key = `check-${createId()}`;
      await storageSession.set({[key]: snapshot});
      try {
        await tabs.create({url: runtime.getURL(`popup.html#check=${key}`), active: true});
      } catch (error) {
        await storageSession.remove(key);
        throw error;
      }
      closeWindow();
      return 'handed-off';
    }
  }
  const allowed = checkSession ? await requestPromise : true;
  if (signal?.aborted) return 'aborted';
  if (!allowed) return 'declined';
  onProgress?.('start', 0, urls.length);
  await runChecks(urls, {signal, onResult});
  return signal?.aborted ? 'aborted' : 'completed';
}
