import { ART_FRAMES, ART_MOTION, ART_SIZE, storyScene } from './storyscene';
import { frameScene } from '../engine/motion';
import { renderer } from '../render/client';
import type { Story } from './changelog';

/**
 * Cache dos loops da arte. Os frames vão sendo renderizados em segundo plano, um job de cada vez,
 * assim que sabemos quais são as novidades; quando o modal abre, a arte já está pronta.
 */
interface Loop {
  frames: ImageBitmap[];
  done: boolean;
  subs: Set<() => void>;
}
const cache = new Map<string, Loop>();
let queue: Promise<void> = Promise.resolve();
let epoch = 0;

export const loopFor = (story: Story) => cache.get(story.title);

function start(story: Story, my: number) {
  const L: Loop = { frames: [], done: false, subs: new Set() };
  cache.set(story.title, L);
  const sc = storyScene(story);
  return async () => {
    for (let i = 0; i < ART_FRAMES; i++) {
      if (my !== epoch) return;
      try {
        const bm = await renderer.bitmap(frameScene(sc, i, ART_FRAMES, ART_MOTION), ART_SIZE, ART_SIZE).promise;
        if (my !== epoch) return bm.close();
        L.frames.push(bm);
        L.subs.forEach((f) => f());
      } catch {
        break;
      }
    }
    L.done = true;
    L.subs.forEach((f) => f());
  };
}

/** Pede o render das novidades em segundo plano. Chamar várias vezes é seguro. */
export function prefetchStories(stories: Story[]) {
  const my = epoch;
  for (const s of stories) {
    if (cache.has(s.title)) continue;
    const run = start(s, my);
    queue = queue.then(run);
  }
}

export function clearStoryArt() {
  epoch++;
  for (const l of cache.values()) l.frames.forEach((b) => b.close());
  cache.clear();
  queue = Promise.resolve();
}
