import { writeFileSync } from 'node:fs';
import { loadImage } from 'canvas';
import { describe, expect, it } from 'vite-plus/test';
import { estimateRamMB, fitSize, ramBudgetMB } from '../src/engine/memory';
import { renderScene } from '../src/engine/render';
import { emptyScene, newLayer } from '../src/engine/scene';
import { tagSrgb } from '../src/lib/png';
import { mkCanvas } from './helpers';

describe('cor sRGB no PNG', () => {
  it('insere o perfil sem alterar os pixels e o PNG continua a abrir', async () => {
    const c = mkCanvas(64, 64);
    const x = c.getContext('2d');
    x.fillStyle = '#ff5a1f';
    x.fillRect(0, 0, 64, 64);
    const raw = new Blob([c.toBuffer('image/png')], { type: 'image/png' });
    const tagged = await tagSrgb(raw);
    expect(tagged.size).toBeGreaterThan(raw.size + 1000);
    const buf = Buffer.from(await tagged.arrayBuffer());
    expect(buf.includes(Buffer.from('iCCP'))).toBe(true);
    const img = await loadImage(buf);
    const c2 = mkCanvas(64, 64);
    c2.getContext('2d').drawImage(img, 0, 0);
    const d = c2.getContext('2d').getImageData(10, 10, 1, 1).data;
    expect([...d]).toEqual([255, 90, 31, 255]);
    if (process.env.PNG_OUT) writeFileSync(process.env.PNG_OUT, buf);
    // idempotente
    const again = await tagSrgb(tagged);
    expect(again.size).toBe(tagged.size);
  });
});

describe('anti-banding', () => {
  const longestRun = (on: boolean) => {
    const s = { ...emptyScene(), w: 1024, h: 1024, transparent: false, dither: on };
    const g = newLayer('gradient', ['#0a0a0a', '#101010', '#161616', '#1c1c1c', '#222222']);
    g.p.kind = 'linear';
    g.p.angle = 0;
    s.layers = [g];
    const c = mkCanvas(1024, 1024);
    return renderScene(c, s, 1024, 1024).then(() => {
      const d = c.getContext('2d').getImageData(0, 512, 1024, 1).data;
      let changes = 0;
      for (let i = 1; i < 1024; i++) if (d[i * 4] !== d[(i - 1) * 4]) changes++;
      return 1024 / Math.max(1, changes); // comprimento médio dos degraus em px
    });
  };
  it('o dither parte os degraus de gradientes escuros', async () => {
    const off = await longestRun(false);
    const on = await longestRun(true);
    console.log(`degrau médio: sem dither ${off.toFixed(1)} px | com dither ${on.toFixed(1)} px`);
    expect(off).toBeGreaterThan(20);
    expect(on).toBeLessThan(off / 4);
  });
  it('não toca no alfa', async () => {
    const s = { ...emptyScene(), w: 512, h: 512, transparent: true, dither: true };
    const c = mkCanvas(512, 512);
    await renderScene(c, s, 512, 512);
    expect(c.getContext('2d').getImageData(0, 0, 512, 512).data.every((v: number) => v === 0)).toBe(true);
  });
});

describe('memória', () => {
  it('8K pesa muito mais que 2K e fitSize respeita o orçamento', () => {
    const s = { ...emptyScene(), layers: [newLayer('chrome'), newLayer('bloom')] };
    const big = estimateRamMB({ ...s, w: 8192, h: 8192 });
    const small = estimateRamMB({ ...s, w: 2048, h: 2048 });
    expect(big / small).toBeCloseTo(16, 0);
    const fit = fitSize({ ...s, w: 8192, h: 8192 }, 1500);
    expect(estimateRamMB(s, fit.w, fit.h)).toBeLessThanOrEqual(1500);
    expect(fit.w).toBeLessThan(8192);
    expect(ramBudgetMB()).toBeGreaterThan(0);
  });
});
