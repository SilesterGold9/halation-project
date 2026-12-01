import { describe, expect, it } from 'vite-plus/test';
import { halation } from '../src/engine/layers/fx';
import { newLayer } from '../src/engine/scene';
import { mkCanvas } from './helpers';

describe('halation', () => {
  it('espalha um halo avermelhado à volta de uma luz forte', () => {
    const N = 128;
    const c = mkCanvas(N, N);
    const x = c.getContext('2d');
    x.fillStyle = '#000';
    x.fillRect(0, 0, N, N);
    x.fillStyle = '#fff';
    x.fillRect(54, 54, 20, 20);
    const L = newLayer('halation');
    halation.draw(x, N, N, L, N);
    const px = x.getImageData(80, 64, 1, 1).data; // fora da luz, perto
    expect(px[0]).toBeGreaterThan(px[1]);
    expect(px[1]).toBeGreaterThanOrEqual(px[2]);
    expect(px[0]).toBeGreaterThan(10);
    const far = x.getImageData(2, 2, 1, 1).data;
    expect(far[0]).toBeLessThan(px[0]);
  });
});
