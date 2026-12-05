import { ArrowRight, Check, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { clearStoryArt, focusStory, loopFor, prefetchStories } from '../lib/storyart';
import { ART_FRAMES, ART_MOTION } from '../lib/storyscene';
import type { Story } from '../lib/changelog';
import { APP_VERSION, useUpdater } from '../lib/updater';

const TAGS = { novo: 'Novo', melhor: 'Melhor', corrigido: 'Corrigido' } as const;
const FALLBACK = ['#ff5a1f', '#7a5cff', '#00d1a0', '#ffb800', '#ff3d8b'];
const STORY_MS = 6500;

/**
 * Arte do cartão: um loop de poucos segundos, renderizado pelo próprio engine a partir do título da novidade
 * (ver storyscene.ts). Normalmente já está pronto, porque foi pedido em segundo plano assim que as novidades se conheceram.
 * Os frames são misturados uns com os outros, por isso o movimento é suave mesmo com poucos frames.
 */
function Art({ story, next, i }: { story: Story; next?: Story; i: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<'none' | 'low' | 'live'>('none');
  useEffect(() => {
    setState('none');
    focusStory(story, next);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0,
      shown: 'none' | 'low' | 'live' = 'none';
    const t0 = performance.now();
    const N = ART_FRAMES;
    const draw = (now: number) => {
      const c = ref.current,
        L = loopFor(story);
      if (c && L) {
        const ready: number[] = [];
        for (let k = 0; k < N; k++) if (L.frames[k]) ready.push(k);
        const x = c.getContext('2d')!;
        if (ready.length) {
          const f0 = L.frames[ready[0]]!;
          if (c.width !== f0.width) {
            c.width = f0.width;
            c.height = f0.height;
          }
          // posição no loop, em tempo real; mistura os dois frames prontos que a rodeiam, estejam onde estiverem
          const pos = reduce ? 0 : (((now - t0) / 1000 / ART_MOTION.duration) % 1) * N;
          let prev = -1,
            nxt = -1;
          for (const k of ready) {
            if (k <= pos) prev = k;
            else if (nxt < 0) nxt = k;
          }
          const pIdx = prev >= 0 ? prev : ready[ready.length - 1] - N;
          const nIdx = nxt >= 0 ? nxt : ready[0] + N;
          const A = L.frames[((pIdx % N) + N) % N]!,
            B = L.frames[nIdx % N]!;
          x.globalAlpha = 1;
          x.drawImage(A, 0, 0);
          if (B !== A && !reduce) {
            const t = (pos - pIdx) / (nIdx - pIdx);
            x.globalAlpha = t * t * (3 - 2 * t);
            x.drawImage(B, 0, 0);
            x.globalAlpha = 1;
          }
          if (shown !== 'live') (shown = 'live'), setState('live');
        } else if (L.low) {
          if (shown === 'none') {
            c.width = c.height = 96;
            x.drawImage(L.low, 0, 0);
            shown = 'low';
            setState('low');
          }
        }
      }
      if (!reduce || shown !== 'live') raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [story.title, story.look, next?.title]);
  const c = FALLBACK[i % FALLBACK.length];
  return (
    <div className="wn-art" style={{ background: `radial-gradient(120% 90% at 20% 10%, ${c}, #140d0b 70%)` }}>
      <canvas ref={ref} data-ok={state !== 'none'} data-low={state === 'low'} aria-hidden />
    </div>
  );
}

export function WhatsNew() {
  const { open, release, mode, phase, progress, error, install, later, close } = useUpdater();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const stories = release?.stories ?? [];
  useEffect(() => {
    if (release) prefetchStories(release.stories);
  }, [release]);
  useEffect(() => {
    if (!open && mode === 'changelog') clearStoryArt();
  }, [open, mode]);
  const last = i >= stories.length;
  useEffect(() => {
    if (open) {
      setI(0);
      setPaused(false);
    }
  }, [open, release?.version]);
  // avanço automático estilo "stories"; pausa ao pressionar, e para no cartão final
  useEffect(() => {
    if (!open || paused || last) return;
    const t = setTimeout(() => setI((n) => n + 1), STORY_MS);
    return () => clearTimeout(t);
  }, [open, paused, i, last]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') (mode === 'update' ? later : close)();
      if (e.key === 'ArrowRight') setI((n) => Math.min(stories.length, n + 1));
      if (e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, mode, later, close, stories.length]);

  const busy = phase === 'downloading';
  const pct = progress != null ? Math.round(progress * 100) : null;
  return (
    <AnimatePresence>
      {open && release && (
        <motion.div className="scrim wn-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div role="dialog" aria-modal aria-label="O que há de novo" className="wn" initial={{ y: 30, scale: 0.96, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: 16, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 32 }}>
            <div className="wn-bars" aria-hidden>
              {[...stories, null].map((_, n) => (
                <i key={n} data-s={n < i ? 'done' : n === i ? 'now' : 'next'} data-paused={paused} style={{ animationDuration: `${STORY_MS}ms` }} />
              ))}
            </div>
            <button className="btn icon wn-x" aria-label="Fechar" onClick={mode === 'update' ? later : close}>
              <X size={16} />
            </button>
            <div
              className="wn-stage"
              onPointerDown={() => setPaused(true)}
              onPointerUp={() => setPaused(false)}
              onPointerLeave={() => setPaused(false)}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setI((n) => (e.clientX - r.left < r.width * 0.3 ? Math.max(0, n - 1) : Math.min(stories.length, n + 1)));
              }}
            >
              <AnimatePresence mode="wait" initial={false}>
                {!last ? (
                  <motion.div key={i} className="wn-card" initial={{ opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -28 }} transition={{ duration: 0.22 }}>
                    <Art story={stories[i]} next={stories[i + 1]} i={i} />
                    <span className="wn-tag" data-t={stories[i].tag}>{TAGS[stories[i].tag]}</span>
                    <h2>{stories[i].title}</h2>
                    <p>{stories[i].body}</p>
                  </motion.div>
                ) : (
                  <motion.div key="end" className="wn-card wn-end" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 26 }}>
                    <span className="wn-ver tnum">v{release.version}</span>
                    <h2 className="wn-big">{release.headline}</h2>
                    <p>{mode === 'update' ? 'Descarrega em segundo plano. O teu trabalho atual é guardado e a app reabre sozinha.' : `Estás na ${APP_VERSION}. Boa criação.`}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <div className="wn-foot">
              {mode === 'update' ? (
                <>
                  <button className="btn ghost" disabled={busy} onClick={later}>Depois</button>
                  <button className="btn solid pill wn-cta" disabled={busy} onClick={install}>
                    {busy ? <span className="tnum">A atualizar{pct != null ? ` ${pct}%` : '…'}</span> : phase === 'ready' ? <><Check size={16} /> Reiniciar</> : <>Atualizar e reiniciar <ArrowRight size={16} /></>}
                  </button>
                </>
              ) : (
                <button className="btn solid pill wn-cta" onClick={close}>{last ? 'Continuar' : <>Saltar <ArrowRight size={16} /></>}</button>
              )}
            </div>
            {error && <p className="wn-err">Não consegui atualizar: {error}</p>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
