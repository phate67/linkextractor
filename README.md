# Link Extractor for Firefox

## Use immediately (temporary installation)

1. Extract the supplied ZIP into a folder, or use this repository's `extension` folder.
2. In Firefox 140 or newer, open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on**, then select `manifest.json` inside that folder.
4. Visit a normal website and click Link Extractor in the extensions toolbar menu.

Temporary extensions remain installed until Firefox restarts. Firefox release builds require Mozilla signing for permanent installation. This ZIP is an unsigned development package, not a signed XPI. For permanent distribution, submit it to Mozilla Add-ons for signing (listed or unlisted) and install the returned signed XPI. See https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/.

## Features

All links, exact-hostname grouping with drill-down, hostname-prefix filtering, and case-sensitive JavaScript regular expressions. Example: `^https?://gof.*`. Copy selected/all displayed results or export all filtered results as TXT. Results are discarded when the popup closes. Reopening scans again.

Extraction reads the active top-level document's live DOM, including hyperlink targets and literal HTTP/HTTPS strings in attributes, text, comments and inline scripts. It resolves relative hyperlinks and preserves URL queries and fragments. Embedded-string detection is best effort, strips common trailing prose punctuation and handles JSON-escaped slashes. It does not evaluate scripts, crawl pages, inspect frames or shadow roots, or fetch original response HTML/external scripts. Browser-protected pages cannot be scanned.

Limits: 20,000 raw candidates, 100,000 DOM nodes, 5 million scanned characters; a partial-results notice appears when reached. Results render in batches of 100. Regex work is terminated after one second. No page data is sent to any server. Permissions: activeTab and scripting for user-triggered extraction; clipboardWrite for copying.

## Development

Node.js 20+ and npm: `npm test`, `npm run lint`, `npm start`, `npm run build`. The web-ext commands download Mozilla's tooling through npm on first use.

Manual Firefox check: serve `tests/fixture.html` over localhost; verify domain counts, relative links, embedded JSON, copying/export and dynamic rescan. Try an invalid regex (`[`) and an internal page (`about:config`). Check that switching modes clears selection, and a fresh popup scans the current tab.
