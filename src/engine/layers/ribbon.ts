import { CHK, group, NC, R, RH, SEL } from '../controls';
import type { DrawFn, Handle, Layer, LayerTypeDef, Params } from '../types';
import { clamp, lerp, palAt, TAU, useCols } from '../util';
import { filmColor } from './film';

/* ============================== FITA 3D ==============================
 * Uma fita que segue uma curva suave (Catmull–Rom) por cinco pontos 3D, com torção, afilamento e um material de verdade.
 * Não é um desenho por faces chapadas: a malha é rasterizada pixel a pixel, com z-buffer, normais interpoladas
 * e um ambiente de estúdio (céu, chão, duas softboxes) para o cromado, o cetim e a película iridescente refletirem algo.
 * Os cinco pontos são handles no palco: arrasta-os; com Alt, arrastar na vertical muda a profundidade. */

export const NPTS = 5;
export const RIBBON_DEFAULTS = [
  [-0.4, 0.16, 0.15],
  [-0.2, -0.2, -0.1],
  [0.04, 0.12, 0.22],
  [0.26, -0.2, -0.12],
  [0.42, 0.1, 0.1],
];
const pk = (i: number, a: 'x' | 'y' | 'z') => `p${i}${a}`;

type V3 = [number, number, number];
const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm3 = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function controlPoints(p: Params): V3[] {
  return Array.from({ length: NPTS }, (_, i) => [p[pk(i, 'x')], p[pk(i, 'y')], p[pk(i, 'z')]] as V3);
}

function catmull(P: V3[], closed: boolean, u: number): { pos: V3; tan: V3 } {
  const n = P.length;
  const segs = closed ? n : n - 1;
  const f = clamp(u, 0, 0.999999) * segs;
  const i = Math.floor(f),
    t = f - i;
  const at = (k: number) => (closed ? P[((k % n) + n) % n] : P[clamp(k, 0, n - 1)]);
  const p0 = at(i - 1),
    p1 = at(i),
    p2 = at(i + 1),
    p3 = at(i + 2);
  const t2 = t * t,
    t3 = t2 * t;
  const pos: V3 = [0, 0, 0],
    tan: V3 = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    pos[c] = 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3);
    tan[c] = 0.5 * (-p0[c] + p2[c] + 2 * (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t + 3 * (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t2);
  }
  return { pos, tan: norm3(tan) };
}

/** Rotação da câmara (X, depois Y, depois Z) e projeção em perspetiva. Coordenadas em unidades de S, z positivo = para o espectador. */
function camera(p: Params) {
  const ax = (p.rotX * Math.PI) / 180,
    ay = (p.rotY * Math.PI) / 180,
    az = (p.rotZ * Math.PI) / 180;
  const cx = Math.cos(ax), sx = Math.sin(ax), cy = Math.cos(ay), sy = Math.sin(ay), cz = Math.cos(az), sz = Math.sin(az);
  const rot = (v: V3): V3 => {
    let [x, y, z] = v;
    let t = y * cx - z * sx;
    z = y * sx + z * cx;
    y = t;
    t = x * cy + z * sy;
    z = -x * sy + z * cy;
    x = t;
    t = x * cz - y * sz;
    y = x * sz + y * cz;
    x = t;
    return [x, y, z];
  };
  const f = p.persp;
  const proj = (v: V3, w: number, h: number, S: number): [number, number, number] => {
    const r = rot(v);
    const s = f / (f - r[2]);
    return [w / 2 + r[0] * s * S * p.scale + p.shiftX * S, h / 2 + r[1] * s * S * p.scale + p.shiftY * S, s];
  };
  return { rot, proj };
}

