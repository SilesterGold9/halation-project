import type { Look } from '../engine/looks';
import { renderer } from '../render/client';

const SIZE = 320;
const cache = new Map<string, Promise<ImageBitmap>>();
let chain: Promise<unknown> = Promise.resolve();

/** Miniatura de um look, desenhada uma de cada vez e guardada em cache (partilhada pela abertura e pela saudação). */
export function lookThumb(look: Look): Promise<ImageBitmap> {
  let p = cache.get(look.id);
  if (!p) {
    p = new Promise<ImageBitmap>((resolve, reject) => {
      chain = chain.then(async () => {
        try {
          const s = { ...look.build(), w: SIZE, h: SIZE, transparent: false };
          resolve(await renderer.bitmap(s, SIZE, SIZE, { skipDither: true }).promise);
        } catch (e) {
          cache.delete(look.id);
          reject(e);
        }
      });
    });
    cache.set(look.id, p);
  }
  return p;
}
