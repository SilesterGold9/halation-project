import { Canvas, ImageData as NodeImageData } from 'canvas';
import { setCanvasFactory } from '../src/engine/util';

// node-canvas faz de browser nos testes (mesmo código de render que corre na app).
(globalThis as any).ImageData ??= NodeImageData;
setCanvasFactory((w, h) => new Canvas(w, h) as any);

export const mkCanvas = (w: number, h: number) => new Canvas(w, h) as any;

/** Estatísticas rápidas de um canvas: alfa médio, cobertura e variância de luminância. */
export function stats(c: any) {
  const { width: w, height: h } = c;
  const d = c.getContext('2d').getImageData(0, 0, w, h).data as Uint8ClampedArray;
  let a = 0, cover = 0, sum = 0, sum2 = 0;
  const n = w * h;
  for (let i = 0; i < n; i++) {
    const al = d[i * 4 + 3];
    a += al;
    if (al > 8) cover++;
    const l = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3;
    sum += l;
    sum2 += l * l;
  }
  const mean = sum / n;
  return { alpha: a / n / 255, cover: cover / n, lumVar: sum2 / n - mean * mean };
}

export function hashPixels(c: any) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data as Uint8ClampedArray;
  let h = 2166136261;
  for (let i = 0; i < d.length; i += 7) h = Math.imul(h ^ d[i], 16777619);
  return h >>> 0;
}
