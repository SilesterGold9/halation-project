// npm run release -- 2.1.0   → valida o changelog, atualiza as versões, faz commit + tag e dá push (o GitHub Actions faz o resto).
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const v = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(v ?? '')) {
  console.error('Uso: npm run release -- 2.1.0');
  process.exit(1);
}
const log = new URL(`../changelog/${v}.json`, import.meta.url);
if (!existsSync(log)) {
  console.error(`Falta changelog/${v}.json — é o que aparece no ecrã “O que há de novo”. Cria-o primeiro (vê changelog/2.0.0.json).`);
  process.exit(1);
}
const c = JSON.parse(readFileSync(log, 'utf8'));
if (c.version !== v || !c.headline || !Array.isArray(c.stories) || !c.stories.length) {
  console.error('changelog inválido: precisa de version, headline e stories[] com pelo menos 1 item.');
  process.exit(1);
}
const edit = (path, fn) => {
  const u = new URL(path, import.meta.url);
  writeFileSync(u, fn(readFileSync(u, 'utf8')));
};
edit('../package.json', (s) => s.replace(/"version": "[^"]+"/, `"version": "${v}"`));
edit('../src-tauri/tauri.conf.json', (s) => s.replace(/"version": "[^"]+"/, `"version": "${v}"`));
edit('../src-tauri/Cargo.toml', (s) => s.replace(/^version = "[^"]+"/m, `version = "${v}"`));
const sh = (c) => execSync(c, { stdio: 'inherit' });
sh('git add -A');
sh(`git commit -m "release: v${v}"`);
sh(`git tag v${v}`);
sh('git push && git push --tags');
console.log(`\n✓ v${v} enviada. Acompanha o build em GitHub → Actions; quando acabar, a app instalada mostra a atualização.`);
