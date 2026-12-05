import { describe, expect, it } from 'vitest';
import { coarseOrder } from '../src/lib/storyart';

describe('ordem de render das novidades', () => {
  it('começa pelo frame 0 e pelo meio, e cobre todos uma só vez', () => {
    for (const n of [8, 40, 41, 7]) {
      const o = coarseOrder(n);
      expect(o[0]).toBe(0);
      expect([...o].sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i));
    }
    const o = coarseOrder(40);
    expect(o[1]).toBe(20);
    expect(o.slice(2, 4).sort((a, b) => a - b)).toEqual([10, 30]);
  });
});
