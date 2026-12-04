import { scoreImage } from './quality';
import { HEROES, randomScene, type RandomOpts } from './scene';
import { generatePalette, PALETTES } from './palettes';
import type { LayerTypeId, Scene } from './types';

/**
 * "Surpreende-me 2": aleatório com memória.
 *  - sacos (embaralhados, sem repetição até esvaziarem) para herói, paleta e fundo;
 *  - memória das últimas cenas (assinaturas) e pontuação de frescura;
 *  - vários candidatos, pontuados por qualidade + frescura, escolha por softmax.
 */
export type ShuffleMode = 'novo' | 'puro' | 'perto';
export interface Locks {
  pal: boolean;
  hero: boolean;
  bg: boolean;
}
export interface Sig {
  hero: string;
  bg: string;
  hue: number;
  accent: string;
  fx: string[];
  mean: number;
}

const HIST_KEY = 'halation.shuffle.v1';
const HIST_MAX = 30;
const FX = ['bloom', 'aberration', 'vignette', 'glitch', 'warp', 'kaleido'];
const BG_KINDS = ['gradient', 'gradient', 'marble', 'marble', 'mesh'] as const;
type BgKind = (typeof BG_KINDS)[number];

// ---------- saco ----------
export class Bag<T> {
  items: T[] = [];
  constructor(
    private refill: () => T[],
    private rng: () => number = Math.random,
  ) {}
  private fill() {
    const a = this.refill();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    this.items = a;
  }
  /** vê o i-ésimo seguinte sem o gastar (volta a encher se vazio) */
  peek(i: number): T {
    if (!this.items.length) this.fill();
    return this.items[i % this.items.length];
  }
  /** gasta uma ocorrência do item (o saco enche de novo quando esvazia) */
  take(x: T) {
    if (!this.items.length) this.fill();
    const k = this.items.indexOf(x);
    if (k >= 0) this.items.splice(k, 1);
    if (!this.items.length) this.fill();
  }
}

// ---------- memória ----------
const load = (): { hist: Sig[]; bags: Record<string, any[]> } => {
  try {
    const r = JSON.parse(localStorage.getItem(HIST_KEY) || '{}');
    return { hist: Array.isArray(r.hist) ? r.hist.slice(0, HIST_MAX) : [], bags: r.bags && typeof r.bags === 'object' ? r.bags : {} };
  } catch {
    return { hist: [], bags: {} };
  }
};
const save = () => {
  try {
    localStorage.setItem(HIST_KEY, JSON.stringify({ hist: memory.hist, bags: { hero: heroBag.items, pal: palBag.items, bg: bgBag.items } }));
  } catch {
    /* sem armazenamento: continua só em memória */
  }
};

const heroBag = new Bag<LayerTypeId>(() => [...HEROES, 'blobs', 'chrome']);
const palBag = new Bag<number>(() => PALETTES.map((_, i) => i));
const bgBag = new Bag<BgKind>(() => [...BG_KINDS]);
const memory = (() => {
  const m = load();
  if (Array.isArray(m.bags.hero)) heroBag.items = m.bags.hero.filter((x: any) => (HEROES as string[]).includes(x));
  if (Array.isArray(m.bags.pal)) palBag.items = m.bags.pal.filter((x: any) => Number.isInteger(x) && x >= 0 && x < PALETTES.length);
  if (Array.isArray(m.bags.bg)) bgBag.items = m.bags.bg.filter((x: any) => (BG_KINDS as readonly string[]).includes(x));
  return { hist: m.hist };
})();

export const shuffleHistory = () => memory.hist.slice();
export function resetShuffleMemory() {
  memory.hist.length = 0;
  heroBag.items = [];
  palBag.items = [];
  bgBag.items = [];
  save();
}

// ---------- assinatura e frescura ----------
const hue = (hex: string) => {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (d < 0.05) return -1;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return ((h * 60 + 360) % 360);
};
/** cor mais saturada da paleta, que dá a "família" de cor */
const mainHue = (cols: string[]) => {
  for (const c of cols.slice(1)) {
    const h = hue(c);
    if (h >= 0) return h;
  }
  return -1;
};

export function signature(scene: Scene, mean = 0.4): Sig {
  const L = scene.layers;
  const heroL = L.find((l) => (HEROES as string[]).includes(l.type));
  const bgL = L[0];
  return {
    hero: heroL?.type ?? 'none',
    bg: bgL ? (bgL.type === 'gradient' ? ((bgL.p as any).kind === 'mesh' ? 'mesh' : 'gradient') : bgL.type) : 'none',
    hue: bgL ? mainHue(bgL.colors) : -1,
    accent: L.find((l) => ['halftone', 'dotmatrix', 'waves'].includes(l.type) && l !== heroL)?.type ?? '',
    fx: L.filter((l) => FX.includes(l.type)).map((l) => l.type),
    mean,
  };
}

const hueDist = (a: number, b: number) => {
  if (a < 0 || b < 0) return a === b ? 0 : 0.5;
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d) / 180;
};

