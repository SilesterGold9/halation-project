import { Move3d, RotateCw } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { TYPES } from '../engine/registry';
import { newLayer } from '../engine/scene';
import type { Handle, Layer, Params } from '../engine/types';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';

/**
 * Handles da camada selecionada, desenhados por cima do palco. Cada tipo de camada define os seus.
 *
 * Como os melhores editores os fazem (Figma, Sketch, Photoshop, Affinity; WCAG 2.5.8 para a área de clique):
 *  - a bolinha vê-se sobre qualquer fundo (anel branco + contorno escuro) e tem uma área de clique de 34 px, invisível;
 *  - não salta ao pegar (o handle anda com o mesmo deslocamento do cursor);
 *  - imanta ao centro, aos terços e às margens, com guias; Ctrl/Cmd desliga;
 *  - mostra o nome ao passar o rato e o valor ao vivo enquanto arrastas;
 *  - Esc cancela o arrasto; duplo clique repõe o valor original; as setas movem a 1 px (Shift: 10 px).
 */
const HIT = 34;
const SNAP_PX = 8;

const fmt = (v: unknown, u?: string) => (typeof v === 'number' ? `${Number.isInteger(v) ? v : v.toFixed(2)}${u ?? ''}` : String(v));

export function Handles({ z, w, h }: { z: number; w: number; h: number }) {
  const sel = useStore((s) => s.scene.layers.find((l) => l.id === s.selectedId));
  const on = useUI((s) => s.handles);
  const peek = useUI((s) => s.peek);
  const exporting = useStore((s) => s.exporting);
  const box = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string | null>(null);
  const [guide, setGuide] = useState<{ x?: number; y?: number } | null>(null);
  const [readout, setReadout] = useState('');
  const T = sel && TYPES[sel.type];
  const S = Math.min(w, h);
  const hs = useMemo(() => (sel && T?.handles ? T.handles(sel, w, h, S) : []), [sel, T, w, h, S]);
  if (!sel || !T?.handles || !sel.visible || !on || peek || exporting) return null;

  const text = (patch: Params, L: Layer) =>
    Object.entries(patch)
      .slice(0, 3)
      .map(([k, v]) => {
        const c = TYPES[L.type].params.find((p) => p.k === k);
        return `${c?.l ?? k} ${fmt(v, c && 'u' in c ? (c as { u?: string }).u : undefined)}`;
      })
      .join(' · ');

  const ctxOf = (hd: Handle, shift = false, alt = false) => ({ x0: hd.x, y0: hd.y, alt, shift, w, h, S });

  const down = (hd: Handle) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const r = box.current!.getBoundingClientRect();
    const k = w / r.width;
    const pt = (ev: { clientX: number; clientY: number }) => ({ x: (ev.clientX - r.left) * k, y: (ev.clientY - r.top) * k });
    const st0 = useStore.getState();
    const start = { ...st0.scene.layers.find((l) => l.id === sel.id)!.p };
    const past0 = st0.past.length;
    const p0 = pt(e);
    const snappable = (hd.snap ?? (!hd.kind || hd.kind === 'point')) === true;
    const xs = [0, w / 3, w / 2, (2 * w) / 3, w];
    const ys = [0, h / 3, h / 2, (2 * h) / 3, h];
    const tol = SNAP_PX / z;
    const near = (v: number, list: number[]) => list.reduce<number | null>((b, t) => (Math.abs(t - v) <= tol && (b === null || Math.abs(t - v) < Math.abs(b - v)) ? t : b), null);
    setActive(hd.id);
    setReadout('');
    let cancelled = false;

    const move = (ev: PointerEvent) => {
      if (cancelled) return;
      const q = pt(ev);
      let tx = hd.x + (q.x - p0.x),
        ty = hd.y + (q.y - p0.y);
      let g: { x?: number; y?: number } | null = null;
      if (snappable && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        const sx = near(tx, xs),
          sy = near(ty, ys);
        if (sx !== null || sy !== null) g = {};
        if (sx !== null) (tx = sx), (g!.x = sx);
        if (sy !== null) (ty = sy), (g!.y = sy);
      }
      setGuide(g);
      const patch = hd.set(start, tx, ty, ctxOf(hd, ev.shiftKey, ev.altKey));
      useStore.getState().setParams(sel.id, patch, `gizmo:${hd.id}`);
      setReadout(text(patch, sel));
    };
    const end = () => {
      setActive(null);
      setGuide(null);
      setReadout('');
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', end);
      el.removeEventListener('pointercancel', end);
      removeEventListener('keydown', esc, true);
    };
    const esc = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      ev.stopPropagation();
      cancelled = true;
      const st = useStore.getState();
      if (st.past.length > past0) st.undo();
      end();
    };
    addEventListener('keydown', esc, true);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  };

  /** Duplo clique: repõe os parâmetros que este handle controla. */
  const reset = (hd: Handle) => (e: React.MouseEvent) => {
    e.stopPropagation();
    const L = useStore.getState().scene.layers.find((l) => l.id === sel.id);
    if (!L) return;
    const keys = Object.keys(hd.set(L.p, hd.x, hd.y, ctxOf(hd)));
    const def = newLayer(L.type).p;
    const patch: Params = {};
    for (const k of keys) if (k in def) patch[k] = def[k];
    useStore.getState().setParams(sel.id, patch, `gizmo-reset:${hd.id}`);
    useStore.getState().toast('info', `${hd.label ?? 'Handle'} reposto`);
  };

  const key = (hd: Handle) => (e: React.KeyboardEvent) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    const L = useStore.getState().scene.layers.find((l) => l.id === sel.id);
    if (!L) return;
    const step = (e.shiftKey ? 10 : 1) / z;
    const patch = hd.set(L.p, hd.x + d[0] * step, hd.y + d[1] * step, ctxOf(hd, false, e.altKey));
    useStore.getState().setParams(sel.id, patch, `gizmo:${hd.id}`);
  };

  const W = w * z,
    H = h * z;
  return (
    <div ref={box} className="hdls" style={{ width: W, height: H, pointerEvents: 'none' }}>
      <svg width={W} height={H} aria-hidden>
        {guide && (
          <g className="hdl-snap">
            {guide.x !== undefined && <line x1={guide.x * z} y1={0} x2={guide.x * z} y2={H} />}
            {guide.y !== undefined && <line x1={0} y1={guide.y * z} x2={W} y2={guide.y * z} />}
          </g>
        )}
        {(['u', 'o'] as const).map((layer) => (
          <g key={layer} className="hdl-layer" data-l={layer}>
            {hs.map((hd) => (
              <g key={hd.id} className="hdl-guide" data-on={active === hd.id}>
                {hd.circle && <circle cx={hd.circle.x * z} cy={hd.circle.y * z} r={Math.max(1, hd.circle.r * z)} />}
                {hd.from && <line x1={hd.from.x * z} y1={hd.from.y * z} x2={hd.x * z} y2={hd.y * z} />}
                {hd.join && hs[hs.indexOf(hd) - 1] && <line x1={hs[hs.indexOf(hd) - 1].x * z} y1={hs[hs.indexOf(hd) - 1].y * z} x2={hd.x * z} y2={hd.y * z} />}
              </g>
            ))}
          </g>
        ))}
      </svg>
      {hs.map((hd) => {
        const left = hd.x * z,
          top = hd.y * z;
        const flip = left > W - 190; // perto da margem direita, a etiqueta vai para a esquerda
        return (
          <button
            key={hd.id}
            type="button"
            className="hdl"
            data-kind={hd.kind ?? 'point'}
            data-active={active === hd.id}
            data-dim={active !== null && active !== hd.id}
            data-flip={flip}
            style={{ left, top, width: HIT, height: HIT, margin: `${-HIT / 2}px 0 0 ${-HIT / 2}px` }}
            aria-label={hd.label ?? hd.id}
            aria-description="Arrasta para mudar. Setas movem 1 px, Shift 10 px. Duplo clique repõe."
            onPointerDown={down(hd)}
            onDoubleClick={reset(hd)}
            onKeyDown={key(hd)}
          >
            <i className="hdl-dot" aria-hidden>
              {hd.kind === 'orbit' && <Move3d size={12} />}
              {hd.kind === 'angle' && <RotateCw size={10} strokeWidth={2.6} />}
            </i>
            <span className="hdl-tip" role="presentation">
              <b>{active === hd.id && readout ? readout : (hd.label ?? hd.id)}</b>
              {active !== hd.id && hd.hint && <small>{hd.hint}</small>}
            </span>
          </button>
        );
      })}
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
    <button className="btn sub sm hdl-toggle" aria-pressed={on} onPointerDown={(e) => e.stopPropagation()} onClick={() => set(!on)} title="Mostrar / esconder handles">
      <Move3d size={14} /> Handles {on ? 'ligados' : 'desligados'}
    </button>
  );
}
