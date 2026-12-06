import { Copy, CornerDownRight, Dices, Image as ImageIcon, Eye, EyeOff, GripVertical, Plus, Trash2 } from 'lucide-react';
import { AnimatePresence, Reorder, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { generatePalette, PALETTES } from '../engine/palettes';
import { LAYER_GROUPS } from '../engine/essentials';
import { LAYER_TYPES, TYPES } from '../engine/registry';
import type { Layer, LayerTypeId } from '../engine/types';
import { MOD } from '../lib/platform';
import { thumb } from '../render/thumbs';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';
import { useLibrary } from '../state/library';
import { TYPE_ICONS } from './icons';
import { Popover } from './Popover';
import { importImage, paletteFromImage } from '../lib/imageImport';

function Thumb({ type }: { type: LayerTypeId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    thumb(type)
      .then((bm) => {
        const c = ref.current;
        if (!live || !c) return;
        c.width = bm.width;
        c.height = bm.height;
        c.getContext('2d')!.drawImage(bm, 0, 0);
        setReady(true);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [type]);
  return <canvas ref={ref} className="thumb" data-ready={ready} aria-hidden />;
}

function AddLayer() {
  const open = useUI((s) => s.addOpen);
  const setOpen = useUI((s) => s.setAddOpen);
  const addLayer = useStore((s) => s.addLayer);
  const [q, setQ] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) setQ('');
    else {
      // foco sem deixar o browser mexer no scroll da página
      const t = setTimeout(() => searchRef.current?.focus({ preventScroll: true }), 60);
      return () => clearTimeout(t);
    }
  }, [open]);
  const norm = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const nq = norm(q.trim());
  const groups = LAYER_GROUPS.map((g) => ({
    name: g.name,
    list: g.ids.map((id) => TYPES[id]).filter((T) => T && (!nq || norm(`${T.name} ${T.blurb} ${T.id}`).includes(nq))),
  })).filter((g) => g.list.length);
  const flat = groups.flatMap((g) => g.list);
  const pickType = (T: (typeof LAYER_TYPES)[number]) => {
    setOpen(false);
    if (T.id === 'image') importImage();
    else addLayer(T.id);
  };
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      align="start"
      className="add-pop"
      trigger={
        <button className="btn solid sm" onClick={() => setOpen(!open)} aria-haspopup="dialog" aria-expanded={open} title="Adicionar camada (A)">
          <Plus size={15} strokeWidth={2.4} /> Camada
        </button>
      }
    >
      <div className="pop-title">Adicionar camada</div>
      <input
        className="add-search"
        placeholder="Procura: glow, chrome, 3D…"
        ref={searchRef}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter' && flat[0]) pickType(flat[0]);
        }}
        aria-label="Procurar camada"
      />
      {groups.map(({ name, list }, gi) => (
        <div key={name} className="add-group">
          <div className="pop-title pop-title-2">
            {name}
            {name === 'Lente e brilho' || name === 'Cor e acabamento' ? ' · atuam sobre o que está por baixo' : ''}
          </div>
          <div className="type-grid">
            {list.map((T, i) => (
              <motion.button
                key={T.id}
                className="type-card"
                title={T.blurb}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.012 * (i + gi * 3), duration: 0.16 }}
                onClick={() => pickType(T)}
              >
                {T.id === 'image' || T.id === 'text' || T.id === 'shape' ? <span className="thumb thumb-ico">{(() => { const I = TYPE_ICONS[T.id]; return <I size={22} />; })()}</span> : <Thumb type={T.id} />}
                <span>{T.name}</span>
              </motion.button>
            ))}
          </div>
        </div>
      ))}
      {!groups.length && <p className="pop-foot">Nenhuma camada com «{q}».</p>}
      <p className="pop-foot">Entra por cima da camada selecionada. Os efeitos aplicam-se a tudo o que fica por baixo deles.</p>
    </Popover>
  );
}

