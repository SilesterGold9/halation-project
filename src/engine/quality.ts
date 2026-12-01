import { randomScene } from './scene';
import type { Scene } from './types';

export interface Score {
  score: number;
  mean: number;
  std: number;
  white: number;
  black: number;
  noise: number;
}

/** Mede se uma imagem é "agradável": nem lavada, nem escura, com contraste e sem ruído caótico. Pensado para miniaturas (~100 px). */
export function scoreImage(d: Uint8ClampedArray, w: number, h: number): Score {
  const n = w * h;
  const L = new Float32Array(n);
  let sum = 0,
    white = 0,
    black = 0;
  for (let i = 0; i < n; i++) {
    const l = (0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]) / 255;
    L[i] = l;
    sum += l;
    if (l > 0.93) white++;
    if (l < 0.06) black++;
  }
  const mean = sum / n;
  let v = 0,
    edge = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const l = L[y * w + x];
      v += (l - mean) * (l - mean);
      if (x + 1 < w) edge += Math.abs(l - L[y * w + x + 1]);
      if (y + 1 < h) edge += Math.abs(l - L[(y + 1) * w + x]);
    }
  const std = Math.sqrt(v / n);
  const noise = edge / (2 * n);
  white /= n;
  black /= n;
  let s = 1;
  s -= Math.max(0, Math.abs(mean - 0.42) - 0.2) * 2.2; // média de luz longe do meio-termo
  s -= Math.max(0, 0.13 - std) * 5; // sem contraste
  s -= Math.max(0, white - 0.06) * 4; // tudo queimado
  s -= Math.max(0, black - 0.3) * 2.2; // tudo preto
  s -= Math.max(0, noise - 0.07) * 5; // ruído de alta frequência
  return { score: s, mean, std, white, black, noise };
}

/**
 * Gera `n` cenas aleatórias, renderiza cada uma pequena e devolve uma das melhores (escolha ponderada entre
 * as 2 primeiras, para não dar sempre o mesmo "estilo seguro").
 */
export async function bestRandomScene(
  prev: Scene,
  renderSmall: (scene: Scene) => Promise<{ data: Uint8ClampedArray; w: number; h: number }>,
  n = 6,
): Promise<Scene> {
  const cands: { scene: Scene; score: number }[] = [];
  for (let i = 0; i < n; i++) {
    const scene = randomScene(prev);
    try {
      const { data, w, h } = await renderSmall(scene);
      cands.push({ scene, score: scoreImage(data, w, h).score });
    } catch {
      /* candidato falhou: ignora */
    }
  }
  if (!cands.length) return randomScene(prev);
  cands.sort((a, b) => b.score - a.score);
  return cands[Math.random() < 0.7 ? 0 : Math.min(1, cands.length - 1)].scene;
}
