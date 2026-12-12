import { spawn } from 'node:child_process';

const children = [
  spawn('npm run dev:api', { stdio: 'inherit', shell: true }),
  spawn('npm run dev:web', { stdio: 'inherit', shell: true }),
];

function shutdown(signal) {
  for (const child of children) {
    if (!child.killed) {
      child.kill(signal);
    }
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

for (const child of children) {
  child.on('exit', (code) => {
    if (code !== null && code !== 0) {
      shutdown('SIGTERM');
      process.exit(code);
    }
  });
}
