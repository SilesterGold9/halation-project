import { ART_FRAMES, ART_MOTION, ART_SIZE, storyScene } from './storyscene';
import { frameScene } from '../engine/motion';
import { renderer } from '../render/client';
import type { Story } from './changelog';

/**
 * Cache dos loops da arte das novidades.
 *
 * Os frames não se renderizam por ordem, mas de grosso para fino (0, meio, quartos, oitavos…): a qualquer momento
 * os que já existem estão espalhados por todo o loop, por isso o movimento é suave desde cedo e só ganha detalhe.
 * Há um único render de cada vez, e a novidade que está no ecrã passa à frente das outras.
 * Cada novidade tem também uma miniatura de arranque (um frame pequeno) para nunca se ver só o gradiente.
 */
export interface Loop {
  /** frames por índice no loop; vazio = ainda não renderizado */
  frames: (ImageBitmap | undefined)[];
  /** quantos frames já existem */
  got: number;
  /** frame 0, em pequeno: aparece de imediato, desfocado, até haver o primeiro frame a sério */
  low?: ImageBitmap;
  done: boolean;
  order: number[];
  next: number;
}

const LOW = 96;
const cache = new Map<string, Loop>();
const stories = new Map<string, Story>();
let want: string[] = [];
let epoch = 0;
let running = false;
const subs = new Set<() => void>();

/** Ordem grosso → fino: 0, n/2, n/4, 3n/4, … até serem todos. */
export function coarseOrder(n: number): number[] {
  const out = [0];
  const seen = new Set(out);
  for (let step = Math.floor(n / 2); step >= 1; step = Math.floor(step / 2)) {
    for (let i = step; i < n; i += step * 2) if (!seen.has(i)) (seen.add(i), out.push(i));
    if (step === 1) break;
  }
  for (let i = 0; i < n; i++) if (!seen.has(i)) out.push(i);
  return out;
}

export const loopFor = (story: Story) => cache.get(story.title);
export const subscribeArt = (f: () => void) => (subs.add(f), () => void subs.delete(f));
const notify = () => subs.forEach((f) => f());

function ensure(story: Story): Loop {
  let L = cache.get(story.title);
  if (!L) {
    L = { frames: new Array(ART_FRAMES).fill(undefined), got: 0, done: false, order: coarseOrder(ART_FRAMES), next: 0 };
    cache.set(story.title, L);
    stories.set(story.title, story);
    want.push(story.title);
  }
  return L;
}

async function pump(my: number) {
  if (running) return;
  running = true;
  try {
    while (my === epoch) {
      // 1.º as miniaturas de todas (baratas), 2.º os frames da novidade mais pedida
      const lowFor = want.find((t) => !cache.get(t)?.low);
      const title = lowFor ?? want.find((t) => !cache.get(t)?.done);
      if (!title) break;
      const L = cache.get(title)!;
      const sc = storyScene(stories.get(title)!);
      try {
        if (lowFor) {
          L.low = await renderer.bitmap(frameScene(sc, 0, ART_FRAMES, ART_MOTION), LOW, LOW, { skipDither: true }).promise;
          if (my !== epoch) return void L.low.close();
        } else {
          const i = L.order[L.next];
          const bm = await renderer.bitmap(frameScene(sc, i, ART_FRAMES, ART_MOTION), ART_SIZE, ART_SIZE, { skipDither: true }).promise;
          if (my !== epoch) return void bm.close();
          L.frames[i] = bm;
          L.got++;
          L.next++;
          if (L.next >= L.order.length) L.done = true;
        }
      } catch {
        // falhou este: sai da fila para não bloquear as outras
        L.done = true;
        want = want.filter((t) => t !== title);
      }
      notify();
    }
  } finally {
    running = false;
  }
}

/** Pede o render das novidades em segundo plano. Chamar várias vezes é seguro. */
export function prefetchStories(list: Story[]) {
  list.forEach(ensure);
  void pump(epoch);
}

/** A novidade que está no ecrã (e a seguinte) passam à frente de todas as outras. */
export function focusStory(current: Story, next?: Story) {
  ensure(current);
  if (next) ensure(next);
  const front = [current.title, next?.title].filter((t): t is string => !!t);
  want = [...front, ...want.filter((t) => !front.includes(t))];
  void pump(epoch);
}

export function clearStoryArt() {
  epoch++;
  for (const l of cache.values()) {
    l.frames.forEach((b) => b?.close());
    l.low?.close();
  }
  cache.clear();
  stories.clear();
  want = [];
  running = false;
}
