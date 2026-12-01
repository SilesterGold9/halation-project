# Halation

Fundos e texturas com luz de película. Gerador **offline** de backgrounds, texturas e renders → PNG (transparente, alta resolução).
Camadas: gradiente, mármore/fluido, blobs, chrome líquido, möbius, terreno 3D, contornos, ondas, dot matrix, halftone, grain — e efeitos: aberração cromática, cor/gamma, bloom, vinheta, glitch, mapa de gradiente, distorção, caleidoscópio.

## Primeira vez
Ao abrir pela primeira vez aparece uma introdução com 6 looks prontos e um tour guiado de 9 passos que avança quando fazes as ações a sério. Para rever: botão **Tour** na barra de baixo.

## Subir para o GitHub
Com `git` e `gh` instalados e `gh auth login` feito: `node scripts/publish-github.mjs` (privado) ou `--public`. Cria `halation-project`, liga o atualizador a esse repo e sobe tudo. O `.gitignore` já exclui `node_modules`, builds, `src-tauri/target` e chaves.

## Exemplos e nome
**Ctrl+K → "exemplos"** (ou Looks → "Ver exemplos") abre casos de uso reais: story, capa de single, thumbnail, banner, poster… com o tamanho certo. O texto faz-se no teu editor. O campo **Sem nome** na barra dá nome à criação: usa-se nos ficheiros e nos looks guardados.

## O que foi verificado (e o que não)
- Verificado em Linux: testes (63), TypeScript, build web, o app no Chromium, e `cargo check` do Rust.
- **Não verificado:** a app Tauri a correr no Windows (atualizador, associação `.halation`, instância única, "Mostrar na pasta"). Se algo falhar, copia a mensagem de erro e diz-me.

## Usar já, sem instalar nada (Windows 11 / Linux / macOS)
Abre `Halation.html` num browser (Edge/Chrome). Funciona offline. Exportar PNG descarrega o ficheiro.

## App desktop nativa (Tauri v2)
### Windows 11
1. Instala **Node 20+** e **Rust** (https://rustup.rs).
2. Instala **Visual Studio Build Tools** com a carga "Desktop development with C++".
3. O **WebView2** já vem no Win11.
4. Na pasta do projeto:
   ```
   npm install
   npm run app:dev      # desenvolvimento
   npm run app:build    # gera .msi e .exe em src-tauri/target/release/bundle
   ```
**Instalador personalizado (Windows):** `src-tauri/tauri.windows.conf.json` faz o `npm run app:build` gerar só o instalador NSIS, com a arte do Halation (barra lateral e cabeçalho em `src-tauri/installer/*.bmp`), em português, sem pedir administrador. Para mudar a arte: substitui os BMP (sidebar 164×314, header 150×57, 24-bit).

### Arch (HyDE/Hyprland)
```
sudo pacman -S --needed webkit2gtk-4.1 base-devel curl wget file openssl appmenu-gtk-module libappindicator-gtk3 librsvg xdotool rustup nodejs npm
rustup default stable
npm install && npm run app:build
```
Em Wayland, se a janela der problemas gráficos: `WEBKIT_DISABLE_DMABUF_RENDERER=1 npm run app:dev`.

## Se o `npm run app:dev` falhar com `EACCES` na porta
O Windows reserva intervalos de portas (Hyper-V/WSL/Docker). O `app:dev` agora escolhe sozinho uma porta livre, por isso já não depende de uma porta fixa. Para ver os intervalos reservados: `netsh interface ipv4 show excludedportrange protocol=tcp`.

## Efeitos
Aberração cromática, cor/gamma, bloom, vinheta, glitch, mapa de gradiente, distorção e caleidoscópio. Atuam sobre tudo o que está por baixo deles na pilha; "Força do efeito" mistura com o original.

## Vite+
`vp dev` · `vp build` · `vp build --mode single` (gera `dist-single/index.html`) · `vp test run` · `vp check`

## Atalhos
R surpreende-me · A adicionar camada · Ctrl+E exportar · Ctrl+Shift+C copiar · Ctrl+S/O projeto (.halation) · Ctrl+Z/Y · H ocultar · Del apagar · [ ] ordem · 0/1/+/− zoom · ? ajuda

## Notas
- Projetos guardam-se como `.halation`; os `.trippy` da versão anterior (Trippy Studio) continuam a abrir, e o autosave e o tema são migrados automaticamente.
- O preview e o export usam o mesmo motor, dimensionado em relação ao lado menor → o que vês é o que exportas (até 8192 px).
- "Fundo transparente" mantém alpha; o grain também dá dither ao alpha.

## Atualizações automáticas (uma vez de setup)

1. `npm run setup:updater` — gera a chave de assinatura (em `~/.tauri/halation.key`) e escreve a chave pública no `tauri.conf.json`.
2. No GitHub → Settings → Secrets → Actions: `TAURI_SIGNING_PRIVATE_KEY` (conteúdo da chave) e `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
3. Em `src-tauri/tauri.conf.json` troca `OWNER/REPO` pelo teu repositório.
4. Para lançar: cria `changelog/2.1.0.json` (o que aparece no modal), depois `npm run release -- 2.1.0`.
   O GitHub Actions compila o instalador Windows (+ Linux), assina, publica a release e o `latest.json`.
5. A app instalada verifica ao arrancar (e de 6 em 6 h), mostra o chip "Nova versão" e o modal; depois de atualizar mostra o que mudou.
Pré-visualização no browser: `?mockupdate=9.9.9` no URL.

## Windows: notas
- Evita correr o projeto dentro do OneDrive (sincroniza `node_modules` e `target`): usa p.ex. `C:\dev\halation`.
- O instalador não está assinado com certificado de código: o SmartScreen pode avisar ("Mais informações → Executar mesmo assim").

## Atalhos novos
`Ctrl+K` paleta de comandos · segurar `B` vê sem efeitos · segurar `V` vê antes da última alteração · `G` guias de área segura · botão de histórico ao lado de refazer.

## Duplo clique em .halation (Windows)
O instalador regista a extensão `.halation`. Com a app aberta, um segundo duplo clique envia o ficheiro à janela existente (single-instance).
