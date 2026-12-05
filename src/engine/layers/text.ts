import { CHK, R, RH, SEL, TXT, group } from '../controls';
import { BUNDLED } from '../fonts';
import { textHandles } from '../handles';
import type { LayerTypeDef } from '../types';

/** Só fontes que existem em todos os sistemas (a app é offline e não leva fontes consigo, por agora). */
export const FONTS: [string, string][] = [
  ...Object.entries(BUNDLED).map(([id, f]) => [id, f.label] as [string, string]),
  ['sans', 'Sem serifa'],
  ['black', 'Preta (Arial Black)'],
  ['condensed', 'Condensada'],
  ['serif', 'Serifa'],
  ['display', 'Display (Didot)'],
  ['mono', 'Mono'],
];
const STACKS: Record<string, string> = {
  sans: '"Helvetica Neue", Helvetica, Arial, "Segoe UI", system-ui, sans-serif',
  black: '"Arial Black", "Helvetica Neue", Impact, Arial, sans-serif',
  condensed: 'Impact, "Haettenschweiler", "Arial Narrow", "Helvetica Neue", sans-serif',
  serif: 'Georgia, "Times New Roman", "Iowan Old Style", serif',
  display: 'Didot, "Bodoni MT", "Playfair Display", Georgia, serif',
  mono: '"SF Mono", Consolas, Menlo, "Courier New", monospace',
};

export const text: LayerTypeDef = {
  id: 'text',
  name: 'Texto',
  blurb: 'Títulos e palavras com contorno, contorno fantasma e máscara para texturas.',
  handles: textHandles,
  params: [
    ...group(
      'Texto',
      TXT('text', 'Texto', 'HALATION', true),
      SEL('font', 'Letra', FONTS, 'anton'),
      R('weight', 'Peso', 100, 900, 100, 800),
      R('size', 'Tamanho', 0.03, 1.2, 0.005, 0.28),
      CHK('upper', 'Maiúsculas', false),
      SEL('align', 'Alinhamento', [['center', 'Centro'], ['left', 'Esquerda'], ['right', 'Direita']], 'center'),
    ),
    ...group('Espaço', R('track', 'Espaço entre letras', -0.1, 0.6, 0.005, 0), R('lineH', 'Entrelinha', 0.6, 1.8, 0.01, 1)),
    ...group(
      'Forma',
      SEL('mode', 'Estilo', [['fill', 'Cheio'], ['outline', 'Só contorno'], ['both', 'Cheio + contorno']], 'fill'),
      R('strokeW', 'Espessura do contorno', 0.001, 0.05, 0.001, 0.008),
    ),
    ...group(
      'Contorno fantasma',
      CHK('ghost', 'Ligar', false),
      R('gx', 'Deslocar X', -0.15, 0.15, 0.002, 0.02),
      R('gy', 'Deslocar Y', -0.15, 0.15, 0.002, 0.02),
      R('gw', 'Espessura', 0.0005, 0.02, 0.0005, 0.002),
    ),
    ...group('Posição', { ...RH('x', 'X', -1, 1, 0.001, 0), noMotion: true } as any, { ...RH('y', 'Y', -1, 1, 0.001, 0), noMotion: true } as any, { ...RH('rot', 'Rotação', 0, 360, 1, 0, '°'), noMotion: true } as any),
  ],
  draw: (ctx, w, h, L, S) => {
    const p = L.p;
    let raw = String(p.text ?? '');
    if (p.upper) raw = raw.toUpperCase();
    const lines = raw.split('\n');
    if (!raw.trim()) return;
    const px = Math.max(1, p.size * S);
    ctx.save();
    ctx.translate(w / 2 + p.x * S, h / 2 + p.y * S);
    ctx.rotate((p.rot * Math.PI) / 180);
    const bf = BUNDLED[p.font];
    ctx.font = bf ? `${bf.weight} ${px}px "${bf.family}", Impact, sans-serif` : `${p.weight} ${px}px ${STACKS[p.font] ?? STACKS.sans}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    const track = p.track * px;
    const lh = p.lineH * px;
    const widthOf = (s: string) => (track === 0 ? ctx.measureText(s).width : [...s].reduce((a, ch) => a + ctx.measureText(ch).width, 0) + track * Math.max(0, [...s].length - 1));
    const y0 = -((lines.length - 1) * lh) / 2;
    const paint = (kind: 'fill' | 'stroke') => {
      lines.forEach((ln, i) => {
        const lw = widthOf(ln);
        let x = p.align === 'left' ? 0 : p.align === 'right' ? -lw : -lw / 2;
        const y = y0 + i * lh;
        const put = (s: string, xx: number) => (kind === 'fill' ? ctx.fillText(s, xx, y) : ctx.strokeText(s, xx, y));
        if (track === 0) put(ln, x);
        else
          for (const ch of ln) {
            put(ch, x);
            x += ctx.measureText(ch).width + track;
          }
      });
    };
    const sw = p.strokeW * S;
    if (p.mode === 'outline') {
      ctx.strokeStyle = L.colors[1] ?? L.colors[0];
      ctx.lineWidth = sw;
      paint('stroke');
    } else {
      if (p.mode === 'both') {
        // o contorno fica por trás do preenchimento: só se vê a metade de fora
        ctx.strokeStyle = L.colors[1] ?? L.colors[0];
        ctx.lineWidth = sw * 2;
        paint('stroke');
      }
      ctx.fillStyle = L.colors[0];
      paint('fill');
    }
    if (p.ghost) {
      ctx.translate(p.gx * S, p.gy * S);
      ctx.strokeStyle = L.colors[2] ?? L.colors[0];
      ctx.lineWidth = Math.max(1, p.gw * S);
      paint('stroke');
    }
    ctx.restore();
  },
};
