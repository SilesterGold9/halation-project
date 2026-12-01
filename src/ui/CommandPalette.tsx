import { CornerDownLeft, Search } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { buildCommands } from '../lib/commands';
import { score } from '../lib/fuzzy';
import { useUI } from '../state/ui';

export function CommandPalette() {
  const open = useUI((s) => s.paletteOpen);
  const setOpen = useUI((s) => s.setPaletteOpen);
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const all = useMemo(() => (open ? buildCommands().filter((c) => c.enabled !== false) : []), [open]);
  const res = useMemo(() => {
    if (!q.trim()) return all.filter((c) => !['Adicionar camada', 'Tamanho', 'Looks'].includes(c.group) || false).concat(all.filter((c) => ['Adicionar camada', 'Looks', 'Tamanho'].includes(c.group)));
    return all
      .map((c) => ({ c, s: Math.max(score(q, c.title), score(q, c.group + ' ' + c.title) * 0.8, c.hint ? score(q, c.hint) * 0.5 : 0) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .map((x) => x.c);
  }, [all, q]);
  useEffect(() => {
    if (open) {
      setQ('');
      setI(0);
    }
  }, [open]);
  useEffect(() => setI(0), [q]);
  useEffect(() => {
    list.current?.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [i, res]);
  const run = (n: number) => {
    const c = res[n];
    if (!c) return;
    setOpen(false);
    setTimeout(c.run, 0);
  };
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="scrim cmdk-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onPointerDown={() => setOpen(false)}>
          <motion.div
            className="cmdk"
            role="dialog"
            aria-modal="true"
            aria-label="Paleta de comandos"
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ type: 'spring', stiffness: 520, damping: 36 }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="cmdk-in">
              <Search size={16} />
              <input
                autoFocus
                value={q}
                placeholder="Escreve um comando… (exportar, tamanho, look, camada)"
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'ArrowDown') (e.preventDefault(), setI((n) => Math.min(res.length - 1, n + 1)));
                  else if (e.key === 'ArrowUp') (e.preventDefault(), setI((n) => Math.max(0, n - 1)));
                  else if (e.key === 'Enter') (e.preventDefault(), run(i));
                  else if (e.key === 'Escape') setOpen(false);
                  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') (e.preventDefault(), setOpen(false));
                }}
                aria-label="Procurar comando"
              />
            </div>
            <ul className="cmdk-list" ref={list} role="listbox">
              {res.length === 0 && <li className="cmdk-empty">Nada encontrado para “{q}”.</li>}
              {res.slice(0, 60).map((c, n) => (
                <li key={c.id} role="option" aria-selected={n === i} data-active={n === i} onMouseMove={() => setI(n)} onClick={() => run(n)}>
                  <span className="cmdk-g">{c.group}</span>
                  <span className="cmdk-t">{c.title}</span>
                  {c.hint && <span className="cmdk-h">{c.hint}</span>}
                  {c.keys && <kbd>{c.keys}</kbd>}
                  {n === i && <CornerDownLeft size={13} className="cmdk-ret" />}
                </li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
