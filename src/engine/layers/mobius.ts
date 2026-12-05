import { CHK, group, NC, R, SEL } from '../controls';
import type { DrawFn, Handle, Layer, LayerTypeDef } from '../types';
import { clamp, lerp, palAt, rgb, rgba, TAU, useCols } from '../util';

interface V3 {
  x: number;
  y: number;
  X: number;
  Y: number;
  Z: number;
}

const draw: DrawFn = (ctx, w, h, L, S) => {
  const p = L.p;
  const cols = useCols(L);
  const su = Math.round(p.segU),
    sv = Math.max(1, Math.round(p.segV)),
    k = Math.round(p.twists),
    hw = p.width;
  const ax = (p.rotX * Math.PI) / 180,
    ay = (p.rotY * Math.PI) / 180,
    az = (p.rotZ * Math.PI) / 180;
  const cx_ = Math.cos(ax),
    sx_ = Math.sin(ax),
    cy_ = Math.cos(ay),
    sy_ = Math.sin(ay),
    cz_ = Math.cos(az),
    sz_ = Math.sin(az);
  const f = p.persp;
  const scale = (p.size * S) / (1 + hw);
  const ox = w / 2 + p.posX * S,
    oy = h / 2 + p.posY * S;

  const P = (u: number, v: number): V3 => {
    const th = (k * u) / 2;
    const r = 1 + v * Math.cos(th);
    let x = r * Math.cos(u),
      y = r * Math.sin(u),
      z = v * Math.sin(th),
      t1: number;
    t1 = y * cx_ - z * sx_;
    z = y * sx_ + z * cx_;
    y = t1;
    t1 = x * cy_ + z * sy_;
    z = -x * sy_ + z * cy_;
    x = t1;
    t1 = x * cz_ - y * sz_;
    y = x * sz_ + y * cz_;
    x = t1;
    const s = f / (f + z);
    return { x: ox + x * s * scale, y: oy + y * s * scale, X: x, Y: y, Z: z };
  };

  const pts: V3[][] = [];
  for (let i = 0; i <= su; i++) {
    const row: V3[] = [];
    for (let j = 0; j <= sv; j++) row.push(P((i / su) * TAU, -hw + (2 * hw * j) / sv));
    pts.push(row);
  }
  const zn = (z: number) => clamp((z + 1 + hw) / (2 * (1 + hw)));
  const tFor = (i: number, j: number, z: number) =>
    p.colorBy === 'v' ? j / sv : p.colorBy === 'depth' ? 1 - zn(z) : Math.abs((2 * i) / su - 1);

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (p.style === 'lines' || p.style === 'wire') {
    ctx.lineWidth = Math.max(0.5, (p.lineWidth * S) / 1000);
    const seg = (a: V3, b: V3, t: number) => {
      ctx.strokeStyle = rgba(palAt(cols, t), 1 - p.depthFade * zn((a.Z + b.Z) / 2) * 0.9);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    };
    for (let j = 0; j <= sv; j++)
      for (let i = 0; i < su; i++) seg(pts[i][j], pts[i + 1][j], tFor(i + 0.5, j, pts[i][j].Z));
    if (p.style === 'wire') {
      const step = Math.max(1, Math.round(p.rung));
      for (let i = 0; i <= su; i += step)
        for (let j = 0; j < sv; j++) seg(pts[i][j], pts[i][j + 1], tFor(i, j + 0.5, pts[i][j].Z));
    }
    return;
  }

  const la = (p.light * Math.PI) / 180;
  let Lx = Math.cos(la) * 0.6,
    Ly = Math.sin(la) * 0.6,
    Lz = -0.8;
  const ll = Math.hypot(Lx, Ly, Lz);
  Lx /= ll;
  Ly /= ll;
  Lz /= ll;

  interface Quad {
    a: V3;
    b: V3;
    c: V3;
    d: V3;
    i: number;
    j: number;
    z: number;
    dot: number;
  }
  const quads: Quad[] = [];
  for (let i = 0; i < su; i++)
    for (let j = 0; j < sv; j++) {
      const a = pts[i][j],
        b = pts[i + 1][j],
        c = pts[i + 1][j + 1],
        d = pts[i][j + 1];
      const ux = b.X - a.X,
        uy = b.Y - a.Y,
        uz = b.Z - a.Z,
        vx = d.X - a.X,
        vy = d.Y - a.Y,
        vz = d.Z - a.Z;
      const nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      quads.push({ a, b, c, d, i, j, z: (a.Z + b.Z + c.Z + d.Z) / 4, dot: Math.abs((nx * Lx + ny * Ly + nz * Lz) / nl) });
    }
  quads.sort((q1, q2) => q2.z - q1.z);
  const seamW = Math.max(1, S / 900);
  const edgeW = Math.max(0.5, (p.lineWidth * S) / 1500);
  const stripeN = Math.max(1, Math.round(p.stripeN));
  for (const q of quads) {
    const base =
      p.style === 'stripes' ? rgb(cols[Math.floor(q.i / stripeN) % cols.length]) : palAt(cols, tFor(q.i + 0.5, q.j + 0.5, q.z));
    const fct = lerp(1, 0.25 + 0.75 * q.dot, p.shade);
    const col = `rgb(${(base[0] * fct) | 0},${(base[1] * fct) | 0},${(base[2] * fct) | 0})`;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(q.a.x, q.a.y);
    ctx.lineTo(q.b.x, q.b.y);
    ctx.lineTo(q.c.x, q.c.y);
    ctx.lineTo(q.d.x, q.d.y);
    ctx.closePath();
    ctx.fill();
    if (p.edges) {
      ctx.lineWidth = edgeW;
      ctx.strokeStyle = 'rgba(0,0,0,.45)';
    } else {
      ctx.lineWidth = seamW;
      ctx.strokeStyle = col;
    }
    ctx.stroke();
  }
};

