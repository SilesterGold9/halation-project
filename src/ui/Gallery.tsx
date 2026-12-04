import { Check, Download, LayoutGrid, RefreshCw, Save, X } from 'lucide-react';
import { exportScenes } from '../lib/actions';
import { useLibrary } from '../state/library';
import { useEffect, useRef, useState } from 'react';
import { LOOKS } from '../engine/looks';
import { variations } from '../engine/variations';
import type { Scene } from '../engine/types';
import { renderer } from '../render/client';
import { useUI } from '../state/ui';
import { useStore } from '../state/store';
import { Popover } from './Popover';
import { ShufflePanel } from './ShufflePanel';

const N = 200;
const cache = new Map<string, Promise<ImageBitmap>>();
let chain: Promise<unknown> = Promise.resolve();

/** Renderiza miniaturas em fila (uma de cada vez) para não competir com o preview. */
export function queued(scene: Scene, key?: string, size = N) {
  const hit = key ? cache.get(key) : undefined;
  if (hit) return hit;
  const p = new Promise<ImageBitmap>((res, rej) => {
    chain = chain.then(() => renderer.bitmap({ ...scene, w: size, h: size, transparent: false }, size, size).promise.then(res, rej)).catch(() => {});
  });
  if (key) cache.set(key, p);
  return p;
}

export function Tile({ scene, id, label, onPick, sel, onSel, onDel, size }: { size?: number; scene: Scene; id?: string; label?: string; onPick: () => void; sel?: boolean; onSel?: () => void; onDel?: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let live = true;
    setOk(false);
    queued(scene, id, size)
      .then((bm) => {
        const c = ref.current;
        if (!live || !c) return;
        c.width = bm.width;
        c.height = bm.height;
        c.getContext('2d')!.drawImage(bm, 0, 0);
        setOk(true);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, id]);
  return (
    <div className="gal-tile" data-sel={sel}>
      <button className="gal-hit" onClick={onPick} title={label ?? 'Aplicar'} aria-label={label ?? 'Aplicar variação'}>
        <canvas ref={ref} data-ready={ok} aria-hidden />
        {label && <span>{label}</span>}
      </button>
      {onSel && (
        <button className="gal-check" aria-pressed={!!sel} aria-label="Selecionar para exportar" onClick={onSel}>
          {sel && <Check size={12} strokeWidth={3} />}
        </button>
      )}
      {onDel && (
        <button className="gal-check gal-del" aria-label="Apagar look" onClick={onDel}>
          <X size={12} strokeWidth={3} />
        </button>
      )}
    </div>
  );
}

export function Gallery() {
  const open = useUI((s) => s.startOpen);
  const setOpen = useUI((s) => s.setStartOpen);
  const tab = useUI((s) => s.startTab);
  const setTab = (t: 'looks' | 'surp' | 'mine' | 'var') => useUI.setState({ startTab: t });
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const mine = useLibrary((s) => s.looks);
  const saveLook = useLibrary((s) => s.saveLook);
  const removeLook = useLibrary((s) => s.removeLook);
  const toast = useStore((s) => s.toast);
  const [seed, setSeed] = useState(0);
  const scene = useStore((s) => s.scene);
  const randomize = useStore((s) => s.randomize);
  const has = scene.layers.length > 0;
  const [vars, setVars] = useState<Scene[]>([]);
  useEffect(() => {
    if (open && tab === 'var' && has) {
      setVars(variations(useStore.getState().scene, 12));
      setPicked(new Set());
    }
  }, [open, tab, seed, has]);
  const apply = (s: Scene) => {
    const cur = useStore.getState().scene;
    randomize({ ...s, w: cur.w, h: cur.h, transparent: cur.transparent, dither: cur.dither, bg: s.bg });
    setOpen(false);
  };
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      align="start"
      className="gal-pop"
      trigger={
        <button className="btn sub" onClick={() => setOpen(!open)} aria-expanded={open} title="Looks, exemplos, variações e o Surpreende-me">
          <LayoutGrid size={15} /> Começar
        </button>
      }
    >
      <div className="seg" role="tablist">
        <button role="tab" aria-selected={tab === 'looks'} data-on={tab === 'looks'} onClick={() => setTab('looks')}>
          Looks
        </button>
        <button role="tab" aria-selected={tab === 'surp'} data-on={tab === 'surp'} onClick={() => setTab('surp')}>
          Surpreende
        </button>
        <button role="tab" aria-selected={tab === 'mine'} data-on={tab === 'mine'} onClick={() => setTab('mine')}>
          Meus
        </button>
        <button role="tab" aria-selected={tab === 'var'} data-on={tab === 'var'} onClick={() => setTab('var')}>
          Variações
        </button>
      </div>
      {tab === 'surp' ? (
        <ShufflePanel onDone={() => setOpen(false)} />
      ) : tab === 'looks' ? (
        <>
        <button className="btn ghost sm" onClick={() => useUI.getState().openExamples()}>Para quê? Capas, stories, wallpapers →</button>
        <div className="gal-grid">
          {LOOKS.map((l) => (
            <Tile key={l.id} id={`look:${l.id}`} scene={l.build()} label={l.name} onPick={() => apply(l.build())} />
          ))}
        </div>
        </>
      ) : tab === 'mine' ? (
        <>
          <button className="btn solid sm" disabled={!has} onClick={() => toast('success', `Guardado como “${saveLook(useStore.getState().scene, useStore.getState().projectName ?? undefined)}”`)}>
            <Save size={14} /> Guardar o que tenho agora
          </button>
          {mine.length === 0 ? (
            <p className="hint">Ainda não guardaste nenhum look. Compõe algo de que gostes e guarda aqui para reutilizar noutros projetos.</p>
          ) : (
            <div className="gal-grid" style={{ marginTop: 10 }}>
              {mine.map((l) => (
                <Tile key={l.id} id={`mine:${l.id}`} scene={l.scene} label={l.name} onPick={() => apply(l.scene)} onDel={() => removeLook(l.id)} />
              ))}
            </div>
          )}
        </>
      ) : !has ? (
        <p className="hint">Cria algo primeiro (ou escolhe um Look) e depois explora variações dele.</p>
      ) : (
        <>
          <div className="gal-grid">
            {vars.map((v, i) => (
              <Tile
                key={`${seed}-${i}`}
                scene={v}
                onPick={() => apply(v)}
                label={i === 0 ? 'Quase igual' : i === vars.length - 1 ? 'Mais longe' : undefined}
                sel={picked.has(i)}
                onSel={() =>
                  setPicked((p) => {
                    const n = new Set(p);
                    n.has(i) ? n.delete(i) : n.add(i);
                    return n;
                  })
                }
              />
            ))}
          </div>
          <div className="gal-foot">
            <button className="btn ghost sm" onClick={() => setSeed((n) => n + 1)}>
              <RefreshCw size={14} /> Mais variações
            </button>
            <button
              className="btn solid sm"
              disabled={picked.size === 0}
              onClick={() => {
                const list = [...picked].sort((a, b) => a - b).map((i) => vars[i]);
                setOpen(false);
                exportScenes(list, 'variacao');
              }}
            >
              <Download size={14} /> Exportar {picked.size || ''}
            </button>
          </div>
        </>
      )}
    </Popover>
  );
}
