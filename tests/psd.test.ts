import { describe, expect, it } from 'vite-plus/test';
import { BLEND_MODES } from '../src/engine/registry';
import { PSD_BLEND, psdFit } from '../src/lib/psd';

describe('psd', () => {
  it('todos os modos de mistura do Halation têm equivalente no Photoshop', () => {
    for (const [v] of BLEND_MODES) expect(PSD_BLEND[v], v).toBeTruthy();
  });
  it('reduz o tamanho quando não cabe na memória, mantendo a proporção', () => {
    const big = psdFit(8, 8192, 4096, 1024);
    expect(big.scaled).toBe(true);
    expect(Math.abs(big.w / big.h - 2)).toBeLessThan(0.05);
    expect(psdFit(2, 1024, 1024, 1536).scaled).toBe(false);
  });
});
