import fs from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { createApiHandler, VaultManager } from '../apps/api/dist/server.js';
import { loadEnv } from '../apps/api/dist/config/env.js';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

const webDistDir = path.resolve(process.cwd(), 'apps/web/dist');
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';
const env = {
  ...loadEnv(),
  HOST: host,
  PORT: port,
  CORS_ORIGIN: process.env.CORS_ORIGIN || `http://${host}:${String(port)}`,
};

const vaultManager = new VaultManager(env.KREOTION_VAULT_PATH);
const apiHandler = createApiHandler(env, vaultManager);

const server = createServer(async (req, res) => {
  const rawUrl = req.url ?? '/';
  let pathname = '/';
  try {
    pathname = new URL(rawUrl, 'http://localhost').pathname;
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Malformed URL');
    return;
  }

  if (pathname === '/health' || pathname.startsWith('/api/')) {
    await apiHandler(req, res);
    return;
  }

  try {
    const requestedPath = pathname === '/' ? '/index.html' : pathname;
    const candidate = path.resolve(webDistDir, `.${requestedPath}`);
    const isInsideDist =
      candidate === webDistDir || candidate.startsWith(`${webDistDir}${path.sep}`);
    const targetPath = isInsideDist ? candidate : path.join(webDistDir, 'index.html');

    let filePath = targetPath;
    try {
      const stat = await fs.stat(filePath);
      if (stat.isDirectory()) {
        filePath = path.join(webDistDir, 'index.html');
      }
    } catch {
      filePath = path.join(webDistDir, 'index.html');
    }

    const content = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    });
    res.end(content);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  }
});

server.listen(env.PORT, host, () => {
  console.log(`[kreotion] serving app and local vault API on http://${host}:${String(env.PORT)}`);
});

const shutdown = (signal) => {
  console.log(`[kreotion] received ${signal}, shutting down...`);
  server.close(() => {
    vaultManager.close();
    process.exit(0);
  });
  server.closeIdleConnections();
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
