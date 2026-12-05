import { fieldHandles } from '../handles';
import { CHK, fieldControls, group, NC, R, SEL } from '../controls';
import type { Ctx, DrawFn, Layer, LayerTypeDef, Params } from '../types';
import { clamp, hash2, makeNoise, palAt, rgb, rgba, TAU, useCols, type Noise } from '../util';

/** Campo escalar [0,1] sobre coordenadas centradas em unidades de S. */
export function makeField(p: Params, noise: Noise) {
  const ang = (p.fAngle * Math.PI) / 180,
    ca = Math.cos(ang),
    sa = Math.sin(ang),
    sc = p.fScale;
  return (x: number, y: number) => {
    x -= p.fX;
    y -= p.fY;
    let v: number;
    switch (p.field) {
      case 'linear':
        v = (x * ca + y * sa) * sc + 0.5;
        break;
      case 'radial':
        v = 1 - Math.hypot(x, y) * sc * 1.4;
        break;
      case 'ring':
        v = 0.5 + 0.5 * Math.sin(Math.hypot(x, y) * sc * 14);
        break;
      case 'wave':
        v = 0.5 + 0.5 * Math.sin((x * ca + y * sa) * sc * 14 + Math.sin((-x * sa + y * ca) * sc * 7) * 1.6);
        break;
      case 'spiral':
        v = 0.5 + 0.5 * Math.sin(Math.atan2(y, x) * 3 + Math.hypot(x, y) * sc * 16);
        break;
      case 'noise':
        v = clamp((noise.fbm(x * sc * 3 + 10, y * sc * 3 + 10, 4) - 0.5) * 1.8 + 0.5);
        break;
      default:
        v = 1;
    }
    v = clamp(v);
    if (p.fInvert) v = 1 - v;
    return clamp((v - 0.5) * p.fContrast + 0.5);
  };
}

function addShape(ctx: Ctx, x: number, y: number, r: number, shape: string, ca: number, sa: number, sp: number) {
  const poly = (pts: [number, number][]) => {
    pts.forEach(([a, b], i) => {
      const X = x + a * ca - b * sa,
        Y = y + a * sa + b * ca;
      if (i) ctx.lineTo(X, Y);
      else ctx.moveTo(X, Y);
    });
    ctx.closePath();
  };
  switch (shape) {
    case 'square':
      poly([[-r, -r], [r, -r], [r, r], [-r, r]]);
      break;
    case 'diamond': {
      const d = r * 1.35;
      poly([[0, -d], [d, 0], [0, d], [-d, 0]]);
      break;
    }
    case 'cross': {
      const t = r * 0.36;
      poly([[-r, -t], [r, -t], [r, t], [-r, t]]);
      poly([[-t, -r], [t, -r], [t, r], [-t, r]]);
      break;
    }
    case 'line': {
      const l = sp * 0.52;
      poly([[-l, -r], [l, -r], [l, r], [-l, r]]);
      break;
    }
    default:
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, TAU);
  }
}

