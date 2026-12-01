import { create } from 'zustand';

const KEY = 'halation-onboarding-v1';
const OLD_KEY = 'trippy-onboarding-v1';

const seen = () => {
  try {
    return localStorage.getItem(KEY) === 'done' || localStorage.getItem(OLD_KEY) === 'done';
  } catch {
    return false;
  }
};
const remember = () => {
  try {
    localStorage.setItem(KEY, 'done');
  } catch {
    /* sem storage: tudo bem, só volta a aparecer */
  }
};

interface Onboarding {
  /** welcome = ecrã de boas-vindas; tour = guia passo a passo; null = nada */
  mode: 'welcome' | 'tour' | null;
  step: number;
  openWelcome: () => void;
  startTour: () => void;
  setStep: (n: number) => void;
  finish: () => void;
}

export const useOnboarding = create<Onboarding>((set) => ({
  mode: seen() ? null : 'welcome',
  step: 0,
  openWelcome: () => set({ mode: 'welcome', step: 0 }),
  startTour: () => set({ mode: 'tour', step: 0 }),
  setStep: (step) => set({ step }),
  finish: () => {
    remember();
    set({ mode: null, step: 0 });
  },
}));
