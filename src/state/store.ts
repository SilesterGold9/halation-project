import { create } from 'zustand';
import { PALETTES } from '../engine/palettes';
import { TYPES } from '../engine/registry';
import { emptyScene, MAX_SIZE, MIN_SIZE, newLayer, newSeed, normalizeScene, randomizeParams, randomScene, uid } from '../engine/scene';
import type { Layer, LayerTypeId, Scene } from '../engine/types';
import { clamp } from '../engine/util';

export type Theme = 'system' | 'dark' | 'light';
export interface Toast {
  id: number;
  kind: 'info' | 'success' | 'error';
  text: string;
  action?: { label: string; run: () => void };
}
export interface ExportState {
  label: string;
  /** 0..1, ou null enquanto indeterminado */
  progress: number | null;
}

const SCENE_KEY = 'halation-scene-v1';
const UI_KEY = 'halation-ui-v1';
// chaves da versão anterior (Trippy Studio): lidas uma vez para não perder o trabalho nem o tema
const OLD_SCENE_KEY = 'trippy-studio-v2';
const OLD_UI_KEY = 'trippy-ui-v1';
const readKey = (k: string, old: string) => localStorage.getItem(k) ?? localStorage.getItem(old);
const HISTORY_LIMIT = 80;

interface State {
  scene: Scene;
  selectedId: string | null;
  past: Scene[];
  future: Scene[];
  lastKey: string | null;
  lastAt: number;
  theme: Theme;
  toasts: Toast[];
  exporting: ExportState | null;
  /** Nome do ficheiro de projeto aberto/guardado (só informativo). */
  projectName: string | null;

  select: (id: string | null) => void;
  addLayer: (type: LayerTypeId) => void;
  addImageLayer: (src: string, name?: string) => void;
  removeLayer: (id: string) => void;
  duplicateLayer: (id: string) => void;
  moveLayer: (id: string, dir: 1 | -1) => void;
  setOrder: (idsTopFirst: string[]) => void;
  patchLayer: (id: string, patch: Partial<Omit<Layer, 'id' | 'p' | 'colors'>>, key?: string) => void;
  setParam: (id: string, k: string, v: number | string | boolean) => void;
  /** Ajusta o comportamento da camada no Modo Movimento. */
  patchMotion: (id: string, patch: NonNullable<Layer['mo']>, key?: string) => void;
  /** Liga/desliga a animação de várias camadas de uma vez (um único passo de undo). */
  motionBulk: (on: (l: Layer) => boolean) => void;
  /** Vários parâmetros de uma vez (handles no palco); chamadas seguidas contam como um passo de undo. */
  setParams: (id: string, patch: Record<string, number | string | boolean>, key?: string) => void;
  /** Efeitos só desta camada. */
  addFx: (id: string, type: LayerTypeId) => void;
  removeFx: (id: string, fxId: string) => void;
  patchFx: (id: string, fxId: string, patch: { opacity?: number; visible?: boolean }) => void;
  setFxParam: (id: string, fxId: string, k: string, v: number | string | boolean) => void;
  setColor: (id: string, i: number, hex: string) => void;
  rerollSeed: (id: string) => void;
  randomizeLayer: (id: string) => void;
  resetLayer: (id: string) => void;
  applyPalette: (colors: string[]) => void;
  setCanvas: (patch: Partial<Pick<Scene, 'w' | 'h' | 'transparent' | 'bg' | 'dither'>>, key?: string) => void;
  /** Aplica uma cena aleatória (a dada, ou uma nova receita) como um passo de história. */
  randomize: (scene?: Scene) => void;
  clear: () => void;
  load: (raw: unknown, name?: string | null) => void;
  /** Salta para qualquer ponto do histórico: 0 = o mais antigo; índice = past.length é o estado atual. */
  jumpTo: (index: number) => void;
  undo: () => void;
  redo: () => void;
  setTheme: (t: Theme) => void;
  toast: (kind: Toast['kind'], text: string, action?: Toast['action']) => void;
  dismissToast: (id: number) => void;
  setExporting: (e: ExportState | null) => void;
  setProjectName: (n: string | null) => void;
  /** Grava já o autosave (sem esperar pelo atraso). */
  flushSave: () => void;
}

let toastId = 0;
let saveTimer = 0;

function loadScene(): Scene {
  try {
    const raw = readKey(SCENE_KEY, OLD_SCENE_KEY);
    if (raw) return normalizeScene(JSON.parse(raw));
  } catch {
    /* sem storage: arrancamos com uma composição nova */
  }
  return randomScene(emptyScene());
}
function loadTheme(): Theme {
  try {
    const t = JSON.parse(readKey(UI_KEY, OLD_UI_KEY) || '{}').theme;
    if (t === 'dark' || t === 'light' || t === 'system') return t;
  } catch {
    /* ignora */
  }
  return 'system';
}

const initial = loadScene();

