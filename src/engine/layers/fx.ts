import { blurFast } from '../blur';
import { CHK, group, NC, R, SEL } from '../controls';
import type { Ctx, DrawFn, Layer, LayerTypeDef } from '../types';
import { clamp, makeLUT, makeNoise, makeSurface, mulberry, smoothstep, TAU, ctx2d, useCols } from '../util';
import { aberrationHandles, glowHandles, kaleidoHandles, vignetteHandles, warpHandles } from '../handles';

/* ============================== utilitários de pós-processo ============================== */

/** Amostra RGBA bilinear (interpola em alfa pré-multiplicado, devolve não pré-multiplicado). Coordenadas fora → clamp. */
function sampleRGBA(d: Uint8ClampedArray, w: number, h: number, x: number, y: number, out: Float32Array) {
  x = x < 0 ? 0 : x > w - 1 ? w - 1 : x;
  y = y < 0 ? 0 : y > h - 1 ? h - 1 : y;
  const x0 = x | 0,
    y0 = y | 0,
    x1 = x0 + 1 < w ? x0 + 1 : x0,
    y1 = y0 + 1 < h ? y0 + 1 : y0;
  const fx = x - x0,
    fy = y - y0;
  const i00 = (y0 * w + x0) * 4,
    i10 = (y0 * w + x1) * 4,
    i01 = (y1 * w + x0) * 4,
    i11 = (y1 * w + x1) * 4;
  const w00 = (1 - fx) * (1 - fy),
    w10 = fx * (1 - fy),
    w01 = (1 - fx) * fy,
    w11 = fx * fy;
  // caminho rápido: os 4 vizinhos opacos (o caso comum) não precisam de pesos de alfa
  if (d[i00 + 3] + d[i10 + 3] + d[i01 + 3] + d[i11 + 3] === 1020) {
    out[0] = d[i00] * w00 + d[i10] * w10 + d[i01] * w01 + d[i11] * w11;
    out[1] = d[i00 + 1] * w00 + d[i10 + 1] * w10 + d[i01 + 1] * w01 + d[i11 + 1] * w11;
    out[2] = d[i00 + 2] * w00 + d[i10 + 2] * w10 + d[i01 + 2] * w01 + d[i11 + 2] * w11;
    out[3] = 255;
    return;
  }
  const a00 = d[i00 + 3] * w00,
    a10 = d[i10 + 3] * w10,
    a01 = d[i01 + 3] * w01,
    a11 = d[i11 + 3] * w11;
  const a = a00 + a10 + a01 + a11;
  out[3] = a;
  if (a <= 1e-3) {
    out[0] = out[1] = out[2] = 0;
    return;
  }
  for (let c = 0; c < 3; c++) out[c] = (d[i00 + c] * a00 + d[i10 + c] * a10 + d[i01 + c] * a01 + d[i11 + c] * a11) / a;
}

/** Mapeamento inverso genérico: para cada pixel de saída pede-se a posição de origem. */
function remap(ctx: Ctx, w: number, h: number, map: (x: number, y: number, o: Float32Array) => void) {
  const src = ctx.getImageData(0, 0, w, h);
  const sd = src.data;
  const out = ctx.createImageData(w, h);
  const od = out.data;
  const t = new Float32Array(4);
  const P = new Float32Array(2);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      map(x, y, P as any);
      sampleRGBA(sd, w, h, P[0], P[1], t);
      const o = (y * w + x) * 4;
      od[o] = t[0];
      od[o + 1] = t[1];
      od[o + 2] = t[2];
      od[o + 3] = t[3];
    }
  ctx.putImageData(out, 0, 0);
}

