import { CHK, group, R } from '../controls';
import type { DrawFn, LayerTypeDef } from '../types';
import { clamp, gridSizeFor, makeNoise, sampleGrid, TAU } from '../util';

/* ============================== FILME FINO ============================== */
/**
 * Interferência de película fina (bolhas de sabão, óleo na água, titânio anodizado).
 * A luz reflete na face da frente e na de trás da película; as duas ondas somam-se ou anulam-se
 * conforme a espessura d. Para o comprimento de onda λ: I(λ) = sin²(2π · n · d · cosθt / λ).
 * Somamos 31 comprimentos de onda (400–700 nm) com as curvas CIE 1931 e convertemos para sRGB.
 * Isto é calculado uma só vez, para uma tabela espessura → cor; depois cada pixel só consulta a tabela.
 */
const g = (l: number, m: number, s1: number, s2: number) => {
  const t = (l - m) / (l < m ? s1 : s2);
  return Math.exp(-0.5 * t * t);
};
// ajuste analítico das curvas CIE 1931 (Wyman, Sloan, Shirley 2013)
const xb = (l: number) => 1.056 * g(l, 599.8, 37.9, 31.0) + 0.362 * g(l, 442.0, 16.0, 26.7) - 0.065 * g(l, 501.1, 20.4, 26.2);
const yb = (l: number) => 0.821 * g(l, 568.8, 46.9, 40.5) + 0.286 * g(l, 530.9, 16.3, 31.1);
const zb = (l: number) => 1.217 * g(l, 437.0, 11.8, 36.0) + 0.681 * g(l, 459.0, 26.0, 13.8);
const LAMBDAS = Array.from({ length: 31 }, (_, i) => 400 + i * 10);
const toLinear = (X: number, Y: number, Z: number): [number, number, number] => [
  3.2406 * X - 1.5372 * Y - 0.4986 * Z,
  -0.9689 * X + 1.8758 * Y + 0.0415 * Z,
  0.0557 * X - 0.204 * Y + 1.057 * Z,
];
const WHITE = (() => {
  let X = 0, Y = 0, Z = 0;
  for (const l of LAMBDAS) { X += xb(l); Y += yb(l); Z += zb(l); }
  return toLinear(X, Y, Z);
})();
const enc = (v: number) => {
  const c = clamp(v, 0, 1);
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
};

/** Cor refletida (sRGB 0..1) e luminância para uma espessura d em nm. */
export function filmColor(d: number, n: number, cosT: number, bright: number, sat: number): [number, number, number, number] {
  let X = 0, Y = 0, Z = 0;
  const k = (TAU * n * d * cosT) / 1;
  for (const l of LAMBDAS) {
    const s = Math.sin(k / l);
    const I = s * s;
    X += I * xb(l); Y += I * yb(l); Z += I * zb(l);
  }
  const lin = toLinear(X, Y, Z);
  // adaptação simples: a luz branca de espectro plano fica neutra
  let r = (lin[0] / WHITE[0]) * bright,
    gg = (lin[1] / WHITE[1]) * bright,
    b = (lin[2] / WHITE[2]) * bright;
  const lum = 0.2126 * r + 0.7152 * gg + 0.0722 * b;
  r = lum + (r - lum) * sat;
  gg = lum + (gg - lum) * sat;
  b = lum + (b - lum) * sat;
  return [enc(r), enc(gg), enc(b), clamp(lum, 0, 1)];
}

const drawFilm: DrawFn = (ctx, w, h, L, S) => {
  const p = L.p;
  const noise = makeNoise(L.seed);
  const { gw, gh, k } = gridSizeFor(w, h);
  const T = new Float32Array(gw * gh);
  const sc = p.scale * 2.2,
    warp = p.warp * 1.6,
    sh = p.flow;
  for (let gy = 0; gy < gh; gy++)
    for (let gx = 0; gx < gw; gx++) {
      const u = (((gx + 0.5) / k - w / 2) / S) * sc + sh,
        v = (((gy + 0.5) / k - h / 2) / S) * sc + sh * 0.63;
      const q0 = noise.fbm(u, v, 4),
        q1 = noise.fbm(u + 5.2, v + 1.3, 4);
      T[gy * gw + gx] = noise.fbm(u + warp * q0 + 1.7, v + warp * q1 + 9.2, 4);
    }

  // tabela espessura → cor
  const thick = p.thick,
    range = p.range,
    grav = p.gravity * 0.8 * thick;
  const dmax = thick + range + grav;
  const N = 2048;
  const sinT = Math.sin((p.angle * Math.PI) / 180) / p.index;
  const cosT = Math.sqrt(Math.max(0, 1 - sinT * sinT));
  const lut = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    const c = filmColor((i / (N - 1)) * dmax, p.index, cosT, p.bright, p.sat);
    lut.set(c, i * 4);
  }

  const out = ctx.createImageData(w, h);
  const o = out.data;
  const glass = !!p.glass;
  for (let y = 0; y < h; y++) {
    const gy = (y + 0.5) * k - 0.5;
    const yn = (y / Math.max(1, h - 1)) * 2 - 1;
    for (let x = 0; x < w; x++) {
      const t = sampleGrid(T, gw, gh, (x + 0.5) * k - 0.5, gy);
      const d = clamp(thick + range * (t - 0.5) * 2 + grav * yn, 0, dmax);
      const li = ((d / dmax) * (N - 1) + 0.5) | 0;
      const i = (y * w + x) * 4,
        j = li * 4;
      o[i] = lut[j] * 255;
      o[i + 1] = lut[j + 1] * 255;
      o[i + 2] = lut[j + 2] * 255;
      o[i + 3] = glass ? Math.min(255, lut[j + 3] * 255 * 1.6) : 255;
    }
  }
  ctx.putImageData(out, 0, 0);
};

export const thinfilm: LayerTypeDef = {
  id: 'thinfilm',
  name: 'Filme fino',
  blurb: 'Iridescência de bolha de sabão, calculada por interferência de luz.',
  noColors: true,
  draw: drawFilm,
  params: [
    ...group(
      'Película',
      R('thick', 'Espessura média', 100, 1400, 5, 420, 'nm'),
      R('range', 'Variação', 0, 900, 5, 260, 'nm'),
      R('index', 'Índice de refração', 1.0, 2.4, 0.01, 1.33),
      R('angle', 'Ângulo de visão', 0, 75, 1, 0, '°'),
    ),
    ...group(
      'Forma',
      R('scale', 'Escala', 0.3, 6, 0.05, 0.8),
      R('warp', 'Redemoinho', 0, 3, 0.05, 1),
      R('gravity', 'Gravidade', 0, 1, 0.01, 0.7),
      R('flow', 'Fluxo', 0, 12, 0.05, 0),
    ),
    ...group(
      'Cor',
      R('bright', 'Brilho', 0.4, 2.5, 0.01, 1),
      R('sat', 'Saturação', 0, 2, 0.01, 0.9),
      CHK('glass', 'Transparente onde reflete pouco', false),
    ),
  ],
};
