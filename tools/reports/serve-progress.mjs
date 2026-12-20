import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const report = new URL('../../docs/progress-report.html', import.meta.url);
const urls = new Map([
  ['/docs/progress-report.html', report],
  ['/Babylon5_Free_Captain_Design_Spec.md', new URL('../../Babylon5_Free_Captain_Design_Spec.md', import.meta.url)],
  ['/apps/client/public/outfit-catalog.html', new URL('../../apps/client/public/outfit-catalog.html', import.meta.url)]
]);
for (const [, link] of (await readFile(report, 'utf8')).matchAll(/(?:href|src)="((?:reviews\/|status\.md)[a-zA-Z0-9./_-]*)"/g)) {
  if (!link.includes('..')) urls.set('/docs/' + link, new URL(link, report));
}
const types = {html:'text/html; charset=utf-8', md:'text/plain; charset=utf-8', wav:'audio/wav', ogg:'audio/ogg', jpg:'image/jpeg', png:'image/png', json:'application/json'};
createServer(async (req,res) => {
  const path = req.url.split('?')[0];
  if (path === '/') { res.writeHead(302,{Location:'/docs/progress-report.html'}).end(); return; }
  // New captures and nested review documents can be published without restarting.
  // Keep raw URL paths: the allowlist rejects dot segments, encoding and backslashes.
  const evidence = /^\/docs\/reviews\/evidence\/(?:[\w-]+\/)*[\w-]+\.(?:png|jpg|ogg|wav|json)$/.test(path);
  const review = /^\/docs\/reviews\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:html|md|json)$/.test(path);
  const file = urls.get(path) ?? (evidence || review ? new URL(path.slice(6), report) : undefined);
  if (!file || !['HEAD','GET'].includes(req.method)) { res.writeHead(404).end(); return; }
  try {
    let body = await readFile(file);
    const headers = {'Content-Type':types[path.split('.').pop()], 'Cache-Control':'no-store', Vary:'Accept-Encoding'};
    if (req.headers['accept-encoding']?.includes('gzip') && !path.endsWith('.wav')) {
      body = gzipSync(body,{level:1}); headers['Content-Encoding'] = 'gzip';
    }
    res.writeHead(200,{...headers,'Content-Length':body.length}).end(req.method === 'HEAD' ? undefined : body);
  } catch { res.writeHead(404).end(); }
}).listen(Number(process.argv[3] ?? 2581), process.argv[2]);
