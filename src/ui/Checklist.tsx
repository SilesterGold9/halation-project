import { Check, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { STEPS, useProgress } from '../state/progress';
import { useOnboarding } from '../state/onboarding';
import { useToast } from './useToast';

function Ring({ n, total }: { n: number; total: number }) {
  const r = 9,
    c = 2 * Math.PI * r;
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden>
      <circle cx="13" cy="13" r={r} fill="none" stroke="currentColor" strokeOpacity=".2" strokeWidth="3" />
      <circle cx="13" cy="13" r={r} fill="none" stroke="var(--acc)" strokeWidth="3" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - n / total)} transform="rotate(-90 13 13)" style={{ transition: 'stroke-dashoffset 500ms cubic-bezier(.34,1.56,.64,1)' }} />
    </svg>
  );
}

const SPARKS = Array.from({ length: 18 }, (_, i) => ({ a: (i / 18) * 360 + (i % 3) * 7, d: 60 + (i % 4) * 22, s: 5 + (i % 3) * 3, c: i % 3 }));

/** "Primeiros passos": pílula que enche à medida que se fazem as coisas certas; some sozinha no fim. */
export function Checklist() {
  const mode = useOnboarding((s) => s.mode);
  const { done, view, setView } = useProgress();
  const toast = useToast();
  const total = STEPS.length;
  const n = done.length;
  const complete = n >= total;
  const [burst, setBurst] = useState(false);

  useEffect(() => {
    if (!complete || view === 'hidden') return;
    setBurst(true);
    toast('success', 'Já sabes o essencial do Halation.');
    const t = setTimeout(() => {
      setBurst(false);
      setView('hidden');
    }, 4200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [complete]);

  if (mode !== null || (view === 'hidden' && !burst)) return null;
  const open = view === 'open';
  return (
    <div className="checklist" data-open={open}>
      <AnimatePresence initial={false} mode="wait">
        {open ? (
          <motion.div key="card" className="cl-card" initial={{ opacity: 0, y: 12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.97 }} transition={{ type: 'spring', stiffness: 460, damping: 32 }}>
            <header>
              <div>
                <strong>Primeiros passos</strong>
                <small>{complete ? 'Tudo feito' : `${n} de ${total}`}</small>
              </div>
              <button className="btn icon xs ghost" onClick={() => setView('closed')} aria-label="Recolher">
                <X size={14} />
              </button>
            </header>
            <ol>
              {STEPS.map((s) => {
                const ok = done.includes(s.id);
                return (
                  <li key={s.id} data-done={ok}>
                    <span className="cl-dot">
                      <AnimatePresence>
                        {ok && (
                          <motion.i initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 18 }}>
                            <Check size={12} strokeWidth={3.4} />
                          </motion.i>
                        )}
                      </AnimatePresence>
                    </span>
                    <div>
                      <b>{s.title}</b>
                      {!ok && <small>{s.hint}</small>}
                    </div>
                  </li>
                );
              })}
            </ol>
            <footer>
              <button className="btn ghost sm" onClick={() => setView('hidden')}>
                Esconder
              </button>
            </footer>
          </motion.div>
        ) : (
          <motion.button key="pill" className="cl-pill" onClick={() => setView('open')} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }} aria-label={`Primeiros passos, ${n} de ${total}`}>
            <Ring n={n} total={total} />
            <span>Primeiros passos</span>
            <em className="tnum">
              {n}/{total}
            </em>
          </motion.button>
        )}
      </AnimatePresence>
      {burst && (
        <div className="cl-burst" aria-hidden>
          {SPARKS.map((p, i) => (
            <i key={i} data-c={p.c} style={{ ['--a' as any]: `${p.a}deg`, ['--d' as any]: `${p.d}px`, width: p.s, height: p.s }} />
          ))}
        </div>
      )}
    </div>
  );
}