const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/* ============================== ABERRAÇÃO CROMÁTICA ============================== */
const drawAberration: DrawFn = (ctx, w, h, L, S) => {
  const p = L.p;
  const amt = p.amount * S;
  if (amt < 0.05) return;
  const src = ctx.getImageData(0, 0, w, h);
  const sd = src.data;
  const out = ctx.createImageData(w, h);
  const od = out.data;
  const taps = p.smooth ? 7 : 3;
  const radial = p.mode === 'radial';
  const ang = (p.angle * Math.PI) / 180;
  const lx = Math.cos(ang),
    ly = Math.sin(ang);
  const cx = w / 2 + p.cx * S,
    cy = h / 2 + p.cy * S;
  const R0 = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy));
  const clear = p.clear;
  // pesos espectrais por tap: vermelho de um lado, azul do outro, verde no meio
  const T: number[] = [],
    WR: number[] = [],
    WG: number[] = [],
    WB: number[] = [];
  let sr = 0,
    sg = 0,
    sb = 0;
  for (let i = 0; i < taps; i++) {
    const t = (i / (taps - 1)) * 2 - 1;
    T.push(t);
    const wr = Math.max(0, t) + (taps === 3 ? 0 : 0.0),
      wb = Math.max(0, -t),
      wg = 1 - Math.abs(t);
    WR.push(wr);
    WG.push(wg);
    WB.push(wb);
    sr += wr;
    sg += wg;
    sb += wb;
  }
  const t4 = new Float32Array(4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let dx: number, dy: number, k: number;
      if (radial) {
        const rx = x - cx,
          ry = y - cy;
        const r = Math.sqrt(rx * rx + ry * ry) || 1;
        k = smoothstep(clear, 1, r / R0);
        // dentro do «centro limpo» não há deslocamento: copia o píxel
        if (k <= 0) {
          const o = (y * w + x) * 4;
          od[o] = sd[o]; od[o + 1] = sd[o + 1]; od[o + 2] = sd[o + 2]; od[o + 3] = sd[o + 3];
          continue;
        }
        dx = (rx / r) * amt * k;
        dy = (ry / r) * amt * k;
      } else {
        dx = lx * amt;
        dy = ly * amt;
      }
      let pr = 0,
        pg = 0,
        pb = 0,
        ar = 0,
        ag = 0,
        ab = 0;
      for (let i = 0; i < taps; i++) {
        sampleRGBA(sd, w, h, x + dx * T[i], y + dy * T[i], t4);
        const a = t4[3] / 255;
        if (WR[i]) {
          pr += WR[i] * t4[0] * a;
          ar += WR[i] * a;
        }
        if (WG[i]) {
          pg += WG[i] * t4[1] * a;
          ag += WG[i] * a;
        }
        if (WB[i]) {
          pb += WB[i] * t4[2] * a;
          ab += WB[i] * a;
        }
      }
      const aR = ar / sr,
        aG = ag / sg,
        aB = ab / sb;
      const A = Math.max(aR, aG, aB);
      const o = (y * w + x) * 4;
      if (A <= 1e-4) {
        od[o + 3] = 0;
        continue;
      }
      od[o] = pr / sr / A;
      od[o + 1] = pg / sg / A;
      od[o + 2] = pb / sb / A;
      od[o + 3] = A * 255;
    }
  ctx.putImageData(out, 0, 0);
};

export const aberration: LayerTypeDef = {
  id: 'aberration',
  handles: aberrationHandles,
  name: 'Aberração cromática',
  blurb: 'Separa os canais RGB, como uma lente barata. Dá logo cara de analógico.',
  post: true,
  noColors: true,
  draw: drawAberration,
  params: [
    ...group(
      'Lente',
      SEL(
        'mode',
        'Tipo',
        [
          ['radial', 'Radial'],
          ['linear', 'Linear'],
        ],
        'radial',
      ),
      R('amount', 'Intensidade', 0, 0.05, 0.0005, 0.008),
      R('angle', 'Ângulo', 0, 360, 1, 0, '°'),
      R('clear', 'Centro limpo', 0, 0.9, 0.01, 0.15),
      CHK('smooth', 'Espetro suave', true),
    ),
    ...group('Centro', R('cx', 'Centro X', -0.5, 0.5, 0.01, 0), R('cy', 'Centro Y', -0.5, 0.5, 0.01, 0)),
  ],
};

