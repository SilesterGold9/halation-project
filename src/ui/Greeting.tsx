import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { dayKey, dayLook } from '../engine/onboarding-plan';
import { surprise } from '../lib/actions';
import { useUpdater } from '../lib/updater';
import { useOnboarding } from '../state/onboarding';
import { useSettings } from '../state/settings';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';
import { greetingFor, periodOf, phrasesFor } from './greeting-text';
import { lookThumb } from './lookThumb';

const SHOW_MS = 12000;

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

/**
 * "Hoje": um cartão discreto, uma vez por dia, que não tapa nada.
 * Em vez de uma frase bonita, dá uma razão para criar: o look do dia, ou uma cena nova.
 */
function Card() {
  const hide = useGreeting((s) => s.hide);
  const name = useSettings((s) => s.name);
  const h = useMemo(hourNow, []);
  const period = periodOf(h);
  const look = useMemo(() => dayLook(), []);
  const phrase = useMemo(() => {
    const l = phrasesFor(period);
    return l[Math.floor(Math.random() * l.length)];
  }, [period]);
  const thumb = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let live = true;
    lookThumb(look)
      .then((bm) => {
        const c = thumb.current;
        if (!live || !c) return;
        c.width = bm.width;
        c.height = bm.height;
        c.getContext('2d')!.drawImage(bm, 0, 0);
        setReady(true);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [look]);

  useEffect(() => {
    const t = setTimeout(hide, SHOW_MS);
    return () => clearTimeout(t);
  }, [hide]);

  const openLook = () => {
    const cur = useStore.getState().scene;
    useStore.getState().load({ ...look.build(), w: cur.w, h: cur.h, transparent: cur.transparent });
    useUI.getState().setFit();
    hide();
  };

  return (
    <motion.div className="hoje" role="region" aria-label="Hoje" initial={{ opacity: 0, y: -16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, scale: 0.98 }} transition={{ type: 'spring', stiffness: 380, damping: 30 }}>
      <button className="btn icon ghost hoje-x" aria-label="Fechar" onClick={hide}>
        <X size={14} />
      </button>
      <canvas ref={thumb} className="hoje-thumb" data-ready={ready} aria-hidden />
      <div className="hoje-main">
        <b>{greetingFor(h, name)}</b>
        <small>
          {phrase} O look de hoje é <em>{look.name}</em>.
        </small>
        <div className="hoje-act">
          <button className="btn solid sm" onClick={openLook}>
            Experimentar
          </button>
          <button className="btn sub sm" onClick={() => (hide(), surprise())}>
            Surpreende-me
          </button>
        </div>
      </div>
      <i className="hoje-timer" style={{ animationDuration: `${SHOW_MS}ms` }} />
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
      const o = useOnboarding.getState();
      const today = dayKey();
      if (!useSettings.getState().greeting || !o.done || o.hoje === today) return;
      if (o.mode !== null || useUpdater.getState().open || document.querySelector('.scrim')) return;
      o.setHoje(today);
      useGreeting.getState().show();
    }, 1800);
    return () => clearTimeout(t);
  }, []);
  return <AnimatePresence>{open && <Card />}</AnimatePresence>;
}