/* ---------- ambiente de estúdio ---------- */
interface Env {
  (x: number, y: number, z: number): V3;
}
function makeEnv(cols: string[], p: Params): Env {
  const c = (i: number) => palAt(cols, i);
  const top = c(1),
    mid = c(0.5),
    low = c(0);
  const la = (p.light * Math.PI) / 180;
  const L1 = norm3([Math.cos(la) * 0.7, -Math.sin(la) * 0.7 - 0.2, 0.7]);
  const L2 = norm3([-Math.cos(la) * 0.8, Math.sin(la) * 0.5 + 0.4, 0.3]);
  const k = p.envContrast;
  return (x, y, z) => {
    // y negativo = para cima (ecrã); céu em cima, chão em baixo
    const up = clamp(0.5 - y * 0.5, 0, 1);
    let r = lerp(low[0] * 0.55, up < 0.5 ? mid[0] : top[0], up < 0.5 ? up * 2 : (up - 0.5) * 2 + 0.0);
    let g = lerp(low[1] * 0.55, up < 0.5 ? mid[1] : top[1], up < 0.5 ? up * 2 : (up - 0.5) * 2 + 0.0);
    let b = lerp(low[2] * 0.55, up < 0.5 ? mid[2] : top[2], up < 0.5 ? up * 2 : (up - 0.5) * 2 + 0.0);
    const d1 = x * L1[0] + y * L1[1] + z * L1[2],
      d2 = x * L2[0] + y * L2[1] + z * L2[2];
    const s1 = Math.exp((d1 - 1) * 9) * 1.9 * k,
      s2 = Math.exp((d2 - 1) * 14) * 1.2 * k;
    const rim = Math.max(0, -z) * 0.5;
    r = (r - 0.18) * k + 0.18 + s1 * 255 + s2 * 215 + rim * 40;
    g = (g - 0.18) * k + 0.18 + s1 * 255 + s2 * 220 + rim * 40;
    b = (b - 0.18) * k + 0.18 + s1 * 255 + s2 * 235 + rim * 40;
    return [r, g, b];
  };
}

