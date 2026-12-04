import { createCanvas, loadImage } from 'canvas';
import { describe, expect, it } from 'vite-plus/test';
import { setImageDecoder } from '../src/engine/images';
import { extractPalette } from '../src/engine/palette-extract';
import { renderScene } from '../src/engine/render';
import { emptyScene, newLayer, normalizeScene } from '../src/engine/scene';
import { mkCanvas } from './helpers';

const px = (c: any, x: number, y: number) => Array.from(c.getContext('2d').getImageData(x, y, 1, 1).data);

describe('camada de imagem', () => {
  it('desenha a imagem importada e aplica efeitos por cima', async () => {
    const src = createCanvas(40, 40);
    const g = src.getContext('2d');
    g.fillStyle = '#ff0000';
    g.fillRect(0, 0, 40, 40);
    const url = src.toDataURL('image/png');
    setImageDecoder(async (s) => (await loadImage(s)) as any);
    const L = { ...newLayer('image'), src: url };
    const scene = { ...emptyScene(), w: 64, h: 64, transparent: false, dither: false, layers: [L] };
    const c = mkCanvas(64, 64);
    await renderScene(c, scene, 64, 64);
    expect(px(c, 32, 32).slice(0, 3)).toEqual([255, 0, 0]);
  });
  it('normalizeScene descarta camadas de imagem sem dados válidos', () => {
    const s = normalizeScene({ layers: [{ type: 'image', src: 'http://x' }, { type: 'grain' }] });
    expect(s.layers.map((l) => l.type)).toEqual(['grain']);
  });
});

describe('dither', () => {
  for (const algo of ['bayer4', 'bayer8', 'floyd', 'atkinson']) {
    it(`${algo}: gradiente fica só com 2 tons e a média preservada`, async () => {
      const grad = { ...newLayer('gradient', ['#000000', '#ffffff']) };
      grad.p.kind = 'linear';
      const fx = newLayer('ditherfx');
      Object.assign(fx.p, { algo, mode: 'mono', levels: 2, size: 1 });
      const scene = { ...emptyScene(), w: 128, h: 128, transparent: false, dither: false, layers: [grad, fx] };
      const c = mkCanvas(128, 128);
      await renderScene(c, scene, 128, 128);
      const d = c.getContext('2d').getImageData(0, 0, 128, 128).data;
      const vals = new Set<number>();
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) {
        vals.add(d[i]);
        sum += d[i];
      }
      expect([...vals].sort((a, b) => a - b)).toEqual([0, 255]);
      const mean = sum / (d.length / 4);
      expect(mean).toBeGreaterThan(60);
      expect(mean).toBeLessThan(195);
    });
  }
  it('duotone usa só as cores extremas da paleta', async () => {
    const g = newLayer('gradient', ['#102030', '#aabbcc']);
    const fx = newLayer('ditherfx', ['#102030', '#aabbcc']);
    Object.assign(fx.p, { algo: 'bayer8', mode: 'duo', levels: 2, size: 1, ncolors: 2 });
    const scene = { ...emptyScene(), w: 96, h: 96, transparent: false, dither: false, layers: [g, fx] };
    const c = mkCanvas(96, 96);
    await renderScene(c, scene, 96, 96);
    const d = c.getContext('2d').getImageData(0, 0, 96, 96).data;
    const set = new Set<string>();
    for (let i = 0; i < d.length; i += 4) set.add(`${d[i]},${d[i + 1]},${d[i + 2]}`);
    expect(set.size).toBeLessThanOrEqual(2);
  });
});

describe('extrair paleta', () => {
  it('encontra as cores dominantes, ordenadas por luminosidade', () => {
    const data = new Uint8ClampedArray(4 * 300);
    for (let i = 0; i < 300; i++) {
      const c = i < 100 ? [255, 0, 0] : i < 200 ? [0, 0, 255] : [250, 250, 250];
      data.set([...c, 255], i * 4);
    }
    const p = extractPalette(data, 3);
    expect(p).toHaveLength(3);
    expect(p).toContain('#ff0000');
    expect(p).toContain('#0000ff');
    expect(p).toContain('#fafafa');
    expect(p[0]).toBe('#0000ff'); // a mais escura primeiro
  });
});

