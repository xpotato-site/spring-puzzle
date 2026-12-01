import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { assets, build, output } from '../../src/oscillation-puzzle/build.mjs';
import { previewServer } from '../../src/oscillation-puzzle/preview.mjs';

const source = resolve(import.meta.dirname, '../../src/oscillation-puzzle');
const expected = ['game.mjs', 'index.html', 'physics.mjs', 'spring.svg', 'style.css'];

test('配布の全ファイルが許可リストとバイト単位で一致する', async () => {
  assert.deepEqual([...assets].sort(), expected);
  assert.deepEqual((await readdir(output)).sort(), expected);
  for (const name of expected) {
    assert.deepEqual(await readFile(join(output, name)), await readFile(join(source, name)));
  }
  await build(true);
});

// Exercise a missing, stale, or polluted package without touching the checkout.
function virtualDisk(files) {
  const contents = new Map(Object.entries(files || {}));
  const writes = [];
  let exists = files !== null;
  const disk = {
    async lstat(path) {
      if (path === output && !exists) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return { isDirectory: () => path === output || path === dirname(output), isFile: () => dirname(path) === source };
    },
    async readdir(path) {
      assert.equal(path, output);
      return [...contents.keys()].map(name => ({ name, isFile: () => true }));
    },
    async readFile(path) {
      if (dirname(path) === source) {
        assert.ok(expected.includes(basename(path)));
        return Buffer.from('runtime ' + basename(path));
      }
      assert.equal(dirname(path), output);
      return Buffer.from(contents.get(basename(path)));
    },
    async mkdir(path) {
      assert.equal(path, output);
      writes.push(path);
      exists = true;
    },
    async copyFile(from, to) {
      assert.equal(dirname(from), source);
      assert.equal(dirname(to), output);
      assert.equal(basename(from), basename(to));
      const name = basename(from);
      assert.ok(expected.includes(name));
      writes.push(to);
      contents.set(name, 'runtime ' + name);
    },
  };
  return { disk, writes };
}

test('--check は欠落・不一致・余分なファイルを報告し、一切書き込まない', async () => {
  const good = Object.fromEntries(expected.map(name => [name, 'runtime ' + name]));
  for (const files of [null, {}, { ...good, 'game.mjs': 'stale' }, { ...good, 'extra.txt': '?' }]) {
    const { disk, writes } = virtualDisk(files);
    await assert.rejects(build(true, disk), /未反映|配布対象外/);
    assert.deepEqual(writes, []);
  }
  const { disk, writes } = virtualDisk(good);
  await build(true, disk);
  assert.deepEqual(writes, []);
});

test('ビルドは相対アセットだけをコピーし、再実行で変更を増やさない', async () => {
  const { disk, writes } = virtualDisk(null);
  await build(false, disk);
  assert.deepEqual(writes, [output, ...assets.map(name => join(output, name))]);
  writes.length = 0;
  await build(false, disk);
  await build(true, disk);
  assert.deepEqual(writes, []);
  const extra = virtualDisk({ 'notes.txt': 'keep' });
  await assert.rejects(build(false, extra.disk), /配布対象外/);
  assert.deepEqual(extra.writes, []);
});

test('公開 HTML は自己完結した CSP、noindex、明示的な操作を持つ', async () => {
  const html = await readFile(join(output, 'index.html'), 'utf8');
  const runtime = await readFile(join(output, 'game.mjs'), 'utf8');
  const physics = await readFile(join(output, 'physics.mjs'), 'utf8');
  const css = await readFile(join(output, 'style.css'), 'utf8');
  const svg = await readFile(join(output, 'spring.svg'), 'utf8');
  assert.match(html, /<html lang="ja">/);
  assert.match(html, /name="robots" content="noindex,/);
  const policy = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  const directives = Object.fromEntries(policy.split('; ').map(text => text.split(' ')));
  for (const name of ['default-src', 'connect-src', 'object-src', 'font-src', 'base-uri', 'form-action', 'frame-src', 'worker-src']) {
    assert.equal(directives[name], "'none'");
  }
  assert.doesNotMatch(policy, /unsafe-|https?:|data:|blob:|\*/);
  assert.match(policy, /script-src 'self'; style-src 'self'; img-src 'self';/);
  for (const [, ref] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    assert.ok(ref.startsWith('./') && expected.includes(ref.slice(2)), ref);
  }
  assert.match(html, /<script type="module" src="\.\/game\.mjs"><\/script>/);
  assert.match(runtime, /from '\.\/physics\.mjs'/);
  assert.doesNotMatch(html + svg, /<style\b|\sstyle=|\son\w+=|<animate\b/i);
  assert.doesNotMatch(css, /@import|url\(|animation\s*:|transition\s*:/i);
  assert.match(css, /prefers-reduced-motion/);
  assert.doesNotMatch(runtime + physics, /https?:|\bfetch\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|Storage\b|indexedDB|\.cookie\b|serviceWorker|setInterval|requestAnimationFrame|innerHTML|eval\(/);
  for (const [, id] of runtime.matchAll(/byId\('([^']+)'\)/g)) {
    assert.equal(html.split('id="' + id + '"').length, 2, id);
  }
  assert.match(html, /role="status"/);
  assert.match(html, /<fieldset>\s*<legend>/);
  assert.match(runtime, /radio\.type = 'radio'/);
  assert.match(html, /id="impossible"[^>]*hidden>両方は満たせない/);
});

test('ローカルプレビューから配布した全アセットを取得できる', async () => {
  const server = previewServer();
  try {
    await new Promise((done, fail) => {
      server.once('error', fail);
      server.listen(0, '127.0.0.1', done);
    });
    const base = 'http://127.0.0.1:' + server.address().port;
    for (const name of expected) {
      const response = await fetch(base + '/' + name);
      assert.equal(response.status, 200, name);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), await readFile(join(output, name)));
      if (name.endsWith('.mjs')) assert.match(response.headers.get('content-type'), /javascript/);
      assert.match(response.headers.get('x-robots-tag'), /noindex/);
    }
    assert.equal((await fetch(base + '/')).status, 200);
    assert.equal((await fetch(base + '/build.mjs')).status, 404);
    assert.equal((await fetch(base + '/preview.mjs')).status, 404);
  } finally {
    if (server.listening) await new Promise(done => {
      server.close(done);
      server.closeAllConnections();
    });
  }
});
