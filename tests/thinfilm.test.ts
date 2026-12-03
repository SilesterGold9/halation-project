import { describe, expect, it } from 'vitest';
import { filmColor } from '../src/engine/layers/film';
import { TYPES } from '../src/engine/registry';

describe('filme fino', () => {
  it('espessura zero é a película negra (sem reflexo)', () => {
    const [r, g, b, a] = filmColor(0, 1.33, 1, 1.2, 1);
    expect(Math.max(r, g, b, a)).toBeLessThan(0.02);
  });
  it('cor varia com a espessura e é periódica no sentido físico (muda de matiz)', () => {
    const a = filmColor(150, 1.33, 1, 1.2, 1), b = filmColor(400, 1.33, 1, 1.2, 1);
    expect(Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])).toBeGreaterThan(0.2);
  });
  it('mais ângulo desloca as cores (blue shift)', () => {
    const s = Math.sin(0.9) / 1.33, c = Math.sqrt(1 - s * s);
    const a = filmColor(500, 1.33, 1, 1.2, 1), b = filmColor(500, 1.33, c, 1.2, 1);
    expect(Math.abs(a[0] - b[0]) + Math.abs(a[2] - b[2])).toBeGreaterThan(0.02);
  });
  it('está registado, sem paleta, com parâmetros animáveis', () => {
    expect(TYPES.thinfilm.noColors).toBe(true);
    expect(TYPES.thinfilm.params.filter((c) => c.t === 'range').length).toBeGreaterThan(8);
  });
});
