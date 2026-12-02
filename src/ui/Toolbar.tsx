import logo from '../assets/logo.png';
import { Settings as SettingsIcon, Sparkles, Check, ChevronDown, Clipboard, Dices, FolderOpen, Frame, ImageDown, Layers2, Monitor, Moon, Redo2, Save, Sun, Trash2, Undo2, X, Download, ArrowLeftRight, Film } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { estimateRamMB, fmtRam, ramBudgetMB } from '../engine/memory';
import { MAX_SIZE, MIN_SIZE } from '../engine/scene';
import { cancelExport, exportGrainOverlay, exportPng, exportPsd, openProject, saveProject, surprise } from '../lib/actions';
import { MOD } from '../lib/platform';
import { useStore, type Theme } from '../state/store';
import { useUI } from '../state/ui';
import { SwitchRow } from './controls';
import { Popover } from './Popover';
import { allSizes } from '../lib/sizes';
import { useLibrary } from '../state/library';
import { Gallery } from './Gallery';
import { HistoryMenu } from './History';
import { EXPORT_SCALES, useExportPrefs } from '../state/ui';

function DimInput({ label, value, onCommit }: { label: string; value: number; onCommit: (v: number) => void }) {
  const [d, setD] = useState<string | null>(null);
  const commit = () => {
    if (d !== null) {
      const n = parseInt(d, 10);
      if (Number.isFinite(n)) onCommit(Math.min(MAX_SIZE, Math.max(MIN_SIZE, n)));
    }
    setD(null);
  };
  return (
    <label className="dim">
      <span>{label}</span>
      <input
        inputMode="numeric"
        value={d ?? String(value)}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setD(e.target.value.replace(/\D/g, '').slice(0, 4))}
        onBlur={commit}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            setD(null);
            e.currentTarget.blur();
          }
        }}
      />
      <em>px</em>
    </label>
  );
}

