import type { Handle, Layer } from './types';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const r3 = (v: number) => +v.toFixed(3);
const DEG = Math.PI / 180;
const wrap360 = (d: number) => ((Math.round(d) % 360) + 360) % 360;

type Pt = [number, number];
type At = (L: Layer, w: number, h: number, S: number) => Pt;

/** Um ponto que arrasta um par de parâmetros em unidades de S (lado menor); 0 = centro da tela. */
export const centerHandle = (kx: string, ky: string, label: string, lim = 0.5, id = 'center'): ((L: Layer, w: number, h: number, S: number) => Handle) => (L, w, h, S) => ({
  id,
  x: w / 2 + L.p[kx] * S,
  y: h / 2 + L.p[ky] * S,
  label,
  hint: 'Shift: só na horizontal ou na vertical',
  set: (s, x, y, o) => {
    let dx = x - o.x0,
      dy = y - o.y0;
    if (o.shift) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0);
    return { [kx]: r3(clamp(s[kx] + dx / o.S, -lim, lim)), [ky]: r3(clamp(s[ky] + dy / o.S, -lim, lim)) };
  },
});

/** Ângulo (graus, 0 = direita, sentido horário) à volta de um centro, num círculo guia de raio `rad` (em S). */
export const angleHandle = (k: string, label: string, at: At, rad = 0.24): ((L: Layer, w: number, h: number, S: number) => Handle) => (L, w, h, S) => {
  const [cx, cy] = at(L, w, h, S);
  const r = rad * S;
  const a = L.p[k] * DEG;
  return {
    id: k,
    kind: 'angle',
    x: cx + Math.cos(a) * r,
    y: cy + Math.sin(a) * r,
    from: { x: cx, y: cy },
    circle: { x: cx, y: cy, r },
    label,
    hint: 'Shift: de 15° em 15°',
    set: (_s, x, y, o) => {
      let d = Math.atan2(y - cy, x - cx) / DEG;
      if (o.shift) d = Math.round(d / 15) * 15;
      return { [k]: wrap360(d) };
    },
  };
};

/** Raio sobre um círculo guia centrado em (cx,cy): o parâmetro `k` vale `scale * distância / S`. */
export const radiusHandle = (k: string, label: string, at: At, min: number, max: number, scale = 1): ((L: Layer, w: number, h: number, S: number) => Handle) => (L, w, h, S) => {
  const [cx, cy] = at(L, w, h, S);
  const r = (L.p[k] / scale) * S;
  const a = -Math.PI / 4;
  return {
    id: k,
    kind: 'radius',
    x: cx + Math.cos(a) * r,
    y: cy + Math.sin(a) * r,
    from: { x: cx, y: cy },
    circle: { x: cx, y: cy, r },
    label,
    set: (_s, x, y, o) => ({ [k]: r3(clamp((Math.hypot(x - cx, y - cy) / o.S) * scale, min, max)) }),
  };
};

const canvasCenter: At = (_L, w, h) => [w / 2, h / 2];
const fromPos =
  (kx: string, ky: string): At =>
  (L, w, h, S) => [w / 2 + L.p[kx] * S, h / 2 + L.p[ky] * S];

const many =
  (...fs: ((L: Layer, w: number, h: number, S: number) => Handle | null)[]) =>
  (L: Layer, w: number, h: number, S: number): Handle[] =>
    fs.map((f) => f(L, w, h, S)).filter((x): x is Handle => !!x);

/* ───────── conjuntos por tipo de camada ───────── */

export const centerHandles = (kx: string, ky: string, label: string, lim = 0.5) => many(centerHandle(kx, ky, label, lim));

/** Gradiente: centro (radial, cónico) e ângulo (linear, cónico). O centro é uma fração da largura e da altura. */
export const gradientHandles = many(
  (L, w, h) =>
    L.p.kind === 'radial' || L.p.kind === 'conic'
      ? {
          id: 'center',
          x: L.p.cx * w,
          y: L.p.cy * h,
          label: 'Centro do gradiente',
          hint: 'Shift: só na horizontal ou na vertical',
          set: (s, x, y, o) => {
            let dx = x - o.x0,
              dy = y - o.y0;
            if (o.shift) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0);
            return { cx: r3(clamp(s.cx + dx / o.w, 0, 1)), cy: r3(clamp(s.cy + dy / o.h, 0, 1)) };
          },
        }
      : null,
  (L, w, h, S) => {
    if (L.p.kind !== 'linear' && L.p.kind !== 'conic') return null;
    const at: At = L.p.kind === 'conic' ? (l, ww, hh) => [l.p.cx * ww, l.p.cy * hh] : canvasCenter;
    return angleHandle('angle', L.p.kind === 'conic' ? 'Início do cónico' : 'Direção do gradiente', at, 0.22)(L, w, h, S);
  },
);

