import { create } from 'zustand';

const KEY = 'halation-settings-v1';
export interface SettingsData {
  /** 'system' segue o sistema operativo; 'reduce' desliga animações. */
  motion: 'system' | 'reduce';
  /** Procurar atualizações sozinho ao arrancar e de 6 em 6 h. */
  autoUpdate: boolean;
  /** Incorporar o perfil de cor sRGB nos PNG exportados. */
  tagProfile: boolean;
  /** Nome local (só neste computador). */
  name: string;
  /** Saudação animada ao abrir a app. */
  greeting: boolean;
  /** O preview também aplica o dither anti-banding (mais lento; o export aplica sempre). */
  previewDither: boolean;
}
const DEFAULTS: SettingsData = { motion: 'system', autoUpdate: true, tagProfile: true, name: '', greeting: true, previewDither: false };

const read = (): SettingsData => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      motion: v.motion === 'reduce' ? 'reduce' : 'system',
      autoUpdate: v.autoUpdate !== false,
      tagProfile: v.tagProfile !== false,
      name: typeof v.name === 'string' ? v.name.slice(0, 40) : '',
      greeting: v.greeting !== false,
      previewDither: v.previewDither === true,
    };
  } catch {
    return { ...DEFAULTS };
  }
};

export const applyMotion = (m: SettingsData['motion']) => {
  document.documentElement.dataset.motion = m;
};

export const useSettings = create<SettingsData & { set: (p: Partial<SettingsData>) => void }>((set, get) => ({
  ...read(),
  set: (p) => {
    set(p);
    const { motion, autoUpdate, tagProfile, name, greeting, previewDither } = get();
    if ('motion' in p) applyMotion(motion);
    try {
      localStorage.setItem(KEY, JSON.stringify({ motion, autoUpdate, tagProfile, name, greeting, previewDither }));
    } catch {
      /* sem storage */
    }
  },
}));
