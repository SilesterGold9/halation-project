import { Check, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { create } from 'zustand';
import { DISCOVER, type DiscoverId } from '../engine/onboarding-plan';
import { useOnboarding } from '../state/onboarding';
import { useUI } from '../state/ui';

interface D {
  open: boolean;
  setOpen: (open: boolean) => void;
}
export const useDiscover = create<D>((set) => ({ open: false, setOpen: (open) => set({ open }) }));

const RUN: Record<DiscoverId, () => void> = {
  shuffle: () => useUI.getState().openStart('surp'),
  motion: () => useUI.getState().openMotion(),
  looks: () => useUI.getState().openStart('looks'),
  palette: () => useUI.getState().setPaletteOpen(true),
  formats: () => useUI.getState().setFormatsOpen(true),
  cases: () => useUI.getState().openExamples(),
};

/** Quantos cartões ainda por experimentar (para o selo no rodapé). */
export const useUnfound = () => useOnboarding((s) => DISCOVER.length - s.found.length);

/** "Descobre": o que a app faz e ainda não foi usado. Cada cartão tem um botão que faz a coisa. */
export function Discover() {
  const open = useDiscover((s) => s.open);
  const setOpen = useDiscover((s) => s.setOpen);
  const hide = () => setOpen(false);
  const found = useOnboarding((s) => s.found);
  const find = useOnboarding((s) => s.find);
  const try_ = (id: DiscoverId) => {
    find(id);
    hide();
    setTimeout(RUN[id], 120);
  };
  return (
    <AnimatePresence>
      {open && (
        <motion.aside className="disc" aria-label="Descobre" initial={{ opacity: 0, y: 14, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98 }} transition={{ type: 'spring', stiffness: 460, damping: 32 }}>
          <header>
            <div>
              <strong>Descobre</strong>
              <small>
                {found.length} de {DISCOVER.length} experimentados
              </small>
            </div>
            <button className="btn icon xs ghost" onClick={hide} aria-label="Fechar">
              <X size={14} />
            </button>
          </header>
          <ul>
            {DISCOVER.map((d) => {
              const ok = found.includes(d.id);
              return (
                <li key={d.id} data-done={ok}>
                  <div>
                    <b>{d.title}</b>
                    <small>{d.body}</small>
                  </div>
                  <button className={`btn sm ${ok ? 'ghost' : 'sub'}`} onClick={() => try_(d.id)}>
                    {ok ? <Check size={13} strokeWidth={3} /> : null} {ok ? 'Outra vez' : d.cta}
                  </button>
                </li>
              );
            })}
          </ul>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
