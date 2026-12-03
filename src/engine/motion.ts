import { TYPES } from './registry';
import type { Layer, RangeControl, Scene } from './types';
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

/** Valor de um parâmetro no instante t ∈ [0,1). Periódico: t=0 e t=1 dão exatamente o mesmo. */
export function motionValue(L: Layer, c: RangeControl, t: number, m: Motion) {
  const base = Number(L.p[c.k] ?? c.d);
  const amp = m.amount * (c.max - c.min) * 0.5;
  const v = base + amp * Math.sin(TAU * (m.cycles * t + hash01(`${L.id}:${c.k}`)));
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
      if (!L.visible) return L;
      if (L.type === 'grain') return m.liveGrain ? { ...L, seed: (L.seed + i * 7919) >>> 0 } : L;
      const ps = animatable(L);
      if (!ps.length || m.amount <= 0) return L;
      const p = { ...L.p };
      for (const c of ps) p[c.k] = motionValue(L, c, t, m);
      return { ...L, p };
    }),
  };
}
