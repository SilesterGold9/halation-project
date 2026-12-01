// Arranca o `tauri dev` numa porta livre.
// O Windows reserva intervalos de portas (Hyper-V/WSL/Docker) e uma porta fixa como a 1420 pode dar EACCES.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const freePort = () =>
  new Promise((resolve, reject) => {
    const s = createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

const port = await freePort();
const cfg = join(mkdtempSync(join(tmpdir(), 'halation-')), 'dev.json');
writeFileSync(cfg, JSON.stringify({ build: { devUrl: `http://127.0.0.1:${port}` } }));

const require = createRequire(import.meta.url);
const cli = require.resolve('@tauri-apps/cli/tauri.js');
console.log(`[halation] a usar a porta ${port}`);

const child = spawn(process.execPath, [cli, 'dev', '--config', cfg, ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, HALATION_PORT: String(port) },
});
child.on('exit', (code) => process.exit(code ?? 0));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
