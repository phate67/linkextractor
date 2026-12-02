async function attemptFetch(url, method, {signal, timeout, fetcher}) {
  const controller = new AbortController();
  let timedOut = false;
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, {once: true});
  if (signal?.aborted) abort();
  const timer = setTimeout(() => { timedOut = true; abort(); }, timeout);
  try {
    const response = await fetcher(url, {
      method,
      signal: controller.signal,
      redirect: 'follow',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
    });
    // Discard the body immediately, including when a server ignores HEAD semantics.
    if (response.body) await response.body.cancel().catch(() => {});
    return {response, timedOut};
  } catch (error) {
    return {error, timedOut: timedOut || controller.signal.aborted};
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

export async function checkLink(url, {signal, timeout = 10000, fetcher = fetch} = {}) {
  let lastResult;
  for (const method of ['HEAD', 'GET']) {
    if (signal?.aborted) return {state: 'unknown', detail: 'Unknown (timed out or stopped)'};
    const attempt = await attemptFetch(url, method, {signal, timeout, fetcher});
    lastResult = attempt;
    if (attempt.error) {
      if (attempt.timedOut || signal?.aborted) return {state: 'unknown', detail: 'Unknown (timed out or stopped)'};
      if (method === 'HEAD') continue;
      break;
    }
    if (method === 'HEAD' && [403, 405, 501].includes(attempt.response.status)) continue;
    break;
  }
  if (!lastResult || lastResult.error) {
    return {state: 'unknown', detail: lastResult?.timedOut || signal?.aborted ? 'Unknown (timed out or stopped)' : 'Unknown (connection, permission, or redirect failure)'};
  }
  const code = lastResult.response.status;
  if (code >= 200 && code < 300) return {state: 'alive', detail: `Reachable (HTTP ${code})`};
  if ([404, 410].includes(code)) return {state: 'dead', detail: `Not found (HTTP ${code})`};
  return {state: 'unknown', detail: `Unknown (HTTP ${code}; access restriction or server error)`};
}

export async function checkLinks(urls, {signal, onResult, checker = checkLink, concurrency = 3, timeout, fetcher} = {}) {
  const options = {signal};
  if (timeout !== undefined) options.timeout = timeout;
  if (fetcher !== undefined) options.fetcher = fetcher;
  let next = 0;
  await Promise.all(Array.from({length: Math.min(concurrency, urls.length)}, async () => {
    while (!signal?.aborted && next < urls.length) {
      const url = urls[next++];
      const result = await checker(url, options);
      if (!signal?.aborted) onResult(url, result);
    }
  }));
}
