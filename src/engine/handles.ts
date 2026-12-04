import type { Handle, Layer } from './types';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const r3 = (v: number) => +v.toFixed(3);

/** Um ponto no palco que arrasta um par de parâmetros em unidades de S (lado menor), 0 = centro da tela. */
export const centerHandles =
  (kx: string, ky: string, label: string, lim = 0.5) =>
  (L: Layer, w: number, h: number, S: number): Handle[] => [
    {
      id: 'center',
      x: w / 2 + L.p[kx] * S,
      y: h / 2 + L.p[ky] * S,
      label,
      set: (s, x, y, o) => ({ [kx]: r3(clamp(s[kx] + (x - o.x0) / o.S, -lim, lim)), [ky]: r3(clamp(s[ky] + (y - o.y0) / o.S, -lim, lim)) }),
    },
  ];

/** Gradiente: centro em fração da largura e da altura (só nos tipos radial e cónico). */
export const gradientHandles = (L: Layer, w: number, h: number): Handle[] =>
  L.p.kind !== 'radial' && L.p.kind !== 'conic'
    ? []
    : [
        {
          id: 'center',
          x: L.p.cx * w,
          y: L.p.cy * h,
          label: 'Mover o centro do gradiente',
          set: (s, x, y, o) => ({ cx: r3(clamp(s.cx + (x - o.x0) / o.w, 0, 1)), cy: r3(clamp(s.cy + (y - o.y0) / o.h, 0, 1)) }),
        },
      ];

/** Imagem importada: o centro anda em ±1 da meia largura / meia altura. */
export const imageHandles = (L: Layer, w: number, h: number): Handle[] => [
  {
    id: 'center',
    x: w / 2 + (L.p.x * w) / 2,
    y: h / 2 + (L.p.y * h) / 2,
    label: 'Mover a imagem',
    set: (s, x, y, o) => ({ x: r3(clamp(s.x + ((x - o.x0) / o.w) * 2, -1, 1)), y: r3(clamp(s.y + ((y - o.y0) / o.h) * 2, -1, 1)) }),
  },
];
