import { describe, expect, it } from 'vite-plus/test';
import { Bag, freshness, signature, smartScene, softmaxPick } from '../src/engine/shuffle';
import { HEROES, emptyScene } from '../src/engine/scene';
import { renderScene } from '../src/engine/render';
import type { Scene } from '../src/engine/types';
import { mkCanvas } from './helpers';

const N = 64;
const small = async (s: Scene) => {
  const c = mkCanvas(N, N);
  await renderScene(c, { ...s, w: N, h: N, transparent: false }, N, N);
  return { data: c.getContext('2d').getImageData(0, 0, N, N).data as Uint8ClampedArray, w: N, h: N };
};
const prev = { ...emptyScene(), w: N, h: N };

describe('shuffle com memória', () => {
  it('o saco não repete até esvaziar', () => {
    const b = new Bag(() => [1, 2, 3, 4, 5]);
    const seen: number[] = [];
    for (let i = 0; i < 5; i++) {
      const x = b.peek(0);
      seen.push(x);
      b.take(x);
    }
    expect(new Set(seen).size).toBe(5);
  });

  it('frescura: igual ao histórico < diferente', () => {
    const a = { hero: 'blobs', bg: 'gradient', hue: 300, accent: '', fx: ['bloom'], mean: 0.4 };
    const b = { hero: 'ribbon', bg: 'marble', hue: 100, accent: 'halftone', fx: [], mean: 0.2 };
    expect(freshness(a, [a])).toBeLessThan(freshness(b, [a]));
    expect(freshness(a, [])).toBe(1);
  });

  it('softmax favorece o melhor mas não é determinista', () => {
    const c = { a: 0, b: 0 };
    for (let i = 0; i < 400; i++) c[softmaxPick([{ v: 'a', s: 1 }, { v: 'b', s: 0.85 }]) as 'a' | 'b']++;
    expect(c.a).toBeGreaterThan(c.b);
    expect(c.b).toBeGreaterThan(10);
  });

  it('modo novo: sem repetir herói seguido e usa os heróis novos', async () => {
    const heroes: string[] = [];
    let s = prev;
    for (let i = 0; i < 14; i++) {
      s = await smartScene(s, small, { mode: 'novo', n: 6 });
      heroes.push(signature(s).hero);
    }
    console.log(heroes.join(' '));
    let rep = 0;
    for (let i = 1; i < heroes.length; i++) if (heroes[i] === heroes[i - 1]) rep++;
    expect(rep).toBeLessThanOrEqual(2);
    expect(heroes.filter((h) => ['ribbon', 'thinfilm', 'reaction', 'attractor', 'chladni', 'phyllotaxis'].includes(h)).length).toBeGreaterThan(2);
    expect(heroes.every((h) => (HEROES as string[]).includes(h))).toBe(true);
  }, 180000);

  it('cadeados e modo perto mantêm herói e paleta', async () => {
    const base = await smartScene(prev, small, { mode: 'novo', n: 4 });
    const sig = signature(base);
    for (let i = 0; i < 3; i++) {
      const s = await smartScene(base, small, { mode: 'perto', n: 4 });
      expect(signature(s).hero).toBe(sig.hero);
      expect(s.layers[0].colors).toEqual(base.layers[0].colors);
    }
    const locked = await smartScene(base, small, { mode: 'novo', n: 4, locks: { hero: true } });
    expect(signature(locked).hero).toBe(sig.hero);
  }, 120000);
});