function CanvasMenu() {
  const [open, setOpen] = useState(false);
  const scene = useStore((s) => s.scene);
  const { w, h, transparent, bg, dither } = scene;
  const ram = estimateRamMB(scene);
  const mineSizes = useLibrary((s) => s.sizes);
  const addSize = useLibrary((s) => s.addSize);
  const removeSize = useLibrary((s) => s.removeSize);
  const sizes = useMemo(() => allSizes(), [mineSizes]);
  const [naming, setNaming] = useState<string | null>(null);
  const setCanvas = useStore((s) => s.setCanvas);
  const heavy = ram > ramBudgetMB();
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      align="end"
      className="canvas-pop"
      trigger={
        <button className="btn sub" data-tour="size" onClick={() => setOpen(!open)} aria-expanded={open} title="Tamanho e fundo">
          <Frame size={15} />
          <span className="tnum">
            {w} × {h}
          </span>
          <ChevronDown size={13} className="dim-ico" />
        </button>
      }
    >
      <div className="pop-title">Tamanho</div>
      <div className="size-grid">
        {sizes.map((z) => (
          <div key={z.name} className="size-chip-wrap">
            <button className="size-chip" data-on={z.w === w && z.h === h} onClick={() => setCanvas({ w: Math.min(MAX_SIZE, z.w), h: Math.min(MAX_SIZE, z.h) })}>
              <b>{z.name}</b>
              <span className="tnum">
                {z.w} × {z.h}
              </span>
            </button>
            {z.custom && (
              <button className="size-del" aria-label={`Apagar ${z.name}`} onClick={() => removeSize(z.name)}>
                <X size={11} strokeWidth={3} />
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="dims">
        <DimInput label="L" value={w} onCommit={(v) => setCanvas({ w: v })} />
        <button className="btn icon" aria-label="Trocar largura e altura" title="Trocar largura e altura" onClick={() => setCanvas({ w: h, h: w })}>
          <ArrowLeftRight size={14} />
        </button>
        <DimInput label="A" value={h} onCommit={(v) => setCanvas({ h: v })} />
      </div>
      <AnimatePresence initial={false}>
        {heavy && (
          <motion.p className="warn" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            Vai precisar de ~{fmtRam(ram)} de RAM. Ao exportar, ofereço-te uma versão mais pequena.
          </motion.p>
        )}
      </AnimatePresence>
      {naming === null ? (
        <button className="btn ghost sm" style={{ marginTop: 8 }} onClick={() => setNaming(`${w}×${h}`)}>
          + Guardar este tamanho
        </button>
      ) : (
        <form
          className="name-form"
          onSubmit={(e) => {
            e.preventDefault();
            const n = naming.trim().slice(0, 24);
            if (n) addSize({ name: n, w, h });
            setNaming(null);
          }}
        >
          <input autoFocus value={naming} onChange={(e) => setNaming(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') setNaming(null); }} aria-label="Nome do preset" />
          <button className="btn solid sm" type="submit">Guardar</button>
        </form>
      )}
      {!heavy && (
        <p className="hint tnum" style={{ marginTop: 8 }}>
          RAM estimada ao exportar: ~{fmtRam(ram)}
        </p>
      )}
      <div className="pop-sep" />
      <div className="pop-title">Fundo</div>
      <SwitchRow
        c={{ t: 'check', k: 'transparent', l: 'Transparente', g: '', d: true }}
        value={transparent}
        onChange={(v) => setCanvas({ transparent: v })}
      />
      <AnimatePresence initial={false}>
        {!transparent && (
          <motion.div className="bg-row" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            <label className="swatch wide" style={{ background: bg }}>
              <input type="color" value={bg} aria-label="Cor de fundo" onChange={(e) => setCanvas({ bg: e.target.value }, 'bg')} />
            </label>
            <span className="tnum mono">{bg.toUpperCase()}</span>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="pop-sep" />
      <SwitchRow c={{ t: 'check', k: 'dither', l: 'Anti-banding', g: '', d: true }} value={dither} onChange={(v) => setCanvas({ dither: v })} />
      <p className="hint">Suaviza degradés escuros para não aparecerem “degraus” no Photoshop.</p>
    </Popover>
  );
}

const THEMES: { id: Theme; icon: typeof Sun; label: string }[] = [
  { id: 'system', icon: Monitor, label: 'Sistema' },
  { id: 'dark', icon: Moon, label: 'Escuro' },
  { id: 'light', icon: Sun, label: 'Claro' },
];

function ThemeButton() {
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const i = THEMES.findIndex((t) => t.id === theme);
  const cur = THEMES[i];
  const next = THEMES[(i + 1) % THEMES.length];
  const Icon = cur.icon;
  return (
    <button className="btn icon" onClick={() => setTheme(next.id)} title={`Tema: ${cur.label} (clica para ${next.label})`} aria-label={`Tema: ${cur.label}`}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={cur.id} initial={{ rotate: -50, opacity: 0, scale: 0.7 }} animate={{ rotate: 0, opacity: 1, scale: 1 }} exit={{ rotate: 50, opacity: 0, scale: 0.7 }} transition={{ duration: 0.14 }} className="ico-swap">
          <Icon size={16} />
        </motion.span>
      </AnimatePresence>
    </button>
  );
}

function ProjectMenu() {
  const [open, setOpen] = useState(false);
  const clear = useStore((s) => s.clear);
  const hasLayers = useStore((s) => s.scene.layers.length > 0);
  const act = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      align="end"
      className="menu"
      trigger={
        <button className="btn icon" onClick={() => setOpen(!open)} aria-label="Projeto" aria-expanded={open} title="Projeto">
          <FolderOpen size={16} />
        </button>
      }
    >
      <button className="menu-item" onClick={act(openProject)}>
        <FolderOpen size={15} /> Abrir projeto… <kbd>{MOD}+O</kbd>
      </button>
      <button className="menu-item" onClick={act(saveProject)}>
        <Save size={15} /> Guardar projeto… <kbd>{MOD}+S</kbd>
      </button>
      <div className="pop-sep" />
      <button className="menu-item danger" disabled={!hasLayers} onClick={act(clear)}>
        <Trash2 size={15} /> Limpar tudo
      </button>
    </Popover>
  );
}

function Ring({ p }: { p: number | null }) {
  const r = 7;
  const c = 2 * Math.PI * r;
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" className={p === null ? 'ring spin' : 'ring'} aria-hidden>
      <circle cx="9" cy="9" r={r} fill="none" stroke="currentColor" strokeOpacity=".25" strokeWidth="2" />
      <circle cx="9" cy="9" r={r} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - (p ?? 0.28))} transform="rotate(-90 9 9)" />
    </svg>
  );
}

function ExportButton() {
  const exporting = useStore((s) => s.exporting);
  const hasLayers = useStore((s) => s.scene.layers.length > 0);
  const selected = useStore((s) => s.selectedId);
  const doneAt = useUI((s) => s.exportDoneAt);
  const [menu, setMenu] = useState(false);
  const [done, setDone] = useState(false);
  const scale = useExportPrefs((s) => s.scale);
  const setScale = useExportPrefs((s) => s.setScale);
  const sc = useStore((s) => s.scene);
  useEffect(() => {
    if (!doneAt) return;
    setDone(true);
    const t = setTimeout(() => setDone(false), 1500);
    return () => clearTimeout(t);
  }, [doneAt]);
  const run = (o: Parameters<typeof exportPng>[0]) => () => {
    setMenu(false);
    exportPng(o);
  };
  const pct = exporting?.progress != null ? Math.round(exporting.progress * 100) : null;
  return (
    <div className="split" data-busy={!!exporting}>
      <button
        className="btn solid main"
        disabled={!hasLayers && !exporting}
        onClick={() => (exporting ? cancelExport() : exportPng())}
        title={exporting ? 'Cancelar exportação' : `Exportar PNG (${MOD}+E)`}
        aria-live="polite"
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={exporting ? 'busy' : done ? 'done' : 'idle'} className="btn-in" initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.92 }} transition={{ duration: 0.16 }}>
            {exporting ? (
              <>
                <Ring p={exporting.progress} />
                <span className="tnum">{pct !== null ? `${pct}%` : 'A renderizar'}</span>
                <X size={14} className="cancel-x" />
              </>
            ) : done ? (
              <>
                <Check size={16} strokeWidth={2.6} /> Feito
              </>
            ) : (
              <>
                <Download size={16} /> Exportar PNG
              </>
            )}
          </motion.span>
        </AnimatePresence>
      </button>
      <Popover
        open={menu}
        onOpenChange={setMenu}
        align="end"
        className="menu"
        trigger={
          <button className="btn solid chev" disabled={!!exporting} onClick={() => setMenu(!menu)} aria-label="Mais opções de exportação" aria-expanded={menu}>
            <ChevronDown size={14} />
          </button>
        }
      >
        <button className="menu-item" disabled={!hasLayers} onClick={run({})}>
          <ImageDown size={15} /> Exportar tudo <kbd>{MOD}+E</kbd>
        </button>
        <button className="menu-item" disabled={!selected} onClick={run({ onlySelected: true })}>
          <Layers2 size={15} /> Só a camada selecionada
        </button>
        <button className="menu-item" disabled={!hasLayers} onClick={run({ layers: true })} title="Um PNG transparente por camada geradora, para montares no Photoshop">
          <Layers2 size={15} /> Camadas separadas…
        </button>
        <button className="menu-item" disabled={!hasLayers} onClick={() => { setMenu(false); exportPsd(); }} title="Um ficheiro Photoshop com uma camada por gerador, com a mistura e a opacidade certas">
          <Layers2 size={15} /> PSD com camadas
        </button>
        <button className="menu-item" disabled={!hasLayers} onClick={() => { setMenu(false); useUI.getState().openMotion(); }} title="Um loop animado em MP4, WebM, GIF ou sequência PNG">
          <Film size={15} /> Animação (loop)…
        </button>
        <button className="menu-item" onClick={() => { setMenu(false); exportGrainOverlay(); }} title="Cinzento 50% com grão, para usar em Overlay ou Soft light">
          <Sparkles size={15} /> Overlay de grão
        </button>
        <div className="pop-sep" />
        <div className="menu-label">Escala · <span className="tnum">{Math.round(sc.w * scale)} × {Math.round(sc.h * scale)}</span></div>
        <div className="seg seg-sm">
          {EXPORT_SCALES.map((k) => (
            <button key={k} data-on={scale === k} onClick={() => setScale(k)}>
              {k}×
            </button>
          ))}
        </div>
        <div className="pop-sep" />
        <button className="menu-item" disabled={!hasLayers} onClick={run({ clipboard: true })}>
          <Clipboard size={15} /> Copiar imagem <kbd>{MOD}+⇧+C</kbd>
        </button>
      </Popover>
    </div>
  );
}

function NameField() {
  const name = useStore((s) => s.projectName);
  const set = useStore((s) => s.setProjectName);
  const [d, setD] = useState<string | null>(null);
  const commit = () => {
    if (d !== null) set(d.trim().slice(0, 60) || null);
    setD(null);
  };
  return (
    <input
      className="pname"
      data-tour="name"
      placeholder="Sem nome"
      aria-label="Nome da criação"
      title="Nome da criação: usado nos ficheiros exportados e nos looks guardados"
      value={d ?? name ?? ''}
      onChange={(e) => setD(e.target.value)}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={commit}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          setD(null);
          e.currentTarget.blur();
        }
      }}
      size={Math.max(8, Math.min(28, (d ?? name ?? '').length + 1))}
    />
  );
}

