import { create } from 'zustand';
import { TYPES } from '../engine/registry';
import type { Scene } from '../engine/types';

export const STEPS = [
  { id: 'look', title: 'Aplica um look', hint: 'Carrega em Surpreende-me (R) ou abre Looks' },
  { id: 'tweak', title: 'Mexe num slider', hint: 'Ajusta qualquer parâmetro de uma camada' },
  { id: 'palette', title: 'Troca a paleta', hint: 'Escolhe uma paleta na barra da esquerda' },
  { id: 'effect', title: 'Adiciona um efeito', hint: '+ Camada → Efeitos (bloom, aberração, dither…)' },
  { id: 'export', title: 'Exporta o teu PNG', hint: `Botão Exportar, em cima à direita` },
] as const;
export type StepId = (typeof STEPS)[number]['id'];

/** Compara duas cenas e devolve os passos de onboarding que a mudança cumpre. Puro, para testar. */
export function detectSteps(prev: Scene, next: Scene): StepId[] {
  if (prev === next) return [];
  const out: StepId[] = [];
  const prevIds = new Set(prev.layers.map((l) => l.id));
  const added = next.layers.filter((l) => !prevIds.has(l.id));
  const kept = next.layers.filter((l) => prevIds.has(l.id));
  // cena inteira trocada (Surpreende-me, look, abrir projeto)
  if (kept.length === 0 && next.layers.length >= 2) return ['look'];
  if (added.some((l) => TYPES[l.type].post)) out.push('effect');
  const prevById = new Map(prev.layers.map((l) => [l.id, l]));
  let colorsChanged = 0;
  let paramsChanged = false;
  for (const l of kept) {
    const o = prevById.get(l.id)!;
    if (o.p !== l.p && JSON.stringify(o.p) !== JSON.stringify(l.p)) paramsChanged = true;
    if (o.colors !== l.colors && o.colors.join() !== l.colors.join()) colorsChanged++;
  }
  if (prev.bg !== next.bg || colorsChanged >= 2) out.push('palette');
  else if (paramsChanged) out.push('tweak');
  return out;
}

const KEY = 'halation-progress-v1';
interface Saved {
  done: StepId[];
  /** open = cartão aberto; closed = só a pílula; hidden = escondido (volta pelas Definições) */
  view: 'open' | 'closed' | 'hidden';
  tips: string[];
}
const read = (): Saved => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      done: Array.isArray(v.done) ? v.done.filter((x: string) => STEPS.some((s) => s.id === x)) : [],
      view: v.view === 'open' || v.view === 'hidden' ? v.view : 'closed',
      tips: Array.isArray(v.tips) ? v.tips : [],
    };
  } catch {
    return { done: [], view: 'closed', tips: [] };
  }
};

interface Progress extends Saved {
  mark: (ids: StepId[]) => void;
  setView: (v: Saved['view']) => void;
  seeTip: (type: string) => void;
  resetChecklist: () => void;
}

export const useProgress = create<Progress>((set, get) => {
  const save = () => {
    const { done, view, tips } = get();
    try {
      localStorage.setItem(KEY, JSON.stringify({ done, view, tips }));
    } catch {
      /* sem storage */
    }
  };
  return {
    ...read(),
    mark: (ids) => {
      const cur = get().done;
      const fresh = ids.filter((i) => !cur.includes(i));
      if (!fresh.length) return;
      set({ done: [...cur, ...fresh] });
      save();
    },
    setView: (view) => {
      set({ view });
      save();
    },
    seeTip: (type) => {
      if (get().tips.includes(type)) return;
      set({ tips: [...get().tips, type] });
      save();
    },
    resetChecklist: () => {
      set({ done: [], view: 'open' });
      save();
    },
  };
});