/* ============================== COR / GAMMA ============================== */
const drawGrade: DrawFn = (ctx, w, h, L) => {
  const p = L.p;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const ev = Math.pow(2, p.exposure);
  const mult = [1 + 0.28 * p.temp + 0.0 * p.tint, 1 - 0.18 * p.tint, 1 - 0.28 * p.temp];
  const lut = [new Uint8ClampedArray(256), new Uint8ClampedArray(256), new Uint8ClampedArray(256)];
  for (let c = 0; c < 3; c++)
    for (let i = 0; i < 256; i++) {
      let v = (i / 255) * mult[c] * ev;
      v = Math.pow(clamp(v, 0, 4), 1 / p.gamma);
      v = (v - 0.5) * p.contrast + 0.5;
      v = p.fade + v * (1 - p.fade);
      lut[c][i] = clamp(v, 0, 1) * 255;
    }
  // matriz de saturação + rotação de matiz (mantém a luminância)
  const hue = (p.hue * Math.PI) / 180,
    cs = Math.cos(hue),
    sn = Math.sin(hue),
    s = p.sat;
  const lr = 0.213,
    lg = 0.715,
    lb = 0.072;
  const m = [
    lr + cs * (1 - lr) - sn * lr, lg - cs * lg - sn * lg, lb - cs * lb + sn * (1 - lb),
    lr - cs * lr + sn * 0.143, lg + cs * (1 - lg) + sn * 0.14, lb - cs * lb - sn * 0.283,
    lr - cs * lr - sn * (1 - lr), lg - cs * lg + sn * lg, lb + cs * (1 - lb) + sn * lb,
  ];
  const noHue = Math.abs(p.hue) < 0.01;
  for (let o = 0; o < d.length; o += 4) {
    if (d[o + 3] === 0) continue;
    let r = lut[0][d[o]],
      g = lut[1][d[o + 1]],
      b = lut[2][d[o + 2]];
    if (!noHue) {
      const nr = m[0] * r + m[1] * g + m[2] * b,
        ng = m[3] * r + m[4] * g + m[5] * b,
        nb = m[6] * r + m[7] * g + m[8] * b;
      r = nr;
      g = ng;
      b = nb;
    }
    if (s !== 1) {
      const y = luma(r, g, b);
      r = y + (r - y) * s;
      g = y + (g - y) * s;
      b = y + (b - y) * s;
    }
    d[o] = r;
    d[o + 1] = g;
    d[o + 2] = b;
  }
  ctx.putImageData(img, 0, 0);
};

export const grade: LayerTypeDef = {
  id: 'grade',
  name: 'Cor e gamma',
  blurb: 'Exposição, gamma, contraste, saturação, matiz e temperatura.',
  post: true,
  noColors: true,
  draw: drawGrade,
  params: [
    ...group(
      'Luz',
      R('exposure', 'Exposição (EV)', -2.5, 2.5, 0.01, 0),
      R('gamma', 'Gamma', 0.3, 3, 0.01, 1),
      R('contrast', 'Contraste', 0.4, 2, 0.01, 1.12),
      R('fade', 'Pretos levantados', 0, 0.4, 0.005, 0),
    ),
    ...group(
      'Cor',
      R('sat', 'Saturação', 0, 2.5, 0.01, 1.2),
      R('hue', 'Matiz', -180, 180, 1, 0, '°'),
      R('temp', 'Temperatura', -1, 1, 0.01, 0),
      R('tint', 'Tinta (verde ↔ magenta)', -1, 1, 0.01, 0),
    ),
  ],
};

/* ============================== BLOOM / GLOW ============================== */
/** Lê o resultado de `src` e acrescenta o brilho em `dst` (o mesmo contexto no uso normal; um fundo preto para o PSD). */
const bloomPass = (src: Ctx, ctx: Ctx, w: number, h: number, L: Layer, S: number) => {
  const p = L.p;
  const img = src.getImageData(0, 0, w, h);
  const d = img.data;
  const th = p.threshold;
  for (let o = 0; o < d.length; o += 4) {
    const a = d[o + 3];
    if (!a) continue;
    const k = clamp((luma(d[o], d[o + 1], d[o + 2]) / 255 - th) / Math.max(0.02, 1 - th));
    d[o + 3] = a * k * k * (3 - 2 * k);
  }
  const glow = makeSurface(w, h);
  const gctx = ctx2d(glow);
  gctx.putImageData(img, 0, 0);
  blurFast(glow, w, h, p.radius * S);
  ctx.save();
  ctx.globalCompositeOperation = p.mode === 'add' ? 'lighter' : 'screen';
  let left = p.intensity;
  while (left > 0.001) {
    ctx.globalAlpha = Math.min(1, left);
    ctx.drawImage(glow as CanvasImageSource, 0, 0);
    left -= 1;
  }
  ctx.restore();
};
const drawBloom: DrawFn = (ctx, w, h, L, S) => bloomPass(ctx, ctx, w, h, L, S);

