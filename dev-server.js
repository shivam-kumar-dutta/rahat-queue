// Local server: node scripts/dev-server.js  (Vercel does not use this file)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import triage from '../api/triage.js';
import health from '../api/health.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const publicDir = resolve(root, 'public');
if (existsSync(join(root, '.env'))) process.loadEnvFile(join(root, '.env'));

const headers = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8')).headers[0].headers;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml',
};

export const server = createServer(async (req, res) => {
  for (const { key, value } of headers) res.setHeader(key, value);
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://local').pathname);
    if (path === '/api/triage') return await triage(req, res);
    if (path === '/api/health') return health(req, res);
    const file = resolve(publicDir, `.${path === '/' ? '/index.html' : path}`);
    if (!file.startsWith(publicDir + sep)) throw new Error('outside');
    const content = await readFile(file);
    res.setHeader('content-type', TYPES[extname(file)] ?? 'application/octet-stream');
    res.end(content);
  } catch {
    res.statusCode = 404;
    res.end('Not found');
  }
});

const port = Number(process.env.PORT) || 3000;
server.listen(port, () => console.log(`Rahat Queue: http://localhost:${port}`));