function NameField({ layer }: { layer: Layer }) {
  const patch = useStore((s) => s.patchLayer);
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState(layer.name);
  useEffect(() => setV(layer.name), [layer.name]);
  const done = (save: boolean) => {
    setEditing(false);
    const n = v.trim();
    if (save && n && n !== layer.name) patch(layer.id, { name: n.slice(0, 60) });
    else setV(layer.name);
  };
  if (editing)
    return (
      <input
        className="name-edit"
        autoFocus
        value={v}
        onChange={(e) => setV(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={() => done(true)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') done(true);
          if (e.key === 'Escape') done(false);
        }}
        onPointerDown={(e) => e.stopPropagation()}
      />
    );
  return (
    <span className="nm" onDoubleClick={() => setEditing(true)} title="Duplo clique para renomear">
      {layer.name}
    </span>
  );
}

function LayerRow({ layer, selected, onDrop }: { layer: Layer; selected: boolean; onDrop: () => void }) {
  const select = useStore((s) => s.select);
  const patch = useStore((s) => s.patchLayer);
  const dup = useStore((s) => s.duplicateLayer);
  const del = useStore((s) => s.removeLayer);
  const Icon = TYPE_ICONS[layer.type];
  return (
    <Reorder.Item
      value={layer.id}
      onDragEnd={onDrop}
      className="layer"
      data-sel={selected}
      data-off={!layer.visible}
      data-clip={!!layer.clip}
      onClick={() => select(layer.id)}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.1 } }}
      whileDrag={{ scale: 1.015, zIndex: 5 }}
      transition={{ type: 'spring', stiffness: 700, damping: 46, mass: 0.6 }}
    >
      <GripVertical size={14} className="grip" aria-hidden />
      <button
        className="eye"
        aria-label={layer.visible ? 'Ocultar camada' : 'Mostrar camada'}
        aria-pressed={layer.visible}
        title={layer.visible ? 'Ocultar (H)' : 'Mostrar (H)'}
        onClick={(e) => {
          e.stopPropagation();
          patch(layer.id, { visible: !layer.visible });
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {layer.visible ? <Eye size={15} /> : <EyeOff size={15} />}
      </button>
      <Icon size={15} className="lico" aria-hidden />
      <NameField layer={layer} />
      <span className="acts">
        {!TYPES[layer.type].post && (
          <button
            className="btn icon xs clipbtn"
            data-on={!!layer.clip}
            aria-pressed={!!layer.clip}
            aria-label="Recortar pela camada de baixo"
            title={layer.clip ? 'Deixar de recortar pela camada de baixo' : 'Recortar pela camada de baixo: só aparece onde a de baixo tem pixels'}
            onClick={(e) => {
              e.stopPropagation();
              patch(layer.id, { clip: layer.clip ? undefined : true });
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <CornerDownRight size={13} />
          </button>
        )}
        <button className="btn icon xs" aria-label="Duplicar" title={`Duplicar (${MOD}+D)`} onClick={(e) => { e.stopPropagation(); dup(layer.id); }} onPointerDown={(e) => e.stopPropagation()}>
          <Copy size={13} />
        </button>
        <button className="btn icon xs danger" aria-label="Apagar" title="Apagar (Del)" onClick={(e) => { e.stopPropagation(); del(layer.id); }} onPointerDown={(e) => e.stopPropagation()}>
          <Trash2 size={13} />
        </button>
      </span>
      {!!layer.fx?.length && (
        <div className="fx-sub" aria-label="Efeitos desta camada">
          {layer.fx.map((f) => (
            <span key={f.id} className="fx-tag" data-off={!f.visible} title={`Efeito só nesta camada: ${TYPES[f.type].name}`}>
              {TYPES[f.type].name}
            </span>
          ))}
        </div>
      )}
    </Reorder.Item>
  );
}

function Palettes() {
  const apply = useStore((s) => s.applyPalette);
  const hasLayers = useStore((s) => s.scene.layers.length > 0);
  const bg = useStore((s) => s.scene.bg);
  const extra = useLibrary((s) => s.palettes);
  const addPalette = useLibrary((s) => s.addPalette);
  const all = [...extra, ...PALETTES];
  return (
    <div className="palettes">
      <div className="panel-head">
        <h3>Paletas</h3>
        <button
          className="btn ghost sm"
          title="Gerar uma paleta nova e aplicar"
          onClick={() => {
            const p = generatePalette();
            addPalette(p);
            apply(p.colors);
          }}
        >
          <Dices size={14} /> Gerar
        </button>
        <button
          className="btn ghost sm"
          title="Extrair uma paleta de uma foto e aplicá-la"
          onClick={async () => {
            const colors = await paletteFromImage();
            if (!colors) return;
            const p = { name: 'Da imagem', colors };
            addPalette(p);
            apply(colors);
          }}
        >
          <ImageIcon size={14} /> Da imagem
        </button>
      </div>
      <div className="pal-grid">
        {all.map((P, i) => (
          <button
            key={`${P.name}-${i}-${P.colors[1]}`}
            className="pal"
            data-on={P.colors[0] === bg}
            disabled={!hasLayers}
            title={`${P.name}${hasLayers ? '' : ' — adiciona uma camada primeiro'}`}
            aria-label={`Aplicar paleta ${P.name}`}
            onClick={() => apply(P.colors)}
          >
            {P.colors.map((c) => (
              <i key={c} style={{ background: c }} />
            ))}
          </button>
        ))}
      </div>
    </div>
  );
}

export function LayersPanel() {
  const layers = useStore((s) => s.scene.layers);
  const selectedId = useStore((s) => s.selectedId);
  const setOrder = useStore((s) => s.setOrder);
  const top = layers.slice().reverse();
  // durante o arrasto a ordem muda só aqui (barato); a cena é atualizada uma única vez, quando largas
  const [local, setLocal] = useState<string[] | null>(null);
  const ids = top.map((l) => l.id);
  const byId = new Map(top.map((l) => [l.id, l]));
  const live = local && local.length === ids.length && local.every((id) => byId.has(id)) ? local : null;
  const order = live ?? ids;
  const drop = () => {
    if (live) setOrder(live);
    setLocal(null);
  };
  return (
    <aside className="rail" aria-label="Camadas">
      <div className="panel-head">
        <h3>
          Camadas <span className="count">{layers.length}</span>
        </h3>
        <AddLayer />
      </div>
      <div className="rail-scroll">
        {layers.length === 0 ? (
          <p className="hint" style={{ paddingLeft: 4 }}>
            Ainda sem camadas. Adiciona uma ou carrega em <b>Surpreende-me</b>.
          </p>
        ) : (
          <Reorder.Group axis="y" values={order} onReorder={setLocal} className="layer-list" as="ul">
            <AnimatePresence initial={false}>
              {order.map((id) => (
                <LayerRow key={id} layer={byId.get(id)!} selected={id === selectedId} onDrop={drop} />
              ))}
            </AnimatePresence>
          </Reorder.Group>
        )}
        <Palettes />
      </div>
    </aside>
  );
}
