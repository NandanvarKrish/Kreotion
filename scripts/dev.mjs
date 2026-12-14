import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const API_PORT = process.env.API_PORT || '4000';
const sharedDistEntry = path.resolve(process.cwd(), 'packages/shared/dist/index.js');

if (!fs.existsSync(sharedDistEntry)) {
  const buildResult = spawnSync('npm', ['run', 'build', '--workspace=@kreotion/shared'], {
    stdio: 'inherit',
  });
  if (buildResult.status !== 0) {
    process.exit(buildResult.status ?? 1);
  }
}

const children = [];
let shuttingDown = false;

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill(signal);
    }
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

async function waitForApiReady(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (shuttingDown) return false;
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      // Wait for API server to finish binding
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  return false;
}

const apiChild = spawn('npm', ['run', 'dev:api'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    PORT: API_PORT,
    CORS_ORIGIN: process.env.CORS_ORIGIN || '*',
  },
});
children.push(apiChild);

apiChild.on('exit', (code) => {
  if (!shuttingDown && code !== null && code !== 0) {
    shutdown('SIGTERM');
    process.exit(code);
  }
});

const ready = await waitForApiReady(`http://127.0.0.1:${API_PORT}/health`);
if (!ready && !shuttingDown) {
  console.error(`[kreotion] API server did not become ready on port ${API_PORT}`);
  shutdown('SIGTERM');
  process.exit(1);
}

if (!shuttingDown) {
  const webChild = spawn('npm', ['run', 'dev:web'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      PORT: '3000',
    },
  });
  children.push(webChild);

  webChild.on('exit', (code) => {
    if (!shuttingDown && code !== null && code !== 0) {
      shutdown('SIGTERM');
      process.exit(code);
    }
  });
}
