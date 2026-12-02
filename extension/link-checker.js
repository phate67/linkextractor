export async function checkLink(url, {signal, timeout = 10000, fetcher = fetch} = {}) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, {once: true});
  if (signal?.aborted) abort();
  const timer = setTimeout(abort, timeout);
  try {
    let response;
    for (const method of ['HEAD', 'GET']) {
      response = await fetcher(url, {method, signal: controller.signal, redirect: 'follow', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store'});
      // Discard the body immediately, including when a server ignores HEAD semantics.
      if (response.body) await response.body.cancel();
      if (method === 'HEAD' && [403, 405, 501].includes(response.status)) continue;
      break;
    }
    const code = response.status;
    if (code >= 200 && code < 300) return {state: 'alive', detail: `Reachable (HTTP ${code})`};
    if ([404, 410].includes(code)) return {state: 'dead', detail: `Not found (HTTP ${code})`};
    return {state: 'unknown', detail: `Unknown (HTTP ${code}; access restriction or server error)`};
  } catch {
    return {state: 'unknown', detail: controller.signal.aborted ? 'Unknown (timed out or stopped)' : 'Unknown (connection, permission, or redirect failure)'};
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', abort); }
}

export async function checkLinks(urls, {signal, onResult, checker = checkLink, concurrency = 3} = {}) {
  let next = 0;
  await Promise.all(Array.from({length: Math.min(concurrency, urls.length)}, async () => {
    while (!signal?.aborted && next < urls.length) {
      const url = urls[next++];
      const result = await checker(url, {signal});
      if (!signal?.aborted) onResult(url, result);
    }
  }));
}