function drawDots(ctx: Ctx, w: number, h: number, L: Layer, S: number, mode: 'halftone' | 'dotmatrix') {
  const p = L.p;
  const noise = makeNoise(L.seed + 7);
  const field = makeField(p, noise);
  const cols = useCols(L);
  const sp = Math.max(3, (p.spacing * S) / 1000);
  const rowH = p.hex ? sp * 0.866 : sp;
  const ga = (p.gridAngle * Math.PI) / 180,
    cg = Math.cos(ga),
    sg = Math.sin(ga);
  const cx = w / 2,
    cy = h / 2;
  const diag = Math.hypot(w, h);
  const nI = Math.ceil(diag / sp / 2) + 2,
    nJ = Math.ceil(diag / rowH / 2) + 2;
  const shape = p.shape as string;
  const last = rgb(cols[cols.length - 1]);
  let cur: string | null = null;
  let count = 0;
  const flush = () => {
    if (count) ctx.fill();
    ctx.beginPath();
    count = 0;
  };
  ctx.beginPath();
  for (let j = -nJ; j <= nJ; j++)
    for (let i = -nI; i <= nI; i++) {
      let gx = i * sp + (p.hex && j & 1 ? sp / 2 : 0),
        gy = j * rowH;
      if (p.jitter > 0) {
        gx += (hash2(i, j, L.seed + 1) - 0.5) * p.jitter * sp * 2;
        gy += (hash2(i, j, L.seed + 2) - 0.5) * p.jitter * sp * 2;
      }
      const x = cx + gx * cg - gy * sg,
        y = cy + gx * sg + gy * cg;
      if (x < -sp || y < -sp || x > w + sp || y > h + sp) continue;
      const v = field((x - cx) / S, (y - cy) / S);
      let r: number;
      let col: ArrayLike<number>;
      let alpha = 1;
      const pick = () => rgb(cols[Math.floor(hash2(i, j, L.seed + 3) * cols.length)]);
      if (mode === 'halftone') {
        r = sp * 0.5 * p.maxSize * (shape === 'line' ? v : Math.sqrt(v));
        if (r < 0.35) continue;
        col = p.colorMode === 'field' ? palAt(cols, v) : p.colorMode === 'random' ? pick() : last;
      } else {
        const lvl = Math.round(v * p.levels) / p.levels;
        r = sp * 0.5 * p.dotSize;
        if (lvl <= 0) {
          if (p.offAlpha <= 0) continue;
          alpha = p.offAlpha;
        }
        col = p.colorMode === 'field' ? palAt(cols, lvl) : p.colorMode === 'random' ? pick() : last;
      }
      const style = rgba(col, alpha);
      if (shape === 'ring') {
        ctx.beginPath();
        addShape(ctx, x, y, r, shape, cg, sg, sp);
        ctx.strokeStyle = style;
        ctx.lineWidth = Math.max(0.5, r * 0.35);
        ctx.stroke();
        continue;
      }
      if (style !== cur || count > 3000) {
        flush();
        ctx.fillStyle = style;
        cur = style;
      }
      addShape(ctx, x, y, r, shape, cg, sg, sp);
      count++;
    }
  flush();
}

const grid = (def: { spacing: number; angle: number }) =>
  group(
    'Grelha',
    R('spacing', 'Espaçamento', 3, 60, 0.5, def.spacing),
    R('gridAngle', 'Ângulo', 0, 90, 1, def.angle, '°'),
    CHK('hex', 'Hexagonal', false),
    R('jitter', 'Tremor', 0, 0.5, 0.01, 0),
  );

const draw = (mode: 'halftone' | 'dotmatrix'): DrawFn => (ctx, w, h, L, S) => drawDots(ctx, w, h, L, S, mode);

export const dotmatrix: LayerTypeDef = {
  id: 'dotmatrix',
  handles: fieldHandles,
  name: 'Dot matrix',
  blurb: 'Pontos em níveis, como um ecrã LED.',
  draw: draw('dotmatrix'),
  params: [
    ...grid({ spacing: 16, angle: 0 }),
    ...group(
      'Ponto',
      SEL(
        'shape',
        'Forma',
        [
          ['circle', 'Círculo'],
          ['square', 'Quadrado'],
          ['diamond', 'Losango'],
          ['cross', 'Cruz'],
          ['ring', 'Anel'],
        ],
        'circle',
      ),
      R('dotSize', 'Tamanho', 0.2, 1.2, 0.01, 0.7),
      R('levels', 'Níveis', 2, 8, 1, 4),
      R('offAlpha', 'Pontos apagados', 0, 0.5, 0.01, 0.12),
      SEL(
        'colorMode',
        'Cor',
        [
          ['field', 'Intensidade'],
          ['solid', 'Única'],
          ['random', 'Aleatória'],
        ],
        'field',
      ),
    ),
    ...fieldControls('wave'),
    ...group('Cor', NC),
  ],
};

export const halftone: LayerTypeDef = {
  id: 'halftone',
  handles: fieldHandles,
  name: 'Halftone',
  blurb: 'Meios-tons clássicos de impressão, em várias formas.',
  draw: draw('halftone'),
  params: [
    ...grid({ spacing: 14, angle: 45 }),
    ...group(
      'Ponto',
      SEL(
        'shape',
        'Forma',
        [
          ['circle', 'Círculo'],
          ['square', 'Quadrado'],
          ['diamond', 'Losango'],
          ['cross', 'Cruz'],
          ['ring', 'Anel'],
          ['line', 'Linha'],
        ],
        'circle',
      ),
      R('maxSize', 'Tamanho máx.', 0.3, 1.8, 0.01, 1.05),
      SEL(
        'colorMode',
        'Cor',
        [
          ['solid', 'Única'],
          ['field', 'Intensidade'],
          ['random', 'Aleatória'],
        ],
        'solid',
      ),
    ),
    ...fieldControls('radial'),
    ...group('Cor', NC),
  ],
};