export function Toolbar() {
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const name = useStore((s) => s.projectName);
  return (
    <header className="toolbar">
      <div className="brand" title={name ?? 'Halation'}>
        <img className="logo" src={logo} alt="" aria-hidden />
        <span className="wordmark">Halation</span>
      </div>
      <NameField />
      <div className="tb-group">
        <button className="btn icon" disabled={!canUndo} onClick={undo} title={`Desfazer (${MOD}+Z)`} aria-label="Desfazer">
          <Undo2 size={16} />
        </button>
        <button className="btn icon" disabled={!canRedo} onClick={redo} title={`Refazer (${MOD}+⇧+Z)`} aria-label="Refazer">
          <Redo2 size={16} />
        </button>
        <HistoryMenu />
      </div>
      <button className="btn sub dice" onClick={surprise} title="Compõe uma cena nova (R)">
        <Dices size={16} /> Surpreende-me <kbd>R</kbd>
      </button>
      <Gallery />
      <span className="sp" />
      <CanvasMenu />
      <ThemeButton />
      <button className="btn icon" onClick={() => useUI.getState().openSettings()} aria-label="Definições" title="Definições (Ctrl+,)">
        <SettingsIcon size={16} />
      </button>
      <ProjectMenu />
      <ExportButton />
    </header>
  );
}
