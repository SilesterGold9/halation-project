import { describe, expect, it } from 'vite-plus/test';
import fs from 'node:fs';
import { frameScene } from '../src/engine/motion';
import { renderScene } from '../src/engine/render';
import { ART_FRAMES, ART_MOTION, featuredType, storyScene } from '../src/lib/storyscene';
import './helpers';
import { mkCanvas } from './helpers';

const S = (title: string, body = '') => ({ tag: 'novo' as const, title, body });

describe('arte das novidades', () => {
  it('reconhece a camada nomeada no título', () => {
    expect(featuredType(S('Filme fino'))?.id).toBe('thinfilm');
    expect(featuredType(S('Halation de verdade'))?.id).toBe('halation');
    expect(featuredType(S('Exportar PSD com camadas'))).toBeUndefined();
  });
  it('é determinística: o mesmo título dá sempre a mesma cena', () => {
    const a = JSON.stringify(storyScene(S('Exportar PSD com camadas'))), b = JSON.stringify(storyScene(S('Exportar PSD com camadas')));
    expect(a).toBe(b);
    expect(a).not.toBe(JSON.stringify(storyScene(S('Animação em loop'))));
  });
  it('a camada em destaque está na cena', () => {
    expect(storyScene(S('Filme fino')).layers.some((l) => l.type === 'thinfilm')).toBe(true);
    expect(storyScene(S('Halation')).layers.some((l) => l.type === 'halation')).toBe(true);
  });
  it('não deixa o Math.random alterado', () => {
    const r = Math.random;
    storyScene(S('Qualquer coisa'));
    expect(Math.random).toBe(r);
  });
  it.skipIf(!process.env.SHEET)('folha de contacto', async () => {
    const titles = ['Filme fino', 'Exportar PSD com camadas', 'Animação em loop', 'Referência com efeitos', 'Grão vivo', 'Halation'];
    const N = 280, sheet = mkCanvas(N * 3, N * 4), sx = sheet.getContext('2d');
    for (let k = 0; k < titles.length; k++) {
      const sc = storyScene(S(titles[k]));
      for (let f = 0; f < 2; f++) {
        const c = mkCanvas(N, N);
        await renderScene(c, frameScene({ ...sc, w: N, h: N }, f * 20, ART_FRAMES, ART_MOTION), N, N, {});
        sx.drawImage(c, (k % 3) * N, (Math.floor(k / 3) * 2 + f) * N);
      }
    }
    fs.writeFileSync('/tmp/claude-0/-home-claude/bf682830-4911-54ed-a60b-9eff8eb6bf2c/scratchpad/shots/story-sheet.png', (sheet as any).toBuffer('image/png'));
    expect(true).toBe(true);
  });
});
