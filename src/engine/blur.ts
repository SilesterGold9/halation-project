import type { Surface } from './types';
import { ctx2d, makeSurface } from './util';

/**
 * Blur gaussiano aproximado por 3 passagens de box blur, calculado em JS.
 * Não depende de ctx.filter (que o WebKitGTK não suporta bem), por isso o resultado é igual
 * no Windows (WebView2), no Linux (WebKitGTK) e em qualquer browser. Custo independente do raio.
 */
function boxesForGauss(sigma: number, n: number) {
  const wIdeal = Math.sqrt((12 * sigma * sigma) / n + 1);
  let wl = Math.floor(wIdeal);
  if (wl % 2 === 0) wl--;
  const wu = wl + 2;
  const mIdeal = (12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4);
  const m = Math.round(mIdeal);
  return Array.from({ length: n }, (_, i) => (i < m ? wl : wu));
}

/** Passagem de box blur com os 4 canais juntos (leitura sequencial: bem mais rápida do que um canal de cada vez). */
function boxPass(src: Uint8ClampedArray, dst: Uint8ClampedArray, w: number, h: number, r: number, horiz: boolean) {
  const inv = 1 / (2 * r + 1);
  if (horiz) {
    const first = Math.min(r, w - 1);
    for (let y = 0; y < h; y++) {
      const row = y * w * 4;
      let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
      for (let i = 0; i <= first; i++) {
        const o = row + i * 4;
        s0 += src[o]; s1 += src[o + 1]; s2 += src[o + 2]; s3 += src[o + 3];
      }
      for (let i = 0; i < w; i++) {
        const o = row + i * 4;
        dst[o] = s0 * inv; dst[o + 1] = s1 * inv; dst[o + 2] = s2 * inv; dst[o + 3] = s3 * inv;
        const add = i + r + 1, rem = i - r;
        if (add < w) { const q = row + add * 4; s0 += src[q]; s1 += src[q + 1]; s2 += src[q + 2]; s3 += src[q + 3]; }
        if (rem >= 0) { const q = row + rem * 4; s0 -= src[q]; s1 -= src[q + 1]; s2 -= src[q + 2]; s3 -= src[q + 3]; }
      }
    }
    return;
  }
  // vertical: uma soma corrente por coluna e canal, percorrendo linha a linha
  const sums = new Float64Array(w * 4);
  const stride = w * 4;
  const first = Math.min(r, h - 1);
  for (let y = 0; y <= first; y++) {
    const o = y * stride;
    for (let j = 0; j < stride; j++) sums[j] += src[o + j];
  }
  for (let y = 0; y < h; y++) {
    const o = y * stride;
    for (let j = 0; j < stride; j++) dst[o + j] = sums[j] * inv;
    const add = y + r + 1, rem = y - r;
    if (add < h) { const q = add * stride; for (let j = 0; j < stride; j++) sums[j] += src[q + j]; }
    if (rem >= 0) { const q = rem * stride; for (let j = 0; j < stride; j++) sums[j] -= src[q + j]; }
  }
}

export function blurImageData(img: ImageData, sigma: number) {
  if (sigma < 0.4) return;
  const { width: w, height: h, data } = img;
  // pré-multiplica para que as cores não "sujem" nas bordas transparentes
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a !== 255) {
      const k = a / 255;
      data[i] = data[i] * k;
      data[i + 1] = data[i + 1] * k;
      data[i + 2] = data[i + 2] * k;
    }
  }
  const tmp = new Uint8ClampedArray(data.length);
  for (const size of boxesForGauss(sigma, 3)) {
    const r = (size - 1) >> 1;
    if (r < 1) continue;
    boxPass(data, tmp, w, h, r, true);
    boxPass(tmp, data, w, h, r, false);
  }
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a > 0 && a !== 255) {
      const k = 255 / a;
      data[i] = data[i] * k;
      data[i + 1] = data[i + 1] * k;
      data[i + 2] = data[i + 2] * k;
    }
  }
}

