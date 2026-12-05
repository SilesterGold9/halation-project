import { CHK, R, RH, SEL, group } from '../controls';
import { shapeHandles } from '../handles';
import type { Ctx, LayerTypeDef } from '../types';

export const SHAPES: [string, string][] = [
  ['daisy', 'Margarida'],
  ['sun', 'Sol'],
  ['star', 'Estrela'],
  ['burst', 'Explosão'],
  ['ring', 'Anel'],
  ['checker', 'Xadrez'],
  ['frame', 'Moldura'],
  ['arrow', 'Seta'],
  ['cross', 'Cruz'],
];

const TAU = Math.PI * 2;

function face(ctx: Ctx, r: number, ink: string) {
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.arc(-r * 0.3, -r * 0.15, r * 0.09, 0, TAU);
  ctx.arc(r * 0.3, -r * 0.15, r * 0.09, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = r * 0.08;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, r * 0.05, r * 0.38, 0.2, Math.PI - 0.2);
  ctx.stroke();
}

function star(ctx: Ctx, r: number, n: number, inner: number) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i * Math.PI) / n - Math.PI / 2;
    const rr = i % 2 ? r * inner : r;
    ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
}

/** Formas gráficas simples (margarida, estrela, xadrez…) para colagens e capas. Todas desenhadas à mão, sem imagens. */
export const shape: LayerTypeDef = {
  id: 'shape',
  name: 'Forma',
  blurb: 'Margaridas, estrelas, xadrez e molduras para compor colagens.',
  handles: shapeHandles,
  params: [
    ...group(
      'Forma',
      SEL('kind', 'Forma', SHAPES, 'daisy'),
      R('size', 'Tamanho', 0.03, 1.4, 0.005, 0.22),
      R('count', 'Pétalas / pontas', 3, 24, 1, 12),
      R('inner', 'Profundidade', 0.2, 0.95, 0.01, 0.5),
      R('cells', 'Casas (xadrez)', 2, 24, 1, 8),
      CHK('face', 'Cara sorridente', true),
      CHK('line', 'Só linha', false),
      R('lineW', 'Espessura da linha', 0.002, 0.06, 0.001, 0.012),
    ),
    ...group('Posição', { ...RH('x', 'X', -1, 1, 0.001, 0), noMotion: true } as any, { ...RH('y', 'Y', -1, 1, 0.001, 0), noMotion: true } as any, { ...RH('rot', 'Rotação', 0, 360, 1, 0, '°') }),
  ],
  draw: (ctx, w, h, L, S) => {
    const p = L.p;
    const r = p.size * S * 0.5;
    const [c0, c1, c2] = [L.colors[0], L.colors[1] ?? L.colors[0], L.colors[2] ?? L.colors[0]];
    ctx.save();
    ctx.translate(w / 2 + p.x * S, h / 2 + p.y * S);
    ctx.rotate((p.rot * Math.PI) / 180);
    ctx.lineJoin = 'round';
    const lw = p.lineW * S;
    const paint = (fill: string) => {
      if (p.line) {
        ctx.strokeStyle = fill;
        ctx.lineWidth = lw;
        ctx.stroke();
      } else {
        ctx.fillStyle = fill;
        ctx.fill();
      }
    };
    switch (p.kind) {
      case 'daisy': {
        const n = p.count;
        for (let i = 0; i < n; i++) {
          ctx.save();
          ctx.rotate((i / n) * TAU);
          ctx.beginPath();
          ctx.ellipse(r * 0.62, 0, r * 0.38, Math.max(r * 0.08, (r * Math.PI * 0.8) / n), 0, 0, TAU);
          paint(c0);
          ctx.restore();
        }
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.42, 0, TAU);
        paint(c1);
        if (p.face) face(ctx, r * 0.42, c2);
        break;
      }
      case 'sun': {
        const n = p.count;
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU;
          const a2 = ((i + 0.5) / n) * TAU;
          ctx.moveTo(Math.cos(a - 0.08) * r * 0.62, Math.sin(a - 0.08) * r * 0.62);
          ctx.lineTo(Math.cos(a2) * r, Math.sin(a2) * r);
          ctx.lineTo(Math.cos(a + 0.08 + TAU / n / 2) * r * 0.62, Math.sin(a + 0.08 + TAU / n / 2) * r * 0.62);
        }
        paint(c0);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.58, 0, TAU);
        paint(c1);
        if (p.face) face(ctx, r * 0.58, c2);
        break;
      }
      case 'star':
        star(ctx, r, p.count, p.inner);
        paint(c0);
        break;
      case 'burst':
        star(ctx, r, Math.max(8, p.count * 2), Math.max(0.55, p.inner));
        paint(c0);
        break;
      case 'ring':
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, TAU);
        ctx.arc(0, 0, r * p.inner, 0, TAU, true);
        paint(c0);
        break;
      case 'checker': {
        const n = p.cells;
        const cs = (r * 2) / n;
        ctx.beginPath();
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if ((x + y) % 2 === 0) ctx.rect(-r + x * cs, -r + y * cs, cs, cs);
        ctx.fillStyle = c0;
        ctx.fill();
        if (!p.line) {
          ctx.beginPath();
          for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if ((x + y) % 2 === 1) ctx.rect(-r + x * cs, -r + y * cs, cs, cs);
          ctx.fillStyle = c1;
          ctx.fill();
        }
        break;
      }
      case 'frame': {
        const t = r * (1 - p.inner);
        ctx.beginPath();
        ctx.rect(-r, -r * 0.75, r * 2, r * 1.5);
        ctx.rect(-r + t, -r * 0.75 + t, r * 2 - t * 2, r * 1.5 - t * 2);
        ctx.fillStyle = c0;
        ctx.fill('evenodd');
        break;
      }
      case 'arrow': {
        const t = r * p.inner * 0.5;
        ctx.beginPath();
        ctx.moveTo(-r, -t);
        ctx.lineTo(r * 0.3, -t);
        ctx.lineTo(r * 0.3, -r * 0.55);
        ctx.lineTo(r, 0);
        ctx.lineTo(r * 0.3, r * 0.55);
        ctx.lineTo(r * 0.3, t);
        ctx.lineTo(-r, t);
        ctx.closePath();
        paint(c0);
        break;
      }
      case 'cross': {
        const t = r * p.inner * 0.5;
        ctx.beginPath();
        ctx.rect(-r, -t, r * 2, t * 2);
        ctx.rect(-t, -r, t * 2, r * 2);
        paint(c0);
        break;
      }
    }
    ctx.restore();
  },
};