const drawRibbon: DrawFn = (ctx, w, h, L, S) => {
  const p = L.p;
  const cols = useCols(L);
  const P = controlPoints(p);
  const closed = !!p.closed;
  const cam = camera(p);
  const M = 180,
    K = 14;
  const hwBase = p.width;

  // quadro (T, B, N) ao longo da curva, com torção
  const ring: { pos: V3; B: V3; N: V3; hw: number }[] = [];
  let prevB: V3 | null = null;
  const nS = closed ? M : M + 1;
  for (let m = 0; m < nS; m++) {
    const u = closed ? m / M : m / M;
    const { pos, tan } = catmull(P, closed, Math.min(u, 0.999999));
    // transporte paralelo: o quadro roda o mínimo possível entre amostras (sem "saltos" de torção)
    let B: V3;
    if (!prevB) {
      B = cross(tan, [0, 0, 1]);
      if (Math.hypot(...B) < 0.05) B = cross(tan, [0, 1, 0]);
      B = norm3(B);
    } else {
      const proj = dot3(prevB, tan);
      B = norm3([prevB[0] - tan[0] * proj, prevB[1] - tan[1] * proj, prevB[2] - tan[2] * proj]);
    }
    prevB = B;
    const N0 = cross(tan, B);
    const a = p.twist * Math.PI * u * (closed ? 1 : 1) + (p.phase * Math.PI) / 180;
    const ca = Math.cos(a),
      sa = Math.sin(a);
    const Bt: V3 = [B[0] * ca + N0[0] * sa, B[1] * ca + N0[1] * sa, B[2] * ca + N0[2] * sa];
    const Nt: V3 = [-B[0] * sa + N0[0] * ca, -B[1] * sa + N0[1] * ca, -B[2] * sa + N0[2] * ca];
    const taper = closed ? 1 : 1 - p.taper * Math.pow(Math.abs(2 * u - 1), 1.6);
    ring.push({ pos, B: Bt, N: Nt, hw: hwBase * Math.max(0.04, taper) });
  }

  // supersampling conforme o tamanho
  const px = w * h;
  const ss = px <= 1.3e6 ? 3 : px <= 5.5e6 ? 2 : 1;
  const W = w * ss,
    H = h * ss;
  const zbuf = new Float32Array(W * H).fill(-1e9);
  const buf = new Uint8ClampedArray(W * H * 4);

  // vértices projetados + atributos
  const rows = ring.length;
  const vx = new Float32Array(rows * (K + 1)),
    vy = new Float32Array(rows * (K + 1)),
    vz = new Float32Array(rows * (K + 1));
  const nx = new Float32Array(rows * (K + 1)),
    ny = new Float32Array(rows * (K + 1)),
    nz = new Float32Array(rows * (K + 1));
  for (let m = 0; m < rows; m++) {
    const r = ring[m];
    for (let j = 0; j <= K; j++) {
      const v = (j / K) * 2 - 1;
      const bulge = p.bend * 0.5 * (1 - v * v) * r.hw;
      const pos: V3 = [r.pos[0] + r.B[0] * r.hw * v + r.N[0] * bulge, r.pos[1] + r.B[1] * r.hw * v + r.N[1] * bulge, r.pos[2] + r.B[2] * r.hw * v + r.N[2] * bulge];
      const n3 = norm3([r.N[0] - r.B[0] * p.bend * v * 1.3, r.N[1] - r.B[1] * p.bend * v * 1.3, r.N[2] - r.B[2] * p.bend * v * 1.3]);
      const rn = cam.rot(n3);
      const [sx, sy] = cam.proj(pos, w, h, S);
      const i = m * (K + 1) + j;
      vx[i] = sx * ss;
      vy[i] = sy * ss;
      vz[i] = cam.rot(pos)[2];
      nx[i] = rn[0];
      ny[i] = rn[1];
      nz[i] = rn[2];
    }
  }

  const env = makeEnv(cols, p);
  const la = (p.light * Math.PI) / 180;
  const Ld = norm3([Math.cos(la) * 0.7, -Math.sin(la) * 0.7 - 0.25, 0.75]);
  const mat = p.material as string;
  const gloss = p.gloss;
  const spPow = 6 + gloss * 160;
  // película iridescente: tabela (espessura × cosθ) → cor
  const FT = 192,
    FC = 96;
  let film: Float32Array | null = null;
  if (mat === 'film') {
    film = new Float32Array(FT * FC * 3);
    for (let a = 0; a < FT; a++)
      for (let b = 0; b < FC; b++) {
        const c = filmColor(150 + (a / (FT - 1)) * 750, 1.33, 0.25 + 0.75 * (b / (FC - 1)), 1.0, 1.15);
        film.set(c.slice(0, 3).map((v) => v * 255), (a * FC + b) * 3);
      }
  }
  const sideTwo = !!p.twoTone;

  const shade = (Nx: number, Ny: number, Nz: number, u: number, v: number, zd: number, out: Float32Array) => {
    let back = false;
    const l = Math.hypot(Nx, Ny, Nz) || 1;
    Nx /= l;
    Ny /= l;
    Nz /= l;
    if (Nz < 0) {
      back = true;
      Nx = -Nx;
      Ny = -Ny;
      Nz = -Nz;
    }
    let ct = p.colorBy === 'v' ? (v + 1) / 2 : p.colorBy === 'depth' ? clamp(0.5 + zd * 0.9) : u;
    ct = (ct * p.cycles) % 1;
    if (back && sideTwo) ct = 1 - ct;
    const base = palAt(cols, ct);
    // reflexão do raio de visão (0,0,1)
    const ndv = Nz;
    const Rx = 2 * ndv * Nx,
      Ry = 2 * ndv * Ny,
      Rz = 2 * ndv * Nz - 1;
    const fres = Math.pow(1 - ndv, 3);
    let r: number, g: number, b: number;
    if (mat === 'chrome') {
      const e = env(Rx, Ry, Rz);
      const t = 0.45;
      r = e[0] * (1 - t) + e[0] * (base[0] / 255) * t * 1.6;
      g = e[1] * (1 - t) + e[1] * (base[1] / 255) * t * 1.6;
      b = e[2] * (1 - t) + e[2] * (base[2] / 255) * t * 1.6;
    } else if (mat === 'film' && film) {
      // a espessura varia ao longo da fita e um pouco com a largura: dá as franjas de cor da película
      const th = clamp((p.filmThick - 150) / 750 + 0.2 * Math.sin(u * TAU * 1.5 + v) + (u - 0.5) * 0.3);
      const a = Math.min(FT - 1, (th * (FT - 1)) | 0);
      const bidx = Math.min(FC - 1, (clamp((ndv - 0.25) / 0.75) * (FC - 1)) | 0);
      const o = (a * FC + bidx) * 3;
      const e = env(Rx, Ry, Rz);
      const k = 0.55 + 0.45 * (e[0] / 255);
      r = film[o] * k + e[0] * 0.18;
      g = film[o + 1] * k + e[1] * 0.18;
      b = film[o + 2] * k + e[2] * 0.18;
    } else if (mat === 'matte') {
      const d = Math.max(0, Nx * Ld[0] + Ny * Ld[1] + Nz * Ld[2]);
      const k = 0.25 + 0.75 * d;
      r = base[0] * k;
      g = base[1] * k;
      b = base[2] * k;
    } else {
      // cetim (satin) e plástico brilhante (candy)
      const d = Math.max(0, Nx * Ld[0] + Ny * Ld[1] + Nz * Ld[2]);
      const wrap = mat === 'satin' ? 0.55 : 0.25;
      const dif = (d + wrap) / (1 + wrap);
      const hx = Ld[0] + 0,
        hy = Ld[1] + 0,
        hz = Ld[2] + 1;
      const hl = Math.hypot(hx, hy, hz);
      const nh = Math.max(0, (Nx * hx + Ny * hy + Nz * hz) / hl);
      const spec = Math.pow(nh, spPow) * (mat === 'candy' ? 1.1 : 0.55);
      const e = env(Rx, Ry, Rz);
      const eK = (mat === 'candy' ? 0.25 : 0.35) * gloss + fres * 0.45;
      r = base[0] * (0.22 + 0.78 * dif) * (1 - eK * 0.5) + e[0] * eK + spec * 255;
      g = base[1] * (0.22 + 0.78 * dif) * (1 - eK * 0.5) + e[1] * eK + spec * 255;
      b = base[2] * (0.22 + 0.78 * dif) * (1 - eK * 0.5) + e[2] * eK + spec * 255;
    }
    if (back && p.backDim > 0) {
      const k = 1 - p.backDim * 0.55;
      r *= k;
      g *= k;
      b *= k;
    }
    // brilho de contorno
    const rimK = p.rim * fres;
    out[0] = r + rimK * 255;
    out[1] = g + rimK * 255;
    out[2] = b + rimK * 255;
  };

  // rasterização dos triângulos
  const tmp = new Float32Array(3);
  const tri = (i0: number, i1: number, i2: number, u0: number, v0: number, u1: number, v1: number, u2: number, v2: number) => {
    const x0 = vx[i0], y0 = vy[i0], x1 = vx[i1], y1 = vy[i1], x2 = vx[i2], y2 = vy[i2];
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (Math.abs(area) < 1e-9) return;
    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2))),
      maxX = Math.min(W - 1, Math.ceil(Math.max(x0, x1, x2))),
      minY = Math.max(0, Math.floor(Math.min(y0, y1, y2))),
      maxY = Math.min(H - 1, Math.ceil(Math.max(y0, y1, y2)));
    const inv = 1 / area;
    for (let y = minY; y <= maxY; y++) {
      const py = y + 0.5;
      for (let x = minX; x <= maxX; x++) {
        const pxx = x + 0.5;
        const w0 = ((x1 - pxx) * (y2 - py) - (x2 - pxx) * (y1 - py)) * inv;
        const w1 = ((x2 - pxx) * (y0 - py) - (x0 - pxx) * (y2 - py)) * inv;
        const w2 = 1 - w0 - w1;
        if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
        const z = w0 * vz[i0] + w1 * vz[i1] + w2 * vz[i2];
        const zi = y * W + x;
        if (z <= zbuf[zi]) continue;
        zbuf[zi] = z;
        shade(
          w0 * nx[i0] + w1 * nx[i1] + w2 * nx[i2],
          w0 * ny[i0] + w1 * ny[i1] + w2 * ny[i2],
          w0 * nz[i0] + w1 * nz[i1] + w2 * nz[i2],
          w0 * u0 + w1 * u1 + w2 * u2,
          w0 * v0 + w1 * v1 + w2 * v2,
          z,
          tmp,
        );
        const o = zi * 4;
        buf[o] = tmp[0];
        buf[o + 1] = tmp[1];
        buf[o + 2] = tmp[2];
        buf[o + 3] = 255;
      }
    }
  };
  const segs = closed ? rows : rows - 1;
  for (let m = 0; m < segs; m++) {
    const m2 = (m + 1) % rows;
    const ua = m / (closed ? M : M),
      ub = (m + 1) / (closed ? M : M);
    for (let j = 0; j < K; j++) {
      const va = (j / K) * 2 - 1,
        vb = ((j + 1) / K) * 2 - 1;
      const a = m * (K + 1) + j,
        b = m2 * (K + 1) + j,
        c = m2 * (K + 1) + j + 1,
        d = m * (K + 1) + j + 1;
      tri(a, b, d, ua, va, ub, va, ua, vb);
      tri(b, c, d, ub, va, ub, vb, ua, vb);
    }
  }

  // redução do supersampling (média em alfa pré-multiplicado)
  const out = ctx.createImageData(w, h);
  const o = out.data;
  const n2 = ss * ss;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < ss; sy++)
        for (let sx = 0; sx < ss; sx++) {
          const i = ((y * ss + sy) * W + x * ss + sx) * 4;
          const al = buf[i + 3];
          if (al) {
            r += buf[i];
            g += buf[i + 1];
            b += buf[i + 2];
            a += al;
          }
        }
      const oi = (y * w + x) * 4;
      if (a) {
        const cover = a / 255;
        o[oi] = r / cover;
        o[oi + 1] = g / cover;
        o[oi + 2] = b / cover;
        o[oi + 3] = a / n2;
      }
    }
  ctx.putImageData(out, 0, 0);
};

