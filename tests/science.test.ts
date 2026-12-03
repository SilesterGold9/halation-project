import { describe, expect, it } from 'vite-plus/test';
import fs from 'node:fs';
import { grayScott } from '../src/engine/layers/science';
import { renderScene } from '../src/engine/render';
import { emptyScene, newLayer } from '../src/engine/scene';
import { PALETTES } from '../src/engine/palettes';
import { mkCanvas, stats } from './helpers';

const render = async (type: any, p: Record<string, any> = {}, pal = 3, N = 200) => {
  const s = emptyScene();
  s.transparent = false;
  s.dither = false;
  const L = newLayer(type, PALETTES[pal].colors);
  L.seed = 7;
  Object.assign(L.p, p);
  s.layers = [L];
  const c = mkCanvas(N, N);
  await renderScene(c, s, N, N, {});
  return c;
};

describe('camadas de ciência', () => {
  it('reação–difusão: determinística e com estrutura (não fica plana)', () => {
    const a = grayScott(5, 64, 0.0545, 0.062, 600, 6);
    const b = grayScott(5, 64, 0.0545, 0.062, 600, 6);
    expect(a).toBe(b); // cache
    let mn = 1, mx = 0;
    for (const v of a) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
    expect(mx - mn).toBeGreaterThan(0.1);
    expect(Number.isFinite(mx)).toBe(true);
  });
  it('as quatro camadas desenham sem rebentar e com variação', async () => {
    for (const [t, p] of [['reaction', { iters: 500, res: 96 }], ['attractor', { points: 0.6 }], ['chladni', {}], ['phyllotaxis', {}]] as const) {
      const c = await render(t, p as any);
      expect(stats(c).lumVar, t).toBeGreaterThan(5);
    }
  });
  it('Chladni: a linha nodal é onde a areia aparece (f=0 → brilhante)', async () => {
    const c = await render('chladni', { n: 2, m: 3, mix: 0, style: 'lines', line: 0.05 }, 3, 120);
    const d = c.getContext('2d').getImageData(0, 0, 120, 120).data;
    // com mix=0, f = cos(2πx)cos(3πy): linha nodal em x=1/4 → u=-0.25 → px = 60 - 0.25*120 = 30
    const at = (x: number, y: number) => d[(y * 120 + x) * 4];
    expect(Math.abs(at(30, 40) - at(45, 40))).toBeGreaterThan(20);
  });
  it('filotaxia: o desvio do ângulo muda a imagem', async () => {
    const a = await render('phyllotaxis', { tweak: 0 }), b = await render('phyllotaxis', { tweak: 0.4 });
    expect(Buffer.compare((a as any).toBuffer('raw'), (b as any).toBuffer('raw'))).not.toBe(0);
  });
  it.skipIf(!process.env.SHEET)('folha de contacto', async () => {
    const N = 360, sheet = mkCanvas(N * 4, N * 2), x = sheet.getContext('2d');
    const specs: [string, Record<string, any>, number][] = [
      ['reaction', { preset: 'coral' }, 3], ['reaction', { preset: 'maze', style: 'fill' }, 2], ['reaction', { preset: 'spots' }, 4], ['reaction', { preset: 'mitosis', style: 'lines' }, 9],
      ['attractor', {}, 1], ['chladni', {}, 4], ['phyllotaxis', { style: 'petals' }, 2], ['attractor', { kind: 'lorenz', c: 28, a: 1 }, 5],
    ];
    for (let i = 0; i < specs.length; i++) x.drawImage(await render(specs[i][0], specs[i][1], specs[i][2], N), (i % 4) * N, Math.floor(i / 4) * N);
    fs.writeFileSync('/tmp/claude-0/-home-claude/bf682830-4911-54ed-a60b-9eff8eb6bf2c/scratchpad/shots/sci-sheet.png', (sheet as any).toBuffer('image/png'));
  }, 120000);
});
