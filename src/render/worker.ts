import { Aborted, newCheckpoints, renderScene } from '../engine/render';

// Worker dedicado: o motor corre aqui para a UI nunca bloquear enquanto se arrastam sliders.
const ctx = self as any;
const cancelled = new Set<number>();
let checkpoints = newCheckpoints();

let offscreenOk = false;
try {
  offscreenOk = !!new OffscreenCanvas(1, 1).getContext('2d') && typeof (OffscreenCanvas.prototype as any).convertToBlob === 'function';
} catch {
  offscreenOk = false;
}
ctx.postMessage({ type: 'hello', ok: offscreenOk });

ctx.onmessage = async (e: MessageEvent) => {
  const m = e.data;
  if (m.type === 'cancel') {
    cancelled.add(m.id);
    return;
  }
  if (m.type !== 'render') return;
  try {
    const c = new OffscreenCanvas(m.w, m.h);
    // só o preview principal usa pontos de retoma (exports e miniaturas não: poupam RAM)
    await renderScene(c, m.scene, m.w, m.h, {
      checkpoints: m.cache ? checkpoints : undefined,
      only: m.only,
      skipDither: !!m.skipDither,
      yieldBetween: true,
      aborted: () => cancelled.has(m.id),
      onProgress: (done, total) => ctx.postMessage({ type: 'progress', id: m.id, done, total }),
    });
    if (m.png) {
      const blob = await c.convertToBlob({ type: 'image/png' });
      ctx.postMessage({ type: 'done', id: m.id, blob });
    } else {
      const bitmap = c.transferToImageBitmap();
      ctx.postMessage({ type: 'done', id: m.id, bitmap }, [bitmap]);
    }
  } catch (err: any) {
    ctx.postMessage({ type: 'error', id: m.id, aborted: err instanceof Aborted, message: String(err?.message ?? err) });
  } finally {
    cancelled.delete(m.id);
  }
};
