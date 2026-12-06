import { TYPES } from './registry';
import type { Layer, LayerTypeId, RangeControl } from './types';

/** Os controlos que mais mexem no resultado: o inspetor mostra só estes e deixa o resto em «Mais». */
export const ESSENTIALS: Partial<Record<LayerTypeId, string[]>> = {
  gradient: ['kind', 'angle', 'size', 'count'],
  marble: ['style', 'freq', 'turb', 'contrast'],
  thinfilm: ['thick', 'range', 'scale', 'warp'],
  reaction: ['preset', 'style', 'scale', 'contrast'],
  chladni: ['plate', 'n', 'm', 'style'],
  attractor: ['kind', 'a', 'b', 'zoom'],
  phyllotaxis: ['count', 'style', 'size', 'tweak'],
  blobs: ['mode', 'count', 'minSize', 'maxSize', 'goo'],
  chrome: ['count', 'minSize', 'maxSize', 'shine', 'merge'],
  mobius: ['style', 'twists', 'width', 'size', 'rotX', 'rotY'],
  ribbon: ['material', 'width', 'twist', 'rotX', 'rotY', 'scale'],
  terrain: ['style', 'height', 'freq', 'tilt', 'size'],
  contours: ['mode', 'levels', 'scale', 'warp'],
  dotmatrix: ['spacing', 'dotSize', 'shape', 'field', 'gridAngle'],
  halftone: ['spacing', 'maxSize', 'shape', 'field', 'gridAngle'],
  waves: ['count', 'amp', 'freq', 'lineWidth'],
  warp: ['type', 'amount', 'scale'],
  kaleido: ['segments', 'rotation', 'zoom', 'mirror'],
  aberration: ['mode', 'amount', 'clear'],
  glitch: ['bands', 'amount', 'shift'],
  bloom: ['threshold', 'radius', 'intensity'],
  halation: ['threshold', 'radius', 'intensity', 'warmth'],
  grade: ['exposure', 'contrast', 'gamma', 'fade'],
  gradmap: ['contrast', 'shift', 'levels'],
  ditherfx: ['algo', 'mode', 'levels', 'size'],
  text: ['text', 'font', 'weight', 'size', 'mode'],
  shape: ['kind', 'size', 'count', 'face'],
  blackhole: ['size', 'tilt', 'discOut', 'bright', 'arcs', 'stars'],
  vignette: ['amount', 'size', 'soft'],
  grain: ['amount', 'size', 'mono'],
  image: ['fit', 'zoom', 'rot'],
};

/**
 * Macros: um botão que move vários parâmetros ao mesmo tempo, entre dois extremos
 * (frações 0..1 do intervalo de cada parâmetro). A posição do botão deduz-se dos valores atuais.
 */
export interface Macro {
  id: string;
  label: string;
  /** [parâmetro, fração em 0, fração em 1] */
  to: [string, number, number][];
}

export const MACROS: Partial<Record<LayerTypeId, Macro[]>> = {
  blobs: [
    { id: 'caos', label: 'Caos', to: [['wobble', 0.05, 0.9], ['spread', 0.3, 0.9], ['points', 0.2, 0.8]] },
    { id: 'escala', label: 'Escala', to: [['minSize', 0.1, 0.7], ['maxSize', 0.2, 0.9]] },
  ],
  chrome: [
    { id: 'caos', label: 'Caos', to: [['wobble', 0.05, 0.9], ['spread', 0.3, 0.9]] },
    { id: 'brilho', label: 'Brilho', to: [['shine', 0.2, 1], ['fresnel', 0.1, 0.9], ['bump', 0.1, 0.8]] },
  ],
  marble: [{ id: 'turb', label: 'Turbulência', to: [['turb', 0.05, 0.95], ['warp', 0.1, 0.9], ['freq', 0.2, 0.8]] }],
  terrain: [{ id: 'relevo', label: 'Relevo', to: [['height', 0.1, 0.9], ['freq', 0.2, 0.8], ['sharp', 0.1, 0.9]] }],
  waves: [{ id: 'energia', label: 'Energia', to: [['amp', 0.1, 0.9], ['freq', 0.2, 0.8], ['warp', 0.05, 0.9]] }],
  halftone: [{ id: 'escala', label: 'Escala', to: [['spacing', 0.1, 0.9], ['maxSize', 0.1, 0.9]] }],
  dotmatrix: [{ id: 'escala', label: 'Escala', to: [['spacing', 0.1, 0.9], ['dotSize', 0.1, 0.9]] }],
  bloom: [{ id: 'brilho', label: 'Brilho', to: [['intensity', 0.1, 1], ['radius', 0.15, 0.8], ['threshold', 0.9, 0.2]] }],
  halation: [{ id: 'brilho', label: 'Brilho', to: [['intensity', 0.1, 1], ['radius', 0.15, 0.8]] }],
  grain: [{ id: 'qtd', label: 'Quantidade', to: [['amount', 0, 1], ['size', 0.05, 0.7]] }],
  vignette: [{ id: 'forca', label: 'Força', to: [['amount', 0, 1], ['size', 0.8, 0.2]] }],
  aberration: [{ id: 'forca', label: 'Força', to: [['amount', 0, 1]] }],
};

const rng = (type: LayerTypeId, k: string): RangeControl | undefined => {
  const c = TYPES[type]?.params.find((x) => x.k === k);
  return c && c.t === 'range' ? c : undefined;
};

/** Valor do botão (0..1) deduzido dos parâmetros atuais. */
export function macroValue(L: Layer, m: Macro): number {
  let s = 0,
    n = 0;
  for (const [k, a, b] of m.to) {
    const c = rng(L.type, k);
    if (!c || a === b) continue;
    const f = (Number(L.p[k] ?? c.d) - c.min) / (c.max - c.min);
    s += (f - a) / (b - a);
    n++;
  }
  return n ? Math.min(1, Math.max(0, s / n)) : 0;
}

/** Parâmetros resultantes de pôr o botão em t. */
export function macroPatch(L: Layer, m: Macro, t: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, a, b] of m.to) {
    const c = rng(L.type, k);
    if (!c) continue;
    const v = c.min + (a + (b - a) * t) * (c.max - c.min);
    out[k] = +(Math.round(v / c.step) * c.step).toFixed(4);
    out[k] = Math.min(c.max, Math.max(c.min, out[k]));
  }
  return out;
}

/** Grupos para o seletor de camadas, por intenção. */
export const LAYER_GROUPS: { name: string; ids: LayerTypeId[] }[] = [
  { name: 'Fundos', ids: ['gradient', 'marble', 'thinfilm', 'reaction'] },
  { name: 'Formas', ids: ['blobs', 'chrome', 'mobius', 'ribbon', 'terrain'] },
  { name: 'Ciência', ids: ['blackhole', 'attractor', 'chladni', 'phyllotaxis', 'contours'] },
  { name: 'Texturas', ids: ['halftone', 'dotmatrix', 'waves', 'image', 'text', 'shape'] },
  { name: 'Lente e brilho', ids: ['bloom', 'halation', 'aberration', 'glitch', 'warp', 'kaleido', 'vignette'] },
  { name: 'Cor e acabamento', ids: ['grade', 'gradmap', 'ditherfx', 'grain'] },
];
