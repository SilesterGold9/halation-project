import { CHK, R, SEL, group } from '../controls';
import { getImage } from '../images';
import type { LayerTypeDef } from '../types';
import { imageHandles } from '../handles';
import { ctx2d, makeSurface } from '../util';

/**
 * Remove um fundo liso: parte das bordas e apaga tudo o que está ligado a elas e perto da cor dos cantos.
 * Serve para recortes de estúdio e renders com fundo uniforme; não é um recorte de pessoas em fundos complicados.
 */
const keyCache = new WeakMap<object, Map<string, CanvasImageSource>>();
function keyed(img: CanvasImageSource & { width: number; height: number }, tol: number, soft: number): CanvasImageSource {
  const id = `${tol}|${soft}`;
  let m = keyCache.get(img);
  if (!m) keyCache.set(img, (m = new Map()));
  const hit = m.get(id);
  if (hit) return hit;
  const W = img.width,
    H = img.height;
  const surf = makeSurface(W, H);
  const c = ctx2d(surf);
  c.drawImage(img, 0, 0);
  const data = c.getImageData(0, 0, W, H);
  const d = data.data;
  // cor do fundo: média dos quatro cantos (blocos de 3×3)
  let kr = 0,
    kg = 0,
    kb = 0,
    n = 0;
  for (const [cx, cy] of [[0, 0], [W - 3, 0], [0, H - 3], [W - 3, H - 3]])
    for (let y = 0; y < 3; y++)
      for (let x = 0; x < 3; x++) {
        const i = ((cy + y) * W + cx + x) * 4;
        kr += d[i];
        kg += d[i + 1];
        kb += d[i + 2];
        n++;
      }
  kr /= n;
  kg /= n;
  kb /= n;
  const dist = (i: number) => Math.hypot(d[i] - kr, d[i + 1] - kg, d[i + 2] - kb) / 441.67;
  const lim = tol + soft;
  const seen = new Uint8Array(W * H);
  const stack: number[] = [];
  const push = (p: number) => {
    if (!seen[p] && dist(p * 4) <= lim) {
      seen[p] = 1;
      stack.push(p);
    }
  };
  for (let x = 0; x < W; x++) (push(x), push((H - 1) * W + x));
  for (let y = 0; y < H; y++) (push(y * W), push(y * W + W - 1));
  while (stack.length) {
    const p = stack.pop() as number;
    const x = p % W,
      y = (p / W) | 0;
    const a = Math.min(1, Math.max(0, (dist(p * 4) - tol) / Math.max(soft, 1e-4)));
    d[p * 4 + 3] = Math.round(d[p * 4 + 3] * a);
    if (x > 0) push(p - 1);
    if (x < W - 1) push(p + 1);
    if (y > 0) push(p - W);
    if (y < H - 1) push(p + W);
  }
  c.putImageData(data, 0, 0);
  if (m.size > 6) m.clear();
  m.set(id, surf as CanvasImageSource);
  return surf as CanvasImageSource;
}

export const image: LayerTypeDef = {
  id: 'image',
  handles: imageHandles,
  name: 'Imagem',
  blurb: 'A tua própria foto ou render, para aplicares efeitos por cima.',
  noColors: true,
  params: [
    ...group(
      'Imagem',
      SEL('fit', 'Ajuste', [['cover', 'Preencher'], ['contain', 'Caber'], ['stretch', 'Esticar']], 'cover'),
      R('zoom', 'Zoom', 0.2, 4, 0.01, 1),
      R('x', 'Posição X', -1, 1, 0.01, 0),
      R('y', 'Posição Y', -1, 1, 0.01, 0),
      R('rot', 'Rotação', -180, 180, 1, 0, '°'),
    ),
    ...group('Recorte', CHK('key', 'Remover fundo liso', false), R('tol', 'Tolerância', 0.02, 0.6, 0.01, 0.14), R('soft', 'Suavizar borda', 0.01, 0.3, 0.01, 0.06)),
  ],
  draw: (ctx, w, h, L) => {
    const img = getImage(L.src);
    if (!img) return;
    const iw = img.width,
      ih = img.height,
      p = L.p;
    let dw = w,
      dh = h;
    if (p.fit !== 'stretch') {
      const k = p.fit === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
      dw = iw * k;
      dh = ih * k;
    }
    dw *= p.zoom;
    dh *= p.zoom;
    ctx.save();
    ctx.translate(w / 2 + (p.x * w) / 2, h / 2 + (p.y * h) / 2);
    ctx.rotate((p.rot * Math.PI) / 180);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(p.key ? keyed(img as any, p.tol, p.soft) : img, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
  },
};
