import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import { PALETTES } from '../src/engine/palettes';
import { renderScene } from '../src/engine/render';
import { LAYER_TYPES } from '../src/engine/registry';
import { emptyScene, newLayer } from '../src/engine/scene';
import { hashPixels, mkCanvas, stats } from './helpers';

const W = 320;
const FX = LAYER_TYPES.filter((t) => t.post && t.id !== 'grain');

function base(transparent = true) {
  const pal = PALETTES[1].colors;
  const g = newLayer('gradient', pal);
  g.p.kind = 'mesh';
  g.seed = 5;
  const b = newLayer('blobs', pal);
  b.seed = 9;
  const h = newLayer('halftone', pal);
  h.seed = 3;
  return { ...emptyScene(), w: W, h: W, transparent, bg: pal[0], layers: [g, b, h] };
}

describe('efeitos', () => {
  for (const T of FX) {
    it(`${T.id}: altera a imagem, é determinístico e preserva a cobertura`, async () => {
      const s0 = base();
      const s = base();
      s.layers = [...s0.layers.map((l) => ({ ...l })), newLayer(T.id, PALETTES[3].colors)];
      s.layers[s.layers.length - 1].seed = 77;
      const ref = mkCanvas(W, W),
        a = mkCanvas(W, W),
        b = mkCanvas(W, W);
      await renderScene(ref, s0, W, W);
      await renderScene(a, s, W, W);
      await renderScene(b, s, W, W);
      expect(hashPixels(a), 'deve alterar').not.toBe(hashPixels(ref));
      expect(hashPixels(a), 'determinístico').toBe(hashPixels(b));
      expect(stats(a).cover).toBeGreaterThan(stats(ref).cover * 0.7);
    });

    it(`${T.id}: força 0 devolve a imagem original`, async () => {
      const s0 = base();
      const s = base();
      const fx = newLayer(T.id, PALETTES[3].colors);
      fx.opacity = 0;
      s.layers = [...s0.layers.map((l) => ({ ...l })), fx];
      const ref = mkCanvas(W, W),
        a = mkCanvas(W, W);
      await renderScene(ref, s0, W, W);
      await renderScene(a, s, W, W);
      expect(hashPixels(a)).toBe(hashPixels(ref));
    });
  }

  it('contact sheet (opcional)', async () => {
    if (!process.env.TRIPPY_SHEET) return;
    const cols = 5;
    const cell = 300;
    const rows = Math.ceil((FX.length + 1) / cols);
    const sheet = mkCanvas(cols * cell, rows * cell);
    const sc = sheet.getContext('2d');
    sc.fillStyle = '#222';
    sc.fillRect(0, 0, sheet.width, sheet.height);
    const items = [null, ...FX];
    for (let i = 0; i < items.length; i++) {
      const s = base(false);
      if (items[i]) {
        const fx = newLayer(items[i]!.id, PALETTES[3].colors);
        fx.seed = 77;
        s.layers.push(fx);
      }
      const c = mkCanvas(cell, cell);
      await renderScene(c, { ...s, w: cell, h: cell }, cell, cell);
      sc.drawImage(c, (i % cols) * cell, Math.floor(i / cols) * cell);
    }
    writeFileSync(process.env.TRIPPY_SHEET, sheet.toBuffer('image/png'));
  });
});
