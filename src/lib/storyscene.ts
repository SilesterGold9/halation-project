import { LOOKS } from '../engine/looks';
import { defaultMotion, type Motion } from '../engine/motion';
import { PALETTES } from '../engine/palettes';
import { LAYER_TYPES } from '../engine/registry';
import { emptyScene, newLayer, randomScene } from '../engine/scene';
import type { LayerTypeDef, Scene } from '../engine/types';
import { mulberry } from '../engine/util';
import type { Story } from './changelog';

/** Arte dos cartões "O que há de novo": cada novidade ganha o seu próprio render, calculado a partir do título. */
export const ART_SIZE = 420;
export const ART_MOTION: Motion = { ...defaultMotion, duration: 5, fps: 8, amount: 0.5, cycles: 1, liveGrain: false };
export const ART_FRAMES = ART_MOTION.duration * ART_MOTION.fps;

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function hashStr(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h ^ (h >>> 15)) >>> 0;
}

/** Se o título nomeia uma camada (ex.: "Filme fino", "Halation"), a arte mostra essa camada. */
export function featuredType(story: Pick<Story, 'title' | 'body'>): LayerTypeDef | undefined {
  const t = norm(story.title);
  const byTitle = LAYER_TYPES.filter((l) => t.includes(norm(l.name))).sort((a, b) => b.name.length - a.name.length)[0];
  if (byTitle) return byTitle;
  const b = norm(story.body);
  return LAYER_TYPES.filter((l) => l.name.length > 5 && b.includes(norm(l.name)))[0];
}

/** Executa `fn` com Math.random determinístico, para o gerador "Surpreende-me" dar sempre o mesmo resultado por semente. */
function seeded<T>(seed: number, fn: () => T): T {
  const orig = Math.random;
  Math.random = mulberry(seed);
  try {
    return fn();
  } finally {
    Math.random = orig;
  }
}

export function storyScene(story: Story): Scene {
  const seed = hashStr(story.title);
  const sc = seeded(seed, () => {
    const look = story.look && LOOKS.find((l) => l.id === story.look);
    if (look) return look.build();
    const type = featuredType(story);
    if (!type) return randomScene(emptyScene());
    const pal = PALETTES[seed % PALETTES.length];
    const mk = (id: Parameters<typeof newLayer>[0], mod?: (l: ReturnType<typeof newLayer>) => void) => {
      const L = newLayer(id, pal.colors.slice());
      L.seed = (seed + Math.floor(Math.random() * 1e6)) >>> 0;
      mod?.(L);
      return L;
    };
    const layers = [mk(seed & 1 ? 'gradient' : 'marble', (l) => (l.p.kind = 'mesh'))];
    if (type.post) layers.push(mk('chrome'));
    layers.push(mk(type.id, (l) => {
      if (type.id === 'thinfilm') l.p.glass = true;
    }));
    layers.push(mk('grain', (l) => (l.p.amount = 0.25)));
    return { ...emptyScene(), bg: pal.colors[0], layers };
  });
  // ids estáveis (os normais vêm do relógio), para o mesmo título dar exatamente a mesma cena
  return { ...sc, w: ART_SIZE, h: ART_SIZE, transparent: false, layers: sc.layers.map((l, i) => ({ ...l, id: `art${i}` })) };
}
