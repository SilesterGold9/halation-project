import { Check, ChevronDown } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { CheckControl, RangeControl, SelectControl, TextControl } from '../engine/types';
import { clamp } from '../engine/util';
import { Popover } from './Popover';

const decimals = (step: number) => (step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step))));
const fmt = (v: number, step: number) => v.toFixed(decimals(step));

/* ---------- campo numérico editável (Enter confirma, Esc cancela, ↑/↓ ajusta) ---------- */
function NumInput({ c, value, onChange }: { c: RangeControl; value: number; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null) {
      const n = parseFloat(draft.replace(',', '.'));
      if (Number.isFinite(n)) onChange(clamp(Math.round(n / c.step) * c.step, c.min, c.max));
    }
    setDraft(null);
  };
  return (
    <input
      className="num"
      inputMode="decimal"
      aria-label={c.l}
      value={draft ?? fmt(value, c.step)}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        else if (e.key === 'Escape') {
          setDraft(null);
          e.currentTarget.blur();
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          const d = (e.key === 'ArrowUp' ? 1 : -1) * c.step * (e.shiftKey ? 10 : 1);
          onChange(clamp(+(value + d).toFixed(decimals(c.step)), c.min, c.max));
          setDraft(null);
        }
      }}
    />
  );
}

/* Mola do thumb: x'' = -k·x - c·x'. A velocidade do arrasto estica o thumb; ao parar, ele oscila e assenta.
 * Só afeta a aparência (variável --sq), o valor nunca fica atrasado. k=260, c=14 (sub-amortecida, ζ≈0.43). */
function useThumbSpring() {
  const ref = useRef<HTMLInputElement>(null);
  const st = useRef({ x: 0, v: 0, last: NaN, raf: 0, t: 0 });
  const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => () => cancelAnimationFrame(st.current.raf), []);
  const kick = (val: number, min: number, max: number) => {
    const s = st.current;
    if (reduce) return;
    const pct = ((val - min) / (max - min)) * 100;
    if (!Number.isNaN(s.last)) s.v += clamp(pct - s.last, -12, 12) * 9;
    s.last = pct;
    if (s.raf || s.v === 0) return;
    s.t = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.032, (now - s.t) / 1000);
      s.t = now;
      s.v += (-260 * s.x - 14 * s.v) * dt;
      s.x += s.v * dt;
      ref.current?.style.setProperty('--sq', clamp(s.x / 100, -0.6, 0.6).toFixed(3));
      if (Math.abs(s.x) < 0.02 && Math.abs(s.v) < 0.2) {
        s.x = s.v = 0;
        s.raf = 0;
        s.last = NaN;
        ref.current?.style.setProperty('--sq', '0');
        return;
      }
      s.raf = requestAnimationFrame(tick);
    };
    s.raf = requestAnimationFrame(tick);
  };
  return [ref, kick] as const;
}

export function SliderRow({ c, value, onChange }: { c: RangeControl; value: number; onChange: (v: number) => void }) {
  const pct = ((value - c.min) / (c.max - c.min)) * 100;
  const modified = Math.abs(value - c.d) > c.step / 2;
  const [springRef, kickRaw] = useThumbSpring();
  const kick = (v: number) => kickRaw(v, c.min, c.max);
  return (
    <div className="ctl">
      <div className="ctl-top">
        <label title="Duplo clique para repor" onDoubleClick={() => onChange(c.d)}>
          {c.l}
          {modified && <i className="mod" aria-hidden />}
        </label>
        <span className="val">
          <NumInput c={c} value={value} onChange={onChange} />
          {c.u && <em>{c.u}</em>}
        </span>
      </div>
      <input
        ref={springRef}
        className="rng"
        type="range"
        min={c.min}
        max={c.max}
        step={c.step}
        value={value}
        aria-label={c.l}
        style={{ '--pct': `${pct}%` } as CSSProperties}
        onChange={(e) => {
          kick(+e.target.value);
          onChange(+e.target.value);
        }}
        onDoubleClick={() => onChange(c.d)}
      />
    </div>
  );
}

