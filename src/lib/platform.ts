/** Dentro do Tauri usamos os diálogos nativos do sistema (Win11 / Linux); no browser caímos para download/input. */
export const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export const baseName = (p: string) => p.split(/[\\/]/).pop() || p;

export type SaveResult = { status: 'saved'; name: string; path?: string } | { status: 'cancelled' };

/** Abre o explorador de ficheiros com o ficheiro selecionado (só na app). */
export async function revealInFolder(path: string) {
  try {
    const { revealItemInDir } = await import('@tauri-apps/plugin-opener');
    await revealItemInDir(path);
  } catch {
    /* sem permissão ou fora da app: ignora */
  }
}

export async function saveFile(blob: Blob, defaultName: string, ext: string, label: string): Promise<SaveResult> {
  if (isTauri()) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const { writeFile } = await import('@tauri-apps/plugin-fs');
    const path = await save({ defaultPath: defaultName, filters: [{ name: label, extensions: ([] as string[]).concat(ext) }] });
    if (!path) return { status: 'cancelled' };
    await writeFile(path, new Uint8Array(await blob.arrayBuffer()));
    return { status: 'saved', name: baseName(path), path };
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = defaultName;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return { status: 'saved', name: defaultName };
}

export async function openTextFile(ext: string | string[], label: string): Promise<{ name: string; text: string } | null> {
  if (isTauri()) {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const { readTextFile } = await import('@tauri-apps/plugin-fs');
    const path = await open({ multiple: false, directory: false, filters: [{ name: label, extensions: ([] as string[]).concat(ext) }] });
    if (!path || Array.isArray(path)) return null;
    return { name: baseName(path), text: await readTextFile(path) };
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = ([] as string[]).concat(ext).map((e) => `.${e}`).join(',');
    input.onchange = async () => {
      const f = input.files?.[0];
      resolve(f ? { name: f.name, text: await f.text() } : null);
    };
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

export async function copyPng(blob: Blob) {
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
}

export const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform);
/** Texto do modificador para dicas de atalhos. */
export const MOD = isMac ? '⌘' : 'Ctrl';

/** Guarda vários ficheiros: numa pasta escolhida (app) ou como downloads seguidos (browser). Devolve a pasta/None se cancelado. */
export async function saveFiles(files: { name: string; blob: Blob }[]): Promise<{ status: 'saved'; where: string; first?: string } | { status: 'cancelled' }> {
  if (isTauri()) {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const { writeFile } = await import('@tauri-apps/plugin-fs');
    const dir = await open({ directory: true, multiple: false, title: 'Escolhe a pasta para as camadas' });
    if (!dir || Array.isArray(dir)) return { status: 'cancelled' };
    const sep = dir.includes('\\') ? '\\' : '/';
    for (const f of files) await writeFile(`${dir}${sep}${f.name}`, new Uint8Array(await f.blob.arrayBuffer()));
    return { status: 'saved', where: baseName(dir), first: `${dir}${sep}${files[0].name}` };
  }
  for (const f of files) {
    await saveFile(f.blob, f.name, 'png', 'PNG');
    await new Promise((r) => setTimeout(r, 250));
  }
  return { status: 'saved', where: 'Transferências' };
}

/** Abre um link no navegador do sistema. */
export async function openExternal(url: string) {
  if (isTauri()) {
    try {
      const { openUrl } = await import('@tauri-apps/plugin-opener');
      return await openUrl(url);
    } catch {
      /* cai para window.open */
    }
  }
  window.open(url, '_blank', 'noopener');
}
