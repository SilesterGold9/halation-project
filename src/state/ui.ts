import { create } from 'zustand';
import { defaultMotion, type Motion } from '../engine/motion';
import type { Locks, ShuffleMode } from '../engine/shuffle';

const SH_KEY = 'halation.shuffle.prefs';
const loadShuffle = (): { mode: ShuffleMode; locks: Locks } => {
  const d = { mode: 'novo' as ShuffleMode, locks: { pal: false, hero: false, bg: false } };
  try {
    const r = JSON.parse(localStorage.getItem(SH_KEY) || '{}');
    if (['novo', 'puro', 'perto'].includes(r.mode)) d.mode = r.mode;
    if (r.locks) d.locks = { pal: !!r.locks.pal, hero: !!r.locks.hero, bg: !!r.locks.bg };
  } catch {
    /* ignora */
  }
  return d;
};

export interface Ask {
  title: string;
  body: string;
  actions: { id: string; label: string; primary?: boolean }[];
}

export type Peek = 'effects' | 'prev' | null;
export type Guides = 'off' | 'safe' | 'thirds';

interface UI {
  /** Pré-visualização temporária (não entra no histórico): ex. a opção de mistura sob o rato */
  preview: { id: string; blend?: string; p?: Record<string, any> } | null;
  setPreview: (p: UI['preview']) => void;
  shuffle: { mode: ShuffleMode; locks: Locks };
  setShuffle: (p: { mode?: ShuffleMode; locks?: Partial<Locks> }) => void;
  handles: boolean;
  setHandles: (v: boolean) => void;
  /** Aba do painel da direita. */
  mexp: { fmt: 'gif' | 'mp4' | 'webm' | 'png'; size: string };
  setMexp: (p: Partial<UI['mexp']>) => void;
  inspTab: 'camada' | 'movimento';
  setInspTab: (t: 'camada' | 'movimento') => void;
  openMotion: () => void;
  motion: Motion;
  setMotion: (m: Partial<Motion>) => void;
  startOpen: boolean;
  startTab: 'looks' | 'surp' | 'mine' | 'var';
  openStart: (tab?: UI['startTab']) => void;
  setStartOpen: (o: boolean) => void;
  formatsOpen: boolean;
  feedbackOpen: boolean;
  setFeedbackOpen: (b: boolean) => void;
  setFormatsOpen: (b: boolean) => void;
  examplesOpen: boolean;
  openExamples: () => void;
  closeExamples: () => void;
  settingsOpen: boolean;
  settingsTab: 'perfil' | 'aparencia' | 'exportacao' | 'novidades' | 'ajuda' | 'diagnostico' | 'sobre';
  openSettings: (tab?: UI['settingsTab']) => void;
  closeSettings: () => void;
  peek: Peek;
  setPeek: (p: Peek) => void;
  guides: Guides;
  cycleGuides: () => void;
  paletteOpen: boolean;
  setPaletteOpen: (o: boolean) => void;
  historyOpen: boolean;
  setHistoryOpen: (o: boolean) => void;
  ask: (Ask & { resolve: (id: string | null) => void }) | null;
  askConfirm: (a: Ask) => Promise<string | null>;
  closeAsk: (id: string | null) => void;
  /** Escala do canvas no ecrã (1 = 100%). */
  zoom: number;
  /** true = o canvas ajusta-se sozinho ao espaço disponível. */
  fit: boolean;
  busy: boolean;
  ms: number | null;
  addOpen: boolean;
  helpOpen: boolean;
  /** Carimbo do último export bem-sucedido (para o feedback de ✓ no botão). */
  exportDoneAt: number;

  /** Deslocamento do canvas em relação ao centro do palco, em px de ecrã. */
  pan: { x: number; y: number };
  setPan: (p: { x: number; y: number }) => void;
  /** Muda o zoom mantendo fixo o ponto (px, py) — relativo ao centro do palco; por defeito o centro. */
  zoomAt: (z: number, px?: number, py?: number) => void;
  setZoom: (z: number, keepFit?: boolean) => void;
  setFit: () => void;
  setBusy: (b: boolean) => void;
  setMs: (ms: number | null) => void;
  setAddOpen: (o: boolean) => void;
  setHelpOpen: (o: boolean) => void;
  markExported: () => void;
}