export function TextRow({ c, value, onChange }: { c: TextControl; value: string; onChange: (v: string) => void }) {
  return (
    <div className="ctl col">
      <label>{c.l}</label>
      {c.multi ? (
        <textarea className="txt-in" rows={2} value={value ?? ''} maxLength={c.max} spellCheck={false} aria-label={c.l} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input className="txt-in" value={value ?? ''} maxLength={c.max} spellCheck={false} aria-label={c.l} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}

export function SwitchRow({ c, value, onChange }: { c: CheckControl; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="ctl row">
      <label onClick={() => onChange(!value)}>{c.l}</label>
      <button role="switch" aria-checked={value} aria-label={c.l} className="switch" onClick={() => onChange(!value)}>
        <motion.i layout transition={{ type: 'spring', stiffness: 700, damping: 36 }} />
      </button>
    </div>
  );
}

/** Lista estilizada (substitui o <select> nativo). Ao passar o rato ou navegar com as setas, `onPreview` mostra a opção na tela sem a confirmar. */
function Dropdown({ c, value, onChange, onPreview }: { c: SelectControl; value: string; onChange: (v: string) => void; onPreview?: (v: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const [act, setAct] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const cur = c.o.find(([v]) => v === value) ?? c.o[0];

  const show = (i: number) => {
    setAct(i);
    onPreview?.(c.o[i][0]);
    list.current?.querySelector<HTMLElement>(`[data-i="${i}"]`)?.scrollIntoView({ block: 'nearest' });
  };
  const toggle = (o: boolean) => {
    setOpen(o);
    if (o) setAct(Math.max(0, c.o.findIndex(([v]) => v === value)));
    else onPreview?.(null);
  };
  const pick = (i: number) => {
    onChange(c.o[i][0]);
    toggle(false);
  };

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => {
      const n = c.o.length;
      if (e.key === 'ArrowDown') (e.preventDefault(), e.stopPropagation(), show((act + 1) % n));
      else if (e.key === 'ArrowUp') (e.preventDefault(), e.stopPropagation(), show((act - 1 + n) % n));
      else if (e.key === 'Home') (e.preventDefault(), e.stopPropagation(), show(0));
      else if (e.key === 'End') (e.preventDefault(), e.stopPropagation(), show(n - 1));
      else if (e.key === 'Enter' || e.key === ' ') (e.preventDefault(), e.stopPropagation(), pick(act));
    };
    addEventListener('keydown', k, true);
    return () => removeEventListener('keydown', k, true);
  });
  useEffect(() => () => onPreview?.(null), []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Popover
      block
      open={open}
      onOpenChange={toggle}
      className="dd-pop"
      trigger={
        <button type="button" className="dd" aria-haspopup="listbox" aria-expanded={open} aria-label={c.l} data-open={open} onClick={() => toggle(!open)}>
          <span>{cur[1]}</span>
          <ChevronDown size={14} aria-hidden />
        </button>
      }
    >
      <div className="dd-list" role="listbox" aria-label={c.l} ref={list} onMouseLeave={() => onPreview?.(null)}>
        {c.o.map(([v, l], i) => (
          <button key={v} type="button" role="option" aria-selected={v === value} data-i={i} data-act={i === act} data-cur={v === value} className="dd-opt" onMouseEnter={() => show(i)} onClick={() => pick(i)}>
            <span>{l}</span>
            {v === value && <Check size={14} aria-hidden />}
          </button>
        ))}
      </div>
    </Popover>
  );
}

export function SelectRow({ c, value, onChange, onPreview }: { c: SelectControl; value: string; onChange: (v: string) => void; onPreview?: (v: string | null) => void }) {
  const short = c.o.length <= 3 && c.o.every(([, l]) => l.length <= 11);
  return (
    <div className="ctl">
      <div className="ctl-top">
        <label>{c.l}</label>
      </div>
      {short ? (
        <div className="seg" role="radiogroup" aria-label={c.l}>
          {c.o.map(([v, l]) => (
            <button key={v} role="radio" aria-checked={v === value} data-on={v === value} onClick={() => onChange(v)}>
              {v === value && <motion.span layoutId={`seg-${c.k}-${c.o[0][0]}`} className="seg-pill" transition={{ type: 'spring', stiffness: 600, damping: 38 }} />}
              <b>{l}</b>
            </button>
          ))}
        </div>
      ) : (
        <Dropdown c={c} value={value} onChange={onChange} onPreview={onPreview} />
      )}
    </div>
  );
}

export function Section({ title, open, onToggle, children, aside }: { title: string; open: boolean; onToggle: () => void; children: ReactNode; aside?: ReactNode }) {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) setMounted(true);
  }, [open]);
  return (
    <section className="sec" data-open={open}>
      <div className="sec-head">
        <button className="sec-toggle" aria-expanded={open} onClick={onToggle}>
          <ChevronDown size={14} className="chev" />
          <span>{title}</span>
        </button>
        {aside}
      </div>
      <motion.div
        className="sec-body"
        initial={false}
        animate={{ height: open ? 'auto' : 0, opacity: open ? 1 : 0 }}
        transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
        onAnimationComplete={() => !open && setMounted(false)}
        style={{ overflow: 'hidden' }}
        aria-hidden={!open}
        inert={!open}
      >
        {(open || mounted) && <div className="sec-inner">{children}</div>}
      </motion.div>
    </section>
  );
}
