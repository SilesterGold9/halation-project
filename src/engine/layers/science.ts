import { CHK, group, NC, R, RS, SEL } from '../controls';
import type { DrawFn, LayerTypeDef } from '../types';
import { clamp, ctx2d, lerp, makeLUT, makeSurface, mulberry, palAt, TAU, useCols } from '../util';
import { centerHandles } from '../handles';

/* ============================== REAÇÃO–DIFUSÃO (Gray–Scott) ==============================
 * Dois químicos, U e V, que se espalham (difusão) e reagem: U + 2V → 3V, com U a ser reposto (feed)
 * e V a ser removido (kill). Com poucas regras nascem manchas, labirintos e corais, como na pele dos animais.
 * É uma simulação: o resultado fica em cache, por isso mexer em cores e contraste é instantâneo. */
const PRESETS: Record<string, [number, number, string]> = {
  coral: [0.0545, 0.062, 'Coral'],
  mitosis: [0.0367, 0.0649, 'Mitose'],
  maze: [0.029, 0.057, 'Labirinto'],
  spots: [0.035, 0.065, 'Manchas'],
  worms: [0.078, 0.061, 'Vermes'],
  waves: [0.014, 0.045, 'Ondas'],
};
const rdCache = new Map<string, Float32Array>();

export function grayScott(seed: number, n: number, feed: number, kill: number, iters: number, seeds: number): Float32Array {
  const key = [seed, n, feed.toFixed(5), kill.toFixed(5), iters, seeds].join('|');
  const hit = rdCache.get(key);
  if (hit) return hit;
  const N = n * n;
  let U = new Float32Array(N).fill(1),
    V = new Float32Array(N),
    U2 = new Float32Array(N),
    V2 = new Float32Array(N);
  const r = mulberry(seed);
  for (let s = 0; s < seeds; s++) {
    const cx = Math.floor(r() * n),
      cy = Math.floor(r() * n),
      rad = 2 + Math.floor(r() * 3);
    for (let y = -rad; y <= rad; y++)
      for (let x = -rad; x <= rad; x++) {
        if (x * x + y * y > rad * rad) continue;
        const i = ((cy + y + n) % n) * n + ((cx + x + n) % n);
        U[i] = 0.5;
        V[i] = 0.25 + r() * 0.1;
      }
  }
  const Du = 1.0,
    Dv = 0.5;
  const xm = new Int32Array(n),
    xp = new Int32Array(n);
  for (let x = 0; x < n; x++) {
    xm[x] = (x + n - 1) % n;
    xp[x] = (x + 1) % n;
  }
  for (let it = 0; it < iters; it++) {
    for (let y = 0; y < n; y++) {
      const ro = y * n,
        ru = ((y + n - 1) % n) * n,
        rd = ((y + 1) % n) * n;
      for (let x = 0; x < n; x++) {
        const i = ro + x,
          l = xm[x],
          rr = xp[x];
        const u = U[i],
          v = V[i];
        const lu = 0.2 * (U[ro + l] + U[ro + rr] + U[ru + x] + U[rd + x]) + 0.05 * (U[ru + l] + U[ru + rr] + U[rd + l] + U[rd + rr]) - u;
        const lv = 0.2 * (V[ro + l] + V[ro + rr] + V[ru + x] + V[rd + x]) + 0.05 * (V[ru + l] + V[ru + rr] + V[rd + l] + V[rd + rr]) - v;
        const uvv = u * v * v;
        U2[i] = u + Du * lu - uvv + feed * (1 - u);
        V2[i] = v + Dv * lv + uvv - (kill + feed) * v;
      }
    }
    [U, U2] = [U2, U];
    [V, V2] = [V2, V];
  }
  if (rdCache.size >= 4) rdCache.delete(rdCache.keys().next().value!);
  rdCache.set(key, V);
  return V;
}

const wrapSample = (g: Float32Array, n: number, x: number, y: number) => {
  const x0 = Math.floor(x),
    y0 = Math.floor(y),
    tx = x - x0,
    ty = y - y0;
  const xa = ((x0 % n) + n) % n,
    xb = (xa + 1) % n,
    ya = ((y0 % n) + n) % n,
    yb = (ya + 1) % n;
  const a = g[ya * n + xa] + (g[ya * n + xb] - g[ya * n + xa]) * tx;
  const b = g[yb * n + xa] + (g[yb * n + xb] - g[yb * n + xa]) * tx;
  return a + (b - a) * ty;
};