export const bloom: LayerTypeDef = {
  id: 'bloom',
  handles: glowHandles,
  name: 'Bloom',
  blurb: 'As zonas mais claras ganham um brilho suave à volta.',
  post: true,
  noColors: true,
  draw: drawBloom,
  layerMode: (L) => (L.p.mode === 'add' ? 'lighter' : 'screen'),
  layerize: (src, out, w, h, L, S) => bloomPass(src, out, w, h, L, S),
  params: group(
    'Brilho',
    R('threshold', 'Limiar', 0, 0.95, 0.01, 0.55),
    R('radius', 'Raio', 0.003, 0.12, 0.001, 0.03),
    R('intensity', 'Intensidade', 0, 3, 0.05, 1),
    SEL(
      'mode',
      'Modo',
      [
        ['screen', 'Screen'],
        ['add', 'Add'],
      ],
      'screen',
    ),
  ),
};

/* ============================== HALATION ==============================
 * Fenómeno real: a luz forte atravessa a emulsão, reflete na base do filme e volta a expô-la,
 * criando um halo avermelhado à volta das altas luzes. O vermelho (camada mais funda) espalha-se mais
 * do que o verde. Aqui: limiar das luzes → dois desfoques (largo e vermelho, estreito e laranja) → screen. */
const halationPass = (src: Ctx, ctx: Ctx, w: number, h: number, L: Layer, S: number) => {
  const p = L.p;
  const img = src.getImageData(0, 0, w, h);
  const d = img.data;
  const th = p.threshold;
  const wm = clamp(p.warmth);
  for (let o = 0; o < d.length; o += 4) {
    const a = d[o + 3];
    if (!a) continue;
    const k = clamp((luma(d[o], d[o + 1], d[o + 2]) / 255 - th) / Math.max(0.02, 1 - th));
    d[o + 3] = a * k * k * (3 - 2 * k);
    d[o] = d[o] + (255 - d[o]) * wm;
    d[o + 1] = d[o + 1] + (70 - d[o + 1]) * wm;
    d[o + 2] = d[o + 2] + (20 - d[o + 2]) * wm;
  }
  const wide = makeSurface(w, h);
  ctx2d(wide).putImageData(img, 0, 0);
  const core = makeSurface(w, h);
  ctx2d(core).drawImage(wide as CanvasImageSource, 0, 0);
  blurFast(wide, w, h, p.radius * S);
  blurFast(core, w, h, p.radius * S * 0.4);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = Math.min(1, p.intensity);
  ctx.drawImage(wide as CanvasImageSource, 0, 0);
  ctx.globalAlpha = Math.min(1, p.intensity * 0.6);
  ctx.drawImage(core as CanvasImageSource, 0, 0);
  ctx.restore();
};
const drawHalation: DrawFn = (ctx, w, h, L, S) => halationPass(ctx, ctx, w, h, L, S);

export const halation: LayerTypeDef = {
  id: 'halation',
  handles: glowHandles,
  name: 'Halation',
  blurb: 'O halo vermelho que a luz forte deixa na película.',
  post: true,
  noColors: true,
  draw: drawHalation,
  layerMode: () => 'screen',
  layerize: (src, out, w, h, L, S) => halationPass(src, out, w, h, L, S),
  params: group(
    'Halo',
    R('threshold', 'Limiar', 0.3, 0.95, 0.01, 0.62),
    R('radius', 'Espalhar', 0.005, 0.15, 0.001, 0.045),
    R('intensity', 'Intensidade', 0, 2, 0.05, 0.9),
    R('warmth', 'Vermelho', 0, 1, 0.01, 0.8),
  ),
};

