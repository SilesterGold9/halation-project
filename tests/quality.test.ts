import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import { bestRandomScene, scoreImage } from '../src/engine/quality';
import { renderScene } from '../src/engine/render';
import { emptyScene, randomScene } from '../src/engine/scene';
import type { Scene } from '../src/engine/types';
import { mkCanvas } from './helpers';

const N = 96;
const small = async (s: Scene) => {
  const c = mkCanvas(N, N);
  await renderScene(c, { ...s, w: N, h: N, transparent: false }, N, N);
  return { data: c.getContext('2d').getImageData(0, 0, N, N).data as Uint8ClampedArray, w: N, h: N };
};
const prev = { ...emptyScene(), w: N, h: N };

describe('qualidade do "Surpreende-me"', () => {
  it('imagem lavada ou preta pontua mal', () => {
    const white = new Uint8ClampedArray(N * N * 4).fill(255);
    const black = new Uint8ClampedArray(N * N * 4);
    for (let i = 3; i < black.length; i += 4) black[i] = 255;
    expect(scoreImage(white, N, N).score).toBeLessThan(0.3);
    expect(scoreImage(black, N, N).score).toBeLessThan(0.3);
  });

  it('o filtro escolhe, em média, melhor que o aleatório puro', async () => {
    let plain = 0,
      gated = 0,
      plainBad = 0,
      gatedBad = 0;
    const T = 30;
    for (let i = 0; i < T; i++) {
      const a = scoreImage((await small(randomScene(prev))).data, N, N).score;
      plain += a;
      if (a < 0.6) plainBad++;
      const g = await bestRandomScene(prev, small, 6);
      const b = scoreImage((await small(g)).data, N, N).score;
      gated += b;
      if (b < 0.6) gatedBad++;
    }
    console.log(`score médio: puro ${(plain / T).toFixed(3)} | filtrado ${(gated / T).toFixed(3)} | maus: ${plainBad} → ${gatedBad}`);
    expect(gated / T).toBeGreaterThan(plain / T);
    expect(gatedBad).toBeLessThanOrEqual(plainBad);
  }, 120000);

  it('contact sheet (opcional)', async () => {
    if (!process.env.TRIPPY_SHEET2) return;
    const cols = 6,
      cell = 260,
      rows = 4;
    const sheet = mkCanvas(cols * cell, rows * cell);
    const sc = sheet.getContext('2d');
    for (let i = 0; i < cols * rows; i++) {
      const s = await bestRandomScene({ ...emptyScene(), w: cell, h: cell }, small, 6);
      const c = mkCanvas(cell, cell);
      await renderScene(c, { ...s, w: cell, h: cell, transparent: false }, cell, cell);
      sc.drawImage(c, (i % cols) * cell, Math.floor(i / cols) * cell);
    }
    writeFileSync(process.env.TRIPPY_SHEET2, sheet.toBuffer('image/png'));
  }, 180000);
});

describe('dither no preview', () => {
  it('skipDither salta o dither e o resultado normal mantém-no', async () => {
    const { newLayer } = await import('../src/engine/scene');
    const S = 400;
    const sc: Scene = { ...emptyScene(), w: S, h: S, transparent: false, dither: true, layers: [newLayer('gradient')] };
    const a = mkCanvas(S, S), b = mkCanvas(S, S);
    await renderScene(a, sc, S, S, { skipDither: true });
    await renderScene(b, sc, S, S, {});
    const da = a.getContext('2d').getImageData(0, 0, S, S).data, db = b.getContext('2d').getImageData(0, 0, S, S).data;
    let diff = 0;
    for (let i = 0; i < da.length; i += 4) if (da[i] !== db[i] || da[i + 1] !== db[i + 1] || da[i + 2] !== db[i + 2]) diff++;
    expect(diff).toBeGreaterThan(1000); // o dither mexe em muitos píxeis
    const c = mkCanvas(S, S);
    await renderScene(c, { ...sc, dither: false }, S, S, {});
    const dc = c.getContext('2d').getImageData(0, 0, S, S).data;
    expect(Buffer.from(dc).equals(Buffer.from(da))).toBe(true); // sem dither === skipDither
  });
});