const drawReaction: DrawFn = (ctx, w, h, L, S) => {
  const p = L.p;
  const [f0, k0] = PRESETS[p.preset as string] ?? PRESETS.coral;
  const n = Math.round(p.res);
  const V = grayScott(L.seed, n, f0 + p.dfeed, k0 + p.dkill, Math.round(p.iters), Math.round(p.seeds));
  let vmax = 0;
  for (let i = 0; i < V.length; i++) if (V[i] > vmax) vmax = V[i];
  vmax = Math.max(vmax, 0.05);
  const lut = makeLUT(useCols(L), 1024);
  const out = ctx.createImageData(w, h);
  const o = out.data;
  const sc = (n / S) / p.scale;
  const style = p.style as string;
  const la = (p.light * Math.PI) / 180,
    lx = Math.cos(la),
    ly = Math.sin(la);
  const e = 0.7; // passo para o gradiente (em células)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const gx = (x - w / 2) * sc + n / 2,
        gy = (y - h / 2) * sc + n / 2;
      let t = clamp(wrapSample(V, n, gx, gy) / vmax);
      let v: number;
      if (style === 'relief') {
        const dx = wrapSample(V, n, gx + e, gy) - wrapSample(V, n, gx - e, gy),
          dy = wrapSample(V, n, gx, gy + e) - wrapSample(V, n, gx, gy - e);
        const sh = clamp(0.5 + ((dx * lx + dy * ly) / vmax) * p.relief * 2.4);
        v = clamp(lerp(t, sh, 0.65) * p.contrast + (1 - p.contrast) * 0.5);
      } else if (style === 'lines') {
        const b = Math.abs(((t * p.bands) % 1) - 0.5) * 2;
        v = clamp((b - 0.5) * p.contrast * 2 + 0.5);
      } else {
        t = (t - 0.5) * p.contrast + 0.5;
        v = clamp(t);
      }
      const li = ((v * 1023) | 0) * 3,
        i = (y * w + x) * 4;
      o[i] = lut[li];
      o[i + 1] = lut[li + 1];
      o[i + 2] = lut[li + 2];
      o[i + 3] = 255;
    }
  ctx.putImageData(out, 0, 0);
};

export const reaction: LayerTypeDef = {
  id: 'reaction',
  name: 'Reação–difusão',
  blurb: 'Corais, manchas e labirintos que nascem de duas regras químicas (Gray–Scott).',
  draw: drawReaction,
  params: [
    ...group(
      'Padrão',
      SEL('preset', 'Tipo', Object.entries(PRESETS).map(([k, v]) => [k, v[2]] as [string, string]), 'coral'),
      RS('dfeed', 'Ajuste de alimentação', -0.01, 0.01, 0.0005, 0),
      RS('dkill', 'Ajuste de remoção', -0.01, 0.01, 0.0005, 0),
      RS('iters', 'Tempo de crescimento', 400, 6000, 100, 2400),
      RS('res', 'Resolução da simulação', 96, 320, 16, 176),
      RS('seeds', 'Sementes', 1, 40, 1, 12),
      R('scale', 'Escala', 0.4, 3, 0.05, 1),
    ),
    ...group(
      'Aspeto',
      SEL(
        'style',
        'Estilo',
        [
          ['fill', 'Cor plana'],
          ['relief', 'Relevo'],
          ['lines', 'Curvas de nível'],
        ],
        'relief',
      ),
      R('contrast', 'Contraste', 0.4, 3, 0.05, 1.2),
      R('relief', 'Relevo', 0, 3, 0.05, 1.2),
      R('light', 'Direção da luz', 0, 360, 1, 225, '°'),
      R('bands', 'Curvas de nível', 2, 24, 1, 8),
    ),
    ...group('Cor', NC),
  ],
};

/* ============================== ATRATORES ==============================
 * Mapas caóticos iterados milhões de vezes: cada ponto salta para o próximo segundo uma equação simples
 * e a imagem é o histograma de onde os pontos passaram (mais visitas = mais brilho). */