/* ============================== VINHETA ============================== */
const paintVignette = (ctx: Ctx, w: number, h: number, L: Layer, op: GlobalCompositeOperation) => {
  const p = L.p;
  const big = Math.max(w, h);
  const ex = (1 - p.round) * (w / big) + p.round,
    ey = (1 - p.round) * (h / big) + p.round;
  const Rr = big * 0.7071;
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(ex, ey);
  const r0 = Rr * p.size,
    r1 = Rr * Math.min(1.6, p.size + p.soft + 0.01);
  const g = ctx.createRadialGradient(0, 0, r0, 0, 0, r1);
  const col = p.light ? '255,255,255' : '0,0,0';
  g.addColorStop(0, `rgba(${col},0)`);
  g.addColorStop(1, `rgba(${col},${p.amount})`);
  ctx.globalCompositeOperation = op;
  ctx.fillStyle = g;
  ctx.fillRect(-w / ex, -h / ey, (2 * w) / ex, (2 * h) / ey);
  ctx.restore();
};
const drawVignette: DrawFn = (ctx, w, h, L) => paintVignette(ctx, w, h, L, L.p.alpha ? 'destination-out' : 'source-atop');

export const vignette: LayerTypeDef = {
  id: 'vignette',
  handles: vignetteHandles,
  name: 'Vinheta',
  blurb: 'Escurece (ou clareia) os cantos para puxar o olhar para o centro.',
  post: true,
  noColors: true,
  draw: drawVignette,
  // como camada: um preto (ou branco) com alfa em degradé, em Normal. «Apagar o alfa» não tem equivalente.
  layerMode: (L) => (L.p.alpha ? null : 'source-over'),
  layerize: (_src, out, w, h, L) => {
    out.clearRect(0, 0, w, h);
    paintVignette(out, w, h, L, 'source-over');
  },
  params: group(
    'Vinheta',
    R('amount', 'Intensidade', 0, 1, 0.01, 0.55),
    R('size', 'Tamanho', 0, 1.2, 0.01, 0.5),
    R('soft', 'Suavidade', 0.02, 1.2, 0.01, 0.6),
    R('round', 'Arredondar', 0, 1, 0.01, 0.6),
    CHK('light', 'Clarear em vez de escurecer', false),
    CHK('alpha', 'Apagar o alfa (cantos transparentes)', false),
  ),
};

/* ============================== GLITCH ============================== */
const drawGlitch: DrawFn = (ctx, w, h, L, S) => {
  const p = L.p;
  const r = mulberry(L.seed);
  const src = ctx.getImageData(0, 0, w, h);
  const sd = src.data;
  const out = ctx.createImageData(w, h);
  out.data.set(sd);
  const od = out.data;
  const vert = !!p.vertical;
  const len = vert ? w : h; // eixo ao longo do qual se cortam as bandas
  const span = vert ? h : w; // eixo ao longo do qual se desloca
  const px = (i: number, j: number) => (vert ? (j * w + i) * 4 : (i * w + j) * 4);
  const n = Math.round(p.bands);
  for (let b = 0; b < n; b++) {
    if (r() > p.amount) continue;
    const start = Math.floor(r() * len);
    const bh = Math.max(1, Math.floor((0.004 + Math.pow(r(), 2.2) * p.height) * len));
    const shift = Math.round((r() * 2 - 1) * p.shift * span);
    const split = Math.round((r() * 2 - 1) * p.split * S);
    for (let i = start; i < Math.min(len, start + bh); i++)
      for (let j = 0; j < span; j++) {
        const sj = (((j - shift) % span) + span) % span;
        const jr = (((sj - split) % span) + span) % span,
          jb = (((sj + split) % span) + span) % span;
        const o = px(i, j),
          a = px(i, jr),
          g = px(i, sj),
          c = px(i, jb);
        const A = Math.max(sd[a + 3], sd[g + 3], sd[c + 3]);
        od[o] = sd[a];
        od[o + 1] = sd[g + 1];
        od[o + 2] = sd[c + 2];
        od[o + 3] = A;
      }
  }
  ctx.putImageData(out, 0, 0);
};

