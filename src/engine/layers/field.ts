import { group, NC, R, SEL } from '../controls';
import type { DrawFn, LayerTypeDef } from '../types';
import { clamp, gridSizeFor, makeLUT, makeNoise, sampleGrid, TAU, useCols } from '../util';

const tri = (x: number) => 1 - Math.abs(2 * (x - Math.floor(x)) - 1);

/* ============================== MARBLE / FLUIDO ============================== */
/**
 * Domain warping (f(p + f(p + f(p)))): o campo é calculado numa grelha de resolução moderada e depois
 * amostrado bilinearmente por pixel, onde se aplica o estilo e a paleta. Fica nítido em qualquer tamanho.
 */
const drawMarble: DrawFn = (ctx, w, h, L, S) => {
  const p = L.p;
  const noise = makeNoise(L.seed);
  const lut = makeLUT(useCols(L), 1024);
  const { gw, gh, k } = gridSizeFor(w, h);
  const T = new Float32Array(gw * gh);
  const sc = p.scale * 3,
    warp = p.warp * 2,
    oct = Math.round(p.octaves),
    sh = p.explore;
  for (let gy = 0; gy < gh; gy++)
    for (let gx = 0; gx < gw; gx++) {
      const u = (((gx + 0.5) / k - w / 2) / S) * sc + sh,
        v = (((gy + 0.5) / k - h / 2) / S) * sc + sh * 0.63;
      const q0 = noise.fbm(u, v, oct),
        q1 = noise.fbm(u + 5.2, v + 1.3, oct);
      const r0 = noise.fbm(u + warp * q0 + 1.7, v + warp * q1 + 9.2, oct),
        r1 = noise.fbm(u + warp * q0 + 8.3, v + warp * q1 + 2.8, oct);
      T[gy * gw + gx] = noise.fbm(u + warp * r0, v + warp * r1, oct);
    }

  const out = ctx.createImageData(w, h);
  const o = out.data;
  const ang = (p.angle * Math.PI) / 180,
    ca = Math.cos(ang),
    sa = Math.sin(ang);
  const style = p.style as string;
  const cycles = p.cycles;
  for (let y = 0; y < h; y++) {
    const gy = (y + 0.5) * k - 0.5;
    for (let x = 0; x < w; x++) {
      const t = sampleGrid(T, gw, gh, (x + 0.5) * k - 0.5, gy);
      const tt = (t - 0.5) * 2.4 + 0.5;
      let val: number;
      if (style === 'marble') {
        const lin = ((x - w / 2) * ca + (y - h / 2) * sa) / S;
        val = 0.5 + 0.5 * Math.sin(TAU * (lin * p.freq + tt * p.turb));
      } else if (style === 'bands') {
        val = tri(tt * p.freq * 2);
      } else val = tt;
      val = (val - 0.5) * p.contrast + 0.5;
      if (cycles > 1) val = tri(clamp(val) * cycles);
      const li = ((clamp(val) * 1023) | 0) * 3,
        i = (y * w + x) * 4;
      o[i] = lut[li];
      o[i + 1] = lut[li + 1];
      o[i + 2] = lut[li + 2];
      o[i + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
};

export const marble: LayerTypeDef = {
  id: 'marble',
  name: 'Mármore / Fluido',
  blurb: 'Texturas líquidas por distorção de domínio.',
  draw: drawMarble,
  params: [
    ...group(
      'Estilo',
      SEL(
        'style',
        'Estilo',
        [
          ['fluid', 'Fluido'],
          ['marble', 'Mármore'],
          ['bands', 'Bandas'],
        ],
        'fluid',
      ),
      R('freq', 'Veios / bandas', 0.5, 12, 0.1, 3),
      R('turb', 'Turbulência', 0, 4, 0.05, 1.4),
      R('angle', 'Ângulo dos veios', 0, 360, 1, 35, '°'),
      R('contrast', 'Contraste', 0.4, 4, 0.05, 1.4),
      R('cycles', 'Ciclos de cor', 1, 6, 1, 1),
    ),
    ...group(
      'Fluxo',
      R('scale', 'Escala', 0.2, 3, 0.01, 0.8),
      R('warp', 'Distorção', 0, 4, 0.05, 1.6),
      R('octaves', 'Detalhe', 1, 6, 1, 4),
      R('explore', 'Explorar', 0, 30, 0.05, 0),
    ),
    ...group('Cor', NC),
  ],
};

/* ============================== CONTORNOS (isolinhas) ============================== */
const drawContours: DrawFn = (ctx, w, h, L, S) => {
  const p = L.p;
  const noise = makeNoise(L.seed + 101);
  const lut = makeLUT(useCols(L), 1024);
  const { gw, gh, k } = gridSizeFor(w, h);
  const T = new Float32Array(gw * gh);
  const G = new Float32Array(gw * gh);
  const sc = p.scale * 3,
    oct = Math.round(p.octaves),
    warp = p.warp * 1.4;
  for (let gy = 0; gy < gh; gy++)
    for (let gx = 0; gx < gw; gx++) {
      const u = (((gx + 0.5) / k - w / 2) / S) * sc + p.explore,
        v = (((gy + 0.5) / k - h / 2) / S) * sc + p.explore * 0.63;
      const a = noise.fbm(u + 3.1, v + 7.7, 3) - 0.5,
        b = noise.fbm(u + 9.4, v + 1.2, 3) - 0.5;
      T[gy * gw + gx] = clamp((noise.fbm(u + warp * a, v + warp * b, oct) - 0.5) * 2.2 + 0.5);
    }
  // magnitude do gradiente (em "níveis por pixel de saída")
  const levels = Math.round(p.levels);
  for (let gy = 0; gy < gh; gy++)
    for (let gx = 0; gx < gw; gx++) {
      const l = T[gy * gw + Math.max(0, gx - 1)],
        r = T[gy * gw + Math.min(gw - 1, gx + 1)],
        u = T[Math.max(0, gy - 1) * gw + gx],
        d = T[Math.min(gh - 1, gy + 1) * gw + gx];
      G[gy * gw + gx] = Math.hypot((r - l) * 0.5, (d - u) * 0.5) * levels * k;
    }

  const out = ctx.createImageData(w, h);
  const o = out.data;
  const lw = Math.max(0.4, (p.lineWidth * S) / 1000);
  const mode = p.mode as string;
  const lineTone = p.lineColor === 'light' ? 255 : p.lineColor === 'dark' ? 12 : -1;
  const cycles = p.cycles;
  const colorAt = (idx: number) => {
    const t = cycles > 1 ? tri((idx / levels) * cycles) : idx / levels;
    return ((clamp(t) * 1023) | 0) * 3;
  };
  for (let y = 0; y < h; y++) {
    const gy = (y + 0.5) * k - 0.5;
    for (let x = 0; x < w; x++) {
      const gx = (x + 0.5) * k - 0.5;
      const tt = sampleGrid(T, gw, gh, gx, gy) * levels;
      const g = sampleGrid(G, gw, gh, gx, gy);
      const fr = tt - Math.floor(tt);
      const pd = Math.min(fr, 1 - fr) / Math.max(g, 0.002);
      const la = clamp(lw * 0.5 + 0.5 - pd);
      const i = (y * w + x) * 4;
      if (mode === 'lines') {
        if (la <= 0) continue;
        const c = colorAt(Math.round(tt));
        o[i] = lutC(lut, c, lineTone, 0);
        o[i + 1] = lutC(lut, c, lineTone, 1);
        o[i + 2] = lutC(lut, c, lineTone, 2);
        o[i + 3] = la * 255;
      } else {
        const c = colorAt(Math.floor(tt));
        let r = lut[c],
          gg = lut[c + 1],
          b = lut[c + 2];
        if (mode === 'both' && la > 0) {
          const lc = lineTone >= 0 ? lineTone : 255;
          r += (lc - r) * la;
          gg += (lc - gg) * la;
          b += (lc - b) * la;
        }
        o[i] = r;
        o[i + 1] = gg;
        o[i + 2] = b;
        o[i + 3] = 255;
      }
    }
  }
  ctx.putImageData(out, 0, 0);
};
const lutC = (lut: Uint8ClampedArray, c: number, tone: number, ch: number) => (tone >= 0 ? tone : lut[c + ch]);

export const contours: LayerTypeDef = {
  id: 'contours',
  name: 'Contornos',
  blurb: 'Isolinhas topográficas de um campo orgânico.',
  draw: drawContours,
  params: [
    ...group(
      'Estilo',
      SEL(
        'mode',
        'Modo',
        [
          ['lines', 'Linhas'],
          ['bands', 'Bandas'],
          ['both', 'Bandas + linhas'],
        ],
        'lines',
      ),
      SEL(
        'lineColor',
        'Cor da linha',
        [
          ['palette', 'Paleta'],
          ['light', 'Clara'],
          ['dark', 'Escura'],
        ],
        'palette',
      ),
      R('levels', 'Níveis', 4, 80, 1, 26),
      R('lineWidth', 'Espessura', 0.3, 12, 0.1, 1.6),
      R('cycles', 'Ciclos de cor', 1, 6, 1, 1),
    ),
    ...group(
      'Campo',
      R('scale', 'Escala', 0.2, 3, 0.01, 0.7),
      R('warp', 'Distorção', 0, 3, 0.05, 1),
      R('octaves', 'Detalhe', 1, 6, 1, 3),
      R('explore', 'Explorar', 0, 30, 0.05, 0),
    ),
    ...group('Cor', NC),
  ],
};
