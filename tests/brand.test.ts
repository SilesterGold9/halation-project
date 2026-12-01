import { writeFileSync } from 'node:fs';
import { it } from 'vite-plus/test';
import { renderScene } from '../src/engine/render';
import { emptyScene, newLayer } from '../src/engine/scene';
import type { LayerTypeId } from '../src/engine/types';
import { mkCanvas } from './helpers';

const EMBER = ['#0a0504', '#5a1208', '#e8430f', '#ffb26b', '#fff4e0'];
const N = 1024;

function L(type: LayerTypeId, seed: number, mod?: (l: any) => void, colors = EMBER) {
  const l = newLayer(type, colors);
  l.seed = seed;
  mod?.(l);
  return l;
}

const CONCEPTS: Record<string, any[]> = {
  a: [
    L('gradient', 1, (l) => Object.assign(l.p, { kind: 'radial', size: 0.8, cx: 0.5, cy: 0.5, reverse: true })),
    L('bloom', 2, (l) => Object.assign(l.p, { threshold: 0.5, radius: 0.07, intensity: 1.5 })),
    L('aberration', 3, (l) => Object.assign(l.p, { amount: 0.014, clear: 0.2 })),
    L('vignette', 4, (l) => Object.assign(l.p, { amount: 0.6 })),
    L('grain', 5, (l) => (l.p.amount = 0.34)),
  ],
  b: [
    L('gradient', 11, (l) => Object.assign(l.p, { kind: 'radial', size: 1.05, cx: 0.5, cy: 0.5, reverse: true }), ['#0a0504', '#1d0a05', '#4a160a', '#7a2a12', '#a84a1c']),
    L('mobius', 12, (l) => Object.assign(l.p, { size: 0.4, width: 0.56, rotX: 62, rotZ: 20, shade: 1, depthFade: 0.25, posX: -0.03 }), ['#240c06', '#8a2a0e', '#ff5a1f', '#ffb26b', '#fff1d6']),
    L('bloom', 13, (l) => Object.assign(l.p, { threshold: 0.5, radius: 0.05, intensity: 1.5 })),
    L('aberration', 14, (l) => Object.assign(l.p, { amount: 0.008 })),
    L('vignette', 15, (l) => Object.assign(l.p, { amount: 0.45 })),
    L('grain', 16, (l) => (l.p.amount = 0.2)),
  ],
  c: [
    L('gradient', 21, (l) => Object.assign(l.p, { kind: 'mesh', count: 5 }), ['#0a0504', '#2a0d07', '#5a1208', '#e8430f', '#ffb26b']),
    L('chrome', 22),
    L('bloom', 23, (l) => Object.assign(l.p, { threshold: 0.55, radius: 0.045, intensity: 1.1 })),
    L('aberration', 24, (l) => Object.assign(l.p, { amount: 0.01 })),
    L('grain', 25, (l) => (l.p.amount = 0.32)),
  ],
};

it('brand concepts', async () => {
  const out = process.env.BRAND_OUT;
  if (!out) return;
  for (const [k, layers] of Object.entries(CONCEPTS)) {
    const s = { ...emptyScene(), w: N, h: N, transparent: false, bg: '#0a0504', layers };
    const c = mkCanvas(N, N);
    await renderScene(c, s, N, N);
    // máscara squircle de ícone de app
    const m = mkCanvas(N, N);
    const x = m.getContext('2d');
    const r = N * 0.225;
    x.beginPath();
    x.moveTo(r, 0);
    x.arcTo(N, 0, N, N, r);
    x.arcTo(N, N, 0, N, r);
    x.arcTo(0, N, 0, 0, r);
    x.arcTo(0, 0, N, 0, r);
    x.closePath();
    x.clip();
    x.drawImage(c, 0, 0);
    writeFileSync(`${out}/icon-${k}.png`, m.toBuffer('image/png'));
  }
}, 120000);
