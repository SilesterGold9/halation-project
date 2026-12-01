import { create } from 'zustand';
import type { Scene } from '../engine/types';

export interface SavedLook {
  id: string;
  name: string;
  scene: Scene;
}
export interface SavedPalette {
  name: string;
  colors: string[];
}

const KEY = 'halation-library-v1';
const read = (): { looks: SavedLook[]; palettes: SavedPalette[]; sizes: { name: string; w: number; h: number }[] } => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { looks: Array.isArray(v.looks) ? v.looks : [], palettes: Array.isArray(v.palettes) ? v.palettes : [], sizes: Array.isArray(v.sizes) ? v.sizes : [] };
  } catch {
    return { looks: [], palettes: [], sizes: [] };
  }
};

interface Lib {
  looks: SavedLook[];
  palettes: SavedPalette[];
  sizes: { name: string; w: number; h: number }[];
  addSize: (s: { name: string; w: number; h: number }) => void;
  removeSize: (name: string) => void;
  saveLook: (scene: Scene, name?: string) => string;
  removeLook: (id: string) => void;
  addPalette: (p: SavedPalette) => void;
}

export const useLibrary = create<Lib>((set, get) => {
  const persist = () => {
    try {
      const { looks, palettes, sizes } = get();
      localStorage.setItem(KEY, JSON.stringify({ looks, palettes, sizes }));
    } catch {
      /* sem espaço: ignora */
    }
  };
  return {
    ...read(),
    addSize: (z) => {
      set((s) => ({ sizes: [z, ...s.sizes.filter((x) => x.name !== z.name)].slice(0, 12) }));
      persist();
    },
    removeSize: (name) => {
      set((s) => ({ sizes: s.sizes.filter((x) => x.name !== name) }));
      persist();
    },
    saveLook: (scene, given) => {
      // sem imagens importadas: pesam demasiado e a biblioteca é para composições reutilizáveis
      const layers = scene.layers.filter((l) => l.type !== 'image').map((l) => ({ ...l }));
      const name = given?.trim() || `Look ${get().looks.length + 1}`;
      set((s) => ({ looks: [{ id: `${Date.now()}`, name, scene: { ...scene, layers } }, ...s.looks].slice(0, 30) }));
      persist();
      return name;
    },
    removeLook: (id) => {
      set((s) => ({ looks: s.looks.filter((l) => l.id !== id) }));
      persist();
    },
    addPalette: (p) => {
      set((s) => ({ palettes: [p, ...s.palettes.filter((x) => x.colors.join() !== p.colors.join())].slice(0, 12) }));
      persist();
    },
  };
});
