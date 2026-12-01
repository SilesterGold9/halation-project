import type { Ctx, Layer, Surface } from './types';

export const TAU = Math.PI * 2;
export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/* ---------- canvas (funciona em worker, na janela e em Node com node-canvas) ---------- */
type Factory = (w: number, h: number) => Surface;
let factory: Factory = (w, h) => {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
export const setCanvasFactory = (f: Factory) => {
  factory = f;
};
export const makeSurface = (w: number, h: number): Surface => factory(w, h);
export const ctx2d = (s: Surface): Ctx => (s as any).getContext('2d', { willReadFrequently: true }) as Ctx;

/* ---------- aleatoriedade determinística ---------- */
export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Hash 2D estável (para variações por célula que não mudam quando outros parâmetros mudam). */
export function hash2(i: number, j: number, seed: number) {
  let n = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + seed) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/* ---------- ruído de Perlin + fbm ---------- */
const GX = [1, -1, 1, -1, 1, -1, 0, 0];
const GY = [1, 1, -1, -1, 0, 0, 1, -1];
export interface Noise {
  /** [0,1] */
  n2: (x: number, y: number) => number;
  fbm: (x: number, y: number, octaves?: number) => number;
}
export function makeNoise(seed: number): Noise {
  const r = mulberry(seed);
  const perm = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  const P = new Uint8Array(512);
  for (let i = 0; i < 512; i++) P[i] = perm[i & 255];
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const n2 = (x: number, y: number) => {
    const xi = Math.floor(x),
      yi = Math.floor(y);
    const xf = x - xi,
      yf = y - yi;
    const X = xi & 255,
      Y = yi & 255;
    const h00 = P[P[X] + Y] & 7,
      h10 = P[P[X + 1] + Y] & 7,
      h01 = P[P[X] + Y + 1] & 7,
      h11 = P[P[X + 1] + Y + 1] & 7;
    const u = fade(xf),
      v = fade(yf);
    const a = GX[h00] * xf + GY[h00] * yf;
    const b = GX[h10] * (xf - 1) + GY[h10] * yf;
    const c = GX[h01] * xf + GY[h01] * (yf - 1);
    const d = GX[h11] * (xf - 1) + GY[h11] * (yf - 1);
    const raw = (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
    return 0.5 + raw * 0.7;
  };
  const fbm = (x: number, y: number, octaves = 4) => {
    let s = 0,
      a = 0.5,
      f = 1,
      t = 0;
    for (let i = 0; i < octaves; i++) {
      s += a * n2(x * f, y * f);
      t += a;
      a *= 0.5;
      f *= 2;
    }
    return s / t;
  };
  return { n2, fbm };
}

/* ---------- cor ---------- */
export type RGB = [number, number, number];
const hexCache = new Map<string, RGB>();
export function rgb(hex: string): RGB {
  const hit = hexCache.get(hex);
  if (hit) return hit;
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  const v: RGB = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  hexCache.set(hex, v);
  return v;
}
export const rgba = (c: ArrayLike<number>, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
export const rgbCss = (c: ArrayLike<number>) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;

export function palAt(cols: string[], t: number): RGB {
  const n = cols.length;
  if (n === 1) return rgb(cols[0]);
  const x = clamp(t) * (n - 1);
  const i = Math.min(n - 2, Math.floor(x));
  const f = x - i;
  const a = rgb(cols[i]),
    b = rgb(cols[i + 1]);
  return [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
}

/** Tabela de consulta da paleta (rápida para loops por pixel). */
export function makeLUT(cols: string[], size = 1024): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(size * 3);
  for (let i = 0; i < size; i++) {
    const c = palAt(cols, i / (size - 1));
    lut[i * 3] = c[0];
    lut[i * 3 + 1] = c[1];
    lut[i * 3 + 2] = c[2];
  }
  return lut;
}

/** As primeiras N cores da camada, onde N vem do controlo "Nº de cores". */
export const useCols = (L: Layer) => L.colors.slice(0, Math.max(1, Math.round(L.p.ncolors ?? L.colors.length)));

/* ---------- grelhas escalares com amostragem bilinear ---------- */
export interface Grid {
  w: number;
  h: number;
  data: Float32Array;
}
/** Resolução de cálculo do campo: suficiente para ser suave, barata para o preview. */
export function gridSizeFor(w: number, h: number) {
  const long = Math.max(w, h);
  const target = clamp(long * 0.5, 360, 1100);
  const k = Math.min(1, target / long);
  return { gw: Math.max(2, Math.round(w * k)), gh: Math.max(2, Math.round(h * k)), k };
}
export function sampleGrid(g: Float32Array, gw: number, gh: number, x: number, y: number) {
  const fx = clamp(x, 0, gw - 1.0001),
    fy = clamp(y, 0, gh - 1.0001);
  const x0 = fx | 0,
    y0 = fy | 0,
    tx = fx - x0,
    ty = fy - y0;
  const i = y0 * gw + x0;
  const a = g[i] + (g[i + 1] - g[i]) * tx;
  const b = g[i + gw] + (g[i + gw + 1] - g[i + gw]) * tx;
  return a + (b - a) * ty;
}

export const nextFrame = () => new Promise<void>((r) => setTimeout(r, 0));
