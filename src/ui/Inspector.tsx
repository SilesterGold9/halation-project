import { Copy, Dices, RotateCcw, Trash2, WandSparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { BLEND_MODES, TYPES } from '../engine/registry';
import type { Control, RangeControl, SelectControl } from '../engine/types';
import { MOD } from '../lib/platform';
import { selectedLayer, useStore } from '../state/store';
import { TYPE_ICONS } from './icons';
import { useUI } from '../state/ui';
import { SelectRow, Section, SliderRow, SwitchRow } from './controls';
import { TipCard } from './TipCard';

const MIX: { opacity: RangeControl; blur: RangeControl; blend: SelectControl } = {
  opacity: { t: 'range', k: 'opacity', l: 'Opacidade', g: 'Mistura', min: 0, max: 1, step: 0.01, d: 1 },
  blend: { t: 'select', k: 'blend', l: 'Modo de mistura', g: 'Mistura', o: BLEND_MODES, d: 'source-over' },
  blur: { t: 'range', k: 'blur', l: 'Desfocar (glow)', g: 'Mistura', min: 0, max: 80, step: 0.5, d: 0 },
};

function Swatches({ id, colors }: { id: string; colors: string[] }) {
  const setColor = useStore((s) => s.setColor);
  return (
    <div className="swatches" role="group" aria-label="Cores da camada">
      {colors.map((c, i) => (
        <label key={i} className="swatch" style={{ background: c }} title={`Cor ${i + 1} — ${c.toUpperCase()}`}>
          <input type="color" value={c} aria-label={`Cor ${i + 1}`} onChange={(e) => setColor(id, i, e.target.value)} />
        </label>
      ))}
    </div>
  );
}

export function Inspector() {
  const L = useStore(selectedLayer);
  const setParam = useStore((s) => s.setParam);
  const patch = useStore((s) => s.patchLayer);
  const reroll = useStore((s) => s.rerollSeed);
  const vary = useStore((s) => s.randomizeLayer);
  const reset = useStore((s) => s.resetLayer);
  const dup = useStore((s) => s.duplicateLayer);
  const del = useStore((s) => s.removeLayer);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  if (!L)
    return (
      <aside className="inspector" aria-label="Propriedades">
        <div className="empty-side">
          <p>Seleciona uma camada para ajustar os seus parâmetros.</p>
        </div>
      </aside>
    );

  const T = TYPES[L.type];
  const Icon = TYPE_ICONS[L.type];
  const colorCtl = T.params.filter((c) => c.g.startsWith('Cor') && !(c as any).hidden);
  const groups: string[] = [];
  for (const c of T.params) if (!(c as any).hidden && !c.g.startsWith('Cor') && !groups.includes(c.g)) groups.push(c.g);

  const isOpen = (key: string, def: boolean) => open[key] ?? def;
  const toggle = (key: string, def: boolean) => setOpen((o) => ({ ...o, [key]: !isOpen(key, def) }));

  const renderCtl = (c: Control) => {
    if (c.t === 'range') return <SliderRow key={c.k} c={c} value={L.p[c.k]} onChange={(v) => setParam(L.id, c.k, v)} />;
    if (c.t === 'select') return <SelectRow key={c.k} c={c} value={L.p[c.k]} onChange={(v) => setParam(L.id, c.k, v)} onPreview={(v) => useUI.getState().setPreview(v === null ? null : { id: L.id, p: { [c.k]: v } })} />;
    return <SwitchRow key={c.k} c={c} value={L.p[c.k]} onChange={(v) => setParam(L.id, c.k, v)} />;
  };

  return (
    <aside className="inspector" aria-label="Propriedades">
      <motion.div key={L.id} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}>
        <TipCard type={L.type} />
        <div className="insp-head">
          <div className="insp-title">
            <span className="insp-ico">
              <Icon size={16} />
            </span>
            <div>
              <strong>{L.name}</strong>
              <small>{T.blurb}</small>
            </div>
          </div>
          <div className="insp-acts">
            <button className="btn icon" title="Nova semente: mesma forma, outra aleatoriedade" aria-label="Nova semente" onClick={() => reroll(L.id)}>
              <Dices size={15} />
            </button>
            <button className="btn icon" title="Variar parâmetros" aria-label="Variar parâmetros" onClick={() => vary(L.id)}>
              <WandSparkles size={15} />
            </button>
            <button className="btn icon" title="Repor valores por defeito" aria-label="Repor" onClick={() => reset(L.id)}>
              <RotateCcw size={15} />
            </button>
            <button className="btn icon" title={`Duplicar (${MOD}+D)`} aria-label="Duplicar" onClick={() => dup(L.id)}>
              <Copy size={15} />
            </button>
            <button className="btn icon danger" title="Apagar (Del)" aria-label="Apagar" onClick={() => del(L.id)}>
              <Trash2 size={15} />
            </button>
          </div>
        </div>

        {!T.noColors && (
          <Section title="Cores" open={isOpen('Cores', true)} onToggle={() => toggle('Cores', true)}>
            <Swatches id={L.id} colors={L.colors} />
            {colorCtl.map(renderCtl)}
          </Section>
        )}
        {T.post && (
          <Section title="Mistura" open={isOpen('Mistura', true)} onToggle={() => toggle('Mistura', true)}>
            <SliderRow c={{ ...MIX.opacity, l: 'Força do efeito' }} value={L.opacity} onChange={(v) => patch(L.id, { opacity: v }, 'opacity')} />
          </Section>
        )}
        {!T.post && (
          <Section title="Mistura" open={isOpen('Mistura', true)} onToggle={() => toggle('Mistura', true)}>
            <SliderRow c={MIX.opacity} value={L.opacity} onChange={(v) => patch(L.id, { opacity: v }, 'opacity')} />
            <SelectRow c={MIX.blend} value={L.blend} onChange={(v) => patch(L.id, { blend: v })} onPreview={(v) => useUI.getState().setPreview(v === null ? null : { id: L.id, blend: v })} />
            <SliderRow c={MIX.blur} value={L.blur} onChange={(v) => patch(L.id, { blur: v }, 'blur')} />
          </Section>
        )}
        {groups.map((g, i) => {
          const key = `${L.type}:${g}`;
          return (
            <Section key={key} title={g} open={isOpen(key, i === 0)} onToggle={() => toggle(key, i === 0)}>
              {T.params.filter((c) => c.g === g && !(c as any).hidden).map(renderCtl)}
            </Section>
          );
        })}
      </motion.div>
    </aside>
  );
}