function iterate(kind: string, p: Record<string, any>, n: number, seed: number, emit: (x: number, y: number, t: number) => void) {
  const r = mulberry(seed);
  let x = r() - 0.5,
    y = r() - 0.5;
  if (kind === 'lorenz') {
    let z = 20 + r();
    const s = 10,
      rho = p.c,
      b = 8 / 3,
      dt = 0.005;
    const ax = (p.rotX * Math.PI) / 180,
      ay = (p.rotY * Math.PI) / 180;
    const cx = Math.cos(ax),
      sx = Math.sin(ax),
      cy = Math.cos(ay),
      sy = Math.sin(ay);
    x = 1 + r();
    y = 1;
    for (let i = -2000; i < n; i++) {
      const dx = s * (y - x),
        dy = x * (rho - z) - y,
        dz = x * y - b * z;
      x += dx * dt;
      y += dy * dt;
      z += dz * dt;
      if (i < 0) continue;
      const X = x,
        Y = y * cx - (z - 25) * sx,
        Z = y * sx + (z - 25) * cx;
      emit(X * cy + Z * sy, Y, i / n);
    }
    return;
  }
  const a = p.a,
    b = p.b,
    c = p.c,
    d = p.d;
  for (let i = -100; i < n; i++) {
    let nx: number, ny: number;
    if (kind === 'dejong') {
      nx = Math.sin(a * y) - Math.cos(b * x);
      ny = Math.sin(c * x) - Math.cos(d * y);
    } else if (kind === 'svensson') {
      nx = d * Math.sin(a * x) - Math.sin(b * y);
      ny = c * Math.cos(a * x) + Math.cos(b * y);
    } else {
      nx = Math.sin(a * y) + c * Math.cos(a * x);
      ny = Math.sin(b * x) + d * Math.cos(b * y);
    }
    x = nx;
    y = ny;
    if (i >= 0) emit(x, y, i / n);
  }
}

