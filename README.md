# Link Extractor for Firefox

## Use immediately (temporary installation)

1. Extract the supplied ZIP into a folder, or use this repository's `extension` folder.
2. In Firefox 140 or newer, open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on**, then select `manifest.json` inside that folder.
4. Visit a normal website and click Link Extractor in the extensions toolbar menu.

Temporary extensions remain installed until Firefox restarts. Firefox release builds require Mozilla signing for permanent installation. This ZIP is an unsigned development package, not a signed XPI. For permanent distribution, submit it to Mozilla Add-ons for signing (listed or unlisted) and install the returned signed XPI. See https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/.

## Features

The popup follows your system light/dark theme, with segmented navigation and a footer that stays visible while results scroll. Link rows show the hostname and path; hover a link for its full URL and source, or focus it to expand the path. Copy selected shows the selection count. Recent-domain chips appear only in By domain; the three-dot menu contains Clear history. Filter updates as you type, with Keyword/Regex controls and inline validation. Restricted pages display a dedicated explanation instead of inactive result controls.

In a domain drill-down (including Recent domains), Check links checks the current domain's URLs. If access is missing, it moves the extracted results into a normal browser tab and closes the toolbar popup so it cannot cover Firefox's permission prompt. Click Check links again in that tab to request optional access only to that hostname and start checking. If access is already granted, checking stays in the popup. Green means HTTP 2xx, red means 404/410, and gray means inconclusive (including authentication, server errors, connection failures and timeouts). Redirects are followed where browser permissions allow; a successful login/error page can still return 200, so this is an HTTP reachability check, not content validation. HEAD is tried first, with GET fallback for 403/405/501; bodies are discarded. Requests omit cookies and referrers, run three at a time, and time out after ten seconds per link. Checks contact the destination websites only when requested. Stop, changing views, rescanning or closing the popup cancels pending work. Results stay only in the current popup or check tab and are not displayed in All links or Filter. The tab handoff uses temporary in-memory session storage, removed when the tab loads; extracted URLs are not written to persistent storage. Permissions can be revoked in Firefox's add-on settings.

Recent domains remembers the ten most recently selected hostnames across websites, newest first. Select a domain in By domain to save it, or click a recent domain to show its links in the current page's results. Domains absent from the current page are disabled. Remove individual entries with × or use Clear history. Only hostnames are saved in local extension storage (using the storage permission), not extracted URLs or page contents. History persists across popup closures and browser restarts while the extension remains installed.

All links, exact-hostname grouping with drill-down, hostname-prefix filtering, and case-sensitive JavaScript regular expressions. Example: `^https?://gof.*`. Copy selected/all displayed results or export all filtered results as TXT. Results are discarded when the popup closes. Reopening scans again.

Extraction reads the active top-level document's live DOM, including hyperlink targets and literal HTTP/HTTPS strings in attributes, text, comments and inline scripts. It resolves relative hyperlinks and preserves URL queries and fragments. Embedded-string detection is best effort, strips common trailing prose punctuation and handles JSON-escaped slashes. It does not evaluate scripts, crawl pages, inspect frames or shadow roots, or fetch original response HTML/external scripts. Browser-protected pages cannot be scanned.

Limits: 20,000 raw candidates, 100,000 DOM nodes, 5 million scanned characters; a partial-results notice appears when reached. Results render in batches of 100. Regex work is terminated after one second. No page data is sent to any server. Permissions: activeTab and scripting for user-triggered extraction; clipboardWrite for copying.

## Development

Node.js 20+ and npm: `npm test`, `npm run lint`, `npm start`, `npm run build`. The web-ext commands download Mozilla's tooling through npm on first use.

Manual Firefox check: serve `tests/fixture.html` over localhost; verify domain counts, relative links, embedded JSON, copying/export and dynamic rescan. Try an invalid regex (`[`) and an internal page (`about:config`). Check that switching modes clears selection, and a fresh popup scans the current tab.
