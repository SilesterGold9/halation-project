import { ArrowRight, Shuffle } from 'lucide-react';
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { surprise } from '../lib/actions';
import { useUpdater } from '../lib/updater';
import { useOnboarding } from '../state/onboarding';
import { useSettings } from '../state/settings';
import { SKY, arcOf, greetingFor, periodOf, phrasesFor } from './greeting-text';

const SHOW_MS = 9000;
const LAST = 'halation-greet-last';

interface G {
  open: boolean;
  show: () => void;
  hide: () => void;
}
export const useGreeting = create<G>((set) => ({ open: false, show: () => set({ open: true }), hide: () => set({ open: false }) }));
export const showGreeting = () => useGreeting.getState().show();

/** Hora de teste: ?greethour=21 */
const hourNow = () => {
  try {
    const q = new URLSearchParams(location.search).get('greethour');
    if (q != null && !Number.isNaN(+q)) return +q;
  } catch {
    /* ignora */
  }
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60;
};

const pickPhrase = (list: string[], avoid?: string) => {
  let last = avoid;
  try {
    last = last ?? localStorage.getItem(LAST) ?? undefined;
  } catch {
    /* ignora */
  }
  const pool = list.filter((p) => p !== last);
  const p = pool[Math.floor(Math.random() * pool.length)] ?? list[0];
  try {
    localStorage.setItem(LAST, p);
  } catch {
    /* ignora */
  }
  return p;
};

const STARS = Array.from({ length: 34 }, (_, i) => {
  const r = (n: number) => {
    const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  return { x: r(1) * 100, y: r(2) * 52, s: 1 + r(3) * 1.8, d: r(4) * 4 };
});

function Grain() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const W = (c.width = Math.max(64, Math.round(c.clientWidth)));
    const H = (c.height = Math.max(64, Math.round(c.clientHeight)));
    const g = c.getContext('2d')!;
    const im = g.createImageData(W, H);
    for (let i = 0; i < im.data.length; i += 4) {
      const v = Math.random() * 255;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
      im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }, []);
  return <canvas ref={ref} className="gr-grain" aria-hidden />;
}