const drawAttractor: DrawFn = (ctx, w, h, L, S) => {
  const p = L.p;
  const kind = p.kind as string;
  const long = Math.max(w, h);
  const k = Math.min(1, 1500 / long);
  const gw = Math.max(2, Math.round(w * k)),
    gh = Math.max(2, Math.round(h * k));
  // número de amostras proporcional ao tamanho da grelha: a densidade por píxel (e o aspeto) mantém-se do preview ao export
  const n = Math.max(40000, Math.round(p.points * 1e6 * Math.min(1, (gw * gh) / (1500 * 1500))));
  // limites: um ensaio curto dá a caixa que enquadra o atrator
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity;
  iterate(kind, p, 30000, L.seed, (x, y) => {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  });
  const span = Math.max(x1 - x0, y1 - y0, 1e-3) / p.zoom;
  const cx = (x0 + x1) / 2 + p.shiftX * span,
    cy = (y0 + y1) / 2 + p.shiftY * span;
  const sc = (Math.min(gw, gh) * 0.92) / span;
  const D = new Float32Array(gw * gh),
    T = new Float32Array(gw * gh);
  const cycles = p.cycles;
  iterate(kind, p, n, L.seed, (x, y, t) => {
    const px = ((x - cx) * sc + gw / 2) | 0,
      py = ((y - cy) * sc + gh / 2) | 0;
    if (px < 0 || py < 0 || px >= gw || py >= gh) return;
    const i = py * gw + px;
    D[i]++;
    T[i] += (t * cycles) % 1;
  });
  let mx = 0;
  for (let i = 0; i < D.length; i++) if (D[i] > mx) mx = D[i];
  const lut = makeLUT(useCols(L), 512);
  const out = ctx.createImageData(gw, gh);
  const o = out.data;
  const lm = Math.log1p(mx),
    gam = p.gamma;
  const mode = p.colorBy as string;
  for (let i = 0; i < D.length; i++) {
    const d = D[i];
    if (!d) continue;
    const b = Math.pow(Math.log1p(d) / lm, gam);
    const ti = mode === 'density' ? b : mode === 'position' ? (((i % gw) / gw + Math.floor(i / gw) / gh) * 0.5 * p.cycles) % 1 : T[i] / d;
    const li = ((clamp(ti) * 511) | 0) * 3,
      j = i * 4;
    o[j] = lut[li];
    o[j + 1] = lut[li + 1];
    o[j + 2] = lut[li + 2];
    o[j + 3] = clamp(b * p.gain) * 255;
  }
  const tmp = makeSurface(gw, gh);
  ctx2d(tmp).putImageData(out, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(tmp as CanvasImageSource, 0, 0, w, h);
};

export const attractor: LayerTypeDef = {
  id: 'attractor',
  name: 'Atrator',
  blurb: 'Caos que desenha: milhões de pontos de uma equação simples (Clifford, De Jong, Lorenz).',
  draw: drawAttractor,
  params: [
    ...group(
      'Equação',
      SEL(
        'kind',
        'Tipo',
        [
          ['clifford', 'Clifford'],
          ['dejong', 'De Jong'],
          ['svensson', 'Svensson'],
          ['lorenz', 'Lorenz (3D)'],
        ],
        'clifford',
      ),
      R('a', 'a', -3, 3, 0.001, -1.4),
      R('b', 'b', -3, 3, 0.001, 1.6),
      R('c', 'c (Lorenz: ρ)', -3, 40, 0.001, 1.0),
      R('d', 'd', -3, 3, 0.001, 0.7),
    ),
    ...group(
      'Vista',
      RS('points', 'Pontos (milhões)', 0.2, 12, 0.1, 2.5),
      R('zoom', 'Zoom', 0.5, 4, 0.01, 1),
      R('shiftX', 'Deslocar X', -0.5, 0.5, 0.01, 0),
      R('shiftY', 'Deslocar Y', -0.5, 0.5, 0.01, 0),
      R('rotX', 'Rotação X (Lorenz)', -90, 90, 1, 20, '°'),
      R('rotY', 'Rotação Y (Lorenz)', -90, 90, 1, 30, '°'),
    ),
    ...group(
      'Cor',
      SEL(
        'colorBy',
        'Cor segundo',
        [
          ['position', 'Posição'],
          ['density', 'Densidade'],
          ['time', 'Ordem da trajetória'],
        ],
        'position',
      ),
      R('cycles', 'Ciclos de cor', 1, 6, 1, 1),
      R('gamma', 'Gama', 0.3, 2.5, 0.01, 0.8),
      R('gain', 'Ganho de opacidade', 0.5, 6, 0.05, 2.2),
      NC,
    ),
  ],
};

/* ============================== PLACAS DE CHLADNI ==============================
 * Areia numa placa a vibrar foge das zonas que se mexem e acumula nas linhas nodais, onde a placa fica parada.
 * Numa placa quadrada: f = cos(nπx)·cos(mπy) + s·cos(mπx)·cos(nπy). As linhas são os sítios onde f = 0. */
function besselTable(order: number, size = 1024, xmax = 40) {
  const t = new Float32Array(size);
  const steps = 64;
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1)) * xmax;
    let s = 0;
    for (let q = 0; q < steps; q++) {
      const tau = ((q + 0.5) / steps) * Math.PI;
      s += Math.cos(order * tau - x * Math.sin(tau));
    }
    t[i] = s / steps;
  }
  return t;
}

