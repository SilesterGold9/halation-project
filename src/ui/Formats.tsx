import { Check, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { exportFormats } from '../lib/actions';
import { allSizes, type SizePreset } from '../lib/sizes';
import { renderer } from '../render/client';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';

const KEY = 'halation.formats.v1';
const THUMB = 168;
const keyOf = (z: SizePreset) => `${z.w}x${z.h}`;

const loadSel = (): string[] | null => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : null;
  } catch {
    return null;
  }
};

/** Miniatura da cena atual neste formato: mostra já como fica reenquadrada. */
function Thumb({ z, tick }: { z: SizePreset; tick: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const scene = useStore.getState().scene;
  const k = THUMB / Math.max(z.w, z.h);
  const tw = Math.max(8, Math.round(z.w * k)),
    th = Math.max(8, Math.round(z.h * k));
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      const sc = useStore.getState().scene;
      renderer
        .bitmap({ ...sc, w: z.w, h: z.h }, tw, th, { skipDither: true })
        .promise.then((bm) => {
          const c = ref.current;
          if (!live || !c) return bm.close();
          c.width = tw;
          c.height = th;
          c.getContext('2d')!.drawImage(bm, 0, 0);
          bm.close();
          setReady(true);
        })
        .catch(() => {});
    }, 60 + (z.w % 7) * 30);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, z.w, z.h, scene.layers.length]);
  return (
    <div className="fmt-art">
      <canvas ref={ref} data-ready={ready} style={{ aspectRatio: `${z.w} / ${z.h}` }} aria-hidden />
    </div>
  );
}

/** "Vários formatos": o mesmo projeto em wallpaper, story, quadrado… numa só exportação. */
export function Formats() {
  const open = useUI((s) => s.formatsOpen);
  const close = () => useUI.getState().setFormatsOpen(false);
  const sizes = useMemo(() => (open ? allSizes() : []), [open]);
  const [sel, setSel] = useState<string[]>(() => loadSel() ?? []);
  const scene = useStore((s) => s.scene);
  const exporting = useStore((s) => s.exporting);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!open) return;
    // 1ª vez: wallpaper (o teu ecrã), stories e quadrado 2K
    if (!loadSel()) {
      const pre = sizes.filter((z) => /Wallpaper|Stories|Quadrado 2K/.test(z.name)).map(keyOf);
      setSel(pre);
    }
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [open, sizes]);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => setTick((n) => n + 1), 350);
    return () => clearTimeout(t);
  }, [open, scene]);

  const toggle = (z: SizePreset) =>
    setSel((cur) => {
      const k = keyOf(z);
      const next = cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k];
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* sem storage */
      }
      return next;
    });
  const chosen = sizes.filter((z) => sel.includes(keyOf(z)));
  const go = () => {
    close();
    exportFormats(chosen);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="scrim fmt-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && close()}>
          <motion.section role="dialog" aria-modal="true" aria-label="Vários formatos" className="fmt-sheet" initial={{ y: 24, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 12, opacity: 0 }} transition={{ type: 'spring', stiffness: 340, damping: 34 }}>
            <header className="fmt-head">
              <div>
                <h2>Vários formatos</h2>
                <p>Escolhe os tamanhos e exportamos tudo de uma vez, numa pasta. Cada formato mostra como a tua cena fica reenquadrada.</p>
              </div>
              <button className="btn icon ghost" onClick={close} aria-label="Fechar" title="Fechar (Esc)">
                <X size={16} />
              </button>
            </header>
            <div className="fmt-grid">
              {sizes.map((z) => {
                const on = sel.includes(keyOf(z));
                return (
                  <button key={`${z.name}${keyOf(z)}`} className="fmt-card" data-on={on} aria-pressed={on} onClick={() => toggle(z)}>
                    <Thumb z={z} tick={tick} />
                    <span className="fmt-name">{z.name}</span>
                    <small className="tnum">
                      {z.w} × {z.h}
                    </small>
                    <i className="fmt-check">
                      <Check size={12} strokeWidth={3.2} />
                    </i>
                  </button>
                );
              })}
            </div>
            <footer className="fmt-foot">
              <span className="tnum">{chosen.length ? `${chosen.length} ${chosen.length === 1 ? 'formato' : 'formatos'} · tamanhos exatos (ignora a escala)` : 'Escolhe pelo menos um formato'}</span>
              <span className="sp" />
              <button className="btn ghost" onClick={close}>
                Cancelar
              </button>
              <button className="btn solid" disabled={!chosen.length || !!exporting} onClick={go}>
                Exportar {chosen.length || ''}
              </button>
            </footer>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