/** Handles: o centro move a fita, o círculo oco muda o tamanho, o ícone de órbita gira-a (arrasta em qualquer direção). */
function mobiusHandles(L: Layer, w: number, h: number, S: number): Handle[] {
  const p = L.p;
  const cx = w / 2 + p.posX * S,
    cy = h / 2 + p.posY * S;
  return [
    {
      id: 'pos',
      x: cx,
      y: cy,
      label: 'Mover a fita',
      hint: 'Shift: só na horizontal ou na vertical',
      set: (s, x, y, o) => ({ posX: +clamp(s.posX + (x - o.x0) / o.S, -0.6, 0.6).toFixed(3), posY: +clamp(s.posY + (y - o.y0) / o.S, -0.6, 0.6).toFixed(3) }),
    },
    {
      id: 'size',
      kind: 'radius',
      x: cx + p.size * S,
      y: cy,
      from: { x: cx, y: cy },
      circle: { x: cx, y: cy, r: p.size * S },
      label: 'Tamanho',
      snap: false,
      set: (s, x, _y, o) => ({ size: +clamp(s.size + (x - o.x0) / o.S, 0.1, 0.7).toFixed(3) }),
    },
    {
      id: 'orbit',
      kind: 'orbit',
      x: cx,
      y: cy + p.size * S * 1.3,
      label: 'Rodar em 3D',
      hint: 'Arrasta em qualquer direção',
      snap: false,
      set: (s, x, y, o) => ({
        rotY: Math.round(clamp(s.rotY + ((x - o.x0) / o.S) * 220, -180, 180)),
        rotX: Math.round(clamp(s.rotX - ((y - o.y0) / o.S) * 220, -180, 180)),
      }),
    },
  ];
}

export const mobius: LayerTypeDef = {
  id: 'mobius',
  name: 'Möbius',
  blurb: 'Fita 3D com meias-voltas: sólida, riscada ou em linhas.',
  draw,
  handles: mobiusHandles,
  params: [
    ...group(
      'Estilo',
      SEL(
        'style',
        'Estilo',
        [
          ['solid', 'Sólido'],
          ['stripes', 'Riscas'],
          ['lines', 'Linhas'],
          ['wire', 'Wire'],
        ],
        'solid',
      ),
      SEL(
        'colorBy',
        'Cor segundo',
        [
          ['u', 'Comprimento'],
          ['v', 'Largura'],
          ['depth', 'Profundidade'],
        ],
        'u',
      ),
      R('shade', 'Sombreado', 0, 1, 0.01, 0.8),
      R('light', 'Direção da luz', 0, 360, 1, 40, '°'),
      CHK('edges', 'Arestas visíveis', false),
      R('stripeN', 'Largura das riscas', 1, 20, 1, 4),
      R('lineWidth', 'Espessura da linha', 0.3, 20, 0.1, 2),
      R('rung', 'Travessas (wire)', 1, 20, 1, 4),
      R('depthFade', 'Esbater ao fundo', 0, 1, 0.01, 0.5),
    ),
    ...group(
      'Geometria',
      R('twists', 'Meias-voltas', 1, 6, 1, 1),
      R('width', 'Largura da fita', 0.1, 1, 0.01, 0.42),
      R('size', 'Tamanho', 0.1, 0.7, 0.01, 0.36),
      R('segU', 'Resolução', 40, 300, 1, 140),
      R('segV', 'Divisões', 1, 60, 1, 14),
    ),
    ...group(
      'Vista',
      R('rotX', 'Rotação X', -180, 180, 1, 58, '°'),
      R('rotY', 'Rotação Y', -180, 180, 1, 8, '°'),
      R('rotZ', 'Rotação Z', -180, 180, 1, 24, '°'),
      R('persp', 'Perspetiva', 3, 24, 0.5, 6),
      R('posX', 'Posição X', -0.6, 0.6, 0.01, 0),
      R('posY', 'Posição Y', -0.6, 0.6, 0.01, 0),
    ),
    ...group('Cor', NC),
  ],
};
