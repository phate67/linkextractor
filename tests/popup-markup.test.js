import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('unavailable section sits outside workspace and mode buttons declare initial aria-pressed', () => {
  const html = readFileSync(new URL('../extension/popup.html', import.meta.url), 'utf8');
  const mainClose = html.indexOf('</main>');
  assert.ok(mainClose !== -1);
  assert.ok(html.indexOf('id="unavailable"') > mainClose);
  assert.ok(html.includes('id="unavailableTitle"'));
  assert.ok(html.includes('id="unavailableMessage"'));
  assert.match(html, /data-mode="all"[^>]*aria-pressed="true"/);
});

test('manifest icon files exist as square PNGs matching declared dimensions', () => {
  const manifest = JSON.parse(readFileSync(new URL('../extension/manifest.json', import.meta.url), 'utf8'));
  for (const [size, relPath] of Object.entries(manifest.icons)) {
    const buf = readFileSync(new URL(`../extension/${relPath}`, import.meta.url));
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    assert.equal(width, Number(size));
    assert.equal(height, Number(size));
  }
});
