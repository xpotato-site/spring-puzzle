import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { assets, output } from './build.mjs';

const mime = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.mjs': 'text/javascript' };
const routes = new Map(assets.map(name => ['/' + name, name]));
routes.set('/', 'index.html');

export function previewServer() {
  return createServer(async (request, response) => {
    response.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
    const name = routes.get(request.url);
    if (!name || !['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(404).end();
      return;
    }
    try {
      const body = await readFile(join(output, name));
      response.writeHead(200, { 'Content-Type': mime[extname(name)] + '; charset=utf-8' });
      response.end(request.method === 'HEAD' ? undefined : body);
    } catch {
      response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end('配布ファイルを確認してください。');
    }
  });
}

if (import.meta.main) {
  const server = previewServer();
  server.on('error', error => {
    console.error('プレビューを開始できません。' + error.message);
    process.exitCode = 1;
  });
  server.listen(4173, '127.0.0.1', () => console.log('http://127.0.0.1:4173/ を開いてください。終了は Ctrl+C。'));
}