/* ---------- handles no palco ---------- */
function ribbonHandles(L: Layer, w: number, h: number, S: number): Handle[] {
  const p = L.p;
  const cam = camera(p);
  const hs: Handle[] = [];
  for (let i = 0; i < NPTS; i++) {
    const [sx, sy] = cam.proj([p[pk(i, 'x')], p[pk(i, 'y')], p[pk(i, 'z')]], w, h, S);
    hs.push({
      id: `pt${i}`,
      x: sx,
      y: sy,
      join: i > 0,
      label: `Ponto ${i + 1}`,
      hint: 'Alt + arrastar na vertical: profundidade',
      snap: false,
      set: (start, x, y, o) => {
        const c2 = camera(start);
        const z0 = start[pk(i, 'z')];
        if (o.alt) return { [pk(i, 'z')]: +clamp(z0 + ((o.y0 - y) / o.S) * 1.6, -1, 1).toFixed(3) };
        // inverte a projeção por aproximações sucessivas: leva o ponto até onde o cursor está
        let X = start[pk(i, 'x')],
          Y = start[pk(i, 'y')];
        for (let it = 0; it < 8; it++) {
          const [px, py, s] = c2.proj([X, Y, z0], o.w, o.h, o.S);
          X += (x - px) / (o.S * start.scale * s);
          Y += (y - py) / (o.S * start.scale * s);
        }
        return { [pk(i, 'x')]: +clamp(X, -0.9, 0.9).toFixed(3), [pk(i, 'y')]: +clamp(Y, -0.9, 0.9).toFixed(3) };
      },
    });
  }
  // largura: um handle ao lado do ponto do meio
  const mid = catmull(controlPoints(p), !!p.closed, 0.5);
  let B = cross(mid.tan, [0, 0, 1]);
  if (Math.hypot(...B) < 0.05) B = cross(mid.tan, [0, 1, 0]);
  B = norm3(B);
  const [mx, my] = cam.proj(mid.pos, w, h, S);
  const [wx, wy] = cam.proj([mid.pos[0] + B[0] * p.width, mid.pos[1] + B[1] * p.width, mid.pos[2] + B[2] * p.width], w, h, S);
  hs.push({
    id: 'width',
    kind: 'ring',
    x: wx,
    y: wy,
    label: 'Largura da fita',
    snap: false,
    set: (start, x, y, o) => {
      const [cx, cy] = camera(start).proj(mid.pos, o.w, o.h, o.S);
      return { width: +clamp(Math.hypot(x - cx, y - cy) / (o.S * start.scale), 0.02, 0.4).toFixed(3) };
    },
  });
  void mx;
  void my;
  return hs;
}

