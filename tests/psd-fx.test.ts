import { describe, expect, it } from 'vite-plus/test';
import { renderScene } from '../src/engine/render';
import { emptyScene, newLayer } from '../src/engine/scene';
import type { Scene } from '../src/engine/types';
import { mkCanvas } from './helpers';

const N = 96;
async function render(scene: Scene, only?: string) {
  const c = mkCanvas(N, N);
  await renderScene(c, { ...scene, dither: false }, N, N, only ? { only } : {});
  return c.getContext('2d').getImageData(0, 0, N, N).data as Uint8ClampedArray;
}
const base = (): Scene => {
  const s = emptyScene();
  s.transparent = false;
  s.bg = '#101010';
  const g = newLayer('gradient');
  g.p.kind = 'radial';
  s.layers = [g];
  return s;
};
/** Junta o resultado das camadas de baixo com a camada do efeito, como o Photoshop faria. */
async function stack(scene: Scene, id: string, mode: GlobalCompositeOperation, opacity: number) {
  const idx = scene.layers.findIndex((l) => l.id === id);
  const below = mkCanvas(N, N);
  await renderScene(below, { ...scene, dither: false, layers: scene.layers.slice(0, idx) }, N, N);
  const lay = mkCanvas(N, N);
  await renderScene(lay, { ...scene, dither: false, layers: scene.layers.map((l) => (l.id === id ? { ...l, opacity: 1 } : l)) }, N, N, { only: id });
  const x = below.getContext('2d');
  x.globalAlpha = opacity;
  x.globalCompositeOperation = mode;
  x.drawImage(lay, 0, 0);
  return x.getImageData(0, 0, N, N).data as Uint8ClampedArray;
}
const maxDiff = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
  let m = 0;
  for (let i = 0; i < a.length; i += 4) for (let k = 0; k < 3; k++) m = Math.max(m, Math.abs(a[i + k] - b[i + k]));
  return m;
};

describe('efeitos como camadas do PSD', () => {
  for (const [type, mode, tweak] of [
    ['bloom', 'screen', (l: any) => (l.p.intensity = 1.6)],
    ['halation', 'screen', (l: any) => (l.p.threshold = 0.4)],
    ['vignette', 'source-over', (l: any) => (l.p.amount = 0.8)],
  ] as const) {
    it(`${type}: camada + base reproduz o efeito`, async () => {
      for (const op of [1, 0.6]) {
        const s = base();
        const L = newLayer(type);
        tweak(L);
        L.opacity = op;
        s.layers.push(L);
        const full = await render(s);
        const layered = await stack(s, L.id, mode, op);
        expect(maxDiff(full, layered), `${type} @${op}`).toBeLessThanOrEqual(4);
      }
    });
  }
  it('vinheta com «apagar alfa» não é camada', async () => {
    const { TYPES } = await import('../src/engine/registry');
    const L = newLayer('vignette');
    L.p.alpha = true;
    expect(TYPES.vignette.layerMode!(L)).toBeNull();
    L.p.alpha = false;
    expect(TYPES.vignette.layerMode!(L)).toBe('source-over');
  });
});
