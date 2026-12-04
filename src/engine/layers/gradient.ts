import { CHK, group, NC, R, SEL } from '../controls';
import type { DrawFn, LayerTypeDef } from '../types';
import { mulberry, rgb, rgba, useCols } from '../util';
import { gradientHandles } from '../handles';

const draw: DrawFn = (ctx, w, h, L, S) => {
  const p = L.p;
  const cols = useCols(L);
  const n = cols.length;
  const rnd = mulberry(L.seed);
  const stops = p.reverse ? cols.slice().reverse() : cols;

  if (p.kind === 'mesh') {
    ctx.fillStyle = stops[0];
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < p.count; i++) {
      const x = rnd() * w,
        y = rnd() * h,
        r = p.size * S * (0.35 + rnd() * 0.5);
      const c = rgb(stops[Math.floor(rnd() * n)]);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(c, 1));
      g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    return;
  }

  let g: CanvasGradient;
  if (p.kind === 'radial') {
    g = ctx.createRadialGradient(p.cx * w, p.cy * h, 0, p.cx * w, p.cy * h, p.size * Math.max(w, h) * 0.75);
  } else if (p.kind === 'conic' && 'createConicGradient' in ctx) {
    g = (ctx as CanvasRenderingContext2D).createConicGradient((p.angle * Math.PI) / 180, p.cx * w, p.cy * h);
  } else {
    const a = (p.angle * Math.PI) / 180,
      dx = Math.cos(a),
      dy = Math.sin(a);
    const len = Math.abs(w * dx) + Math.abs(h * dy);
    g = ctx.createLinearGradient(w / 2 - (dx * len) / 2, h / 2 - (dy * len) / 2, w / 2 + (dx * len) / 2, h / 2 + (dy * len) / 2);
  }
  stops.forEach((c, i) => g.addColorStop(n === 1 ? 0 : i / (n - 1), c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
};

export const gradient: LayerTypeDef = {
  id: 'gradient',
  handles: gradientHandles,
  name: 'Gradiente',
  blurb: 'Mesh suave, linear, radial ou cónico.',
  draw,
  params: [
    ...group(
      'Forma',
      SEL(
        'kind',
        'Tipo',
        [
          ['mesh', 'Mesh'],
          ['linear', 'Linear'],
          ['radial', 'Radial'],
          ['conic', 'Cónico'],
        ],
        'mesh',
      ),
      R('angle', 'Ângulo', 0, 360, 1, 120, '°'),
      R('cx', 'Centro X', 0, 1, 0.01, 0.5),
      R('cy', 'Centro Y', 0, 1, 0.01, 0.5),
      R('size', 'Tamanho', 0.2, 1.8, 0.01, 1),
      R('count', 'Orbes (mesh)', 2, 16, 1, 6),
    ),
    ...group('Cor', CHK('reverse', 'Inverter cores', false), NC),
  ],
};
