import type { Surface } from './types';
import { ctx2d } from './util';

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

function boxPass(src: Uint8ClampedArray, dst: Uint8ClampedArray, w: number, h: number, r: number, horiz: boolean) {
  const len = horiz ? w : h;
  const lines = horiz ? h : w;
  const stepIn = horiz ? 4 : w * 4;
  const stepLine = horiz ? w * 4 : 4;
  const inv = 1 / (2 * r + 1);
  for (let c = 0; c < 4; c++) {
    for (let line = 0; line < lines; line++) {
      const base = line * stepLine + c;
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
