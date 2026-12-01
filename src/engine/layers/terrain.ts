import { CHK, group, NC, R, SEL } from '../controls';
import type { DrawFn, LayerTypeDef } from '../types';
import { clamp, makeNoise, palAt, rgba, smoothstep, TAU, useCols } from '../util';

/* ============================== TERRENO 3D ============================== */
const drawTerrain: DrawFn = (ctx, w, h, L, S) => {
  const p = L.p;
  const noise = makeNoise(L.seed);
  const cols = useCols(L);
  const rows = Math.round(p.rows),
    samples = Math.round(p.samples);

  // alturas
  const H: number[][] = [];
  for (let j = 0; j <= rows; j++) {
    const row: number[] = [];
    for (let i = 0; i <= samples; i++) {
      const x = i / samples,
        z = j / rows;
      let v = noise.fbm(x * p.freq * 3 + p.explore, z * p.freq * 3 + p.explore * 0.7, Math.round(p.octaves));
      v = clamp((v - 0.5) * 2.2 + 0.5);
      if (p.ridge) v = 1 - Math.abs(2 * v - 1);
      v = Math.pow(v, p.sharp);
      const env = p.envelope ? smoothstep(0, 0.32, x) * smoothstep(1, 0.68, x) : 1;
      row.push(v * env * p.height);
    }
    H.push(row);
  }

  // projeção: inclinação + perspetiva
  const phi = (p.tilt * Math.PI) / 180,
    cp = Math.cos(phi),
    sp = Math.sin(phi);
  const f = p.persp,
    zc = p.depth / 2,
    sc = p.size * S;
  const cx = w / 2,
    cy = h / 2 + p.posY * S;
  const proj = (i: number, j: number) => {
    const X = (i / samples - 0.5) * 2 * p.width;
    const Z = (j / rows) * p.depth;
    const Y = H[j][i];
    const D = (Z - zc) * cp - Y * sp;
    const Yp = Y * cp + (Z - zc) * sp;
    const s = f / (f + D);
    return { x: cx + X * s * sc, y: cy - Yp * s * sc, hgt: Y };
  };

  const heightT = (y: number) => clamp(y / Math.max(0.0001, p.height));
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(0.5, (p.lineWidth * S) / 1000);

  if (p.style === 'solid') {
    for (let j = rows - 1; j >= 0; j--)
      for (let i = 0; i < samples; i++) {
        const a = proj(i, j),
          b = proj(i + 1, j),
          c = proj(i + 1, j + 1),
          d = proj(i, j + 1);
        const slope = (H[j][i + 1] - H[j][i] + (H[j + 1][i + 1] - H[j + 1][i])) / 2;
        const shade = clamp(0.62 + slope * 6 * (p.light - 0.5) * 2, 0.25, 1.25);
        const base = palAt(cols, p.colorBy === 'row' ? j / rows : heightT((H[j][i] + H[j + 1][i + 1]) / 2));
        ctx.fillStyle = `rgb(${clamp(base[0] * shade, 0, 255) | 0},${clamp(base[1] * shade, 0, 255) | 0},${clamp(base[2] * shade, 0, 255) | 0})`;
        ctx.strokeStyle = ctx.fillStyle;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.lineTo(d.x, d.y);
        ctx.closePath();
        ctx.fill();
        ctx.lineWidth = Math.max(1, S / 1100);
        ctx.stroke();
      }
    return;
  }

  // ridges / wire: da fila mais distante para a mais próxima, com remoção de linhas escondidas
  const bottom = h * 4;
  for (let j = rows; j >= 0; j--) {
    const pts = Array.from({ length: samples + 1 }, (_, i) => proj(i, j));
    if (p.hide) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i <= samples; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.lineTo(pts[samples].x, bottom);
      ctx.lineTo(pts[0].x, bottom);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    for (let i = 0; i < samples; i++) {
      const t = p.colorBy === 'row' ? j / rows : heightT((pts[i].hgt + pts[i + 1].hgt) / 2);
      ctx.strokeStyle = rgba(palAt(cols, t));
      ctx.beginPath();
      ctx.moveTo(pts[i].x, pts[i].y);
      ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
      ctx.stroke();
    }
    if (p.style === 'wire' && j > 0) {
      const step = Math.max(1, Math.round(p.cross));
      const prev = Array.from({ length: samples + 1 }, (_, i) => proj(i, j - 1));
      for (let i = 0; i <= samples; i += step) {
        ctx.strokeStyle = rgba(palAt(cols, p.colorBy === 'row' ? j / rows : heightT(pts[i].hgt)), 0.9);
        ctx.beginPath();
        ctx.moveTo(pts[i].x, pts[i].y);
        ctx.lineTo(prev[i].x, prev[i].y);
        ctx.stroke();
      }
    }
  }
};