import { hashPixels } from './helpers';
import { newCheckpoints } from '../src/engine/render';
describe('pontos de retoma do preview', () => {
  it('render com cache é idêntico ao render sem cache, depois de mudar só a camada de cima', async () => {
    const mk = (amount: number) => {
      const a = newLayer('gradient');
      const b = newLayer('blobs');
      const g = newLayer('grain');
      g.p.amount = amount;
      return { ...emptyScene(), w: 160, h: 160, transparent: false, layers: [a, b, g] };
    };
    const cp = newCheckpoints();
    const A = mkCanvas(160, 160);
    const base = mk(0.2);
    await renderScene(A, base, 160, 160, { checkpoints: cp });
    const s2 = { ...base, layers: base.layers.map((l, i) => (i === 2 ? { ...l, p: { ...l.p, amount: 0.6 } } : l)) };
    const B = mkCanvas(160, 160);
    await renderScene(B, s2, 160, 160, { checkpoints: cp });
    const C = mkCanvas(160, 160);
    await renderScene(C, s2, 160, 160);
    expect(hashPixels(B)).toBe(hashPixels(C));
    expect(cp.keys.length).toBe(3); // os pontos de retoma só se guardam depois de camadas caras
    // mudar uma camada de baixo invalida as de cima
    const s3 = { ...s2, layers: s2.layers.map((l, i) => (i === 0 ? { ...l, seed: l.seed + 1 } : l)) };
    const D = mkCanvas(160, 160), E = mkCanvas(160, 160);
    await renderScene(D, s3, 160, 160, { checkpoints: cp });
    await renderScene(E, s3, 160, 160);
    expect(hashPixels(D)).toBe(hashPixels(E));
  });
});

import { score } from '../src/lib/fuzzy';
import { variations as _v } from '../src/engine/variations';
void _v;
describe('paleta de comandos: pesquisa', () => {
  it('ignora acentos e maiúsculas, e dá prioridade a início de palavra', () => {
    expect(score('exportar', 'Exportar PNG')).toBeGreaterThan(score('exportar', 'Camada: exportar'));
    expect(score('camadas', 'Exportar camadas separadas')).toBeGreaterThan(0);
    expect(score('grao', 'Exportar overlay de grão')).toBeGreaterThan(0);
    expect(score('zzz', 'Exportar PNG')).toBe(0);
    expect(score('epng', 'Exportar PNG')).toBeGreaterThan(0); // subsequência
  });
});

import { detectSteps } from '../src/state/progress';
describe('passos do onboarding', () => {
  const base = () => ({ ...emptyScene(), layers: [newLayer('gradient'), newLayer('blobs')] });
  it('deteta slider, paleta, efeito e look', () => {
    const a = base();
    const tweak = { ...a, layers: a.layers.map((l, i) => (i === 0 ? { ...l, p: { ...l.p, angle: 123 } } : l)) };
    expect(detectSteps(a, tweak)).toEqual(['tweak']);
    const pal = { ...a, bg: '#123456', layers: a.layers.map((l) => ({ ...l, colors: ['#111111', '#222222', '#333333', '#444444', '#555555'] })) };
    expect(detectSteps(a, pal)).toEqual(['palette']);
    const eff = { ...a, layers: [...a.layers, newLayer('bloom')] };
    expect(detectSteps(a, eff)).toEqual(['effect']);
    expect(detectSteps(a, { ...a, layers: [...a.layers, newLayer('blobs')] })).toEqual([]);
    expect(detectSteps(a, base())).toEqual(['look']);
    expect(detectSteps(a, a)).toEqual([]);
  });
});
