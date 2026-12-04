import { blurFloatFast, blurImageData } from '../blur';
import { CHK, group, NC, R, SEL } from '../controls';
import type { Ctx, DrawFn, Layer, LayerTypeDef } from '../types';
import {
  clamp,
  ctx2d,
  lerp,
  makeLUT,
  makeSurface,
  mulberry,
  palAt,
  rgb,
  rgba,
  smoothstep,
  TAU,
  useCols,
} from '../util';

interface Pt {
  x: number;
  y: number;
}

function closedPath(ctx: Ctx, pts: Pt[]) {
  const n = pts.length;
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n],
      p1 = pts[i],
      p2 = pts[(i + 1) % n],
      p3 = pts[(i + 2) % n];
    ctx.bezierCurveTo(
      p1.x + (p2.x - p0.x) / 6,
      p1.y + (p2.y - p0.y) / 6,
      p2.x - (p3.x - p1.x) / 6,
      p2.y - (p3.y - p1.y) / 6,
      p2.x,
      p2.y,
    );
  }
  ctx.closePath();
}

interface Blob {
  x: number;
  y: number;
  r: number;
  pts: Pt[];
  c1: string;
  c2: string;
}

/** Gera a geometria das blobs. Deterministico por semente; partilhado por "Blobs" e "Chrome". */
function makeBlobs(w: number, h: number, L: Layer, S: number): Blob[] {
  const p = L.p;
  const rnd = mulberry(L.seed);
  const cols = useCols(L);
  const out: Blob[] = [];
  for (let b = 0; b < p.count; b++) {
    const r = lerp(p.minSize, p.maxSize, rnd()) * S;
    const x = w * (0.5 + (rnd() - 0.5) * p.spread);
    const y = h * (0.5 + (rnd() - 0.5) * p.spread);
    const n = Math.round(p.points);
    const rot = rnd() * TAU;
    const pts: Pt[] = [];
    for (let k = 0; k < n; k++) {
      const a = rot + (k / n) * TAU;
      const rr = r * (1 + (rnd() - 0.5) * 2 * p.wobble);
      pts.push({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr });
    }
    out.push({
      x,
      y,
      r,
      pts,
      c1: cols[Math.floor(rnd() * cols.length)],
      c2: cols[Math.floor(rnd() * cols.length)],
    });
  }
  return out;
}

/** Aplica um limiar suave ao alfa (blur + limiar = "goo"). Devolve ImageData. */
function gooThreshold(img: ImageData, sigma: number, thr: number) {
  blurImageData(img, sigma);
  const d = img.data;
  for (let i = 3; i < d.length; i += 4) {
    const v = clamp((d[i] / 255 - (thr - 0.035)) / 0.07);
    d[i] = v * v * (3 - 2 * v) * 255;
  }
}

/* ============================== BLOBS ============================== */
const drawBlobs: DrawFn = (ctx, w, h, L, S) => {
  const p = L.p;
  const blobs = makeBlobs(w, h, L, S);
  const tmp = p.goo ? makeSurface(w, h) : null;
  const c = tmp ? ctx2d(tmp) : ctx;
  c.lineJoin = 'round';

  for (const b of blobs) {
    if (p.mode === 'fill') {
      let fs: string | CanvasGradient = b.c1;
      if (p.fillStyle === 'linear') {
        const g = c.createLinearGradient(b.x - b.r, b.y - b.r, b.x + b.r, b.y + b.r);
        g.addColorStop(0, b.c1);
        g.addColorStop(1, b.c2);
        fs = g;
      } else if (p.fillStyle === 'soft') {
        const g = c.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r * (1 + p.wobble));
        g.addColorStop(0, rgba(rgb(b.c1), 1));
        g.addColorStop(1, rgba(rgb(b.c2), 0));
        fs = g;
      }
      c.fillStyle = fs;
      c.beginPath();
      closedPath(c, b.pts);
      c.fill();
    } else {
      c.lineWidth = Math.max(0.5, (p.lineWidth * S) / 1000);
      const rings = p.mode === 'contours' ? Math.round(p.rings) : 1;
      for (let q = 0; q < rings; q++) {
        const sc = 1 - q / rings;
        c.strokeStyle = rgba(palAt([b.c1, b.c2], rings > 1 ? q / (rings - 1) : 0));
        c.beginPath();
        closedPath(c, b.pts.map((pt) => ({ x: b.x + (pt.x - b.x) * sc, y: b.y + (pt.y - b.y) * sc })));
        c.stroke();
      }
    }
  }

  if (tmp) {
    const tctx = ctx2d(tmp);
    const img = tctx.getImageData(0, 0, w, h);
    gooThreshold(img, (p.gooBlur * S) / 1000, p.gooThreshold);
    tctx.putImageData(img, 0, 0);
    ctx.drawImage(tmp as CanvasImageSource, 0, 0);
  }
};

const blobShape = (defCount: number) =>
  group(
    'Forma',
    R('count', 'Quantidade', 1, 40, 1, defCount),
    R('minSize', 'Tamanho mín.', 0.02, 0.6, 0.01, 0.08),
    R('maxSize', 'Tamanho máx.', 0.02, 0.8, 0.01, 0.28),
    R('spread', 'Dispersão', 0, 1.4, 0.01, 0.8),
    R('points', 'Complexidade', 3, 14, 1, 7),
    R('wobble', 'Irregularidade', 0, 0.8, 0.01, 0.35),
  );

