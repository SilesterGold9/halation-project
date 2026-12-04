import { create } from 'zustand';
import { DISCOVER, type DiscoverId, type Goal } from '../engine/onboarding-plan';

const KEY = 'halation-onboarding-v2';
const V1 = 'halation-onboarding-v1';
const OLD = 'trippy-onboarding-v1';

interface Saved {
  /** já viu a abertura (ou vem de uma versão antiga) */
  done: boolean;
  goal: Goal | null;
  /** cartões «Descobre» já experimentados */
  found: DiscoverId[];
  /** métricas locais (nunca saem deste computador): ms desde epoch, 0 = ainda não */
  t0: number;
  tGesture: number;
  tExport: number;
  /** dia da última saudação */
  hoje: string;
}
const EMPTY: Saved = { done: false, goal: null, found: [], t0: 0, tGesture: 0, tExport: 0, hoje: '' };

const firstBefore = () => {
  try {
    return localStorage.getItem('halation-first-export') === '1';
  } catch {
    return false;
  }
};

const read = (): Saved => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (v) {
      return {
        done: v.done === true,
        goal: ['cover', 'wall', 'tex', 'loop'].includes(v.goal) ? v.goal : null,
        found: Array.isArray(v.found) ? v.found.filter((x: string) => DISCOVER.some((d) => d.id === x)) : [],
        t0: +v.t0 || 0,
        tGesture: +v.tGesture || 0,
        tExport: +v.tExport || (firstBefore() ? 1 : 0),
        hoje: typeof v.hoje === 'string' ? v.hoje : '',
      };
    }
    const old = localStorage.getItem(V1) === 'done' || localStorage.getItem(OLD) === 'done';
    return { ...EMPTY, done: old, tExport: firstBefore() ? 1 : 0 };
  } catch {
    return { ...EMPTY };
  }
};

type Mode = 'welcome' | 'coach' | 'celebrate' | null;

interface Onboarding extends Saved {
  mode: Mode;
  /** passo do gesto guiado */
  step: number;
  /** a abertura volta a abrir-se de propósito (Rever), mesmo para quem já a viu */
  openWelcome: () => void;
  /** a abertura acabou: começa o gesto guiado */
  begin: (goal: Goal) => void;
  setStep: (n: number) => void;
  /** sai de tudo (Saltar / Concluir) */
  finish: () => void;
  celebrate: () => void;
  find: (id: DiscoverId) => void;
  stamp: (k: 'tGesture' | 'tExport') => void;
  setHoje: (d: string) => void;
}

export const useOnboarding = create<Onboarding>((set, get) => {
  const init = read();
  const save = () => {
    const { done, goal, found, t0, tGesture, tExport, hoje } = get();
    try {
      localStorage.setItem(KEY, JSON.stringify({ done, goal, found, t0, tGesture, tExport, hoje }));
    } catch {
      /* sem storage: só volta a aparecer */
    }
  };
  return {
    ...init,
    mode: init.done ? null : 'welcome',
    step: 0,
    openWelcome: () => set({ mode: 'welcome', step: 0 }),
    begin: (goal) => {
      set({ mode: 'coach', step: 0, goal, done: true, t0: get().t0 || Date.now() });
      save();
    },
    setStep: (step) => set({ step }),
    finish: () => {
      set({ mode: null, step: 0, done: true });
      save();
    },
    celebrate: () => set({ mode: 'celebrate' }),
    find: (id) => {
      if (get().found.includes(id)) return;
      set({ found: [...get().found, id] });
      save();
    },
    stamp: (k) => {
      if (get()[k]) return;
      set({ [k]: Date.now() } as Partial<Saved>);
      save();
    },
    setHoje: (hoje) => {
      set({ hoje });
      save();
    },
  };
});
