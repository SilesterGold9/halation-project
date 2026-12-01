#!/usr/bin/env node
/**
 * Cria o repositório no GitHub e sobe o projeto todo.
 *   node scripts/publish-github.mjs            → repo privado "halation-project"
 *   node scripts/publish-github.mjs --public   → repo público
 *   node scripts/publish-github.mjs --name outro-nome
 * Precisa do `git` e do `gh` (GitHub CLI) instalados e com `gh auth login` feito.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const args = process.argv.slice(2);
const visibility = args.includes('--public') ? '--public' : '--private';
const name = args.includes('--name') ? args[args.indexOf('--name') + 1] : 'halation-project';

const run = (cmd, a, opt = {}) => execFileSync(cmd, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opt }).trim();
const ok = (cmd, a) => spawnSync(cmd, a, { stdio: 'ignore' }).status === 0;
const say = (m) => console.log(`\n▸ ${m}`);
const die = (m) => {
  console.error(`\n✗ ${m}`);
  process.exit(1);
};

// 1. ferramentas
if (!ok('git', ['--version'])) die('git não encontrado. Instala em https://git-scm.com e tenta de novo.');
if (!ok('gh', ['--version'])) die('gh não encontrado. Instala o GitHub CLI: https://cli.github.com');
if (!ok('gh', ['auth', 'status'])) die('gh não está autenticado. Corre: gh auth login');
const login = run('gh', ['api', 'user', '-q', '.login']);
say(`GitHub: ${login}  ·  repo: ${login}/${name} (${visibility === '--public' ? 'público' : 'privado'})`);

// 2. identidade do git (para o commit)
let who = '';
try {
  who = run('git', ['config', 'user.name']);
} catch {}
if (!who) {
  run('git', ['config', '--global', 'user.name', login]);
  run('git', ['config', '--global', 'user.email', `${login}@users.noreply.github.com`]);
  say(`git sem identidade: configurei "${login}" (podes mudar com git config --global).`);
}

// 3. ligar o atualizador ao repo certo (placeholder OWNER/REPO)
const conf = join(root, 'src-tauri', 'tauri.conf.json');
if (existsSync(conf)) {
  const txt = readFileSync(conf, 'utf8');
  if (txt.includes('OWNER/REPO')) {
    writeFileSync(conf, txt.replaceAll('OWNER/REPO', `${login}/${name}`));
    say(`Atualizador ligado a ${login}/${name} (tauri.conf.json).`);
  }
}

// 4. repositório local
if (!existsSync(join(root, '.git'))) {
  run('git', ['init', '-b', 'main']);
  say('git init (branch main).');
}
if (!existsSync(join(root, '.gitignore'))) die('Falta o .gitignore. Não vou subir node_modules.');
run('git', ['add', '-A']);
const staged = run('git', ['diff', '--cached', '--name-only']);
if (/(^|\/)(node_modules|target)\//.test(staged) || /\.(key|pem)$/m.test(staged)) die('Há ficheiros que não deviam subir (node_modules, target ou chaves). Verifica o .gitignore.');
if (staged) {
  run('git', ['commit', '-m', 'Halation: primeira versão']);
  say(`Commit feito (${staged.split('\n').length} ficheiros).`);
} else say('Nada de novo para commit.');

// 5. criar o repo remoto e subir
const exists = ok('gh', ['repo', 'view', `${login}/${name}`]);
if (exists) {
  say('O repo já existe: vou só ligar e subir.');
  if (!ok('git', ['remote', 'get-url', 'origin'])) run('git', ['remote', 'add', 'origin', `https://github.com/${login}/${name}.git`]);
  const r = spawnSync('git', ['push', '-u', 'origin', 'main'], { stdio: 'inherit' });
  if (r.status !== 0) die('O push falhou (o repo remoto pode ter histórico diferente). Resolve à mão: git pull --rebase origin main');
} else {
  const r = spawnSync('gh', ['repo', 'create', name, visibility, '--source=.', '--remote=origin', '--push', '--description', 'Halation: texturas e fundos com luz de película (offline, Tauri)'], { stdio: 'inherit' });
  if (r.status !== 0) die('Não consegui criar o repo. Lê o erro acima.');
}

console.log(`\n✓ Pronto: https://github.com/${login}/${name}`);
console.log('\nPara as releases automáticas (atualizador) faltam estes passos:');
console.log('  1) node scripts/setup-updater.mjs      (gera a chave em ~/.tauri/halation.key e escreve a pública no tauri.conf.json)');
console.log(`  2) gh secret set TAURI_SIGNING_PRIVATE_KEY -R ${login}/${name} < ~/.tauri/halation.key`);
console.log(`  3) gh secret set TAURI_SIGNING_PRIVATE_KEY_PASSWORD -R ${login}/${name}   (cola a password quando pedir)`);
console.log('  Depois faz commit da chave pública e: node scripts/release.mjs');
if (login !== 'SilesterGold9') console.log(`\nNota: o botão GitHub nas Definições aponta para SilesterGold9, mas a tua conta é ${login}. Muda em src/ui/Settings.tsx.`);
