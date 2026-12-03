import { describe, expect, it } from 'vite-plus/test';
import fs from 'node:fs';
import { PALETTES } from '../src/engine/palettes';
import { TYPES } from '../src/engine/registry';
import { renderScene } from '../src/engine/render';
import { emptyScene, newLayer } from '../src/engine/scene';
import { mkCanvas, stats } from './helpers';

const render = async (p: Record<string, any> = {}, pal = 3, N = 300, bg = '#0b0b10') => {
  const s = emptyScene();
  s.transparent = false;
  s.bg = bg;
  s.dither = false;
  const L = newLayer('ribbon', PALETTES[pal].colors);
  Object.assign(L.p, p);
  s.layers = [L];
  const c = mkCanvas(N, N);
  await renderScene(c, s, N, N, {});
  return c;
};

describe('fita 3D', () => {
  it('desenha e deixa o fundo livre (alfa) fora da fita', async () => {
    const s = emptyScene();
    s.transparent = true;
    s.dither = false;
    const L = newLayer('ribbon');
    s.layers = [L];
    const c = mkCanvas(200, 200);
    await renderScene(c, s, 200, 200, {});
    const st = stats(c);
    expect(st.cover).toBeGreaterThan(0.05);
    expect(st.cover).toBeLessThan(0.7);
  });
  it('mexer num ponto muda a imagem; o handle devolve os pontos', async () => {
    const a = await render({}), b = await render({ p2y: -0.4 });
    expect(Buffer.compare((a as any).toBuffer('raw'), (b as any).toBuffer('raw'))).not.toBe(0);
    const L = newLayer('ribbon');
    const hs = TYPES.ribbon.handles!(L, 300, 300, 300);
    expect(hs.filter((h) => h.id.startsWith('pt')).length).toBe(5);
    // arrastar o handle 2 para onde está não altera nada
    const h2 = hs[2];
    const patch = h2.set(L.p, h2.x, h2.y, { x0: h2.x, y0: h2.y, alt: false, shift: false, w: 300, h: 300, S: 300 });
    expect(patch.p2x).toBeCloseTo(L.p.p2x, 2);
    expect(patch.p2y).toBeCloseTo(L.p.p2y, 2);
    // arrastar 30 px para a direita, o ponto desloca ~0.1 × scale⁻¹
    const moved = h2.set(L.p, h2.x + 30, h2.y, { x0: h2.x, y0: h2.y, alt: false, shift: false, w: 300, h: 300, S: 300 });
    expect(moved.p2x).toBeGreaterThan(L.p.p2x);
    const z = h2.set(L.p, h2.x, h2.y - 60, { x0: h2.x, y0: h2.y, alt: true, shift: false, w: 300, h: 300, S: 300 });
    expect(z.p2z).toBeGreaterThan(L.p.p2z);
  });
  it.skipIf(!process.env.SHEET)('folha de contacto', async () => {
    const N = 360, sheet = mkCanvas(N * 3, N * 2), x = sheet.getContext('2d');
    const v: [Record<string, any>, number][] = [
      [{ material: 'chrome' }, 3], [{ material: 'satin' }, 2], [{ material: 'film' }, 3],
      [{ material: 'candy', twist: 1 }, 10], [{ material: 'matte', twist: 3, closed: true }, 1], [{ material: 'chrome', twist: 4, width: 0.16, rotX: 40, rotY: -20, p1z: 0.6 }, 5],
    ];
    for (let i = 0; i < v.length; i++) x.drawImage(await render(v[i][0], v[i][1], N), (i % 3) * N, Math.floor(i / 3) * N);
    fs.writeFileSync('/tmp/claude-0/-home-claude/bf682830-4911-54ed-a60b-9eff8eb6bf2c/scratchpad/shots/ribbon-sheet.png', (sheet as any).toBuffer('image/png'));
  }, 120000);
});
