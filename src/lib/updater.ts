import { create } from 'zustand';
import { cmpVer, parseNotes, releasesSince, RELEASES, type Release } from './changelog';
import { prefetchStories } from './storyart';
import { isTauri } from './platform';
import { useSettings } from '../state/settings';

const SEEN = 'halation-seen-version';
const SKIP = 'halation-skip-version';
const get = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const set = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* sem storage */
  }
};

export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0';

type Phase = 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'error';

interface Updater {
  phase: Phase;
  /** Release que está a ser mostrada no modal (nova versão disponível OU o que mudou depois de atualizar). */
  release: Release | null;
  mode: 'update' | 'changelog' | null;
  open: boolean;
  progress: number | null;
  error: string | null;
  /** Resultado da última verificação (para mostrar nas Definições). */
  lastCheck: { at: number; found: boolean; failed: boolean } | null;
  check: (manual?: boolean) => Promise<void>;
  install: () => Promise<void>;
  later: () => void;
  close: () => void;
  openChangelog: (version?: string) => void;
}

let handle: any = null;

export const useUpdater = create<Updater>((set_, get_) => ({
  phase: 'idle',
  release: null,
  mode: null,
  open: false,
  progress: null,
  error: null,
  lastCheck: null,

  check: async (manual = false) => {
    if (get_().phase === 'checking' || get_().phase === 'downloading') return;
    set_({ phase: 'checking', error: null });
    try {
      let version: string | null = null;
      let body: string | null = null;
      const mock = new URLSearchParams(location.search).get('mockupdate');
      if (mock) {
        version = mock;
        body = `${mock} em pré-visualização\n- **Isto é um exemplo** — assim aparece o que mudou antes de instalares.\n- **Atualização silenciosa** — descarrega em segundo plano e só reinicia quando quiseres.`;
      } else if (isTauri()) {
        const { check } = await import('@tauri-apps/plugin-updater');
        handle = await check();
        if (handle) {
          version = handle.version;
          body = handle.body ?? null;
        }
      }
      if (!version || cmpVer(version, APP_VERSION) <= 0) {
        set_({ phase: 'idle', lastCheck: { at: Date.now(), found: false, failed: false } });
        return;
      }
      const release = parseNotes(version, body);
      // no máximo uma interrupção: só abre sozinho se for versão que ainda não foi adiada
      const auto = manual || get(SKIP) !== version;
      // a arte das novidades renderiza-se já, em segundo plano, para estar pronta quando o modal abrir
      if (typeof requestIdleCallback === 'function') requestIdleCallback(() => prefetchStories(release.stories));
      else setTimeout(() => prefetchStories(release.stories), 800);
      set_({ phase: 'available', release, mode: 'update', open: auto, lastCheck: { at: Date.now(), found: true, failed: false } });
    } catch (e) {
      set_({ phase: 'idle', error: manual ? String((e as any)?.message ?? e) : null, lastCheck: { at: Date.now(), found: false, failed: true } });
    }
  },

  install: async () => {
    if (get_().phase === 'ready') {
      const { relaunch } = await import('@tauri-apps/plugin-process');
      await relaunch();
      return;
    }
    set_({ phase: 'downloading', progress: null, error: null });
    try {
      if (handle) {
        let total = 0,
          got = 0;
        await handle.downloadAndInstall((ev: any) => {
          if (ev.event === 'Started') total = ev.data.contentLength ?? 0;
          else if (ev.event === 'Progress') {
            got += ev.data.chunkLength;
            set_({ progress: total ? got / total : null });
          }
        });
        set_({ phase: 'ready', progress: 1 });
        const { relaunch } = await import('@tauri-apps/plugin-process');
        await relaunch();
      } else {
        // modo de pré-visualização (browser): simula a transferência
        for (let i = 1; i <= 20; i++) {
          await new Promise((r) => setTimeout(r, 90));
          set_({ progress: i / 20 });
        }
        set_({ phase: 'ready', progress: 1 });
      }
    } catch (e) {
      set_({ phase: 'error', error: String((e as any)?.message ?? e) });
    }
  },

  later: () => {
    const v = get_().release?.version;
    if (v && get_().mode === 'update') set(SKIP, v);
    set_({ open: false });
  },
  close: () => {
    if (get_().mode === 'changelog') set(SEEN, APP_VERSION);
    set_({ open: false });
  },
  openChangelog: (version) => {
    const r = (version && RELEASES.find((x) => x.version === version)) || RELEASES[0];
    if (r) set_({ release: r, mode: 'changelog', open: true });
  },
}));

/** Chamar uma vez no arranque: mostra "o que mudou" depois de uma atualização e agenda as verificações. */
export function startUpdater() {
  const seen = get(SEEN);
  if (!seen) set(SEEN, APP_VERSION); // primeira instalação: o onboarding trata de tudo
  else if (cmpVer(APP_VERSION, seen) > 0) {
    const rs = releasesSince(seen, APP_VERSION);
    if (rs.length) {
      // junta as novidades de todas as versões saltadas, a mais recente primeiro
      const merged: Release = { version: rs[0].version, date: rs[0].date, headline: rs[0].headline, stories: rs.flatMap((r) => r.stories).slice(0, 8) };
      setTimeout(() => prefetchStories(merged.stories), 300);
      setTimeout(() => useUpdater.setState({ release: merged, mode: 'changelog', open: true }), 1200);
    } else set(SEEN, APP_VERSION);
  }
  if (isTauri() || new URLSearchParams(location.search).has('mockupdate')) {
    setTimeout(() => useSettings.getState().autoUpdate && useUpdater.getState().check(), 6000);
    setInterval(() => useSettings.getState().autoUpdate && useUpdater.getState().check(), 6 * 3600_000);
  }
}
