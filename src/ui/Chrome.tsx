import { AlertCircle, CheckCircle2, Compass, Info, MessageSquare, Minus, Plus, ScanLine, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { MOD } from '../lib/platform';
import { useStore } from '../state/store';
import { useDiscover, useUnfound } from './Discover';
import { useUI } from '../state/ui';
import { APP_VERSION, useUpdater } from '../lib/updater';

export function StatusBar() {
  const unfound = useUnfound();
  const { w, h, transparent, layers } = useStore((s) => s.scene);
  const { zoom, fit, busy, ms } = useUI();
  const setFit = useUI((s) => s.setFit);
  const zoomAt = useUI((s) => s.zoomAt);
  const setHelp = useUI((s) => s.setHelpOpen);
  const step = (f: number) => () => zoomAt(zoom * f);
  const upd = useUpdater();
  return (
    <footer className="status">
      <span className="tnum">
        {w} × {h} px
      </span>
      <i className="dot-sep" />
      <span>{transparent ? 'Fundo transparente' : 'Fundo sólido'}</span>
      <i className="dot-sep" />
      <span>
        {layers.length} {layers.length === 1 ? 'camada' : 'camadas'}
      </span>
      <span className="sp" />
      {upd.phase === 'available' && upd.release && (
        <button className="update-chip" onClick={() => useUpdater.setState({ open: true, mode: 'update' })} title="Há uma versão nova">
          <i /> Nova versão {upd.release.version}
        </button>
      )}
      <button className="btn ghost xs" onClick={() => useUI.getState().openSettings('novidades')} title="Novidades e versões"><span className="tnum">v{APP_VERSION}</span></button>
      <span className="render-state" data-busy={busy} title="Tempo do último preview">
        <i />
        <span className="tnum">{busy ? 'A renderizar' : ms != null ? `${ms} ms` : '—'}</span>
      </span>
      <i className="dot-sep" />
      <button className="btn icon xs" onClick={step(1 / 1.25)} aria-label="Diminuir zoom" title="Diminuir zoom (−)">
        <Minus size={13} />
      </button>
      <button className="zoom-val tnum" onClick={() => zoomAt(1)} title="Ir para 100% (1)">
        {Math.round(zoom * 100)}%
      </button>
      <button className="btn icon xs" onClick={step(1.25)} aria-label="Aumentar zoom" title="Aumentar zoom (+)">
        <Plus size={13} />
      </button>
      <button className="btn ghost xs" data-on={fit} onClick={setFit} title="Ajustar ao ecrã (0)">
        <ScanLine size={13} /> Ajustar
      </button>
      <button className="btn ghost xs" onClick={() => useDiscover.setState((d) => ({ open: !d.open }))} title="O que ainda podes descobrir">
        <Compass size={13} /> Descobre{unfound > 0 && <em className="disc-badge tnum">{unfound}</em>}
      </button>
      <button className="btn ghost xs" onClick={() => useUI.getState().setFeedbackOpen(true)} title="Enviar feedback ou reportar um problema">
        <MessageSquare size={13} /> Feedback
      </button>
      <button className="btn ghost xs" onClick={() => setHelp(true)} title="Atalhos (?)">
        <kbd>?</kbd>
      </button>
    </footer>
  );
}

const TOAST_ICON = { info: Info, success: CheckCircle2, error: AlertCircle } as const;

export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  const dismiss = useStore((s) => s.dismissToast);
  return (
    <div className="toasts" role="region" aria-label="Notificações" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const Icon = TOAST_ICON[t.kind];
          return (
            <motion.div
              layout
              key={t.id}
              role="button"
              tabIndex={0}
              className="toast"
              data-kind={t.kind}
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.14 } }}
              transition={{ type: 'spring', stiffness: 500, damping: 34 }}
              onClick={() => dismiss(t.id)}
              onKeyDown={(e) => e.key === 'Escape' && dismiss(t.id)}
              title="Clica para fechar"
            >
              <Icon size={16} />
              <span>{t.text}</span>
              {t.action && (
                <button
                  className="toast-act"
                  onClick={(e) => {
                    e.stopPropagation();
                    t.action!.run();
                    dismiss(t.id);
                  }}
                >
                  {t.action.label}
                </button>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

const KEYS: [string, string][][] = [
  [
    ['Surpreende-me', 'R'],
    ['Adicionar camada', 'A'],
    ['Exportar PNG', `${MOD}+E`],
    ['Copiar imagem', `${MOD}+⇧+C`],
    ['Guardar / abrir projeto', `${MOD}+S / ${MOD}+O`],
  ],
  [
    ['Desfazer / refazer', `${MOD}+Z / ${MOD}+⇧+Z`],
    ['Duplicar camada', `${MOD}+D`],
    ['Apagar camada', 'Del'],
    ['Mostrar / ocultar camada', 'H'],
    ['Subir / descer camada', '] / ['],
    ['Camada seguinte / anterior', '↑ / ↓'],
  ],
  [
    ['Paleta de comandos', `${MOD}+K`],
    ['Definições', `${MOD}+,`],
    ['Segurar: sem efeitos / antes da última alteração', 'B / V'],
    ['Guias de área segura', 'G'],
    ['Ajustar ao ecrã', '0'],
    ['Zoom 100%', '1'],
    ['Aproximar / afastar', '+ / −'],
    ['Zoom com a roda · mover', 'Roda · arrastar'],
    ['Repor um slider', 'Duplo clique'],
    ['Passo grande no valor', '⇧ + ↑ / ↓'],
  ],
];

export function Shortcuts() {
  const open = useUI((s) => s.helpOpen);
  const setOpen = useUI((s) => s.setHelpOpen);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onPointerDown={() => setOpen(false)}>
          <motion.div
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Atalhos de teclado"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="dialog-head">
              <h2>Atalhos</h2>
              <button className="btn icon" onClick={() => setOpen(false)} aria-label="Fechar" autoFocus>
                <X size={16} />
              </button>
            </div>
            <div className="keys">
              {KEYS.map((col, i) => (
                <dl key={i}>
                  {col.map(([name, k]) => (
                    <div key={name}>
                      <dt>{name}</dt>
                      <dd>
                        <kbd>{k}</kbd>
                      </dd>
                    </div>
                  ))}
                </dl>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
