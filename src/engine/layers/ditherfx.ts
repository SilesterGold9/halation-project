import { R, SEL, group } from '../controls';
import type { LayerTypeDef } from '../types';
import { rgb, useCols } from '../util';

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (n: number) => {
  // matriz de Bayer n×n (n potência de 2), valores normalizados em (0,1)
  let m = [[0]];
  for (let s = 1; s < n; s *= 2) {
    const k = s * 2,
      next = Array.from({ length: k }, () => new Array(k).fill(0));
    for (let y = 0; y < s; y++)
      for (let x = 0; x < s; x++) {
        const v = m[y][x] * 4;
        next[y][x] = v;
        next[y][x + s] = v + 2;
        next[y + s][x] = v + 3;
        next[y + s][x + s] = v + 1;
      }
    m = next;
  }
  const t = n * n;
  return m.map((r) => r.map((v) => (v + 0.5) / t));
};
const B4 = bayer(4),
  B8 = bayer(8);
void BAYER4;

/** Quantiza um canal [0,255] em `levels` níveis com difusão de erro / limiar. Opera numa grelha pequena. */
function ditherGrid(ch: Float32Array, gw: number, gh: number, algo: string, levels: number) {
  const step = 255 / (levels - 1);
  const q = (v: number) => Math.max(0, Math.min(255, Math.round(v / step) * step));
  if (algo === 'bayer4' || algo === 'bayer8') {
    const M = algo === 'bayer4' ? B4 : B8,
      n = M.length;
    for (let y = 0; y < gh; y++)
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        const t = (M[y % n][x % n] - 0.5) * step;
        ch[i] = q(ch[i] + t);
      }
    return;
  }
  // difusão de erro (Floyd–Steinberg ou Atkinson)
  const fs = algo === 'floyd';
  for (let y = 0; y < gh; y++)
    for (let x = 0; x < gw; x++) {
      const i = y * gw + x;
      const o = ch[i],
        nv = q(o),
        e = o - nv;
      ch[i] = nv;
      const add = (dx: number, dy: number, f: number) => {
        const xx = x + dx,
          yy = y + dy;
        if (xx >= 0 && xx < gw && yy < gh) ch[yy * gw + xx] += e * f;
      };
      if (fs) {
        add(1, 0, 7 / 16);
        add(-1, 1, 3 / 16);
        add(0, 1, 5 / 16);
        add(1, 1, 1 / 16);
      } else {
        // Atkinson: só difunde 6/8 do erro, dá mais contraste e brancos limpos
        for (const [dx, dy] of [[1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2]]) add(dx, dy, 1 / 8);
      }
    }
}

export const ditherfx: LayerTypeDef = {
  id: 'ditherfx',
  name: 'Dither',
  blurb: 'Reduz a poucas cores com padrões de pontos, estilo 1-bit e retro.',
  post: true,
  params: group(
    'Dither',
    SEL('algo', 'Algoritmo', [['bayer4', 'Bayer 4×4'], ['bayer8', 'Bayer 8×8'], ['floyd', 'Floyd–Steinberg'], ['atkinson', 'Atkinson']], 'bayer8'),
    SEL('mode', 'Cores', [['duo', 'Duotone (paleta)'], ['mono', 'Cinzentos'], ['color', 'Cor']], 'duo'),
    R('levels', 'Níveis', 2, 8, 1, 2),
    R('size', 'Tamanho do ponto', 1, 12, 0.5, 3),
  ),
  draw: (ctx, w, h, L, S) => {
    const p = L.p;
    const cell = Math.max(1, Math.round((p.size * S) / 1000));
    const gw = Math.ceil(w / cell),
      gh = Math.ceil(h / cell);
    // média por bloco → grelha pequena
    const src = ctx.getImageData(0, 0, w, h);
    const d = src.data;
    const R_ = new Float32Array(gw * gh),
      G_ = new Float32Array(gw * gh),
      B_ = new Float32Array(gw * gh),
      A_ = new Float32Array(gw * gh),
      N = new Float32Array(gw * gh);
    for (let y = 0; y < h; y++) {
      const row = Math.floor(y / cell) * gw;
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4,
          k = row + Math.floor(x / cell),
          a = d[o + 3] / 255;
        R_[k] += d[o] * a;
        G_[k] += d[o + 1] * a;
        B_[k] += d[o + 2] * a;
        A_[k] += d[o + 3];
        N[k] += 1;
      }
    }
    for (let k = 0; k < N.length; k++) {
      const a = A_[k] / N[k] / 255 || 0;
      if (a > 0) {
        R_[k] /= N[k] * a;
        G_[k] /= N[k] * a;
        B_[k] /= N[k] * a;
      }
      A_[k] = (A_[k] / N[k]) | 0;
    }
    const levels = Math.round(p.levels);
    const out = new Uint8ClampedArray(gw * gh * 3);
    if (p.mode === 'color') {
      for (const ch of [R_, G_, B_]) ditherGrid(ch, gw, gh, p.algo, levels);
      for (let k = 0; k < N.length; k++) {
        out[k * 3] = R_[k];
        out[k * 3 + 1] = G_[k];
        out[k * 3 + 2] = B_[k];
      }
    } else {
      const lum = new Float32Array(gw * gh);
      for (let k = 0; k < lum.length; k++) lum[k] = 0.2126 * R_[k] + 0.7152 * G_[k] + 0.0722 * B_[k];
      ditherGrid(lum, gw, gh, p.algo, levels);
      if (p.mode === 'mono') {
        for (let k = 0; k < lum.length; k++) out[k * 3] = out[k * 3 + 1] = out[k * 3 + 2] = lum[k];
      } else {
        const cols = useCols(L).map(rgb);
        const dark = cols[0],
          light = cols[cols.length - 1];
        for (let k = 0; k < lum.length; k++) {
          const t = lum[k] / 255;
          for (let c = 0; c < 3; c++) out[k * 3 + c] = dark[c] + (light[c] - dark[c]) * t;
        }
      }
    }
    for (let y = 0; y < h; y++) {
      const row = Math.floor(y / cell) * gw;
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4,
          k = row + Math.floor(x / cell);
        if (d[o + 3] === 0) continue;
        d[o] = out[k * 3];
        d[o + 1] = out[k * 3 + 1];
        d[o + 2] = out[k * 3 + 2];
      }
    }
    ctx.putImageData(src, 0, 0);
  },
};
