# Page Link Scout for Firefox

## Use immediately (temporary installation)

1. Extract the supplied ZIP into a folder, or use this repository's `extension` folder.
2. In Firefox 140 or newer, open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on**, then select `manifest.json` inside that folder.
4. Visit a normal website and click Page Link Scout in the extensions toolbar menu.

Temporary extensions remain installed until Firefox restarts. Firefox release builds require Mozilla signing for permanent installation. This ZIP is an unsigned development package, not a signed XPI. For permanent distribution, submit it to Mozilla Add-ons for signing (listed or unlisted) and install the returned signed XPI. See https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/.

## Features

The popup follows your system light/dark theme, with segmented navigation and a footer that stays visible while results scroll. Link rows show the hostname and path; hover a link for its full URL and source, or focus it to expand the path. Copy selected shows the selection count. Recent-domain chips appear only in By domain; the three-dot menu contains Clear history. Filter updates as you type, with Keyword/Regex controls and inline validation. Restricted pages display a dedicated explanation instead of inactive result controls.

In a domain drill-down (including Recent domains), Check links checks all URLs in the current domain's results, including those not yet rendered with Show more links. If access is missing, it moves the extracted results into a normal browser tab and closes the toolbar popup so it cannot cover Firefox's permission prompt. Click Check links again in that tab to request optional access to the selected hostname for the HTTP/HTTPS schemes present in its URLs and start checking. Denying permission leaves the links unchecked. If access is already granted, checking stays in the popup. This avoids popup overlap for this permission flow; it does not change the stacking of other browser dialogs. Permissions can be revoked in Firefox's add-on settings.

Green means HTTP 2xx, red means 404/410, and gray means inconclusive (including authentication, server errors, connection failures and timeouts). Redirects are followed where browser permissions allow; a successful login/error page can still return 200, so this is an HTTP reachability check, not content validation. HEAD is tried first, with GET fallback for 403/405/501 or HEAD connection errors; bodies are discarded. Requests omit cookies and referrers, bypass the cache, run three at a time, and time out after ten seconds per link. Checks contact the destination websites only when requested. Stop, changing views, rescanning or closing the popup or check tab cancels pending work. Stop retains completed results; rescanning clears them. Check results stay only in the current popup or check tab and are displayed only in domain drill-downs.

Recent domains remembers the ten most recently selected hostnames across websites, newest first. Select a domain in By domain to save it, or click a recent domain to show its links in the current page's results. Domains absent from the current page are disabled. Remove individual entries with × or use Clear history. Only hostnames are saved in local extension storage (using the storage permission), not extracted URLs or page contents. History persists across popup closures and browser restarts while the extension remains installed.

All links shows the deduplicated HTTP/HTTPS URLs. By domain groups them by exact hostname, so subdomains have separate groups. Copy an individual link, selected links, or all results in the current view; Export TXT writes all results in the current view as one URL per line. Copy all and Export include results not yet rendered with Show more links.

### Filtering

Filter updates as you type. Select one of these modes:

- **Keyword** matches the beginning of the hostname, ignoring case and trimming surrounding whitespace. For example, `script` matches `script.4dex.io`; `4dex` does not match that hostname because it is not at the beginning. Keyword mode does not interpret wildcards.
- **Regex** searches the full URL using a case-sensitive JavaScript regular expression. Enter the expression directly, without surrounding `/` delimiters or flags. A match anywhere in the URL is sufficient; use `^` or `$` to anchor it.

For `https://script.4dex.io/a/latest/adagio.js`, both `4dex` and `\.4dex\.` match in Regex mode. `.*\.4dex\..*` also matches, but the surrounding `.*` is unnecessary. The wildcard-style pattern `*.4dex.*` is invalid regex: `*` repeats the preceding expression, and a leading `*` has nothing to repeat. Use `.*` for any sequence of characters and `\.` for a literal dot. Another example is `^https?://gof.*`, which matches URLs beginning with an HTTP/HTTPS scheme followed by `gof`.

Invalid expressions display an inline error and leave the result list empty. Regex work runs in a worker and is terminated after one second if it has not completed.

### Results and storage

Opening the toolbar popup scans the current page again. Extracted links and check results normally disappear when the popup closes. When Check links hands off to a tab, the extracted links and selected domain are transferred through temporary in-memory session storage; that handoff entry is removed when the tab loads. An unconsumed entry lasts until the browser session ends. Extracted URLs are not written to persistent extension storage.

Keep the check tab open to retain its links and check results. Reloading it cannot restore the consumed handoff and expires that check session. Rescan targets the original source tab, which must still be open and accessible to the extension.

Extraction reads the active top-level document's live DOM, including hyperlink targets and literal HTTP/HTTPS strings in attributes, text, comments and inline scripts. It resolves relative hyperlinks and preserves URL queries and fragments. Embedded-string detection is best effort, strips common trailing prose punctuation and handles JSON-escaped slashes. It does not evaluate scripts, crawl pages, inspect frames or shadow roots, or fetch original response HTML/external scripts. Browser-protected pages cannot be scanned.

Limits: 20,000 raw candidates, 100,000 DOM nodes, 5 million scanned characters; a partial-results notice appears when reached. Results render in batches of 100. Extraction and filtering run locally. Check links sends requests to destination URLs and any redirects; copying and exporting are user-triggered outputs.

Required permissions are activeTab and scripting for user-triggered extraction, clipboardWrite for copying, and storage for recent hostnames and the temporary tab handoff. The manifest declares optional HTTP/HTTPS host access; Check links requests only the hostname and schemes needed for the selected domain's URLs.

## Development

Node.js 20+ and npm: `npm test`, `npm run lint`, `npm start`, `npm run build`. Tests use Node's built-in test runner. Lint, start and build use web-ext, downloaded through npm when needed. Build packages the `extension` directory into an unsigned ZIP in `dist`, using the manifest version and overwriting a package with the same generated name. Generated packages are ignored by Git.

Manual Firefox checks:

- Serve `tests/fixture.html` over localhost; verify domain counts, relative links, embedded JSON, copying/export and dynamic rescan. Check that switching modes clears selection and a fresh popup scans the current tab. Try a protected page such as `about:config`.
- Verify that Keyword matches hostname prefixes and Regex matches full URLs. For the sample URL above, test `4dex`, `\.4dex\.`, and invalid expressions such as `*.4dex.*` or `[`. Confirm that errors appear inline.
- With host access not yet granted, choose a domain and click Check links. Confirm that the popup closes, results open in a regular tab, and a second Check links click shows Firefox's permission prompt. Test both denial and approval; approval should start checks and show progress.
- Reopen the popup after granting access and verify that checks stay in the popup. Verify Stop, view changes and closing the popup/tab cancel pending work, and that Rescan clears check results and targets the source page. Reload the check tab and confirm that the session expires.
