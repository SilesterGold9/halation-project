import { writeFileSync } from 'node:fs';
import { it } from 'vite-plus/test';
import { renderScene } from '../src/engine/render';
import { emptyScene, randomScene } from '../src/engine/scene';
import { mkCanvas } from './helpers';

// Só corre com TRIPPY_DEBUG=<pasta>. Renderiza cada camada de várias cenas aleatórias isoladamente.
it.runIf(process.env.TRIPPY_DEBUG)('debug por camada', async () => {
  const { Canvas } = await import('canvas');
  const S = 300;
  const rows: { type: string; blend: string; blur: number; c: any }[][] = [];
  for (let k = 0; k < 4; k++) {
    const s = randomScene({ ...emptyScene(), w: S, h: S, transparent: false });
    const row = [];
    for (const L of s.layers) {
      if (L.type === 'grain') continue;
      const c = mkCanvas(S, S);
      await renderScene(c, s, S, S, { only: L.id });
      row.push({ type: L.type, blend: L.blend, blur: L.blur, c });
    }
    rows.push(row);
    console.log(k, row.map((r) => `${r.type}(${r.blend},blur=${r.blur.toFixed(0)})`).join(' | '));
  }
  const sheet = new Canvas(S * 4, S * rows.length);
  const g = sheet.getContext('2d');
  g.fillStyle = '#333';
  g.fillRect(0, 0, sheet.width, sheet.height);
  rows.forEach((row, y) => row.slice(0, 4).forEach((r, x) => g.drawImage(r.c, x * S, y * S)));
  writeFileSync(`${process.env.TRIPPY_DEBUG}/debug.png`, sheet.toBuffer('image/png'));
}, 120000);
