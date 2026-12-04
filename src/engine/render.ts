import { blurSurface } from './blur';
import { ditherPass } from './dither';
import { prepareImages } from './images';
import { TYPES } from './registry';
import type { RenderOptions, Scene, Surface } from './types';
import { ctx2d, makeSurface, nextFrame } from './util';

/** Pontos de retoma da composição (um por camada), para o preview só recalcular a partir da camada que mudou. */
export interface Checkpoints {
  keys: string[];
  surfaces: Surface[];
}
export const newCheckpoints = (): Checkpoints => ({ keys: [], surfaces: [] });

function fnv(str: string, seed = 2166136261) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}
const ser = (L: Scene['layers'][number]) => {
  const { src, ...rest } = L;
  return JSON.stringify(rest) + (src ? `|${src.length}:${fnv(src)}` : '');
};

export class Aborted extends Error {
  constructor() {
    super('aborted');
  }
}

/**
 * Compõe a cena inteira em `target` (w×h). Todas as medidas internas são relativas a min(w,h),
 * por isso o preview pequeno e o export grande mostram exatamente a mesma imagem.
 */
export async function renderScene(target: Surface, scene: Scene, w: number, h: number, opts: RenderOptions & { checkpoints?: Checkpoints } = {}) {
  const { only = null, aborted, yieldBetween, onProgress } = opts;
  await prepareImages(scene);
  if (target.width !== w) target.width = w;
  if (target.height !== h) target.height = h;
  const ctx = ctx2d(target);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, w, h);
  const S = Math.min(w, h);
  if (only === null && !scene.transparent) {
    ctx.fillStyle = scene.bg;
    ctx.fillRect(0, 0, w, h);
  }

  const todo = scene.layers.filter((L) => (only !== null ? L.id === only : L.visible));
  // retoma a partir do último ponto igual ao do render anterior (só no preview da cena inteira)
  const cp = only === null ? opts.checkpoints : undefined;
  const keys: string[] = [];
  let start = 0;
  if (cp) {
    let k = fnv(`${w}x${h}|${scene.transparent}|${scene.bg}`);
    for (const L of todo) {
      k = fnv(ser(L), k);
      keys.push(String(k));
    }
    while (start < todo.length && cp.keys[start] === keys[start] && cp.surfaces[start]) start++;
    if (start > 0 && start === todo.length) start--; // refaz a última, para o fluxo ficar simples
    if (start > 0) {
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(cp.surfaces[start - 1] as CanvasImageSource, 0, 0);
    }
    cp.keys.length = start;
    cp.surfaces.length = start;
  }
  const layerSurf = makeSurface(w, h);
  const lctx = ctx2d(layerSurf);
  let done = start;
  for (let li = start; li < todo.length; li++) {
    const L = todo[li];
    if (aborted?.()) throw new Aborted();
    const T = TYPES[L.type];
    if (T.post) {
      if (only === null) {
        if (L.opacity < 0.999) {
          // intensidade < 1: mistura o resultado do efeito com o original
          const before = makeSurface(w, h);
          ctx2d(before).drawImage(target as CanvasImageSource, 0, 0);
          T.draw(ctx, w, h, L, S);
          ctx.save();
          ctx.globalAlpha = 1 - L.opacity;
          ctx.globalCompositeOperation = 'source-over';
          ctx.drawImage(before as CanvasImageSource, 0, 0);
          ctx.restore();
        } else T.draw(ctx, w, h, L, S);
      } else if (T.layerize && T.layerMode?.(L)) {
        // um pós-efeito pedido como camada própria (PSD): só o contributo dele, calculado sobre o que está por baixo
        const below = makeSurface(w, h);
        const idx = scene.layers.findIndex((x) => x.id === L.id);
        await renderScene(below, { ...scene, dither: false, layers: scene.layers.slice(0, idx) }, w, h, { aborted });
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, h);
        T.layerize(ctx2d(below), ctx, w, h, L, S);
      }
    } else {
      lctx.setTransform(1, 0, 0, 1, 0, 0);
      lctx.globalCompositeOperation = 'source-over';
      lctx.globalAlpha = 1;
      lctx.clearRect(0, 0, w, h);
      lctx.save();
      T.draw(lctx, w, h, L, S);
      lctx.restore();
      if (L.blur > 0) blurSurface(layerSurf, w, h, (L.blur * S) / 1000);
      ctx.save();
      ctx.globalAlpha = L.opacity;
      ctx.globalCompositeOperation = (only === null ? L.blend : 'source-over') as GlobalCompositeOperation;
      ctx.drawImage(layerSurf as CanvasImageSource, 0, 0);
      ctx.restore();
    }
    if (cp) {
      const snap = makeSurface(w, h);
      ctx2d(snap).drawImage(target as CanvasImageSource, 0, 0);
      cp.keys[li] = keys[li];
      cp.surfaces[li] = snap;
    }
    onProgress?.(++done, todo.length);
    if (yieldBetween) await nextFrame();
  }
  if (scene.dither !== false && !opts.skipDither) ditherPass(ctx, w, h);
}