export const ribbon: LayerTypeDef = {
  id: 'ribbon',
  name: 'Fita 3D',
  blurb: 'Fita que segue uma curva que tu desenhas com handles, com cromado, cetim ou película iridescente.',
  draw: drawRibbon,
  handles: ribbonHandles,
  params: [
    ...group(
      'Material',
      SEL(
        'material',
        'Material',
        [
          ['chrome', 'Cromado'],
          ['satin', 'Cetim'],
          ['film', 'Película iridescente'],
          ['candy', 'Plástico brilhante'],
          ['matte', 'Mate'],
        ],
        'chrome',
      ),
      R('gloss', 'Brilho', 0, 1, 0.01, 0.7),
      R('envContrast', 'Contraste do estúdio', 0.4, 2.2, 0.01, 1.2),
      R('light', 'Direção da luz', 0, 360, 1, 50, '°'),
      R('rim', 'Luz de contorno', 0, 1, 0.01, 0.25),
      R('filmThick', 'Espessura da película', 200, 900, 5, 520, 'nm'),
      CHK('twoTone', 'Verso com a cor inversa', true),
      R('backDim', 'Escurecer o verso', 0, 1, 0.01, 0.3),
    ),
    ...group(
      'Forma',
      R('width', 'Largura', 0.02, 0.4, 0.005, 0.095),
      R('twist', 'Torção (meias-voltas)', -6, 6, 0.05, 2),
      R('phase', 'Fase da torção', 0, 360, 1, 0, '°'),
      R('taper', 'Afilar as pontas', 0, 1, 0.01, 0.5),
      R('bend', 'Curvatura da secção', 0, 1.5, 0.01, 0.5),
      CHK('closed', 'Fechar em laço', false),
    ),
    ...group(
      'Vista',
      R('rotX', 'Rotação X', -180, 180, 1, 0, '°'),
      R('rotY', 'Rotação Y', -180, 180, 1, 0, '°'),
      R('rotZ', 'Rotação Z', -180, 180, 1, 0, '°'),
      R('persp', 'Perspetiva', 2, 24, 0.5, 6),
      R('scale', 'Tamanho', 0.4, 2.2, 0.01, 0.92),
      R('shiftX', 'Posição X', -0.6, 0.6, 0.01, 0),
      R('shiftY', 'Posição Y', -0.6, 0.6, 0.01, 0),
    ),
    ...group(
      'Cor',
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
      R('cycles', 'Ciclos de cor', 1, 5, 1, 1),
      NC,
    ),
    ...group(
      'Caminho',
      ...RIBBON_DEFAULTS.flatMap((pt, i) => [RH(pk(i, 'x'), `Ponto ${i + 1} x`, -0.9, 0.9, 0.001, pt[0]), RH(pk(i, 'y'), `Ponto ${i + 1} y`, -0.9, 0.9, 0.001, pt[1]), RH(pk(i, 'z'), `Ponto ${i + 1} z`, -1, 1, 0.001, pt[2])]),
    ),
  ],
};
