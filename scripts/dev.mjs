// Live-reloading development: starts the page server, then Electron pointed at it.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import electron from 'electron';
await import('./build-electron.mjs');
const server = await createServer();
await server.listen();
spawn(electron, ['.'], { stdio: 'inherit', env: { ...process.env, INKHORN_DEV_URL: 'http://localhost:5179' } }).on('exit', (c) => process.exit(c ?? 0));
