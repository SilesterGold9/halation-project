import { describe, expect, it } from 'vite-plus/test';
import { blurFast, blurSurface } from '../src/engine/blur';
import { newCheckpoints, renderScene } from '../src/engine/render';
import { emptyScene, newLayer } from '../src/engine/scene';
import type { Scene } from '../src/engine/types';
import { mkCanvas } from './helpers';

const px = (c: any, n: number) => c.getContext('2d').getImageData(0, 0, n, n).data as Uint8ClampedArray;
const maxDiff = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
  let m = 0, sum = 0;
  for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d > m) m = d; sum += d; }
  return { max: m, mean: sum / a.length };
};

describe('otimizações de performance', () => {
  it('blurFast fica perto do blur completo', async () => {
    const N = 512;
    const mk = () => {
      const c = mkCanvas(N, N);
      const x = c.getContext('2d');
      x.fillStyle = '#000'; x.fillRect(0, 0, N, N);
      x.fillStyle = '#fff'; x.beginPath(); x.arc(200, 260, 70, 0, 7); x.fill();
      x.fillStyle = '#f0a'; x.fillRect(330, 100, 90, 140);
      return c;
    };
    for (const sigma of [10, 25, 60]) {
      const a = mk(), b = mk();
      blurSurface(a, N, N, sigma);
      blurFast(b, N, N, sigma);
      const d = maxDiff(px(a, N), px(b, N));
      expect(d.mean, `sigma ${sigma}`).toBeLessThan(1.5);
      expect(d.max, `sigma ${sigma}`).toBeLessThan(14);
    }
  });

  it('retomar de checkpoints esparsos dá exatamente a mesma imagem', async () => {
    const N = 300;
    const base: Scene = { ...emptyScene(), w: N, h: N, transparent: false, layers: ['gradient', 'blobs', 'chrome', 'halftone', 'bloom', 'aberration', 'vignette', 'grain'].map((t) => newLayer(t as any)) };
    const cp = newCheckpoints();
    const c1 = mkCanvas(N, N);
    await renderScene(c1, base, N, N, { checkpoints: cp });
    // muda uma camada do meio e compara com um render limpo
    const changed: Scene = { ...base, layers: base.layers.map((l) => (l.type === 'halftone' ? { ...l, p: { ...l.p, spacing: 14 } } : l)) };
    const a = mkCanvas(N, N), b = mkCanvas(N, N);
    await renderScene(a, changed, N, N, { checkpoints: cp });
    await renderScene(b, changed, N, N, {});
    expect(Buffer.from(px(a, N)).equals(Buffer.from(px(b, N)))).toBe(true);
    // e outra vez, sem mudar nada
    const c = mkCanvas(N, N);
    await renderScene(c, changed, N, N, { checkpoints: cp });
    expect(Buffer.from(px(c, N)).equals(Buffer.from(px(b, N)))).toBe(true);
  });

  it('atrator: a densidade por píxel não depende do tamanho', async () => {
    const mean = async (N: number) => {
      const s: Scene = { ...emptyScene(), w: N, h: N, transparent: false, dither: false, layers: [newLayer('attractor')] };
      const c = mkCanvas(N, N);
      await renderScene(c, s, N, N, {});
      const d = px(c, N);
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
      return sum / (N * N);
    };
    const small = await mean(200), big = await mean(800);
    expect(Math.abs(small - big) / big).toBeLessThan(0.35);
  });
});

import { blurFloat, blurFloatFast } from '../src/engine/blur';
describe('blur em float rápido', () => {
  it('fica perto do blur completo', () => {
    const w = 400, h = 300;
    const mk = () => { const a = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x - 150) ** 2 + (y - 140) ** 2 < 70 ** 2 || (x > 260 && x < 340 && y > 60 && y < 200)) a[y * w + x] = 1; return a; };
    for (const sigma of [10, 30]) {
      const A = mk(), B = mk();
      blurFloat(A, w, h, sigma);
      blurFloatFast(B, w, h, sigma);
      let max = 0, sum = 0;
      for (let i = 0; i < A.length; i++) { const d = Math.abs(A[i] - B[i]); if (d > max) max = d; sum += d; }
      expect(sum / A.length, `sigma ${sigma}`).toBeLessThan(0.01);
      expect(max, `sigma ${sigma}`).toBeLessThan(0.08);
    }
  });
});
