import { describe, expect, it } from 'vitest';
import { normalizeScene, newLayer, emptyScene } from '../src/engine/scene';

describe('composição', () => {
  it('normalizeScene guarda clip e fx válidos e descarta o resto', () => {
    const t = newLayer('text');
    const g = newLayer('gradient');
    const sc = normalizeScene({
      ...emptyScene(),
      layers: [
        { ...t, p: { ...t.p, text: 'OLÁ' } },
        { ...g, clip: true, fx: [{ type: 'grade', p: { exposure: 99 } }, { type: 'gradient' }, { type: 'nope' }] },
      ],
    });
    expect(sc.layers[0].p.text).toBe('OLÁ');
    expect(sc.layers[1].clip).toBe(true);
    expect(sc.layers[1].fx).toHaveLength(1);
    expect(sc.layers[1].fx![0].type).toBe('grade');
    expect(sc.layers[1].fx![0].p.exposure).toBeLessThanOrEqual(5);
  });
});