export const terrain: LayerTypeDef = {
  id: 'terrain',
  name: 'Terreno 3D',
  blurb: 'Relevo em linhas ou sólido, ao estilo Joy Division.',
  draw: drawTerrain,
  params: [
    ...group(
      'Estilo',
      SEL(
        'style',
        'Estilo',
        [
          ['ridges', 'Cristas'],
          ['wire', 'Malha'],
          ['solid', 'Sólido'],
        ],
        'ridges',
      ),
      SEL(
        'colorBy',
        'Cor segundo',
        [
          ['height', 'Altura'],
          ['row', 'Fila'],
        ],
        'height',
      ),
      CHK('hide', 'Esconder linhas atrás', true),
      R('lineWidth', 'Linha', 0.3, 14, 0.1, 2),
      R('cross', 'Travessas (malha)', 1, 20, 1, 4),
      R('light', 'Luz (sólido)', 0, 1, 0.01, 0.6),
    ),
    ...group(
      'Relevo',
      R('height', 'Altura', 0.05, 1.2, 0.01, 0.45),
      R('freq', 'Frequência', 0.3, 5, 0.05, 1.3),
      R('octaves', 'Detalhe', 1, 6, 1, 4),
      R('sharp', 'Contraste', 0.4, 3, 0.05, 1.3),
      CHK('ridge', 'Cumes afiados', false),
      CHK('envelope', 'Afinar nas pontas', true),
      R('explore', 'Explorar', 0, 20, 0.05, 0),
    ),
    ...group('Malha', R('rows', 'Filas', 6, 120, 1, 46), R('samples', 'Amostras', 30, 260, 1, 130)),
    ...group(
      'Vista',
      R('tilt', 'Inclinação', 0, 80, 1, 38, '°'),
      R('persp', 'Perspetiva', 1.2, 14, 0.1, 3.5),
      R('size', 'Tamanho', 0.2, 1.6, 0.01, 0.62),
      R('width', 'Largura', 0.3, 2.2, 0.01, 1.3),
      R('depth', 'Profundidade', 0.5, 3, 0.01, 1.6),
      R('posY', 'Posição Y', -0.6, 0.6, 0.01, 0.1),
    ),
    ...group('Cor', NC),
  ],
};

/* ============================== ONDAS ============================== */
const drawWaves: DrawFn = (ctx, w, h, L, S) => {
  const p = L.p;
  const noise = makeNoise(L.seed);
  const cols = useCols(L);
  const ext = Math.hypot(w, h);
  const N = Math.round(p.count);
  const steps = 200;
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate((p.rotation * Math.PI) / 180);
  ctx.lineWidth = Math.max(0.4, (p.lineWidth * S) / 1000);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (let i = 0; i < N; i++) {
    const y0 = ((N === 1 ? 0.5 : i / (N - 1)) - 0.5) * p.spread * S * 2;
    ctx.strokeStyle = rgba(palAt(cols, N === 1 ? 0 : i / (N - 1)));
    ctx.beginPath();
    for (let s = 0; s <= steps; s++) {
      const t = s / steps,
        x = (t - 0.5) * ext;
      const env = p.taper ? Math.pow(Math.sin(Math.PI * t), 1.5) : 1;
      const y =
        y0 +
        env * S * p.amp * (Math.sin(t * TAU * p.freq + i * p.phase) + p.warp * (noise.fbm(t * p.freq * 2 + i * p.drift, i * 0.11) * 2 - 1));
      if (s) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
};

export const waves: LayerTypeDef = {
  id: 'waves',
  name: 'Ondas',
  blurb: 'Linhas fluidas que se deformam e mudam de cor.',
  draw: drawWaves,
  params: [
    ...group(
      'Linhas',
      R('count', 'Quantidade', 1, 160, 1, 40),
      R('spread', 'Altura ocupada', 0.1, 1.6, 0.01, 0.9),
      R('lineWidth', 'Espessura', 0.3, 20, 0.1, 2),
      R('rotation', 'Rotação', 0, 360, 1, 0, '°'),
    ),
    ...group(
      'Movimento',
      R('amp', 'Amplitude', 0, 0.5, 0.005, 0.12),
      R('freq', 'Frequência', 0.2, 10, 0.1, 2),
      R('warp', 'Distorção', 0, 4, 0.05, 1),
      R('phase', 'Desfasamento', 0, 1.5, 0.01, 0.15),
      R('drift', 'Deriva', 0, 1, 0.01, 0.05),
      CHK('taper', 'Afinar nas pontas', true),
    ),
    ...group('Cor', NC),
  ],
};