export const blobs: LayerTypeDef = {
  id: 'blobs',
  name: 'Blobs',
  blurb: 'Formas orgânicas, com goo opcional para as fundir.',
  draw: drawBlobs,
  params: [
    ...group(
      'Estilo',
      SEL(
        'mode',
        'Modo',
        [
          ['fill', 'Cheio'],
          ['outline', 'Contorno'],
          ['contours', 'Concêntrico'],
        ],
        'fill',
      ),
      SEL(
        'fillStyle',
        'Preenchimento',
        [
          ['solid', 'Sólido'],
          ['linear', 'Gradiente'],
          ['soft', 'Orbe suave'],
        ],
        'linear',
      ),
      R('lineWidth', 'Linha', 0.5, 30, 0.5, 3),
      R('rings', 'Anéis', 2, 20, 1, 8),
    ),
    ...blobShape(8),
    ...group(
      'Goo',
      CHK('goo', 'Fundir blobs', false),
      R('gooBlur', 'Suavidade', 4, 90, 1, 36),
      R('gooThreshold', 'Limiar', 0.2, 0.8, 0.01, 0.5),
    ),
    ...group('Cor', NC),
  ],
};

/* ============================== CHROME ============================== */
/**
 * Blobs "líquidas": o contorno vem de blur+limiar (goo), a altura de um segundo blur maior,
 * e a cor vem de refletir a direção da vista num mapa de ambiente feito com a paleta.
 */
const drawChrome: DrawFn = (ctx, w, h, L, S) => {
  const p = L.p;
  const blobs = makeBlobs(w, h, L, S);
  const mask = makeSurface(w, h);
  const mctx = ctx2d(mask);
  mctx.fillStyle = '#fff';
  for (const b of blobs) {
    mctx.beginPath();
    closedPath(mctx, b.pts);
    mctx.fill();
  }
  const N = w * h;
  const raw = mctx.getImageData(0, 0, w, h).data;
  // máscara em float: blur + limiar suave dá o contorno fundido ("goo")
  const m = new Float32Array(N);
  for (let i = 0; i < N; i++) m[i] = raw[i * 4 + 3] / 255;
  blurFloatFast(m, w, h, (p.merge * S) / 1000);
  for (let i = 0; i < N; i++) m[i] = smoothstep(0.465, 0.535, m[i]);

  // altura = a máscara desfocada em 3 escalas: dá uma cúpula suave em vez de um planalto plano
  const inflate = Math.max(1, (p.inflate * S) / 1000);
  const H = new Float32Array(N);
  for (const [mul, wt] of [[1, 0.5], [2.4, 0.3], [6, 0.2]] as const) {
    const t = Float32Array.from(m);
    blurFloatFast(t, w, h, inflate * mul);
    for (let i = 0; i < N; i++) H[i] += t[i] * wt;
  }

  const lut = makeLUT(useCols(L), 512);
  const out = ctx.createImageData(w, h);
  const o = out.data;
  const ks = p.bump * inflate * 2;
  const LX = -0.45,
    LY = -0.55,
    LZ = 0.7;
  const ll = Math.hypot(LX, LY, LZ);
  for (let y = 0; y < h; y++) {
    const ym = Math.max(0, y - 1) * w,
      yp = Math.min(h - 1, y + 1) * w,
      yc = y * w;
    for (let x = 0; x < w; x++) {
      const i = yc + x;
      const a = m[i];
      if (a <= 0.003) continue;
      const xm = Math.max(0, x - 1),
        xp = Math.min(w - 1, x + 1);
      const nx = (H[yc + xm] - H[yc + xp]) * 0.5 * ks;
      const ny = (H[ym + x] - H[yp + x]) * 0.5 * ks;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const Nx = nx * inv,
        Ny = ny * inv,
        Nz = inv;
      const rx = 2 * Nz * Nx,
        ry = 2 * Nz * Ny,
        rz = 2 * Nz * Nz - 1;
      const t = clamp(0.5 - 0.5 * ry - 0.12 * rx);
      const hor = Math.exp(-(((t - 0.5) / 0.07) ** 2)) * p.horizon;
      let k = Math.min(511, (t * 511) | 0) * 3;
      let r = lut[k],
        g = lut[k + 1],
        b = lut[k + 2];
      const dark = 1 - hor * 0.85;
      r *= dark;
      g *= dark;
      b *= dark;
      const fres = Math.pow(1 - Nz, 2) * p.fresnel;
      const spec = Math.pow(Math.max(0, (rx * LX + ry * LY + rz * LZ) / ll), 28) * p.shine * 255;
      r = r + fres * (255 - r) + spec;
      g = g + fres * (255 - g) + spec;
      b = b + fres * (255 - b) + spec;
      k = i * 4;
      o[k] = r;
      o[k + 1] = g;
      o[k + 2] = b;
      o[k + 3] = smoothstep(0, 1, a) * 255;
    }
  }
  ctx.putImageData(out, 0, 0);
};

export const chrome: LayerTypeDef = {
  id: 'chrome',
  name: 'Chrome líquido',
  blurb: 'Blobs metálicas com reflexos, tipo mercúrio.',
  draw: drawChrome,
  params: [
    ...blobShape(6),
    ...group(
      'Material',
      R('merge', 'Fundir', 4, 90, 1, 30),
      R('inflate', 'Volume', 4, 140, 1, 40),
      R('bump', 'Relevo', 0.3, 6, 0.05, 2.2),
      R('horizon', 'Horizonte escuro', 0, 1, 0.01, 0.75),
      R('shine', 'Brilho', 0, 1.5, 0.01, 0.6),
      R('fresnel', 'Contorno claro', 0, 1, 0.01, 0.25),
    ),
    ...group('Cor (mapa de ambiente)', NC),
  ],
};
