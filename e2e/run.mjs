// Drives the real, built app the way a person would. Each part runs at once, in a library of its own.
//   npm run build && npm run e2e            all of it
//   npm run e2e -- write draw               some of it
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url)), all = readdirSync(here).filter((f) => f.endsWith('.spec.mjs')).map((f) => f.replace('.spec.mjs', '')), asked = process.argv.slice(2), parts = asked.length ? asked : all;
const bare = process.platform === 'linux' && !process.env.DISPLAY;
const one = (name) => new Promise((done) => {
  const node = [process.execPath, path.join(here, `${name}.spec.mjs`)], [cmd, ...args] = bare ? ['xvfb-run', '-a', '-s', '-screen 0 1600x1000x24', ...node] : node, p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  const t = setTimeout(() => { out += '\n  ✗ took longer than 150 seconds'; p.kill('SIGKILL'); }, 150_000);
  p.on('close', (code) => { clearTimeout(t); console.log(`\n${name}\n${out.trimEnd()}`); done(code === 0); });
});
const ok = await Promise.all(parts.map(one));
console.log(ok.every(Boolean) ? `\nAll ${ok.length} parts passed.` : `\n${ok.filter((x) => !x).length} of ${ok.length} parts failed.`);
process.exit(ok.every(Boolean) ? 0 : 1);
