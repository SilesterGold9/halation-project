import { describe, expect, it } from 'vitest';
import { arcOf, greetingFor, periodOf, phrasesFor } from '../src/ui/greeting-text';

describe('greeting', () => {
  it('periodos e saudações', () => {
    expect([2, 8, 14, 19, 23].map(periodOf)).toEqual(['late', 'morning', 'afternoon', 'evening', 'night']);
    expect(greetingFor(9, 'Silvestre')).toBe('Bom dia, Silvestre.');
    expect(greetingFor(15, '')).toBe('Boa tarde.');
    expect(greetingFor(23, ' Ana ')).toBe('Boa noite, Ana.');
    expect(greetingFor(3, 'Ana')).toBe('Ainda acordado, Ana?');
  });
  it('arco do sol/lua fica entre 0 e 1', () => {
    for (let h = 0; h < 24; h += 0.5) {
      const a = arcOf(h);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThan(1);
    }
    expect(arcOf(12)).toBeCloseTo(0.5);
  });
  it('há frases para cada período', () => {
    for (const p of ['late', 'morning', 'afternoon', 'evening', 'night'] as const) expect(phrasesFor(p).length).toBeGreaterThan(5);
  });
});
