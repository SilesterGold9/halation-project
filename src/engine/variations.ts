import { PALETTES } from './palettes';
import { randomizeParams, newSeed } from './scene';
import type { Scene } from './types';

/**
 * Variações da cena atual: mesma composição, outra "tiragem". Reseed de todas as camadas, pequena deriva
 * nos parâmetros contínuos dos geradores e, de vez em quando, uma rotação das cores. Os efeitos (post) ficam como estão.
 * `i` dá intensidade crescente, para o 1.º candidato ser parecido e o último mais afastado.
 */
export function variations(scene: Scene, n = 6, rnd: () => number = Math.random): Scene[] {
  const out: Scene[] = [];
  for (let i = 0; i < n; i++) {
    const spread = 0.04 + (i / Math.max(1, n - 1)) * 0.12;
    const layers = scene.layers.map((l) => {
      const c = { ...l, p: { ...l.p }, colors: l.colors.slice(), seed: newSeed() };
      if (!PALETTES.length) return c;
      if (!isPost(l.type) && l.type !== 'image' && l.type !== 'text' && l.type !== 'shape') randomizeParams(c, { spread, discrete: false });
      if (i >= 3 && rnd() < 0.5) c.colors = [...c.colors.slice(1), c.colors[0]];
      return c;
    });
    out.push({ ...scene, layers });
  }
  return out;
}

import { TYPES } from './registry';
function isPost(t: keyof typeof TYPES) {
  return !!TYPES[t].post;
}
