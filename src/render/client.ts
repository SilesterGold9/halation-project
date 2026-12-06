import { Aborted, newCheckpoints, renderScene, type Checkpoints } from '../engine/render';
import type { Scene } from '../engine/types';
import RenderWorker from './worker?worker&inline';

export interface Job<T> {
  promise: Promise<T>;
  cancel: () => void;
}
interface Pending {
  resolve: (v: any) => void;
  reject: (e: any) => void;
  onProgress?: (p: number) => void;
}
interface Opts {
  /** Preview principal: reaproveita o que não mudou desde o render anterior. */
  cache?: boolean;
  only?: string | null;
  /** Preview rápido: salta o dither final. */
  skipDither?: boolean;
  onProgress?: (p: number) => void;
}

/**
 * Corre o motor num Web Worker com OffscreenCanvas. Se o WebView não suportar (ou o worker falhar),
 * cai automaticamente para a thread principal, que cede o controlo entre camadas — mais lento, mas igual.
 */
class RenderClient {
  private worker: Worker | null = null;
  private ready: Promise<boolean>;
  private pending = new Map<number, Pending>();
  private seq = 0;
  private mainCp: Checkpoints | undefined;
  private cancelledMain = new Set<number>();
  mode: 'worker' | 'main' = 'worker';

  constructor() {
    this.ready = new Promise((resolve) => {
      try {
        if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') throw new Error('sem worker');
        const w = new RenderWorker();
        const t = setTimeout(() => this.useMain(resolve), 4000);
        w.onmessage = (e) => {
          const m = e.data;
          if (m.type === 'hello') {
            clearTimeout(t);
            if (m.ok) {
              this.worker = w;
              resolve(true);
            } else {
              w.terminate();
              this.useMain(resolve);
            }
            return;
          }
          const p = this.pending.get(m.id);
          if (!p) return;
          if (m.type === 'progress') p.onProgress?.(m.done / m.total);
          else if (m.type === 'done') {
            this.pending.delete(m.id);
            p.resolve(m.blob ?? m.bitmap);
          } else if (m.type === 'error') {
            this.pending.delete(m.id);
            p.reject(m.aborted ? new Aborted() : new Error(m.message));
          }
        };
        w.onerror = () => {
          clearTimeout(t);
          this.worker = null;
          this.useMain(resolve);
          for (const [, p] of this.pending) p.reject(new Error('O render falhou. Tenta novamente.'));
          this.pending.clear();
        };
      } catch {
        this.useMain(resolve);
      }
    });
  }

  private useMain(resolve: (v: boolean) => void) {
    this.mode = 'main';
    resolve(false);
  }

  private run<T>(scene: Scene, w: number, h: number, png: boolean, opts: Opts): Job<T> {
    const id = ++this.seq;
    let cancelled = false;
    const promise = (async () => {
      const useWorker = await this.ready;
      if (cancelled) throw new Aborted();
      noteJob(scene, w, h);
      if (useWorker && this.worker) {
        return new Promise<T>((resolve, reject) => {
          this.pending.set(id, { resolve, reject, onProgress: opts.onProgress });
          this.worker!.postMessage({ type: 'render', id, scene, w, h, png, only: opts.only ?? null, cache: !!opts.cache, skipDither: !!opts.skipDither });
        });
      }
      // fallback: thread principal
      const c = document.createElement('canvas');
      await renderScene(c, scene, w, h, {
        checkpoints: opts.cache ? (this.mainCp ??= newCheckpoints()) : undefined,
        only: opts.only ?? null,
        skipDither: !!opts.skipDither,
        yieldBetween: true,
        aborted: () => this.cancelledMain.has(id),
        onProgress: (d, t) => opts.onProgress?.(d / t),
      });
      this.cancelledMain.delete(id);
      if (png) {
        return new Promise<T>((resolve, reject) =>
          c.toBlob((b) => (b ? resolve(b as T) : reject(new Error('Tamanho demasiado grande para este sistema.'))), 'image/png'),
        );
      }
      return (await createImageBitmap(c)) as T;
    })();
    return {
      promise,
      cancel: () => {
        cancelled = true;
        if (this.pending.has(id)) this.worker?.postMessage({ type: 'cancel', id });
        else this.cancelledMain.add(id);
      },
    };
  }

  /** Imagem para o preview/miniaturas (ImageBitmap — a quem a receber cabe fazer .close()). */
  bitmap(scene: Scene, w: number, h: number, opts: Opts = {}) {
    return this.run<ImageBitmap>(scene, w, h, false, opts);
  }
  /** PNG final. */
  png(scene: Scene, w: number, h: number, opts: Opts = {}) {
    return this.run<Blob>(scene, w, h, true, opts);
  }
}

/**
 * Migalha de pão: o último render pedido, guardado (no máximo de 400 em 400 ms). Se a janela morrer a meio,
 * no arranque seguinte sabemos que camadas estavam a ser desenhadas, e o relatório de feedback leva isso.
 */
let lastNote = 0;
function noteJob(scene: Scene, w: number, h: number) {
  const now = Date.now();
  if (now - lastNote < 400) return;
  lastNote = now;
  try {
    const layers = scene.layers.slice(0, 24).map((l) => l.type + (l.type === 'text' ? `:${l.p.font}` : '') + (l.clip ? '+clip' : '') + (l.fx?.length ? `+fx${l.fx.length}` : ''));
    localStorage.setItem('halation-lastjob', JSON.stringify({ at: now, w, h, layers }));
  } catch {
    /* sem armazenamento */
  }
}

export const renderer = new RenderClient();
export { Aborted };