export const glitch: LayerTypeDef = {
  id: 'glitch',
  name: 'Glitch',
  blurb: 'Faixas deslocadas e canais separados, como um sinal corrompido.',
  post: true,
  noColors: true,
  draw: drawGlitch,
  params: group(
    'Glitch',
    R('bands', 'Nº de faixas', 1, 80, 1, 22),
    R('amount', 'Probabilidade', 0, 1, 0.01, 0.7),
    R('shift', 'Deslocamento', 0, 0.3, 0.005, 0.07),
    R('split', 'Separação RGB', 0, 0.03, 0.0005, 0.006),
    R('height', 'Altura das faixas', 0.005, 0.2, 0.005, 0.05),
    CHK('vertical', 'Vertical', false),
  ),
};

/* ============================== GRADIENT MAP ============================== */
const drawGradMap: DrawFn = (ctx, w, h, L) => {
  const p = L.p;
  const lut = makeLUT(useCols(L), 1024);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const lv = Math.round(p.levels);
  const keep = p.keep;
  for (let o = 0; o < d.length; o += 4) {
    if (d[o + 3] === 0) continue;
    let t = luma(d[o], d[o + 1], d[o + 2]) / 255;
    t = clamp((t - 0.5) * p.contrast + 0.5 + p.shift);
    if (p.invert) t = 1 - t;
    if (lv >= 2) t = Math.round(t * (lv - 1)) / (lv - 1);
    const i = ((t * 1023) | 0) * 3;
    d[o] += (lut[i] - d[o]) * (1 - keep);
    d[o + 1] += (lut[i + 1] - d[o + 1]) * (1 - keep);
    d[o + 2] += (lut[i + 2] - d[o + 2]) * (1 - keep);
  }
  ctx.putImageData(img, 0, 0);
};

export const gradmap: LayerTypeDef = {
  id: 'gradmap',
  name: 'Mapa de gradiente',
  blurb: 'Recolore tudo pela luminosidade usando a tua paleta (duotone, posterize).',
  post: true,
  draw: drawGradMap,
  params: [
    ...group('Cores', NC),
    ...group(
      'Mapa',
      R('contrast', 'Contraste', 0.4, 2.5, 0.01, 1),
      R('shift', 'Deslocar tons', -0.5, 0.5, 0.01, 0),
      R('levels', 'Posterizar (níveis)', 0, 12, 1, 0),
      R('keep', 'Manter cor original', 0, 1, 0.01, 0),
      CHK('invert', 'Inverter', false),
    ),
  ],
};

/* ============================== WARP ============================== */
const drawWarp: DrawFn = (ctx, w, h, L, S) => {
  const p = L.p;
  const cx = w / 2 + p.cx * S,
    cy = h / 2 + p.cy * S;
  const amt = p.amount;
  const sc = p.scale;
  const type = p.type as string;
  const ang = (p.angle * Math.PI) / 180;
  const ca = Math.cos(ang),
    sa = Math.sin(ang);
  const noise = type === 'flow' ? makeNoise(L.seed) : null;
  remap(ctx, w, h, (x, y, o) => {
    const dx = (x - cx) / S,
      dy = (y - cy) / S;
    let sx = x,
      sy = y;
    if (type === 'swirl') {
      const r = Math.hypot(dx, dy);
      const a = amt * 6 * Math.exp(-r * r * 6 * sc);
      const c = Math.cos(a),
        s = Math.sin(a);
      sx = cx + (dx * c - dy * s) * S;
      sy = cy + (dx * s + dy * c) * S;
    } else if (type === 'ripple') {
      const r = Math.hypot(dx, dy) || 1e-6;
      const rr = r + amt * 0.05 * Math.sin(r * 22 * sc);
      sx = cx + (dx / r) * rr * S;
      sy = cy + (dy / r) * rr * S;
    } else if (type === 'bulge') {
      const r = Math.hypot(dx, dy) || 1e-6;
      const k = Math.exp(-amt * 1.2 * Math.exp(-r * r * 3 * sc));
      sx = cx + dx * k * S;
      sy = cy + dy * k * S;
    } else if (type === 'wave') {
      const u = dx * ca + dy * sa,
        v = -dx * sa + dy * ca;
      const off = Math.sin(v * 14 * sc) * amt * 0.06;
      sx = x + (ca * off) * S;
      sy = y + (sa * off) * S;
      void u;
    } else if (noise) {
      const u = (x / S) * 2.2 * sc,
        v = (y / S) * 2.2 * sc;
      sx = x + (noise.fbm(u, v, 3) - 0.5) * amt * 0.5 * S;
      sy = y + (noise.fbm(u + 7.3, v + 3.1, 3) - 0.5) * amt * 0.5 * S;
    }
    o[0] = sx;
    o[1] = sy;
  });
};

