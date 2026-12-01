import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import { PALETTES } from '../src/engine/palettes';
import { renderScene } from '../src/engine/render';
import { LAYER_TYPES, TYPES } from '../src/engine/registry';
import { emptyScene, newLayer, normalizeScene, randomScene } from '../src/engine/scene';
import { hashPixels, mkCanvas, stats } from './helpers';

const W = 360;
const scene = (types: any[], transparent = true) => ({
  ...emptyScene(),
  w: W,
  h: W,
  transparent,
  layers: types.map((t) => newLayer(t, PALETTES[2].colors)),
});

describe('camadas', () => {
  for (const T of LAYER_TYPES.filter((t) => !t.post && t.id !== 'image')) {
    it(`${T.id}: desenha algo visível e é determinístico`, async () => {
      const s = scene([T.id]);
      const a = mkCanvas(W, W),
        b = mkCanvas(W, W);
      await renderScene(a, s, W, W);
      await renderScene(b, s, W, W);
      const st = stats(a);
      expect(st.cover).toBeGreaterThan(0.01);
      expect(st.lumVar).toBeGreaterThan(1);
      expect(hashPixels(a)).toBe(hashPixels(b));
    });
  }

  it('fundo transparente mantém alfa 0 onde não há desenho', async () => {
    const c = mkCanvas(W, W);
    await renderScene(c, scene(['halftone']), W, W);
    expect(stats(c).alpha).toBeLessThan(0.95);
  });

  it('grain não suja pixels transparentes', async () => {
    const s = scene(['halftone', 'grain']);
    const c = mkCanvas(W, W);
    await renderScene(c, s, W, W);
    const base = mkCanvas(W, W);
    await renderScene(base, scene(['halftone']), W, W);
    expect(Math.abs(stats(c).cover - stats(base).cover)).toBeLessThan(0.02);
  });

  it('só uma camada: ignora o fundo e a visibilidade', async () => {
    const s = scene(['gradient', 'blobs'], false);
    s.layers[0].visible = false;
    const c = mkCanvas(W, W);
    await renderScene(c, s, W, W, { only: s.layers[0].id });
    expect(stats(c).cover).toBeGreaterThan(0.9);
  });
});

describe('cena', () => {
  it('normalizeScene reconstrói dados estragados', () => {
    const s = normalizeScene({ w: 99999, h: 'x', bg: 'nope', layers: [{ type: 'blobs', p: { count: 9999, goo: 'sim' }, colors: ['#fff'] }, { type: 'inexistente' }, null] });
    expect(s.w).toBe(8192);
    expect(s.layers).toHaveLength(1);
    expect(s.layers[0].p.count).toBe(40);
    expect(s.layers[0].p.goo).toBe(false);
    expect(s.layers[0].colors).toHaveLength(5);
  });

  it('todos os tipos têm controlos com defaults dentro dos limites', () => {
    for (const T of LAYER_TYPES)
      for (const c of T.params)
        if (c.t === 'range') {
          expect(c.d, `${T.id}.${c.k}`).toBeGreaterThanOrEqual(c.min);
          expect(c.d, `${T.id}.${c.k}`).toBeLessThanOrEqual(c.max);
        } else if (c.t === 'select') expect(c.o.map((o) => o[0]), `${T.id}.${c.k}`).toContain(c.d);
  });

  it('50 cenas aleatórias renderizam sem erros', async () => {
    for (let i = 0; i < 50; i++) {
      const s = randomScene({ ...emptyScene(), w: 200, h: 200 });
      const c = mkCanvas(200, 200);
      await renderScene(c, s, 200, 200);
      expect(stats(c).cover).toBeGreaterThan(0);
    }
  }, 120000);

  it('preview e export dão a mesma imagem (escala relativa)', async () => {
    const s = scene(['gradient', 'blobs', 'mobius']);
    const small = mkCanvas(180, 180),
      big = mkCanvas(360, 360);
    await renderScene(small, s, 180, 180);
    await renderScene(big, s, 360, 360);
    expect(Math.abs(stats(small).cover - stats(big).cover)).toBeLessThan(0.03);
  });
});

if (process.env.TRIPPY_SHEET) {
  describe('folha de contacto', () => {
    it('gera PNGs', async () => {
      const { Canvas } = await import('canvas');
      const S = 420;
      const ids = LAYER_TYPES.map((t) => t.id).filter((i) => i !== 'grain');
      const sheet = new Canvas(S * 5, S * Math.ceil(ids.length / 5));
      const g = sheet.getContext('2d');
      g.fillStyle = '#111';
      g.fillRect(0, 0, sheet.width, sheet.height);
      for (let i = 0; i < ids.length; i++) {
        const s = scene([ids[i]], false);
        s.bg = PALETTES[2].colors[0];
        const c = mkCanvas(S, S);
        await renderScene(c, s, S, S);
        g.drawImage(c, (i % 5) * S, Math.floor(i / 5) * S);
      }
      writeFileSync(`${process.env.TRIPPY_SHEET}/sheet.png`, sheet.toBuffer('image/png'));
      for (let k = 0; k < 4; k++) {
        const s = randomScene({ ...emptyScene(), transparent: false });
        const c = mkCanvas(700, 700);
        await renderScene(c, s, 700, 700);
        writeFileSync(`${process.env.TRIPPY_SHEET}/rand${k}.png`, c.toBuffer('image/png'));
      }
      expect(TYPES.blobs).toBeTruthy();
    }, 120000);
  });
}

import { variations } from '../src/engine/variations';
import { LOOKS as LK } from '../src/engine/looks';
describe('variações', () => {
  it('mantêm a estrutura, mudam seeds e deixam os efeitos intactos', () => {
    const base = LK[0].build();
    const vs = variations(base, 4);
    expect(vs).toHaveLength(4);
    for (const v of vs) {
      expect(v.layers.map((l) => l.type)).toEqual(base.layers.map((l) => l.type));
      expect(v.layers.some((l, i) => l.seed !== base.layers[i].seed)).toBe(true);
    }
    expect(base.layers[0].seed).toBe(LK[0].build().layers[0].seed);
  });
});
