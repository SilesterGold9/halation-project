import { useLibrary } from '../state/library';

export interface SizePreset {
  name: string;
  w: number;
  h: number;
  custom?: boolean;
}

export const SIZES: SizePreset[] = [
  { name: 'Quadrado', w: 1080, h: 1080 },
  { name: 'Retrato 4:5', w: 1080, h: 1350 },
  { name: 'Stories 9:16', w: 1080, h: 1920 },
  { name: 'Full HD', w: 1920, h: 1080 },
  { name: 'Capa de álbum', w: 3000, h: 3000 },
  { name: 'Quadrado 2K', w: 2048, h: 2048 },
  { name: '4K UHD', w: 3840, h: 2160 },
  { name: 'Quadrado 4K', w: 4096, h: 4096 },
  { name: 'A4 · 300 dpi', w: 2480, h: 3508 },
  { name: 'Ultrawide', w: 3440, h: 1440 },
  { name: 'Miniatura YouTube', w: 1280, h: 720 },
  { name: 'Banner X', w: 1500, h: 500 },
  { name: 'Quadrado 6K', w: 6000, h: 6000 },
];

/** Resolução exata do ecrã onde a app está (em píxeis físicos), para wallpapers. */
export function screenSize(): SizePreset | null {
  if (typeof screen === 'undefined') return null;
  const d = typeof devicePixelRatio === 'number' ? devicePixelRatio : 1;
  const w = Math.round(screen.width * d),
    h = Math.round(screen.height * d);
  return w > 0 && h > 0 ? { name: 'Wallpaper · o teu ecrã', w, h } : null;
}

export function allSizes(): SizePreset[] {
  const mine = useLibrary.getState().sizes.map((s) => ({ ...s, custom: true }));
  const scr = screenSize();
  return [...mine, ...(scr ? [scr] : []), ...SIZES];
}