const drawChladni: DrawFn = (ctx, w, h, L, S) => {
  const p = L.p;
  const lut = makeLUT(useCols(L), 1024);
  const out = ctx.createImageData(w, h);
  const o = out.data;
  const n = p.n,
    m = p.m,
    s = p.mix;
  const circle = p.plate === 'circle';
  const order = Math.max(0, Math.round(m));
  const J = circle ? besselTable(order) : null;
  const kk = circle ? n * 3.2 + 2 : 0;
  const width = p.line,
    style = p.style as string;
  const rnd = mulberry(L.seed);
  const gr = p.grain;
  const rot = (p.angle * Math.PI) / 180,
    ca = Math.cos(rot),
    sa = Math.sin(rot);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let u = (x - w / 2) / S / p.zoom,
        v = (y - h / 2) / S / p.zoom;
      const ru = u * ca - v * sa;
      v = u * sa + v * ca;
      u = ru;
      let f: number;
      if (circle) {
        const r = Math.hypot(u, v) * 2,
          th = Math.atan2(v, u);
        const jr = J![Math.min(1023, ((r * kk) / 40) * 1023) | 0];
        f = jr * Math.cos(order * th) + s * J![Math.min(1023, ((r * kk * 0.78) / 40) * 1023) | 0] * Math.sin(order * th + 0.7);
        f *= 1.6;
      } else {
        const X = (u + 0.5) * Math.PI,
          Y = (v + 0.5) * Math.PI;
        f = Math.cos(n * X) * Math.cos(m * Y) + s * Math.cos(m * X) * Math.cos(n * Y);
        f *= 0.7;
      }
      let t: number;
      if (style === 'field') t = clamp(f * 0.5 + 0.5);
      else {
        const e = f / width;
        t = Math.exp(-e * e);
        if (style === 'sand') t *= clamp(1 - gr + gr * 2 * rnd(), 0, 1) * (0.7 + 0.3 * Math.exp(-e * e * 0.1));
      }
      const li = ((clamp(t) * 1023) | 0) * 3,
        i = (y * w + x) * 4;
      o[i] = lut[li];
      o[i + 1] = lut[li + 1];
      o[i + 2] = lut[li + 2];
      o[i + 3] = 255;
    }
  ctx.putImageData(out, 0, 0);
};

export const chladni: LayerTypeDef = {
  id: 'chladni',
  name: 'Chladni',
  blurb: 'As linhas onde a areia pára numa placa a vibrar: padrões de ondas estacionárias.',
  draw: drawChladni,
  params: [
    ...group(
      'Vibração',
      SEL(
        'plate',
        'Placa',
        [
          ['square', 'Quadrada'],
          ['circle', 'Circular'],
        ],
        'square',
      ),
      R('n', 'Modo n', 1, 24, 0.01, 5),
      R('m', 'Modo m', 1, 24, 0.01, 8),
      R('mix', 'Mistura de modos', -1, 1, 0.01, 1),
      R('zoom', 'Zoom', 0.3, 3, 0.01, 1),
      R('angle', 'Rotação', 0, 360, 1, 0, '°'),
    ),
    ...group(
      'Aspeto',
      SEL(
        'style',
        'Estilo',
        [
          ['sand', 'Areia'],
          ['lines', 'Linhas'],
          ['field', 'Campo'],
        ],
        'sand',
      ),
      R('line', 'Espessura da linha', 0.01, 0.5, 0.005, 0.08),
      R('grain', 'Grão da areia', 0, 1, 0.01, 0.55),
      NC,
    ),
  ],
};

/* ============================== FILOTAXIA ==============================
 * Girassóis, pinhas e couves: cada semente nasce rodada do mesmo ângulo, o ângulo de ouro (137,508°), e a distância
 * cresce com a raiz quadrada. É a forma que arruma mais sementes sem deixar buracos. Mexe no ângulo e vê a estrutura desfazer-se. */
