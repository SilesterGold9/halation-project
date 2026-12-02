import { describe, expect, it } from 'vitest';
import { defaultMotion, frameCount, frameScene, animatable } from '../src/engine/motion';
import { newLayer, emptyScene } from '../src/engine/scene';

const scene = () => {
  const s = emptyScene();
  s.layers = (['blobs', 'mobius', 'grain', 'vignette'] as const).map((t) => newLayer(t));
  return s;
};

describe('movimento', () => {
  it('fecha o loop: o frame n é igual ao frame 0', () => {
    const s = scene(), n = frameCount(defaultMotion);
    const a = frameScene(s, 0, n, defaultMotion), b = frameScene(s, n, n, defaultMotion);
    a.layers.forEach((L: any, i: number) => Object.keys(L.p).forEach((k) => {
      if (typeof L.p[k] === 'number') expect(L.p[k]).toBeCloseTo(b.layers[i].p[k], 6);
    }));
  });
  it('é determinístico e respeita limites', () => {
    const s = scene();
    const a = frameScene(s, 5, 100, { ...defaultMotion, amount: 1 }), b = frameScene(s, 5, 100, { ...defaultMotion, amount: 1 });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    a.layers.forEach((L: any, i: number) => animatable(s.layers[i]).forEach((c) => {
      expect(L.p[c.k]).toBeGreaterThanOrEqual(c.min);
      expect(L.p[c.k]).toBeLessThanOrEqual(c.max);
    }));
  });
  it('amount 0 não mexe nos parâmetros e o grão muda de semente por frame', () => {
    const s = scene();
    const a = frameScene(s, 3, 60, { ...defaultMotion, amount: 0 });
    expect(a.layers[0].p).toEqual(s.layers[0].p);
    expect(a.layers[2].seed).not.toBe(s.layers[2].seed);
  });
  it('não altera a cena original', () => {
    const s = scene(), before = JSON.stringify(s);
    frameScene(s, 9, 60, defaultMotion);
    expect(JSON.stringify(s)).toBe(before);
  });
});
