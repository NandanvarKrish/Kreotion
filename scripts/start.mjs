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
const env = {
  ...loadEnv(),
  PORT: Number(process.env.PORT || 3000),
  CORS_ORIGIN: process.env.CORS_ORIGIN || '*',
};

const vaultManager = new VaultManager(env.KREOTION_VAULT_PATH);
const apiHandler = createApiHandler(env, vaultManager);

const server = createServer(async (req, res) => {
  const rawUrl = req.url ?? '/';
  const pathname = new URL(rawUrl, 'http://localhost').pathname;

  if (pathname === '/health' || pathname.startsWith('/api/')) {
    await apiHandler(req, res);
    return;
  }

  try {
    const requestedPath = pathname === '/' ? '/index.html' : pathname;
    const candidate = path.resolve(webDistDir, `.${requestedPath}`);
    const targetPath = candidate.startsWith(webDistDir) ? candidate : path.join(webDistDir, 'index.html');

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

server.listen(env.PORT, '0.0.0.0', () => {
  console.log(`[kreotion] serving app and local vault API on http://0.0.0.0:${String(env.PORT)}`);
});

const shutdown = (signal) => {
  console.log(`[kreotion] received ${signal}, shutting down...`);
  server.close(() => {
    vaultManager.close();
    process.exit(0);
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
