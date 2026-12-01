import { PALETTES } from '../engine/palettes';
import { TYPES } from '../engine/registry';
import { emptyScene, newLayer } from '../engine/scene';
import type { LayerTypeId } from '../engine/types';
import { renderer } from './client';

const SIZE = 192;
const cache = new Map<LayerTypeId, Promise<ImageBitmap>>();
let chain: Promise<unknown> = Promise.resolve();

/** Miniatura de cada tipo de camada (192 px), renderizada uma vez e em fila para não competir com o preview. */
export function thumb(type: LayerTypeId): Promise<ImageBitmap> {
  let p = cache.get(type);
  if (!p) {
    p = new Promise<ImageBitmap>((resolve, reject) => {
      chain = chain.then(async () => {
        try {
          const pal = PALETTES[2].colors;
          const layers = [newLayer(type, type === 'gradmap' ? PALETTES[13].colors : pal)];
          if (TYPES[type].post) {
            // efeitos precisam de qualquer coisa por baixo para se verem
            const g = newLayer('gradient', pal);
            g.p.kind = 'mesh';
            const b = newLayer('blobs', pal);
            layers.unshift(g, b);
            const L = layers[layers.length - 1];
            if (type === 'vignette') L.p.amount = 0.9;
            if (type === 'aberration') L.p.amount = 0.022;
            if (type === 'grade') Object.assign(L.p, { hue: 60, sat: 1.5, contrast: 1.25 });
            if (type === 'glitch') L.p.bands = 30;
          }
          layers.forEach((l, i) => (l.seed = 4242 + i));
          const scene = { ...emptyScene(), w: SIZE, h: SIZE, transparent: false, bg: pal[0], layers };
          resolve(await renderer.bitmap(scene, SIZE, SIZE).promise);
        } catch (e) {
          cache.delete(type);
          reject(e);
        }
      });
    });
    cache.set(type, p);
  }
  return p;
}
