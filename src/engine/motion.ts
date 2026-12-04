import { TYPES } from './registry';
import type { Layer, RangeControl, Scene, Wave } from './types';
import { clamp, TAU } from './util';

/** Modo Movimento: os parâmetros contínuos de cada camada oscilam em torno do valor que escolheste. */
export interface Motion {
  /** Duração de um ciclo, em segundos. */
  duration: number;
  fps: number;
  /** 0..1: fração do intervalo de cada parâmetro que a oscilação percorre (no máximo). */
  amount: number;
  /** Ciclos completos por loop: 1 = lento e suave, 2 = o dobro da velocidade. */
  cycles: 1 | 2 | 3;
  /** O grão muda a cada frame (como película). */
  liveGrain: boolean;
}

export const defaultMotion: Motion = { duration: 6, fps: 30, amount: 0.35, cycles: 1, liveGrain: true };

export const frameCount = (m: Motion) => Math.max(2, Math.round(m.duration * m.fps));

function hash01(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** Parâmetros que podem oscilar sem "saltar": contínuos (não contagens nem índices). */
export function animatable(L: Layer): RangeControl[] {
  const T = TYPES[L.type];
  if (!T || L.type === 'grain') return [];
  return T.params.filter((c): c is RangeControl => c.t === 'range' && c.k !== 'ncolors' && !c.noMotion && !(c.step >= 1 && c.max - c.min <= 24));
}

/** Parâmetros de posição (o objeto "vagueia" quando estes animam). */
export const isPosKey = (k: string) => /^(x|y|cx|cy|ox|oy|posX|posY|shiftX|shiftY|p\d[xyz])$/.test(k);
/** Ângulos de volta inteira: podem girar 360° sem saltar. */
export const isSpin = (c: RangeControl) => c.u === '°' && c.max - c.min === 360;

const frac = (x: number) => x - Math.floor(x);
const smooth = (x: number) => x * x * (3 - 2 * x);

function lattice(ix: number, iy: number, seed: number) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; // -1..1
}
function valueNoise(x: number, y: number, seed: number) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = smooth(x - ix), fy = smooth(y - iy);
  const a = lattice(ix, iy, seed), b = lattice(ix + 1, iy, seed), c = lattice(ix, iy + 1, seed), d = lattice(ix + 1, iy + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** Forma de onda em [-1,1], periódica em u (1 = um ciclo). O ruído amostra um círculo no espaço do ruído: volta ao início sem emenda. */
export function waveValue(w: Wave, u: number, seed = 0): number {
  switch (w) {
    case 'pingpong':
      return 2 * Math.abs(2 * frac(u - 0.25) - 1) - 1;
    case 'ease': {
      const tri = Math.abs(2 * frac(u - 0.25) - 1); // 1→0→1
      return 2 * smooth(1 - tri) - 1;
    }
    case 'noise': {
      const a = TAU * u, R = 0.9;
      return clamp(valueNoise(Math.cos(a) * R + 7.3, Math.sin(a) * R + 3.1, seed) * 1.6, -1, 1);
    }
    default:
      return Math.sin(TAU * u);
  }
}

/** A camada anima neste momento? */
export const layerAnimates = (L: Layer) => L.mo?.on !== false;

/** Valor de um parâmetro no instante t ∈ [0,1). Periódico: t=0 e t=1 dão exatamente o mesmo. */
export function motionValue(L: Layer, c: RangeControl, t: number, m: Motion) {
  const base = Number(L.p[c.k] ?? c.d);
  const mo = L.mo;
  if (mo && (mo.pin?.includes(c.k) || (mo.pinPos && isPosKey(c.k)))) return base;
  const cycles = m.cycles * Math.round(mo?.speed ?? 1);
  const h = hash01(`${L.id}:${c.k}`);
  if (mo?.spin && isSpin(c)) {
    const v = base + 360 * frac(cycles * t + (mo.phase ?? 0));
    return c.min + (((v - c.min) % 360) + 360) % 360;
  }
  const amp = m.amount * (mo?.amount ?? 1) * (c.max - c.min) * 0.5;
  const w = mo?.wave ?? 'sine';
  const v = base + amp * waveValue(w, cycles * t + (mo?.phase ?? 0) + h, Math.floor(h * 1e6));
  const q = c.step >= 1 ? Math.round(v) : v;
  return clamp(q, c.min, c.max);
}

/**
 * A cena no frame i de n. Cada camada ganha uma fase própria, por isso nada se move em uníssono.
 * O primeiro e o último frame ficam um passo antes de se repetirem: o GIF/vídeo fecha o loop sem soluço.
 */
export function frameScene(scene: Scene, i: number, n: number, m: Motion): Scene {
  const t = i / n;
  return {
    ...scene,
    layers: scene.layers.map((L) => {
      if (!L.visible || !layerAnimates(L)) return L;
      if (L.type === 'grain') return m.liveGrain ? { ...L, seed: (L.seed + i * 7919) >>> 0 } : L;
      const ps = animatable(L);
      if (!ps.length || m.amount <= 0) return L;
      const p = { ...L.p };
      for (const c of ps) p[c.k] = motionValue(L, c, t, m);
      return { ...L, p };
    }),
  };
}