/** 0 = igual ao que já viste, 1 = totalmente diferente (média ponderada, a cena mais recente pesa mais) */
export function freshness(sig: Sig, hist: Sig[]): number {
  if (!hist.length) return 1;
  let sim = 0,
    wsum = 0;
  hist.forEach((h, i) => {
    const w = Math.pow(0.85, i);
    let s = 0;
    if (h.hero === sig.hero) s += 0.38;
    if (h.bg === sig.bg) s += 0.12;
    s += 0.28 * (1 - Math.min(1, hueDist(h.hue, sig.hue) * 3)); // famílias de cor próximas
    if (h.accent === sig.accent) s += 0.06;
    const common = sig.fx.filter((f) => h.fx.includes(f)).length;
    s += 0.06 * (common / Math.max(1, Math.max(sig.fx.length, h.fx.length)));
    s += 0.1 * (1 - Math.min(1, Math.abs(h.mean - sig.mean) * 3)); // luminosidade parecida
    sim += w * s;
    wsum += w;
  });
  return 1 - sim / wsum;
}

// ---------- escolha ----------
export function softmaxPick<T>(items: { v: T; s: number }[], temp = 0.12, rng: () => number = Math.random): T {
  const mx = Math.max(...items.map((i) => i.s));
  const w = items.map((i) => Math.exp((i.s - mx) / temp));
  let r = rng() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < items.length; i++) if ((r -= w[i]) <= 0) return items[i].v;
  return items[items.length - 1].v;
}

type Render = (scene: Scene) => Promise<{ data: Uint8ClampedArray; w: number; h: number }>;
interface Cand {
  scene: Scene;
  hero?: LayerTypeId;
  pal?: number;
  bg: BgKind;
}

export interface ShuffleOpts {
  mode?: ShuffleMode;
  locks?: Partial<Locks>;
  n?: number;
}

export async function smartScene(prev: Scene, render: Render, o: ShuffleOpts = {}): Promise<Scene> {
  const mode = o.mode ?? 'novo';
  const n = o.n ?? 8;
  const lk: Locks = { pal: false, hero: false, bg: false, ...o.locks };
  const cur = signature(prev);
  const curHero = cur.hero !== 'none' ? (cur.hero as LayerTypeId) : undefined;
  const curPal = prev.layers[0]?.colors?.length ? prev.layers[0].colors.slice() : undefined;
  if (mode === 'perto') {
    lk.pal = true;
    lk.hero = true;
  }
  const cands: (Cand & { score: number; q: number })[] = [];
  for (let i = 0; i < n; i++) {
    const opts: RandomOpts = {};
    const c: Cand = { bg: 'gradient', scene: prev };
    if (lk.pal && curPal) opts.pal = curPal;
    else if (mode !== 'puro') {
      if (i % 4 === 3) opts.pal = generatePalette().colors;
      else {
        c.pal = palBag.peek(i - Math.floor(i / 4));
        opts.pal = PALETTES[c.pal].colors;
      }
    }
    if (lk.hero && curHero) opts.hero = curHero;
    else if (mode !== 'puro') {
      c.hero = heroBag.peek(i);
      opts.hero = c.hero;
    }
    if (lk.bg && prev.layers[0]) opts.bg = cur.bg === 'marble' ? 'marble' : cur.bg === 'mesh' ? 'mesh' : 'gradient';
    else if (mode !== 'puro') {
      c.bg = bgBag.peek(i);
      opts.bg = c.bg;
    }
    c.scene = randomScene(prev, opts);
    try {
      const { data, w, h } = await render(c.scene);
      const sc = scoreImage(data, w, h);
      const sig = signature(c.scene, sc.mean);
      // puro: só qualidade (como antes). novo: qualidade + frescura. perto: um pouco de frescura para variar o resto
      const f = mode === 'puro' ? 0 : freshness(sig, memory.hist);
      const k = mode === 'novo' ? 0.9 : mode === 'perto' ? 0.45 : 0;
      cands.push({ ...c, q: sc.score, score: sc.score + k * f });
    } catch {
      /* candidato falhou: ignora */
    }
  }
  if (!cands.length) return randomScene(prev);
  const best = mode === 'puro' ? cands.sort((a, b) => b.score - a.score).slice(0, 2) : cands;
  const pick = softmaxPick(
    best.map((v) => ({ v, s: v.score })),
    mode === 'puro' ? 0.5 : 0.12,
  );
  commit(pick.scene, pick);
  return pick.scene;
}

/** Regista a cena escolhida: gasta os itens dos sacos e acrescenta a assinatura ao histórico. */
function commit(scene: Scene, c?: Cand) {
  if (c?.hero) heroBag.take(c.hero);
  if (c?.pal !== undefined) palBag.take(c.pal);
  if (c) bgBag.take(c.bg);
  memory.hist.unshift(signature(scene));
  memory.hist.length = Math.min(memory.hist.length, HIST_MAX);
  save();
}
