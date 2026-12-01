import { CHK, group, R } from '../controls';
import type { Ctx, LayerTypeDef, Layer } from '../types';
import { mulberry } from '../util';

/** Pós-efeito sobre tudo o que está por baixo: ruído por blocos + dither opcional do alfa. */
export function grainPass(ctx: Ctx, w: number, h: number, L: Layer, S: number) {
  const p = L.p;
  const bs = Math.max(1, Math.round((p.size * S) / 1000));
  const gw = Math.ceil(w / bs),
    gh = Math.ceil(h / bs);
  const r = mulberry(L.seed);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const cells = gw * gh;
  const nM = new Float32Array(cells);
  const nC = p.mono ? null : new Float32Array(cells * 3);
  const nD = p.dither > 0 ? new Float32Array(cells) : null;
  const g = () => (r() + r() + r() - 1.5) / 1.5;
  for (let i = 0; i < cells; i++) {
    nM[i] = g();
    if (nC) {
      nC[i * 3] = g();
      nC[i * 3 + 1] = g();
      nC[i * 3 + 2] = g();
    }
    if (nD) nD[i] = r();
  }
  const amt = p.amount * 255;
  for (let y = 0; y < h; y++) {
    const row = Math.floor(y / bs) * gw;
    for (let x = 0; x < w; x++) {
      const k = row + Math.floor(x / bs),
        o = (y * w + x) * 4,
        a = d[o + 3];
      if (a === 0) continue;
      if (nC) {
        d[o] += nC[k * 3] * amt;
        d[o + 1] += nC[k * 3 + 1] * amt;
        d[o + 2] += nC[k * 3 + 2] * amt;
      } else {
        const n = nM[k] * amt;
        d[o] += n;
        d[o + 1] += n;
        d[o + 2] += n;
      }
      if (nD) {
        const keep = a / 255 > nD[k] ? 255 : 0;
        d[o + 3] = a + (keep - a) * p.dither;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

export const grain: LayerTypeDef = {
  id: 'grain',
  name: 'Grain',
  blurb: 'Granulado sobre tudo o que está por baixo.',
  post: true,
  noColors: true,
  draw: (ctx, w, h, L, S) => grainPass(ctx, w, h, L, S),
  params: group(
    'Grão',
    R('amount', 'Intensidade', 0.02, 1, 0.01, 0.35),
    R('size', 'Tamanho', 0.5, 8, 0.1, 1.4),
    CHK('mono', 'Monocromático', true),
    R('dither', 'Dither do alfa', 0, 1, 0.01, 0),
  ),
};
