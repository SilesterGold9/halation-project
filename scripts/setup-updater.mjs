// Prepara as atualizações automáticas: gera a chave de assinatura e escreve a chave pública no tauri.conf.json.
// A chave PRIVADA nunca sai do teu computador. Perde-la = os utilizadores já instalados deixam de poder atualizar.
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const dir = join(homedir(), '.tauri');
const key = join(dir, 'halation.key');
mkdirSync(dir, { recursive: true });
if (!existsSync(key)) {
  console.log('A gerar a chave de assinatura (vai pedir uma password; guarda-a num gestor de passwords)…');
  execSync(`npx tauri signer generate -w "${key}"`, { stdio: 'inherit' });
}
const pub = readFileSync(key + '.pub', 'utf8').trim();
const confPath = new URL('../src-tauri/tauri.conf.json', import.meta.url);
const conf = JSON.parse(readFileSync(confPath, 'utf8'));
conf.plugins.updater.pubkey = pub;
writeFileSync(confPath, JSON.stringify(conf, null, 2) + '\n');
console.log('\n✓ Chave pública escrita em src-tauri/tauri.conf.json');
console.log('\nFalta só, no GitHub (Settings → Secrets and variables → Actions):');
console.log('  TAURI_SIGNING_PRIVATE_KEY           → conteúdo de ' + key);
console.log('  TAURI_SIGNING_PRIVATE_KEY_PASSWORD  → a password que escolheste');
console.log('E trocar OWNER/REPO em tauri.conf.json (endpoints) pelo teu repositório.');
