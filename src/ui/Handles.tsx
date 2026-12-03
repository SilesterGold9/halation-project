import { Move3d } from 'lucide-react';
import { useRef, useState } from 'react';
import { TYPES } from '../engine/registry';
import type { Handle } from '../engine/types';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';

/**
 * Handles da camada selecionada, desenhados por cima do palco. Cada tipo de camada define os seus
 * (a fita 3D tem pontos de caminho, o Möbius tem mover / tamanho / órbita). Arrastar muda os parâmetros em direto.
 */
export function Handles({ z, w, h }: { z: number; w: number; h: number }) {
  const sel = useStore((s) => s.scene.layers.find((l) => l.id === s.selectedId));
  const on = useUI((s) => s.handles);
  const peek = useUI((s) => s.peek);
  const exporting = useStore((s) => s.exporting);
  const box = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string | null>(null);
  const T = sel && TYPES[sel.type];
  if (!sel || !T?.handles || !sel.visible || !on || peek || exporting) return null;
  const S = Math.min(w, h);
  const hs = T.handles(sel, w, h, S);

  const down = (hd: Handle) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const r = box.current!.getBoundingClientRect();
    const k = w / r.width;
    const pt = (ev: { clientX: number; clientY: number }) => ({ x: (ev.clientX - r.left) * k, y: (ev.clientY - r.top) * k });
    const start = { ...useStore.getState().scene.layers.find((l) => l.id === sel.id)!.p };
    const p0 = pt(e);
    setActive(hd.id);
    const move = (ev: PointerEvent) => {
      const q = pt(ev);
      const patch = hd.set(start, q.x, q.y, { x0: p0.x, y0: p0.y, alt: ev.altKey, shift: ev.shiftKey, w, h, S });
      useStore.getState().setParams(sel.id, patch, `gizmo:${hd.id}`);
    };
    const up = () => {
      setActive(null);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  return (
    <div ref={box} className="hdls" style={{ width: w * z, height: h * z, pointerEvents: 'none' }}>
      <svg width={w * z} height={h * z} aria-hidden>
        {hs.map((hd, i) =>
          hd.join && hs[i - 1] ? <line key={hd.id} x1={hs[i - 1].x * z} y1={hs[i - 1].y * z} x2={hd.x * z} y2={hd.y * z} /> : null,
        )}
      </svg>
      {hs.map((hd) => (
        <button
          key={hd.id}
          type="button"
          className="hdl"
          data-kind={hd.kind ?? 'point'}
          data-active={active === hd.id}
          style={{ left: hd.x * z, top: hd.y * z }}
          title={hd.label}
          aria-label={hd.label ?? hd.id}
          onPointerDown={down(hd)}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          {hd.kind === 'orbit' && <Move3d size={13} />}
        </button>
      ))}
    </div>
  );
}

/** Interruptor para esconder os handles (ex.: para ver o resultado limpo). */
export function HandlesToggle() {
  const sel = useStore((s) => s.scene.layers.find((l) => l.id === s.selectedId));
  const on = useUI((s) => s.handles);
  const set = useUI((s) => s.setHandles);
  if (!sel || !TYPES[sel.type].handles) return null;
  return (
    <button className="btn sub sm hdl-toggle" aria-pressed={on} onClick={() => set(!on)} title="Mostrar / esconder handles">
      <Move3d size={14} /> Handles {on ? 'ligados' : 'desligados'}
    </button>
  );
}
