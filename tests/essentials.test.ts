import { describe, expect, it } from 'vite-plus/test';
import { ESSENTIALS, LAYER_GROUPS, MACROS, macroPatch, macroValue } from '../src/engine/essentials';
import { LAYER_TYPES, TYPES } from '../src/engine/registry';
import { newLayer } from '../src/engine/scene';

describe('essenciais e macros', () => {
  it('todos os essenciais existem e são poucos', () => {
    for (const T of LAYER_TYPES) {
      const ks = ESSENTIALS[T.id];
      expect(ks, T.id).toBeTruthy();
      expect(ks!.length).toBeLessThanOrEqual(6);
      for (const k of ks!) expect(T.params.some((c: any) => c.k === k && !(c as any).hidden), `${T.id}.${k}`).toBe(true);
    }
  });
  it('o seletor cobre todos os tipos exatamente uma vez', () => {
    const ids = LAYER_GROUPS.flatMap((g) => g.ids).sort();
    expect(ids).toEqual(LAYER_TYPES.map((t) => t.id).sort());
  });
  it('macros: parâmetros válidos, patch dentro dos limites e valor coerente', () => {
    for (const [type, ms] of Object.entries(MACROS)) {
      const L = newLayer(type as any);
      for (const m of ms!) {
        for (const [k] of m.to) expect((TYPES as any)[type].params.some((c: any) => c.k === k && c.t === 'range'), `${type}.${k}`).toBe(true);
        for (const t of [0, 0.5, 1]) {
          const patch = macroPatch(L, m, t);
          for (const [k, v] of Object.entries(patch)) {
            const c = (TYPES as any)[type].params.find((x: any) => x.k === k) as any;
            expect(v).toBeGreaterThanOrEqual(c.min);
            expect(v).toBeLessThanOrEqual(c.max);
          }
          const back = macroValue({ ...L, p: { ...L.p, ...patch } }, m);
          expect(Math.abs(back - t)).toBeLessThan(0.35);
        }
      }
    }
  });
});