/** Imagem: o centro anda em ±1 da meia largura / meia altura. */
export const imageHandles = many((L, w, h) => ({
  id: 'center',
  x: w / 2 + (L.p.x * w) / 2,
  y: h / 2 + (L.p.y * h) / 2,
  label: 'Mover a imagem',
  hint: 'Shift: só na horizontal ou na vertical',
  set: (s, x, y, o) => {
    let dx = x - o.x0,
      dy = y - o.y0;
    if (o.shift) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0);
    return { x: r3(clamp(s.x + (dx / o.w) * 2, -1, 1)), y: r3(clamp(s.y + (dy / o.h) * 2, -1, 1)) };
  },
}));

export const aberrationHandles = many(centerHandle('cx', 'cy', 'Centro da aberração'), (L, w, h, S) => (L.p.mode === 'radial' ? null : angleHandle('angle', 'Direção da aberração', fromPos('cx', 'cy'), 0.2)(L, w, h, S)));

export const kaleidoHandles = many(
  centerHandle('cx', 'cy', 'Centro do caleidoscópio'),
  angleHandle('rotation', 'Rotação das fatias', fromPos('cx', 'cy'), 0.26),
  (L, w, h, S) => ({
    id: 'origin',
    kind: 'ring',
    x: w / 2 + L.p.ox * S,
    y: h / 2 + L.p.oy * S,
    label: 'De onde vem a imagem',
    hint: 'O ponto da imagem original que alimenta as fatias',
    set: (s, x, y, o) => ({ ox: r3(clamp(s.ox + (x - o.x0) / o.S, -0.5, 0.5)), oy: r3(clamp(s.oy + (y - o.y0) / o.S, -0.5, 0.5)) }),
  }),
);

/** Vinheta: onde o escurecimento começa e onde acaba (elipse quando a forma não é redonda). */
export const vignetteHandles = many(
  (L, w, h) => vignetteRing(L, w, h, 'size', 'Onde a vinheta começa', 0),
  (L, w, h) => vignetteRing(L, w, h, 'soft', 'Onde a vinheta acaba', 1),
);
function vignetteRing(L: Layer, w: number, h: number, k: 'size' | 'soft', label: string, which: 0 | 1): Handle {
  const p = L.p;
  const big = Math.max(w, h);
  const ex = (1 - p.round) * (w / big) + p.round;
  const ey = (1 - p.round) * (h / big) + p.round;
  const Rr = big * 0.7071;
  const r0 = Rr * p.size;
  const r1 = Rr * Math.min(1.6, p.size + p.soft + 0.01);
  const r = which === 0 ? r0 : r1;
  return {
    id: k,
    kind: 'radius',
    x: w / 2 + r * ex,
    y: h / 2,
    from: { x: w / 2, y: h / 2 },
    circle: { x: w / 2, y: h / 2, r: r * ((ex + ey) / 2) },
    label,
    snap: false,
    set: (s, x, _y, o) => {
      const rr = Math.max(1, (x - o.w / 2) / ex);
      if (which === 0) return { size: r3(clamp(rr / Rr, 0, 1.2)) };
      return { soft: r3(clamp(rr / Rr - s.size - 0.01, 0.02, 1.2)) };
    },
  };
}

/** Bloom e halation: o raio do brilho, desenhado do tamanho que tem na imagem. */
export const glowHandles = many(radiusHandle('radius', 'Raio do brilho', canvasCenter, 0.003, 0.15));

/** Pontilhado e meio-tom: de onde nasce o campo e para onde aponta. */
export const fieldHandles = many(
  centerHandle('fX', 'fY', 'Origem do campo', 0.6),
  (L, w, h, S) => (L.p.field === 'linear' || L.p.field === 'wave' ? angleHandle('fAngle', 'Direção do campo', fromPos('fX', 'fY'), 0.22)(L, w, h, S) : null),
);

/** Aberração e deformação partilham o centro; aqui só para a deformação. */
export const warpHandles = many(centerHandle('cx', 'cy', 'Centro da deformação'));

/** Texto: mover e rodar à volta do ponto onde está. */
export const textHandles = many(centerHandle('x', 'y', 'Mover o texto', 1), angleHandle('rot', 'Rodar o texto', fromPos('x', 'y'), 0.3));

/** Formas: mover, rodar e mudar de tamanho. */
export const shapeHandles = many(
  centerHandle('x', 'y', 'Mover a forma', 1),
  angleHandle('rot', 'Rodar a forma', fromPos('x', 'y'), 0.3),
  radiusHandle('size', 'Tamanho da forma', fromPos('x', 'y'), 0.03, 1.4, 2),
);

/** Buraco negro: mover, rodar o disco e mudar o tamanho da sombra. */
export const blackholeHandles = many(
  centerHandle('x', 'y', 'Mover o buraco negro', 1),
  angleHandle('rot', 'Rodar o disco', fromPos('x', 'y'), 0.36),
  radiusHandle('size', 'Tamanho da sombra', fromPos('x', 'y'), 0.06, 0.7, 2),
);