/** Letras que engrossam e sobem perto do cursor (fonte variável). */
function Swell({ text, boxRef, calm }: { text: string; boxRef: React.RefObject<HTMLDivElement | null>; calm: boolean }) {
  const letters = useRef<(HTMLSpanElement | null)[]>([]);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const cur = useRef<number[]>([]);
  useEffect(() => {
    if (calm) return;
    const box = boxRef.current;
    if (!box) return;
    const move = (e: PointerEvent) => (pointer.current = { x: e.clientX, y: e.clientY });
    const leave = () => (pointer.current = null);
    box.addEventListener('pointermove', move);
    box.addEventListener('pointerleave', leave);
    let raf = 0;
    const tick = () => {
      const p = pointer.current;
      letters.current.forEach((el, i) => {
        if (!el) return;
        let target = 0;
        if (p) {
          const r = el.getBoundingClientRect();
          const d = Math.hypot(p.x - (r.left + r.width / 2), p.y - (r.top + r.height / 2));
          target = Math.exp(-((d / 95) ** 2));
        }
        const v = (cur.current[i] = (cur.current[i] ?? 0) + (target - (cur.current[i] ?? 0)) * 0.16);
        if (v < 0.003 && !target) {
          el.style.cssText = '';
          return;
        }
        el.style.fontVariationSettings = `'wght' ${Math.round(560 + 240 * v)}`;
        el.style.transform = `translateY(${(-7 * v).toFixed(2)}px)`;
        const k = Math.round(v * 70);
        el.style.color = `color-mix(in srgb, #fff ${100 - k}%, #ff8a4c ${k}%)`;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      box.removeEventListener('pointermove', move);
      box.removeEventListener('pointerleave', leave);
    };
  }, [calm, boxRef, text]);
  let n = 0;
  return (
    <h2 className="gr-title" aria-label={text}>
      {text.split(' ').map((w, wi) => (
        <span className="gr-word" key={wi} aria-hidden>
          {Array.from(w).map((ch) => {
            const i = n++;
            return (
              <motion.span key={i} className="gr-l" initial={{ opacity: 0, y: 18, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ delay: 0.22 + i * 0.03, type: 'spring', stiffness: 260, damping: 22 }}>
                <span ref={(el) => void (letters.current[i] = el)}>{ch}</span>
              </motion.span>
            );
          })}
          {' '}
        </span>
      ))}
    </h2>
  );
}

function Card() {
  const hide = useGreeting((s) => s.hide);
  const name = useSettings((s) => s.name);
  const calm = useSettings((s) => s.motion === 'reduce') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const h = useMemo(hourNow, []);
  const period = periodOf(h);
  const sky = SKY[period];
  const title = greetingFor(h, name);
  const [phrase, setPhrase] = useState(() => pickPhrase(phrasesFor(period)));
  const date = useMemo(() => {
    const s = new Intl.DateTimeFormat('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
    return s.charAt(0).toUpperCase() + s.slice(1);
  }, []);
  const box = useRef<HTMLDivElement>(null);

  // luz que segue o cursor (a "halation")
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 90, damping: 18 });
  const sy = useSpring(my, { stiffness: 90, damping: 18 });
  const px = useMotionValue(0.5);
  const spx = useSpring(px, { stiffness: 60, damping: 20 });
  const shift = useTransform(spx, [0, 1], [10, -10]);
  const onMove = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    mx.set(e.clientX - r.left);
    my.set(e.clientY - r.top);
    px.set((e.clientX - r.left) / r.width);
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && hide();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [hide]);

  const t = arcOf(h);
  const ox = 12 + 76 * t;
  const oy = 64 - 46 * Math.sin(Math.PI * t);
  const another = useCallback(() => setPhrase((p) => pickPhrase(phrasesFor(period), p)), [period]);

  return (
    <motion.div className="scrim gr-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onPointerDown={hide}>
      <motion.div ref={box} className="gr" role="dialog" aria-label="Saudação" initial={{ y: 28, scale: 0.95, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: 14, opacity: 0, transition: { duration: 0.18 } }} transition={{ type: 'spring', stiffness: 300, damping: 28 }} onPointerMove={onMove} onPointerDown={(e) => e.stopPropagation()}>
        <div className="gr-sky" style={{ background: sky.sky }}>
          {sky.stars && STARS.map((s, i) => <i key={i} className="gr-star" style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, animationDelay: `${s.d}s` }} />)}
          <motion.div className="gr-orb" data-moon={sky.moon} style={{ left: `${ox}%`, top: `${oy}%`, background: sky.orb, boxShadow: `0 0 90px 34px ${sky.glow}99, 0 0 0 1px #fff3`, x: calm ? 0 : shift }} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.1, type: 'spring', stiffness: 120, damping: 14 }} />
          {!calm && <motion.div className="gr-halo" style={{ x: sx, y: sy }} />}
          <Grain />
        </div>
        <div className="gr-text">
          <span className="gr-date">{date}</span>
          <Swell text={title} boxRef={box} calm={calm} />
          <div className="gr-phrase-row">
            <AnimatePresence mode="wait" initial={false}>
              <motion.p key={phrase} className="gr-phrase" exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}>
                {phrase.split(' ').map((w, i) => (
                  <motion.span key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 + i * 0.045, duration: 0.25 }}>
                    {w}
                  </motion.span>
                ))}
              </motion.p>
            </AnimatePresence>
            <button className="btn icon ghost gr-shuf" onClick={another} aria-label="Outra frase" title="Outra frase">
              <Shuffle size={15} />
            </button>
          </div>
          <div className="gr-actions">
            <button className="btn solid" onClick={() => (hide(), surprise())}>
              Surpreende-me
            </button>
            <button className="btn ghost" onClick={hide} autoFocus>
              Continuar <ArrowRight size={14} />
            </button>
          </div>
        </div>
        <i className="gr-timer" style={{ animationDuration: `${SHOW_MS}ms` }} onAnimationEnd={hide} />
      </motion.div>
    </motion.div>
  );
}

let launched = false;
export function Greeting() {
  const open = useGreeting((s) => s.open);
  useEffect(() => {
    if (launched) return;
    const t = setTimeout(() => {
      launched = true;
      if (!useSettings.getState().greeting) return;
      if (useOnboarding.getState().mode !== null || useUpdater.getState().open || document.querySelector('.scrim')) return;
      useGreeting.getState().show();
    }, 1300);
    return () => clearTimeout(t);
  }, []);
  return <AnimatePresence>{open && <Card />}</AnimatePresence>;
}