const GOLDEN = 137.50776405;
const drawPhyllo: DrawFn = (ctx, w, h, L, S) => {
  const p = L.p;
  const cols = useCols(L);
  const N = Math.round(p.count);
  const ang = ((GOLDEN + p.tweak) * Math.PI) / 180;
  const R0 = (p.spread * S * 0.5) / Math.sqrt(N);
  const cx = w / 2 + p.posX * S,
    cy = h / 2 + p.posY * S;
  const rot = (p.rot * Math.PI) / 180;
  const r = mulberry(L.seed);
  ctx.save();
  if (p.glow) ctx.globalCompositeOperation = 'lighter';
  ctx.lineWidth = Math.max(0.5, (p.line * S) / 1000);
  const style = p.style as string;
  const pos: [number, number][] = [];
  for (let i = 1; i <= N; i++) {
    const t = i / N;
    const rr = R0 * Math.sqrt(i) * (1 + p.curve * (t - 0.5));
    const th = i * ang + rot;
    const x = cx + rr * Math.cos(th),
      y = cy + rr * Math.sin(th);
    pos.push([x, y]);
    const ct = p.colorBy === 'index' ? t : p.colorBy === 'radius' ? clamp(rr / (R0 * Math.sqrt(N))) : (((th / TAU) % 1) + 1) % 1;
    const col = palAt(cols, (ct * p.cycles) % 1 || ct);
    const grow = p.size * (p.sizeMode === 'grow' ? 0.35 + 1.3 * t : p.sizeMode === 'shrink' ? 1.65 - 1.3 * t : 1);
    const s = R0 * grow * (1 + p.jitter * (r() - 0.5));
    ctx.fillStyle = `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${p.alpha})`;
    ctx.strokeStyle = `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${Math.min(1, p.alpha + 0.2)})`;
    if (style === 'dots') {
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.3, s * 0.5), 0, TAU);
      ctx.fill();
    } else if (style === 'rings') {
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.3, s * 0.5), 0, TAU);
      ctx.stroke();
    } else if (style === 'petals') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(th);
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(0.4, s * 1.1), Math.max(0.3, s * 0.38), 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    } else if (style === 'squares') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(th);
      const q = Math.max(0.5, s * 0.8);
      ctx.fillRect(-q / 2, -q / 2, q, q);
      ctx.restore();
    }
  }
  if (style === 'lines') {
    // as espirais visíveis (parastiquias): liga cada semente à que está p.parastichy lugares à frente
    const st = Math.max(1, Math.round(p.parastichy));
    for (let i = 0; i + st < pos.length; i++) {
      const c = palAt(cols, (i / N) * p.cycles % 1 || i / N);
      ctx.strokeStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${p.alpha})`;
      ctx.beginPath();
      ctx.moveTo(pos[i][0], pos[i][1]);
      ctx.lineTo(pos[i + st][0], pos[i + st][1]);
      ctx.stroke();
    }
  }
  ctx.restore();
};

export const phyllotaxis: LayerTypeDef = {
  id: 'phyllotaxis',
  handles: centerHandles('posX', 'posY', 'Mover o girassol', 0.6),
  name: 'Filotaxia',
  blurb: 'Girassol: sementes rodadas do ângulo de ouro. Desvia o ângulo e vê a ordem desfazer-se.',
  draw: drawPhyllo,
  params: [
    ...group(
      'Espiral',
      RS('count', 'Sementes', 30, 5000, 10, 1400),
      R('tweak', 'Desvio do ângulo de ouro', -3, 3, 0.0005, 0, '°'),
      R('spread', 'Tamanho', 0.2, 1.4, 0.01, 0.9),
      R('curve', 'Curvatura', -0.6, 0.6, 0.01, 0),
      R('rot', 'Rotação', 0, 360, 1, 0, '°'),
      R('posX', 'Posição X', -0.6, 0.6, 0.01, 0),
      R('posY', 'Posição Y', -0.6, 0.6, 0.01, 0),
    ),
    ...group(
      'Formas',
      SEL(
        'style',
        'Estilo',
        [
          ['dots', 'Pontos'],
          ['petals', 'Pétalas'],
          ['rings', 'Anéis'],
          ['squares', 'Quadrados'],
          ['lines', 'Espirais'],
        ],
        'dots',
      ),
      SEL(
        'sizeMode',
        'Tamanho das formas',
        [
          ['grow', 'Crescem para fora'],
          ['shrink', 'Encolhem para fora'],
          ['flat', 'Iguais'],
        ],
        'grow',
      ),
      R('size', 'Escala das formas', 0.2, 3, 0.01, 1.2),
      R('jitter', 'Irregularidade', 0, 1, 0.01, 0),
      R('alpha', 'Opacidade', 0.1, 1, 0.01, 0.95),
      R('line', 'Espessura da linha', 0.3, 8, 0.1, 1.2),
      R('parastichy', 'Passo das espirais', 1, 89, 1, 21),
      CHK('glow', 'Luz aditiva', false),
    ),
    ...group(
      'Cor',
      SEL(
        'colorBy',
        'Cor segundo',
        [
          ['index', 'Ordem'],
          ['radius', 'Distância'],
          ['angle', 'Ângulo'],
        ],
        'index',
      ),
      R('cycles', 'Ciclos de cor', 1, 6, 1, 1),
      NC,
    ),
  ],
};
