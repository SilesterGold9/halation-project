import { blurFloat } from './blur';
import type { Ctx } from './types';

/**
 * Anti-banding de verdade. O banding nasce porque os gradientes já chegam quantizados a 8 bits, por isso
 * somar ruído por cima não chega. Em vez disso:
 *  1. estima-se o valor "suave" por baixo (média ponderada numa janela larga, calculada numa grelha pequena);
 *  2. nas zonas onde o pixel está a menos de ~1,5 níveis dessa estimativa (rampas lentas, onde as bandas aparecem)
 *     reconstrói-se o valor fracionário e quantiza-se com ruído: out = floor(suave + u), u ∈ [0,1);
 *  3. o resto (texturas, arestas, cores sólidas) fica intacto. Valores inteiros exatos também não mudam.
 * Só toca em pixels totalmente opacos, por isso não mexe no alfa.
 */
export function ditherPass(ctx: Ctx, w: number, h: number) {
  const S = Math.min(w, h);
  if (S < 256) return; // previews pequenos: não vale a pena
  const f = Math.max(2, Math.round(S / 128)); // lado do bloco da grelha grossa
  const bw = Math.ceil(w / f),
    bh = Math.ceil(h / f);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const n = bw * bh;
  const ch = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  const wt = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    const row = Math.floor(y / f) * bw;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] !== 255) continue;
      const b = row + Math.floor(x / f);
      ch[0][b] += d[i];
      ch[1][b] += d[i + 1];
      ch[2][b] += d[i + 2];
      wt[b] += 1;
    }
  }
  for (let b = 0; b < n; b++)
    if (wt[b] > 0) {
      ch[0][b] /= wt[b];
      ch[1][b] /= wt[b];
      ch[2][b] /= wt[b];
    }
  // janela larga (~ S/12 de lado), em unidades da grelha grossa; ponderada para não sujar as bordas/transparência
  const sigma = S / 12 / f / 2;
  const mask = new Float32Array(n);
  for (let b = 0; b < n; b++) {
    mask[b] = wt[b] > 0 ? 1 : 0;
    for (let c = 0; c < 3; c++) ch[c][b] *= mask[b];
  }
  for (let c = 0; c < 3; c++) blurFloat(ch[c], bw, bh, sigma);
  blurFloat(mask, bw, bh, sigma);

  let s = 0x2545f491 | 0;
  const rnd = () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
  const THR = 1.5;
  const at = (c: number, gx: number, gy: number, fx: number, fy: number) => {
    const x0 = Math.max(0, Math.min(bw - 1, gx)),
      y0 = Math.max(0, Math.min(bh - 1, gy));
    const x1 = Math.min(bw - 1, x0 + 1),
      y1 = Math.min(bh - 1, y0 + 1);
    const m00 = mask[y0 * bw + x0],
      m10 = mask[y0 * bw + x1],
      m01 = mask[y1 * bw + x0],
      m11 = mask[y1 * bw + x1];
    const w00 = (1 - fx) * (1 - fy) * m00,
      w10 = fx * (1 - fy) * m10,
      w01 = (1 - fx) * fy * m01,
      w11 = fx * fy * m11;
    const ws = w00 + w10 + w01 + w11;
    if (ws < 1e-4) return -1;
    return (ch[c][y0 * bw + x0] * (1 - fx) * (1 - fy) + ch[c][y0 * bw + x1] * fx * (1 - fy) + ch[c][y1 * bw + x0] * (1 - fx) * fy + ch[c][y1 * bw + x1] * fx * fy) / ws;
  };
  for (let y = 0; y < h; y++) {
    const gy = (y + 0.5) / f - 0.5;
    const y0 = Math.floor(gy),
      fy = gy - y0;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] !== 255) continue;
      const gx = (x + 0.5) / f - 0.5;
      const x0 = Math.floor(gx),
        fx = gx - x0;
      const u = rnd();
      for (let c = 0; c < 3; c++) {
        const base = at(c, x0, y0, fx, fy);
        if (base < 0) continue;
        const v = d[i + c];
        if (Math.abs(v - base) < THR) d[i + c] = Math.floor(base + u);
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}
