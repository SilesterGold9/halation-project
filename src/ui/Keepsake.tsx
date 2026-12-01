import { Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLibrary } from '../state/library';
import { useOnboarding } from '../state/onboarding';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';

const FIRST = 'halation-first-export';
const hasFirst = () => {
  try {
    return localStorage.getItem(FIRST) === '1';
  } catch {
    return true;
  }
};

let dismissed = false; // "Agora não" vale até fechar a app (a não ser na 1ª criação)

/**
 * Depois de exportar, convida a dar nome à criação e a guardá-la na biblioteca.
 * Dar nome e guardar é um pequeno investimento que faz a criação sentir-se nossa.
 */
export function Keepsake() {
  const [open, setOpen] = useState(false);
  const [first, setFirst] = useState(false);
  const [val, setVal] = useState('');
  const [hold, setHold] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const suggestion = useMemo(() => {
    const d = new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'long' }).format(new Date());
    return `Textura de ${d}`;
  }, []);

  useEffect(() => {
    return useUI.subscribe((s, prev) => {
      if (s.exportDoneAt === prev.exportDoneAt) return;
      if (useOnboarding.getState().mode !== null) return;
      const isFirst = !hasFirst();
      if (isFirst) {
        try {
          localStorage.setItem(FIRST, '1');
        } catch {
          /* ignora */
        }
      }
      const named = !!useStore.getState().projectName;
      if (!isFirst && (named || dismissed)) return;
      setFirst(isFirst);
      setVal(useStore.getState().projectName ?? '');
      setHold(false);
      setOpen(true);
    });
  }, []);

  useEffect(() => {
    if (!open || hold) return;
    const t = setTimeout(() => setOpen(false), 15000);
    return () => clearTimeout(t);
  }, [open, hold]);

  const save = () => {
    const name = (val.trim() || suggestion).slice(0, 60);
    useStore.getState().setProjectName(name);
    const saved = useLibrary.getState().saveLook(useStore.getState().scene, name);
    useStore.getState().toast('success', `“${saved}” guardado na biblioteca`);
    setOpen(false);
  };
  const skip = () => {
    if (!first) dismissed = true;
    setOpen(false);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="keep" role="dialog" aria-label="Dar nome à criação" initial={{ opacity: 0, y: -16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, scale: 0.97 }} transition={{ type: 'spring', stiffness: 380, damping: 30 }} onPointerEnter={() => setHold(true)} onPointerLeave={() => setHold(!!val)}>
          <button className="btn icon ghost keep-x" aria-label="Fechar" onClick={skip}>
            <X size={14} />
          </button>
          <span className="keep-ico" aria-hidden>
            <Sparkles size={16} />
          </span>
          <div className="keep-main">
            <b>{first ? 'A tua primeira textura.' : 'Dá um nome a esta criação.'}</b>
            <small>{first ? 'Dá-lhe um nome e guardamos o look na biblioteca.' : 'Guardamos o look e usamos o nome nos ficheiros.'}</small>
            <div className="keep-row">
              <input ref={input} value={val} maxLength={60} placeholder={suggestion} aria-label="Nome da criação" autoFocus onChange={(e) => setVal(e.target.value)} onFocus={() => setHold(true)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') save(); if (e.key === 'Escape') skip(); }} />
              <button className="btn solid sm" onClick={save}>
                Guardar
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
