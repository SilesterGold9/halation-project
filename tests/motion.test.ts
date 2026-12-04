import { describe, expect, it } from 'vitest';
import { defaultMotion, frameCount, frameScene, animatable } from '../src/engine/motion';
import { newLayer, emptyScene } from '../src/engine/scene';

const scene = () => {
  const s = emptyScene();
  s.layers = (['blobs', 'mobius', 'grain', 'vignette'] as const).map((t) => newLayer(t));
  return s;
};

describe('movimento', () => {
  it('fecha o loop: o frame n é igual ao frame 0', () => {
    const s = scene(), n = frameCount(defaultMotion);
    const a = frameScene(s, 0, n, defaultMotion), b = frameScene(s, n, n, defaultMotion);
    a.layers.forEach((L: any, i: number) => Object.keys(L.p).forEach((k) => {
      if (typeof L.p[k] === 'number') expect(L.p[k]).toBeCloseTo(b.layers[i].p[k], 6);
    }));
  });
  it('é determinístico e respeita limites', () => {
    const s = scene();
    const a = frameScene(s, 5, 100, { ...defaultMotion, amount: 1 }), b = frameScene(s, 5, 100, { ...defaultMotion, amount: 1 });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    a.layers.forEach((L: any, i: number) => animatable(s.layers[i]).forEach((c) => {
      expect(L.p[c.k]).toBeGreaterThanOrEqual(c.min);
      expect(L.p[c.k]).toBeLessThanOrEqual(c.max);
    }));
  });
  it('amount 0 não mexe nos parâmetros e o grão muda de semente por frame', () => {
    const s = scene();
    const a = frameScene(s, 3, 60, { ...defaultMotion, amount: 0 });
    expect(a.layers[0].p).toEqual(s.layers[0].p);
    expect(a.layers[2].seed).not.toBe(s.layers[2].seed);
  });
  it('não altera a cena original', () => {
    const s = scene(), before = JSON.stringify(s);
    frameScene(s, 9, 60, defaultMotion);
    expect(JSON.stringify(s)).toBe(before);
  });
});

import { waveValue, isSpin, isPosKey, layerAnimates } from '../src/engine/motion';
import { normalizeScene } from '../src/engine/scene';
import { TYPES } from '../src/engine/registry';

describe('movimento v2', () => {
  it('formas de onda são periódicas e limitadas', () => {
    for (const w of ['sine', 'noise', 'pingpong', 'ease'] as const)
      for (let i = 0; i < 40; i++) {
        const u = i / 13;
        expect(waveValue(w, u, 5)).toBeCloseTo(waveValue(w, u + 1, 5), 6);
        expect(Math.abs(waveValue(w, u, 5))).toBeLessThanOrEqual(1);
      }
    expect(waveValue('noise', 0.1, 1)).not.toBeCloseTo(waveValue('noise', 0.1, 2), 3);
  });
  it('camada desligada fica igual; só a escolhida muda', () => {
    const s = scene();
    s.layers[0].mo = { on: false };
    const f = frameScene(s, 7, 60, { ...defaultMotion, amount: 1 });
    expect(f.layers[0]).toBe(s.layers[0]);
    expect(f.layers[1].p).not.toEqual(s.layers[1].p);
    expect(layerAnimates(s.layers[0])).toBe(false);
  });
  it('fixar posição mantém posX/posY em qualquer frame e o resto mexe', () => {
    const s = scene();
    s.layers[1].mo = { pinPos: true };
    for (const i of [1, 17, 40]) {
      const f = frameScene(s, i, 60, { ...defaultMotion, amount: 1 }).layers[1];
      expect(f.p.posX).toBe(s.layers[1].p.posX);
      expect(f.p.posY).toBe(s.layers[1].p.posY);
    }
    const g = frameScene(s, 17, 60, { ...defaultMotion, amount: 1 }).layers[1];
    expect(Object.keys(g.p).some((k) => !isPosKey(k) && g.p[k] !== s.layers[1].p[k])).toBe(true);
    s.layers[1].mo = { pin: ['twists'] };
    expect(frameScene(s, 9, 60, { ...defaultMotion, amount: 1 }).layers[1].p.twists).toBe(s.layers[1].p.twists);
  });
  it('todas as ondas, velocidades e fases fecham o loop', () => {
    for (const wave of ['sine', 'noise', 'pingpong', 'ease'] as const)
      for (const speed of [1, 2, 3]) {
        const s = scene();
        s.layers[0].mo = { wave, speed, phase: 0.3, amount: 1.5 };
        const a = frameScene(s, 0, 48, defaultMotion).layers[0], b = frameScene(s, 48, 48, defaultMotion).layers[0];
        Object.keys(a.p).forEach((k) => typeof a.p[k] === 'number' && expect(a.p[k]).toBeCloseTo(b.p[k], 5));
      }
  });
  it('rotação contínua dá a volta inteira e fecha', () => {
    const spinners = Object.values(TYPES).flatMap((T) => T.params.filter((c): c is any => c.t === 'range' && isSpin(c)).map((c) => [T.id, c] as const));
    expect(spinners.length).toBeGreaterThan(0);
    const [type, c] = spinners[0];
    const s = emptyScene();
    s.layers = [newLayer(type)];
    s.layers[0].mo = { spin: true };
    const v = (i: number) => frameScene(s, i, 60, defaultMotion).layers[0].p[c.k];
    expect(v(0)).toBeCloseTo(v(60), 5);
    expect(new Set([0, 15, 30, 45].map((i) => Math.round(v(i)))).size).toBe(4);
    [0, 15, 30, 45].forEach((i) => { expect(v(i)).toBeGreaterThanOrEqual(c.min); expect(v(i)).toBeLessThanOrEqual(c.max); });
  });
  it('o estado de movimento sobrevive ao guardar/abrir e lixo é descartado', () => {
    const s = scene();
    s.layers[1].mo = { wave: 'noise', speed: 2, phase: 0.25, amount: 0.5, pinPos: true, pin: ['twists'], on: false };
    const r = normalizeScene(JSON.parse(JSON.stringify(s)));
    expect(r.layers[1].mo).toEqual(s.layers[1].mo);
    s.layers[0].mo = { wave: 'x', speed: 99, amount: -3, pin: [1, 'a'] } as any;
    const r2 = normalizeScene(JSON.parse(JSON.stringify(s)));
    expect(r2.layers[0].mo).toEqual({ speed: 4, amount: 0, pin: ['a'] });
  });
});