export const warp: LayerTypeDef = {
  id: 'warp',
  handles: warpHandles,
  name: 'Distorção',
  blurb: 'Turbilhão, ondulação, lente ou fluxo orgânico: derrete tudo o que está por baixo.',
  post: true,
  noColors: true,
  draw: drawWarp,
  params: [
    ...group(
      'Distorção',
      SEL(
        'type',
        'Tipo',
        [
          ['swirl', 'Turbilhão'],
          ['flow', 'Fluxo orgânico'],
          ['ripple', 'Ondulação'],
          ['wave', 'Onda'],
          ['bulge', 'Lente'],
        ],
        'swirl',
      ),
      R('amount', 'Intensidade', -1.5, 1.5, 0.01, 0.5),
      R('scale', 'Escala', 0.2, 4, 0.05, 1),
      R('angle', 'Ângulo (onda)', 0, 360, 1, 0, '°'),
    ),
    ...group('Centro', R('cx', 'Centro X', -0.5, 0.5, 0.01, 0), R('cy', 'Centro Y', -0.5, 0.5, 0.01, 0)),
  ],
};

/* ============================== CALEIDOSCÓPIO ============================== */
const drawKaleido: DrawFn = (ctx, w, h, L, S) => {
  const p = L.p;
  const cx = w / 2 + p.cx * S,
    cy = h / 2 + p.cy * S;
  const n = Math.round(p.segments);
  const seg = TAU / n;
  const rot = (p.rotation * Math.PI) / 180;
  const z = 1 / p.zoom;
  const mx = w / 2,
    my = h / 2;
  remap(ctx, w, h, (x, y, o) => {
    const dx = x - cx,
      dy = y - cy;
    const r = Math.hypot(dx, dy);
    let a = Math.atan2(dy, dx) - rot;
    a = ((a % seg) + seg) % seg;
    if (p.mirror && a > seg / 2) a = seg - a;
    a += rot + p.twist * (r / S);
    o[0] = mx + p.ox * S + Math.cos(a) * r * z;
    o[1] = my + p.oy * S + Math.sin(a) * r * z;
  });
};

export const kaleido: LayerTypeDef = {
  id: 'kaleido',
  handles: kaleidoHandles,
  name: 'Caleidoscópio',
  blurb: 'Espelha uma fatia da imagem à volta de um centro. Mandalas num clique.',
  post: true,
  noColors: true,
  draw: drawKaleido,
  params: [
    ...group(
      'Espelho',
      R('segments', 'Segmentos', 2, 24, 1, 6),
      R('rotation', 'Rotação', 0, 360, 1, 0, '°'),
      R('zoom', 'Zoom', 0.3, 4, 0.01, 1),
      R('twist', 'Torção', -3, 3, 0.01, 0),
      CHK('mirror', 'Espelhar fatias', true),
    ),
    ...group(
      'Posição',
      R('cx', 'Centro X', -0.5, 0.5, 0.01, 0),
      R('cy', 'Centro Y', -0.5, 0.5, 0.01, 0),
      R('ox', 'Origem X', -0.5, 0.5, 0.01, 0),
      R('oy', 'Origem Y', -0.5, 0.5, 0.01, 0),
    ),
  ],
};
