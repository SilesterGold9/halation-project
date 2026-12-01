import { defineConfig } from 'vite-plus';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// `vp build`                 -> dist/         (usado pelo Tauri e para alojar)
// `vp build --mode single`   -> dist-single/  (um único .html que corre offline em qualquer lado)
export default defineConfig(({ mode }) => ({
  plugins: [react(), mode === 'single' ? viteSingleFile() : null],
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __PROTO__: process.env.HALATION_PROTO === '1' },
  clearScreen: false,
  server: { host: '127.0.0.1', port: Number(process.env.HALATION_PORT) || 5417, strictPort: !!process.env.HALATION_PORT,
    // o Rust escreve milhares de ficheiros em src-tauri/target: o vigia do Vite não tem de os ver (evita EBUSY no Windows)
    watch: { ignored: ['**/src-tauri/**', '**/dist/**', '**/dist-single/**'] },
  },
  build: {
    target: 'es2022',
    outDir: mode === 'single' ? 'dist-single' : 'dist',
    chunkSizeWarningLimit: 2000,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
  lint: {
    ignorePatterns: ['dist/**', 'dist-single/**', 'src-tauri/**', 'scripts/**'],
    rules: { 'no-explicit-any': 'off' },
  },
  fmt: {
    ignorePatterns: ['dist/**', 'dist-single/**', 'src-tauri/**'],
    singleQuote: true,
    semi: true,
    printWidth: 110,
  },
}));