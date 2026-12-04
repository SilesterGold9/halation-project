import { describe, expect, it } from 'vitest';
import { LOOKS } from '../src/engine/looks';
import { DISCOVER, GOALS, dayKey, dayLook, goalInfo, looksFor } from '../src/engine/onboarding-plan';

describe('plano de onboarding', () => {
  it('cada intenção tem looks que existem', () => {
    for (const g of GOALS) {
      expect(g.looks.length).toBeGreaterThanOrEqual(4);
      for (const id of g.looks) expect(LOOKS.some((l) => l.id === id), `${g.id}:${id}`).toBe(true);
      expect(looksFor(g.id)).toHaveLength(g.looks.length);
    }
    expect(goalInfo(null).id).toBe('tex');
  });
  it('o look do dia é estável no dia e muda no seguinte', () => {
    const a = new Date(2026, 11, 4, 9);
    const b = new Date(2026, 11, 4, 23);
    const c = new Date(2026, 11, 5, 9);
    expect(dayLook(a).id).toBe(dayLook(b).id);
    expect(dayLook(a).id).not.toBe(dayLook(c).id);
    expect(dayKey(a)).toBe(dayKey(b));
    expect(dayKey(a)).not.toBe(dayKey(c));
  });
  it('os cartões «Descobre» têm ids únicos', () => {
    expect(new Set(DISCOVER.map((d) => d.id)).size).toBe(DISCOVER.length);
  });
});