/** Blur gaussiano aproximado sobre um canal em vírgula flutuante (sem quantização a 8 bits). */
export function blurFloat(a: Float32Array, w: number, h: number, sigma: number) {
  if (sigma < 0.4) return;
  const tmp = new Float32Array(a.length);
  const pass = (src: Float32Array, dst: Float32Array, r: number, horiz: boolean) => {
    const len = horiz ? w : h;
    const lines = horiz ? h : w;
    const stepIn = horiz ? 1 : w;
    const stepLine = horiz ? w : 1;
    const inv = 1 / (2 * r + 1);
    for (let line = 0; line < lines; line++) {
      const base = line * stepLine;
      let sum = 0;
      const first = Math.min(r, len - 1);
      for (let i = 0; i <= first; i++) sum += src[base + i * stepIn];
      for (let i = 0; i < len; i++) {
        dst[base + i * stepIn] = sum * inv;
        const add = i + r + 1;
        const rem = i - r;
        if (add < len) sum += src[base + add * stepIn];
        if (rem >= 0) sum -= src[base + rem * stepIn];
      }
    }
  };
  for (const size of boxesForGauss(sigma, 3)) {
    const r = (size - 1) >> 1;
    if (r < 1) continue;
    pass(a, tmp, r, true);
    pass(tmp, a, r, false);
  }
}

export function blurSurface(surface: Surface, w: number, h: number, sigma: number) {
  if (sigma < 0.4) return;
  const ctx = ctx2d(surface);
  const img = ctx.getImageData(0, 0, w, h);
  blurImageData(img, sigma);
  ctx.putImageData(img, 0, 0);
}

/**
 * Blur de raios grandes sobre uma imagem de baixa frequência (brilhos, halos): desfoca a uma fração da resolução
 * e volta a ampliar. Com raios pequenos (< 8 px) faz o blur normal. Escolhe sozinho um fator de 2, 4 ou 8.
 */
export function blurFast(surface: Surface, w: number, h: number, sigma: number) {
  if (sigma < 8) return blurSurface(surface, w, h, sigma);
  const f = Math.min(8, 2 ** Math.floor(Math.log2(sigma / 4)));
  let cur: Surface = surface;
  let cw = w, ch = h;
  while (w / cw < f) {
    const nw = Math.max(1, Math.ceil(cw / 2)), nh = Math.max(1, Math.ceil(ch / 2));
    const next = makeSurface(nw, nh);
    const nx = ctx2d(next);
    nx.imageSmoothingEnabled = true;
    nx.imageSmoothingQuality = 'high';
    nx.drawImage(cur as CanvasImageSource, 0, 0, cw, ch, 0, 0, nw, nh);
    cur = next; cw = nw; ch = nh;
  }
  blurSurface(cur, cw, ch, (sigma * cw) / w);
  const ctx = ctx2d(surface);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'copy';
  ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cur as CanvasImageSource, 0, 0, cw, ch, 0, 0, w, h);
  ctx.restore();
}

/** Como blurFloat, mas para raios grandes (≥ 8 px): desfoca a uma fração da resolução e amplia com interpolação bilinear. */
export function blurFloatFast(a: Float32Array, w: number, h: number, sigma: number) {
  if (sigma < 8) return blurFloat(a, w, h, sigma);
  const f = Math.min(8, 2 ** Math.floor(Math.log2(sigma / 4)));
  const sw = Math.ceil(w / f), sh = Math.ceil(h / f);
  const s = new Float32Array(sw * sh);
  for (let sy = 0; sy < sh; sy++) {
    const y0 = sy * f, y1 = Math.min(h, y0 + f);
    for (let sx = 0; sx < sw; sx++) {
      const x0 = sx * f, x1 = Math.min(w, x0 + f);
      let sum = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) sum += a[y * w + x];
      s[sy * sw + sx] = sum / ((y1 - y0) * (x1 - x0));
    }
  }
  blurFloat(s, sw, sh, sigma / f);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(sh - 1, Math.max(0, (y + 0.5) / f - 0.5));
    const y0 = fy | 0, y1 = Math.min(sh - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(sw - 1, Math.max(0, (x + 0.5) / f - 0.5));
      const x0 = fx | 0, x1 = Math.min(sw - 1, x0 + 1), tx = fx - x0;
      const top = s[y0 * sw + x0] * (1 - tx) + s[y0 * sw + x1] * tx;
      const bot = s[y1 * sw + x0] * (1 - tx) + s[y1 * sw + x1] * tx;
      a[y * w + x] = top * (1 - ty) + bot * ty;
    }
  }
}
