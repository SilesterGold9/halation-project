import { AnimatePresence, motion } from 'motion/react';
import { useEffect } from 'react';
import { useUI } from '../state/ui';

export function Confirm() {
  const ask = useUI((s) => s.ask);
  const close = useUI((s) => s.closeAsk);
  useEffect(() => {
    if (!ask) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close(null);
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [ask, close]);
  return (
    <AnimatePresence>
      {ask && (
        <motion.div className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={() => close(null)}>
          <motion.div role="alertdialog" aria-modal aria-label={ask.title} className="confirm" initial={{ y: 14, scale: 0.97, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: 8, opacity: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 34 }} onMouseDown={(e) => e.stopPropagation()}>
            <h3>{ask.title}</h3>
            <p>{ask.body}</p>
            <div className="confirm-acts">
              <button className="btn ghost" onClick={() => close(null)}>Cancelar</button>
              {ask.actions.map((a) => (
                <button key={a.id} autoFocus={a.primary} className={a.primary ? 'btn solid' : 'btn sub'} onClick={() => close(a.id)}>
                  {a.label}
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
