import { clamp } from './util';

export interface Palette {
  name: string;
  colors: string[];
}

// Convenção: a primeira cor é a mais escura (serve de fundo), a última a mais clara.
export const PALETTES: Palette[] = [
  { name: 'Acid', colors: ['#0a0a0a', '#39ff14', '#c6ff00', '#ff2bd6', '#ffffff'] },
  { name: 'Vapor', colors: ['#2b1055', '#ff71ce', '#01cdfe', '#05ffa1', '#fffb96'] },
  { name: 'Sunset', colors: ['#1a0b2e', '#7b2ff7', '#f107a3', '#ff6a3d', '#ffd166'] },
  { name: 'Ocean', colors: ['#03045e', '#0077b6', '#00b4d8', '#90e0ef', '#caf0f8'] },
  { name: 'Chrome', colors: ['#0c0c0c', '#3a3a3a', '#8a8a8a', '#cfcfcf', '#ffffff'] },
  { name: 'Fire', colors: ['#120000', '#7a0000', '#e8260c', '#ff8c00', '#ffe066'] },
  { name: 'Toxic', colors: ['#050505', '#2d00f7', '#a100f2', '#f20089', '#00e5ff'] },
  { name: 'Earth', colors: ['#1b1b18', '#4a5d3a', '#a3b18a', '#dad7cd', '#e9c46a'] },
  { name: 'Poster', colors: ['#0b0b0b', '#8d0801', '#d90429', '#ef233c', '#f5f5f5'] },
  { name: 'Ice', colors: ['#0b132b', '#1c2541', '#3a506b', '#5bc0be', '#f0fff1'] },
  { name: 'Candy', colors: ['#240046', '#ff006e', '#fb5607', '#ffbe0b', '#8338ec'] },
  { name: 'Mono red', colors: ['#000000', '#3d0000', '#9e0000', '#ff2a2a', '#ffd0d0'] },
  { name: 'Matcha', colors: ['#10150d', '#2f4a2a', '#7fa650', '#c8e07a', '#f4f7e4'] },
  { name: 'Aurora', colors: ['#050a1f', '#0d4d6b', '#14b8a6', '#a3e635', '#e0f2fe'] },
];

function hsl(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360;
  s = clamp(s, 0, 1);
  l = clamp(l, 0, 1);
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const hex = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`;
}

/** Paleta nova por harmonia de cor: sempre escura -> clara, com saturação alta no meio. */
export function generatePalette(rand: () => number = Math.random): Palette {
  const base = rand() * 360;
  const mode = Math.floor(rand() * 4);
  const hues =
    mode === 0
      ? [0, 25, 50, 75, 100] // análogas
      : mode === 1
        ? [0, 120, 240, 120, 0] // tríade
        : mode === 2
          ? [0, 180, 20, 200, 40] // complementares
          : [0, 10, 20, 30, 40]; // quase mono
  const sat = 0.55 + rand() * 0.4;
  const ls = [0.06 + rand() * 0.06, 0.28 + rand() * 0.08, 0.5, 0.68 + rand() * 0.06, 0.9 + rand() * 0.06];
  const colors = hues.map((dh, i) => hsl(base + dh, i === 0 || i === 4 ? sat * 0.5 : sat, ls[i]));
  return { name: 'Gerada', colors };
}
