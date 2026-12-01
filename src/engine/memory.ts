import { TYPES } from './registry';
import type { Scene } from './types';

/** Bytes por pixel no pico, de acordo com o que a cena usa (cada camada trabalha numa superfície própria + cópias). */
export function bytesPerPixel(scene: Scene): number {
  let b = 12; // alvo + superfície de camada + cópia do blob PNG
  const used = new Set(scene.layers.filter((l) => l.visible).map((l) => l.type));
  if ([...used].some((t) => TYPES[t].post)) b += 12; // getImageData + createImageData
  if (scene.layers.some((l) => l.visible && l.opacity < 0.999 && TYPES[l.type].post)) b += 4;
  if (used.has('chrome')) b += 20; // mapas float de altura
  if (used.has('marble') || used.has('contours')) b += 8;
  if (scene.layers.some((l) => l.visible && l.blur > 0)) b += 8;
  return b;
}

export const estimateRamMB = (scene: Scene, w = scene.w, h = scene.h) => (w * h * bytesPerPixel(scene)) / 1048576;

/** Orçamento prudente de RAM em MB (metade da memória reportada, no máximo 3 GB). Sem informação: 1,5 GB. */
export function ramBudgetMB(): number {
  const gb = (globalThis as any).navigator?.deviceMemory as number | undefined;
  return gb ? Math.min(3072, gb * 512) : 1536;
}

/** Maior lado quadrado equivalente que cabe no orçamento, mantendo a proporção e arredondado a 64. */
export function fitSize(scene: Scene, budgetMB = ramBudgetMB()) {
  const k = Math.sqrt(budgetMB / estimateRamMB(scene));
  if (k >= 1) return { w: scene.w, h: scene.h };
  return { w: Math.max(64, Math.floor((scene.w * k) / 64) * 64), h: Math.max(64, Math.floor((scene.h * k) / 64) * 64) };
}

export const fmtRam = (mb: number) => (mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`);