export const ZOOM_MIN = 0.05;
export const ZOOM_MAX = 8;

export const useUI = create<UI>((set, get) => ({
  preview: null,
  setPreview: (preview) => set({ preview }),
  shuffle: loadShuffle(),
  setShuffle: (p) =>
    set((s) => {
      const shuffle = { mode: p.mode ?? s.shuffle.mode, locks: { ...s.shuffle.locks, ...p.locks } };
      try {
        localStorage.setItem(SH_KEY, JSON.stringify(shuffle));
      } catch {
        /* ignora */
      }
      return { shuffle };
    }),
  handles: true,
  setHandles: (handles) => set({ handles }),
  mexp: { fmt: 'mp4', size: '1080' },
  setMexp: (p) => set((s) => ({ mexp: { ...s.mexp, ...p } })),
  inspTab: 'camada',
  setInspTab: (inspTab) => set({ inspTab }),
  openMotion: () => set({ inspTab: 'movimento' }),
  motion: defaultMotion,
  setMotion: (m) => set((s) => ({ motion: { ...s.motion, ...m } })),
  startOpen: false,
  startTab: 'looks',
  openStart: (tab) => set((s) => ({ startOpen: true, startTab: tab ?? s.startTab })),
  setStartOpen: (startOpen) => set({ startOpen }),
  formatsOpen: false,
  feedbackOpen: false,
  setFeedbackOpen: (feedbackOpen) => set({ feedbackOpen }),
  setFormatsOpen: (formatsOpen) => set({ formatsOpen }),
  examplesOpen: false,
  openExamples: () => set({ examplesOpen: true }),
  closeExamples: () => set({ examplesOpen: false }),
  settingsOpen: false,
  settingsTab: 'aparencia',
  openSettings: (tab) => set((s) => ({ settingsOpen: true, settingsTab: tab ?? s.settingsTab })),
  closeSettings: () => set({ settingsOpen: false }),
  peek: null,
  setPeek: (peek) => set({ peek }),
  guides: 'off',
  cycleGuides: () => set((s) => ({ guides: s.guides === 'off' ? 'safe' : s.guides === 'safe' ? 'thirds' : 'off' })),
  paletteOpen: false,
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
  historyOpen: false,
  setHistoryOpen: (historyOpen) => set({ historyOpen }),
  ask: null,
  askConfirm: (a) => new Promise((resolve) => set({ ask: { ...a, resolve } })),
  closeAsk: (id) => {
    get().ask?.resolve(id);
    set({ ask: null });
  },
  zoom: 1,
  fit: true,
  busy: false,
  ms: null,
  addOpen: false,
  helpOpen: false,
  exportDoneAt: 0,
  pan: { x: 0, y: 0 },
  setPan: (pan) => set({ pan }),
  zoomAt: (nz, px = 0, py = 0) =>
    set((s) => {
      const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, nz));
      const k = 1 - zoom / s.zoom;
      return { zoom, fit: false, pan: { x: s.pan.x + (px - s.pan.x) * k, y: s.pan.y + (py - s.pan.y) * k } };
    }),
  setZoom: (zoom, keepFit = false) => set({ zoom: Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom)), fit: keepFit }),
  setFit: () => set({ fit: true, pan: { x: 0, y: 0 } }),
  setBusy: (busy) => set({ busy }),
  setMs: (ms) => set({ ms }),
  setAddOpen: (addOpen) => set({ addOpen }),
  setHelpOpen: (helpOpen) => set({ helpOpen }),
  markExported: () => set({ exportDoneAt: Date.now() }),
}));

/* preferências de exportação (guardadas) */
const EXP_KEY = 'halation-export-v1';
export const EXPORT_SCALES = [0.5, 1, 2] as const;
const readScale = () => {
  try {
    const v = Number(JSON.parse(localStorage.getItem(EXP_KEY) || '{}').scale);
    return (EXPORT_SCALES as readonly number[]).includes(v) ? v : 1;
  } catch {
    return 1;
  }
};
export const useExportPrefs = create<{ scale: number; setScale: (s: number) => void }>((set) => ({
  scale: readScale(),
  setScale: (scale) => {
    set({ scale });
    try {
      localStorage.setItem(EXP_KEY, JSON.stringify({ scale }));
    } catch {
      /* sem storage */
    }
  },
}));
