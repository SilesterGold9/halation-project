import { generatePalette, PALETTES } from './palettes';
import { BLEND_MODES, TYPES } from './registry';
import type { Layer, LayerTypeId, Scene } from './types';
import { clamp } from './util';

export const MAX_SIZE = 8192;
export const MIN_SIZE = 64;

let counter = 0;
export const uid = () => `L${Date.now().toString(36)}${(counter++).toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
export const newSeed = () => Math.floor(Math.random() * 1e9);

export const defaultParams = (type: LayerTypeId) => {
  const p: Record<string, any> = {};
  for (const c of TYPES[type].params) p[c.k] = c.d;
  return p;
};

export function newLayer(type: LayerTypeId, colors: string[] = PALETTES[0].colors): Layer {
  const T = TYPES[type];
  return {
    id: uid(),
    type,
    name: T.name,
    visible: true,
    opacity: 1,
    blend: 'source-over',
    blur: 0,
    seed: newSeed(),
    colors: colors.slice(0, 5),
    p: defaultParams(type),
  };
}

export const emptyScene = (): Scene => ({ v: 1, w: 2048, h: 2048, transparent: true, bg: PALETTES[0].colors[0], dither: true, layers: [] });

const WAVES = ['sine', 'noise', 'pingpong', 'ease'];
function sanitizeMotion(r: any): Layer['mo'] | undefined {
  if (!r || typeof r !== 'object') return undefined;
  const o: NonNullable<Layer['mo']> = {};
  if (r.on === false) o.on = false;
  if (WAVES.includes(r.wave) && r.wave !== 'sine') o.wave = r.wave;
  if (Number.isFinite(+r.speed) && +r.speed >= 2) o.speed = clamp(Math.round(+r.speed), 2, 4);
  if (Number.isFinite(+r.phase) && +r.phase > 0) o.phase = clamp(+r.phase, 0, 1);
  if (Number.isFinite(+r.amount) && +r.amount !== 1) o.amount = clamp(+r.amount, 0, 2);
  if (r.pinPos === true) o.pinPos = true;
  if (r.spin === true) o.spin = true;
  if (Array.isArray(r.pin)) {
    const pin = r.pin.filter((k: any) => typeof k === 'string').slice(0, 64);
    if (pin.length) o.pin = pin;
  }
  return Object.keys(o).length ? o : undefined;
}

/** Efeitos por camada: só pós-efeitos válidos, com os mesmos limites de parâmetros. */
function sanitizeFx(raw: any): Layer[] {
  if (!Array.isArray(raw)) return [];
  const out: Layer[] = [];
  for (const f of raw.slice(0, 6)) {
    if (!f || !TYPES[f.type as LayerTypeId]?.post) continue;
    const fx = newLayer(f.type as LayerTypeId);
    if (typeof f.id === 'string') fx.id = f.id;
    fx.visible = f.visible !== false;
    fx.opacity = clamp(+f.opacity || (f.opacity === 0 ? 0 : 1), 0, 1);
    fx.seed = Number.isFinite(+f.seed) ? Math.floor(+f.seed) : fx.seed;
    if (Array.isArray(f.colors) && f.colors.length >= 2) {
      const ok = f.colors.filter((c: any) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)).slice(0, 5);
      if (ok.length >= 2) {
        while (ok.length < 5) ok.push(ok[ok.length - 1]);
        fx.colors = ok;
      }
    }
    for (const c of TYPES[fx.type].params) {
      const v = f.p?.[c.k];
      if (v === undefined) continue;
      if (c.t === 'range' && typeof v === 'number' && Number.isFinite(v)) fx.p[c.k] = clamp(v, c.min, c.max);
      else if (c.t === 'select' && c.o.some(([ov]) => ov === v)) fx.p[c.k] = v;
      else if (c.t === 'check' && typeof v === 'boolean') fx.p[c.k] = v;
    }
    out.push(fx);
  }
  return out;
}

/** Aceita JSON vindo do disco/localStorage e devolve uma cena válida (corrige o que estiver estragado). */
export function normalizeScene(raw: any): Scene {
  const base = emptyScene();
  if (!raw || typeof raw !== 'object') return base;
  const scene: Scene = {
    v: 1,
    w: clamp(Math.round(+raw.w || base.w), MIN_SIZE, MAX_SIZE),
    h: clamp(Math.round(+raw.h || base.h), MIN_SIZE, MAX_SIZE),
    transparent: raw.transparent !== false,
    bg: typeof raw.bg === 'string' && /^#[0-9a-f]{6}$/i.test(raw.bg) ? raw.bg : base.bg,
    dither: raw.dither !== false,
    layers: [],
  };
  const blends = new Set(BLEND_MODES.map(([v]) => v));
  for (const l of Array.isArray(raw.layers) ? raw.layers : []) {
    if (!l || !TYPES[l.type as LayerTypeId]) continue;
    const type = l.type as LayerTypeId;
    const layer = newLayer(type);
    if (typeof l.id === 'string') layer.id = l.id;
    if (typeof l.name === 'string') layer.name = l.name.slice(0, 60);
    layer.visible = l.visible !== false;
    layer.opacity = clamp(+l.opacity || (l.opacity === 0 ? 0 : 1), 0, 1);
    layer.blend = blends.has(l.blend) ? l.blend : 'source-over';
    layer.blur = clamp(+l.blur || 0, 0, 100);
    layer.seed = Number.isFinite(+l.seed) ? Math.floor(+l.seed) : layer.seed;
    if (type === 'image') {
      if (typeof l.src === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(l.src) && l.src.length < 12e6) layer.src = l.src;
      else continue; // sem imagem válida a camada não serve de nada
    }
    if (Array.isArray(l.colors) && l.colors.length >= 2) {
      const ok = l.colors.filter((c: any) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)).slice(0, 5);
      if (ok.length >= 2) {
        while (ok.length < 5) ok.push(ok[ok.length - 1]);
        layer.colors = ok;
      }
    }
    for (const c of TYPES[type].params) {
      const v = l.p?.[c.k];
      if (v === undefined) continue;
      if (c.t === 'range' && typeof v === 'number' && Number.isFinite(v)) layer.p[c.k] = clamp(v, c.min, c.max);
      else if (c.t === 'select' && c.o.some(([ov]) => ov === v)) layer.p[c.k] = v;
      else if (c.t === 'check' && typeof v === 'boolean') layer.p[c.k] = v;
      else if (c.t === 'text' && typeof v === 'string') layer.p[c.k] = v.slice(0, c.max ?? 200);
    }
    if (l.clip === true && !TYPES[type].post) layer.clip = true;
    const fx = sanitizeFx(l.fx);
    if (fx.length && !TYPES[type].post) layer.fx = fx;
    const mo = sanitizeMotion(l.mo);
    if (mo) layer.mo = mo;
    scene.layers.push(layer);
  }
  return scene;
}

/* ---------- aleatoriedade ---------- */
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const shuffle = <T,>(a: T[]) => {
  const r = a.slice();
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
};

export function randomizeParams(L: Layer, opts: { spread?: number; discrete?: boolean } = {}) {
  const { spread = 0.3, discrete = true } = opts;
  for (const c of TYPES[L.type].params) {
    if (c.k === 'ncolors') continue;
    if (c.t === 'range') {
      // à volta do valor por defeito, para o "surpreende-me" dar resultados bonitos e não ruído
      const span = (c.max - c.min) * spread;
      const lo = Math.max(c.min, c.d - span),
        hi = Math.min(c.max, c.d + span);
      const v = Math.round((lo + Math.random() * (hi - lo)) / c.step) * c.step;
      L.p[c.k] = +clamp(v, c.min, c.max).toFixed(3);
    } else if (!discrete) continue;
    else if (c.t === 'text') continue;
    else if (c.t === 'select') L.p[c.k] = pick(c.o)[0];
    else L.p[c.k] = Math.random() < 0.3 ? !c.d : c.d;
  }
}

/** Composição completa nova, a partir de "receitas": fundo + herói + acento opcional + efeitos de lente + grain. */
export interface RandomOpts {
  /** cores fixas (paleta trancada ou escolhida pelo shuffle); sem isto sorteia */
  pal?: string[];
  hero?: LayerTypeId;
  /** tipo de fundo: gradiente simples, malha ou mármore */
  bg?: 'gradient' | 'mesh' | 'marble';
}

/** Heróis possíveis (as camadas que podem ser o protagonista da cena). */
export const HEROES: LayerTypeId[] = ['blobs', 'chrome', 'mobius', 'terrain', 'ribbon', 'thinfilm', 'reaction', 'attractor', 'chladni', 'phyllotaxis'];

export function randomScene(prev: Scene, opts: RandomOpts = {}): Scene {
  const pal = opts.pal ? { name: 'fixa', colors: opts.pal.slice(0, 5) } : Math.random() < 0.3 ? generatePalette() : pick(PALETTES);
  const layers: Layer[] = [];
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const add = (type: LayerTypeId, mod?: (l: Layer) => void, spread = 0) => {
    const L = newLayer(type, shuffle(pal.colors));
    // só variações contínuas e pequenas: os valores discretos (modos, interruptores) ficam nos defaults seguros
    if (spread > 0) randomizeParams(L, { spread, discrete: false });
    mod?.(L);
    layers.push(L);
    return L;
  };

  // 1) fundo: sempre existe, para a composição nunca ficar vazia/rala
  const bgKind = opts.bg ? { gradient: 0.2, marble: 0.6, mesh: 0.9 }[opts.bg] : Math.random();
  if (bgKind < 0.5)
    add('gradient', (L) => {
      L.colors = pal.colors.slice();
      L.p.kind = pick(['mesh', 'mesh', 'mesh', 'linear', 'radial']);
    }, 0.1);
  else if (bgKind < 0.82)
    add('marble', (L) => {
      L.colors = pal.colors.slice();
      L.p.style = pick(['fluid', 'fluid', 'marble']);
    }, 0.12);
  else
    add('gradient', (L) => {
      L.colors = pal.colors.slice();
      L.p.kind = 'mesh';
    });

  // 2) herói
  const hero = opts.hero ?? pick<LayerTypeId>(['blobs', 'blobs', 'chrome', 'chrome', 'mobius', 'terrain']);
  add(hero, (L) => {
    L.blend = 'source-over';
    if (hero === 'blobs') {
      L.p.goo = Math.random() < 0.5;
      L.blur = Math.random() < 0.3 ? rnd(6, 18) : 0;
      if (L.p.mode !== 'fill') L.p.fillStyle = 'solid';
    }
    if (hero === 'mobius') L.p.twists = Math.random() < 0.7 ? 1 : 3;
  }, 0.12);

  // 3) acento de textura (mais discreto: overlay/soft-light com opacidade controlada)
  if (Math.random() < 0.55) {
    const acc = pick<LayerTypeId>(['halftone', 'dotmatrix', 'waves', 'halftone']);
    if (acc !== hero)
      add(acc, (L) => {
        L.blend = pick(['overlay', 'soft-light', 'overlay', 'screen']);
        L.opacity = rnd(0.45, 0.9);
      }, 0.08);
  }

  // 4) efeitos de lente: cada um com a sua probabilidade e sempre com intensidade moderada
  if (Math.random() < 0.08) add('warp', (L) => Object.assign(L.p, { type: pick(['flow', 'swirl']), amount: rnd(0.15, 0.4) }));
  if (Math.random() < 0.05) add('kaleido', (L) => Object.assign(L.p, { segments: pick([4, 5, 6, 8]), zoom: rnd(0.8, 1.4) }));
  if (Math.random() < 0.45) add('bloom', (L) => Object.assign(L.p, { threshold: rnd(0.55, 0.78), intensity: rnd(0.45, 0.9), radius: rnd(0.02, 0.05) }));
  if (Math.random() < 0.38) add('aberration', (L) => Object.assign(L.p, { amount: rnd(0.004, 0.012), mode: pick(['radial', 'radial', 'linear']), angle: rnd(0, 360) }));
  if (Math.random() < 0.1) add('glitch', (L) => Object.assign(L.p, { bands: Math.round(rnd(8, 16)), shift: rnd(0.02, 0.05), amount: 0.6 }));
  if (Math.random() < 0.3) add('vignette', (L) => Object.assign(L.p, { amount: rnd(0.3, 0.55) }));

  add('grain', (L) => {
    L.p.amount = rnd(0.15, 0.4);
    L.p.dither = Math.random() < 0.3 ? 0.8 : 0;
  });
  return { ...prev, bg: pal.colors[0], layers };
}
