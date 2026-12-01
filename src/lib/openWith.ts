import { isTauri } from './platform';
import { loadProjectText } from './actions';

/** Duplo clique num .halation no Windows: a app arranca com o ficheiro, ou (já aberta) recebe-o por evento. */
export async function startOpenWith() {
  if (!isTauri()) return;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    const first = await invoke<[string, string] | null>('take_opened_file');
    if (first) loadProjectText(first[0], first[1]);
    const { listen } = await import('@tauri-apps/api/event');
    await listen<[string, string]>('open-file', (e) => loadProjectText(e.payload[0], e.payload[1]));
  } catch {
    /* sem backend (dev no browser): ignora */
  }
}