export const useStore = create<State>((set, get) => {
  /** Aplica uma nova cena. Chamadas seguidas com a mesma `key` (ex.: arrastar um slider) contam como um único passo de undo. */
  const commit = (next: Scene, key?: string, selectedId?: string | null) => {
    const s = get();
    const now = Date.now();
    const coalesce = !!key && key === s.lastKey && now - s.lastAt < 900;
    set({
      scene: next,
      past: coalesce ? s.past : [...s.past, s.scene].slice(-HISTORY_LIMIT),
      future: [],
      lastKey: key ?? null,
      lastAt: now,
      ...(selectedId !== undefined ? { selectedId } : {}),
    });
  };
  const mapLayer = (id: string, fn: (l: Layer) => Layer): Scene => {
    const sc = get().scene;
    return { ...sc, layers: sc.layers.map((l) => (l.id === id ? fn(l) : l)) };
  };
  const find = (id: string) => get().scene.layers.find((l) => l.id === id);

  return {
    scene: initial,
    selectedId: initial.layers.at(-1)?.id ?? null,
    past: [],
    future: [],
    lastKey: null,
    lastAt: 0,
    theme: loadTheme(),
    toasts: [],
    exporting: null,
    projectName: null,

    select: (id) => set({ selectedId: id }),

    addImageLayer: (src, name = 'Imagem') => {
      const { scene, selectedId } = get();
      const L = { ...newLayer('image'), src, name };
      const at = Math.max(0, scene.layers.findIndex((l) => l.id === selectedId) + 1);
      const layers = scene.layers.slice();
      layers.splice(at || layers.length, 0, L);
      commit({ ...scene, layers }, undefined, L.id);
    },
    addLayer: (type) => {
      const { scene, selectedId } = get();
      const ref = scene.layers.find((l) => l.id === selectedId) ?? scene.layers.at(-1);
      const L = newLayer(type, ref?.colors ?? PALETTES[2].colors);
      // entra logo acima da camada selecionada
      const idx = ref ? scene.layers.indexOf(ref) + 1 : scene.layers.length;
      const layers = scene.layers.slice();
      layers.splice(idx, 0, L);
      commit({ ...scene, layers }, undefined, L.id);
    },
    removeLayer: (id) => {
      const { scene, selectedId } = get();
      const idx = scene.layers.findIndex((l) => l.id === id);
      if (idx < 0) return;
      const layers = scene.layers.filter((l) => l.id !== id);
      const next = selectedId === id ? (layers[Math.min(idx, layers.length - 1)]?.id ?? null) : selectedId;
      commit({ ...scene, layers }, undefined, next);
    },
    duplicateLayer: (id) => {
      const { scene } = get();
      const idx = scene.layers.findIndex((l) => l.id === id);
      if (idx < 0) return;
      const src = scene.layers[idx];
      const copy: Layer = { ...JSON.parse(JSON.stringify(src)), id: uid(), name: `${src.name} cópia`, seed: newSeed() };
      const layers = scene.layers.slice();
      layers.splice(idx + 1, 0, copy);
      commit({ ...scene, layers }, undefined, copy.id);
    },
    moveLayer: (id, dir) => {
      const { scene } = get();
      const i = scene.layers.findIndex((l) => l.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= scene.layers.length) return;
      const layers = scene.layers.slice();
      [layers[i], layers[j]] = [layers[j], layers[i]];
      commit({ ...scene, layers });
    },
    setOrder: (idsTopFirst) => {
      const { scene } = get();
      const byId = new Map(scene.layers.map((l) => [l.id, l]));
      const layers = idsTopFirst.map((id) => byId.get(id)!).filter(Boolean).reverse();
      if (layers.length !== scene.layers.length || layers.every((l, i) => l === scene.layers[i])) return;
      commit({ ...scene, layers }, 'reorder');
    },
    patchLayer: (id, patch, key) => commit(mapLayer(id, (l) => ({ ...l, ...patch })), key ? `${id}:${key}` : undefined),
    setParams: (id, patch, key = 'gizmo') => commit(mapLayer(id, (l) => ({ ...l, p: { ...l.p, ...patch } })), `${id}:${key}`),
    patchMotion: (id, patch, key) => commit(mapLayer(id, (l) => ({ ...l, mo: { ...l.mo, ...patch } })), key ? `${id}:mo:${key}` : undefined),
    motionBulk: (on) => {
      const sc = get().scene;
      commit({ ...sc, layers: sc.layers.map((l) => ({ ...l, mo: { ...l.mo, on: on(l) } })) });
    },
    setParam: (id, k, v) => commit(mapLayer(id, (l) => ({ ...l, p: { ...l.p, [k]: v } })), `${id}:p:${k}`),
    addFx: (id, type) => {
      if (!TYPES[type]?.post) return;
      const fx = newLayer(type, find(id)?.colors);
      commit(mapLayer(id, (l) => ({ ...l, fx: [...(l.fx ?? []), fx].slice(0, 6) })));
    },
    removeFx: (id, fxId) => commit(mapLayer(id, (l) => ({ ...l, fx: (l.fx ?? []).filter((f) => f.id !== fxId) }))),
    patchFx: (id, fxId, patch) => commit(mapLayer(id, (l) => ({ ...l, fx: (l.fx ?? []).map((f) => (f.id === fxId ? { ...f, ...patch } : f)) })), `${id}:fx:${fxId}:${Object.keys(patch).join()}`),
    setFxParam: (id, fxId, k, v) => commit(mapLayer(id, (l) => ({ ...l, fx: (l.fx ?? []).map((f) => (f.id === fxId ? { ...f, p: { ...f.p, [k]: v } } : f)) })), `${id}:fx:${fxId}:${k}`),
    setColor: (id, i, hex) =>
      commit(mapLayer(id, (l) => ({ ...l, colors: l.colors.map((c, ci) => (ci === i ? hex : c)) })), `${id}:c:${i}`),
    rerollSeed: (id) => commit(mapLayer(id, (l) => ({ ...l, seed: newSeed() }))),
    randomizeLayer: (id) =>
      commit(
        mapLayer(id, (l) => {
          const c: Layer = { ...l, p: { ...l.p }, seed: newSeed() };
          randomizeParams(c);
          return c;
        }),
      ),
    resetLayer: (id) => {
      const L = find(id);
      if (!L) return;
      const fresh = newLayer(L.type, L.colors);
      commit(mapLayer(id, (l) => ({ ...l, p: fresh.p, opacity: 1, blend: 'source-over', blur: 0 })));
    },
    applyPalette: (colors) => {
      const { scene } = get();
      commit({
        ...scene,
        bg: colors[0],
        layers: scene.layers.map((l) => (TYPES[l.type].noColors ? l : { ...l, colors: colors.slice(0, 5) })),
      });
    },
    setCanvas: (patch, key) => {
      const sc = get().scene;
      const next = { ...sc, ...patch };
      next.w = clamp(Math.round(next.w) || sc.w, MIN_SIZE, MAX_SIZE);
      next.h = clamp(Math.round(next.h) || sc.h, MIN_SIZE, MAX_SIZE);
      commit(next, key ? `canvas:${key}` : undefined);
    },
    randomize: (scene) => {
      const next = scene ?? randomScene(get().scene);
      commit(next, undefined, next.layers.at(-2)?.id ?? next.layers.at(-1)?.id ?? null);
    },
    clear: () => commit({ ...get().scene, layers: [] }, undefined, null),
    load: (raw, name = null) => {
      const next = normalizeScene(raw);
      commit(next, undefined, next.layers.at(-1)?.id ?? null);
      set({ projectName: name });
    },

    jumpTo: (i) => {
      const s = get();
      const all = [...s.past, s.scene, ...s.future];
      if (i < 0 || i >= all.length || i === s.past.length) return;
      const scene = all[i];
      const sel = scene.layers.some((l) => l.id === s.selectedId) ? s.selectedId : (scene.layers.at(-1)?.id ?? null);
      set({ scene, past: all.slice(0, i), future: all.slice(i + 1), selectedId: sel, lastKey: null });
    },
    undo: () => {
      const s = get();
      const prev = s.past.at(-1);
      if (!prev) return;
      const sel = prev.layers.some((l) => l.id === s.selectedId) ? s.selectedId : (prev.layers.at(-1)?.id ?? null);
      set({ scene: prev, past: s.past.slice(0, -1), future: [s.scene, ...s.future], selectedId: sel, lastKey: null });
    },
    redo: () => {
      const s = get();
      const next = s.future[0];
      if (!next) return;
      const sel = next.layers.some((l) => l.id === s.selectedId) ? s.selectedId : (next.layers.at(-1)?.id ?? null);
      set({ scene: next, past: [...s.past, s.scene], future: s.future.slice(1), selectedId: sel, lastKey: null });
    },

    setTheme: (theme) => set({ theme }),
    toast: (kind, text, action) => {
      const id = ++toastId;
      set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, text, action }] }));
      setTimeout(() => get().dismissToast(id), kind === 'error' ? 6500 : action ? 8000 : 3200);
    },
    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
    setExporting: (exporting) => set({ exporting }),
    setProjectName: (projectName) => set({ projectName }),
    flushSave: () => {
      clearTimeout(saveTimer);
      try {
        localStorage.setItem(SCENE_KEY, JSON.stringify(get().scene));
      } catch {
        /* quota */
      }
    },
  };
});

/* ---- persistência e tema ---- */
useStore.subscribe((s, prev) => {
  if (s.scene !== prev.scene) {
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      try {
        localStorage.setItem(SCENE_KEY, JSON.stringify(s.scene));
      } catch {
        /* quota / modo privado: ignora */
      }
    }, 400);
  }
  if (s.theme !== prev.theme) {
    try {
      localStorage.setItem(UI_KEY, JSON.stringify({ theme: s.theme }));
    } catch {
      /* ignora */
    }
    applyTheme(s.theme);
  }
});

export function applyTheme(t: Theme) {
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme(useStore.getState().theme));

export const selectedLayer = (s: State) => s.scene.layers.find((l) => l.id === s.selectedId) ?? null;
