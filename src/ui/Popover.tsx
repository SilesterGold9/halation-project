import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  trigger: ReactNode;
  children: ReactNode;
  align?: 'start' | 'end';
  /** abre para cima em vez de para baixo */
  up?: boolean;
  className?: string;
  /** ocupa a largura toda do contentor e o painel não é mais estreito que o gatilho */
  block?: boolean;
}

/**
 * Popover leve: fecha com clique fora ou Esc, entra com uma micro-animação de escala.
 * Renderiza num portal com posição fixa, para nenhum painel com overflow:hidden o cortar.
 */
export function Popover({ open, onOpenChange, trigger, children, align = 'start', up, className = '', block }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<CSSProperties>({});
  const [flipped, setFlipped] = useState(!!up);
  const [placed, setPlaced] = useState(false);

  useLayoutEffect(() => {
    if (!open) {
      setPlaced(false);
      return;
    }
    const place = () => {
      const r = wrap.current?.getBoundingClientRect();
      if (!r) return;
      const vw = innerWidth;
      const vh = innerHeight;
      const st: CSSProperties = { position: 'fixed' };
      if (block) st.minWidth = r.width;
      if (align === 'end') st.right = Math.max(8, vw - r.right);
      else st.left = Math.max(8, Math.min(r.left, vw - (pop.current?.offsetWidth ?? 260) - 8));
      const flip = up || (block && vh - r.bottom < 280 && r.top > vh - r.bottom);
      setFlipped(!!flip);
      if (flip) {
        st.bottom = vh - r.top + 8;
        st.maxHeight = r.top - 16;
      } else {
        st.top = Math.max(8, r.bottom + 8);
        st.maxHeight = Math.max(160, vh - st.top - 16);
      }
      setPos(st);
      setPlaced(true);
    };
    place();
    addEventListener('resize', place);
    return () => removeEventListener('resize', place);
  }, [open, align, up, block]);

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (wrap.current?.contains(t) || pop.current?.contains(t)) return;
      onOpenChange(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onOpenChange(false);
      }
    };
    addEventListener('pointerdown', down, true);
    addEventListener('keydown', key, true);
    return () => {
      removeEventListener('pointerdown', down, true);
      removeEventListener('keydown', key, true);
    };
  }, [open, onOpenChange]);

  return (
    <div className="pop-wrap" ref={wrap} style={block ? { display: 'flex', width: '100%' } : undefined}>
      {trigger}
      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              ref={pop}
              className={`pop ${className}`}
              data-align={align}
              data-up={flipped ? '' : undefined}
              style={placed ? pos : { position: 'fixed', top: 0, left: 0, visibility: 'hidden' }}
              initial={{ opacity: 0, scale: 0.96, y: flipped ? 6 : -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.1 } }}
              transition={{ type: 'spring', stiffness: 520, damping: 34, mass: 0.7 }}
            >
              {children}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}
