import { Activity, BookOpen, Check, Download, Heart, Palette, RefreshCw, Sparkles, User, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { diagToText, runDiagnostic, type DiagResult } from '../lib/diagnostic';
import { RELEASES } from '../lib/changelog';
import { APP_VERSION, useUpdater } from '../lib/updater';
import { useOnboarding } from '../state/onboarding';
import { useProgress } from '../state/progress';
import { useSettings } from '../state/settings';
import { useStore, type Theme } from '../state/store';
import { EXPORT_SCALES, useExportPrefs, useUI } from '../state/ui';
import { SwitchRow } from './controls';
import { BrandWordmark } from './Brand';
import { useDiscover } from './Discover';
import { showGreeting } from './Greeting';
import { openExternal } from '../lib/platform';

type Tab = 'perfil' | 'aparencia' | 'exportacao' | 'novidades' | 'ajuda' | 'diagnostico' | 'sobre';
const TABS: { id: Tab; label: string; icon: typeof User }[] = [
  { id: 'perfil', label: 'Perfil', icon: User },
  { id: 'aparencia', label: 'Aparência', icon: Palette },
  { id: 'exportacao', label: 'Exportação', icon: Download },
  { id: 'novidades', label: 'Novidades', icon: Sparkles },
  { id: 'ajuda', label: 'Ajuda', icon: BookOpen },
  { id: 'diagnostico', label: 'Diagnóstico', icon: Activity },
  { id: 'sobre', label: 'Sobre', icon: Heart },
];

function Seg<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="seg seg-fill" role="radiogroup">
      {options.map(([v, l]) => (
        <button key={String(v)} role="radio" aria-checked={value === v} data-on={value === v} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  );
}
const Row = ({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) => (
  <div className="set-row">
    <div>
      <b>{title}</b>
      {hint && <small>{hint}</small>}
    </div>
    <div className="set-ctl">{children}</div>
  </div>
);

function Diagnostic() {
  const [res, setRes] = useState<DiagResult | null>(null);
  const [run, setRun] = useState<{ p: number; label: string } | null>(null);
  const stop = useRef(false);
  const toast = useStore((s) => s.toast);
  useEffect(() => () => void (stop.current = true), []);
  const start = async () => {
    stop.current = false;
    setRes(null);
    setRun({ p: 0, label: 'A preparar' });
    try {
      setRes(await runDiagnostic((p, label) => setRun({ p, label }), () => stop.current));
    } finally {
      setRun(null);
    }
  };
  const slow = res ? [...res.rows].sort((a, b) => b.ms1024 - a.ms1024).slice(0, 6) : [];
  return (
    <>
      <p className="set-note">Mede o tempo de cada tipo de camada neste computador, com o mesmo motor que desenha o teu preview. Demora cerca de um minuto e podes copiar o resultado para o enviares.</p>
      <div className="mo-foot" style={{ justifyContent: 'flex-start', gap: 10 }}>
        <button className="btn solid" disabled={!!run} onClick={start}>
          <Activity size={15} /> {run ? `${Math.round(run.p * 100)}% · ${run.label}` : res ? 'Medir outra vez' : 'Medir agora'}
        </button>
        {run && <button className="btn ghost" onClick={() => (stop.current = true)}>Parar</button>}
        {res && !run && (
          <button className="btn sub" onClick={() => navigator.clipboard.writeText(diagToText(res)).then(() => toast('success', 'Resultado copiado.'), () => toast('error', 'Não consegui copiar.'))}>
            Copiar resultado
          </button>
        )}
      </div>
      {res && (
        <>
          <ul className="rel-list" style={{ marginTop: 14 }}>
            {res.header.map((l) => (
              <li key={l}>
                <small>{l}</small>
              </li>
            ))}
          </ul>
          <div className="pop-title" style={{ marginTop: 14 }}>As mais lentas a 1024 px</div>
          <ul className="rel-list">
            {slow.map((r) => (
              <li key={r.id}>
                <div>
                  <b>{r.name}</b>
                  <small className="tnum">{r.ms512} ms a 512 px · {r.ms1024} ms a 1024 px</small>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function Panel({ tab }: { tab: Tab }) {
  const st = useSettings();
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const dither = useStore((s) => s.scene.dither);
  const setCanvas = useStore((s) => s.setCanvas);
  const scale = useExportPrefs((s) => s.scale);
  const setScale = useExportPrefs((s) => s.setScale);
  const upd = useUpdater();
  const onb = useOnboarding();
  const prog = useProgress();
  const ui = useUI();
  const initial = (st.name.trim()[0] ?? 'H').toUpperCase();

  if (tab === 'perfil')
    return (
      <>
        <div className="prof">
          <span className="avatar" aria-hidden>{initial}</span>
          <div>
            <b>{st.name.trim() || 'Sem nome'}</b>
            <small>Só neste computador</small>
          </div>
        </div>
        <Row title="O teu nome" hint="Usado para te cumprimentar. Não sai deste computador.">
          <input className="set-input" value={st.name} maxLength={40} placeholder="Como te chamamos?" onChange={(e) => st.set({ name: e.target.value })} onKeyDown={(e) => e.stopPropagation()} aria-label="O teu nome" />
        </Row>
        <Row title="Cartão de hoje" hint="Uma vez por dia, o look do dia e um Surpreende-me. Não tapa nada.">
          <button className="btn sub" onClick={() => (ui.closeSettings(), showGreeting())}>Ver agora</button>
        </Row>
        <p className="set-note">Contas, sincronização e a tua biblioteca na nuvem podem vir mais tarde. Por agora tudo fica guardado localmente, no teu computador.</p>
      </>
    );
  if (tab === 'aparencia')
    return (
      <>
        <Row title="Tema">
          <Seg<Theme> value={theme} onChange={setTheme} options={[['system', 'Sistema'], ['dark', 'Escuro'], ['light', 'Claro']]} />
        </Row>
        <SwitchRow c={{ t: 'check', k: 'greet', l: 'Cartão de hoje ao abrir', g: '', d: true }} value={st.greeting} onChange={(v) => st.set({ greeting: v })} />
        <Row title="Movimento" hint="Reduz ou desliga as animações da interface.">
          <Seg value={st.motion} onChange={(v) => st.set({ motion: v })} options={[['system', 'Normal'], ['reduce', 'Reduzido']]} />
        </Row>
      </>
    );
  if (tab === 'exportacao')
    return (
      <>
        <Row title="Escala de exportação" hint="Multiplica o tamanho do canvas ao exportar.">
          <Seg value={scale} onChange={setScale} options={EXPORT_SCALES.map((k) => [k, `${k}×`] as [number, string])} />
        </Row>
        <SwitchRow c={{ t: 'check', k: 'dither', l: 'Anti-banding', g: '', d: true }} value={dither} onChange={(v) => setCanvas({ dither: v })} />
        <small className="set-sub">Suaviza degradés escuros para não aparecerem degraus no Photoshop.</small>
        <SwitchRow c={{ t: 'check', k: 'pdither', l: 'Mostrar o anti-banding no preview', g: '', d: false }} value={st.previewDither} onChange={(v) => st.set({ previewDither: v })} />
        <small className="set-sub">Desligado, o preview é bem mais rápido; o ficheiro exportado leva sempre o anti-banding.</small>
        <SwitchRow c={{ t: 'check', k: 'tag', l: 'Incorporar perfil de cor sRGB', g: '', d: true }} value={st.tagProfile} onChange={(v) => st.set({ tagProfile: v })} />
        <small className="set-sub">Garante que as cores do PNG abrem iguais no Photoshop e no Photocraft.</small>
      </>
    );
  if (tab === 'novidades') {
    const msg = upd.lastCheck ? (upd.lastCheck.failed ? 'Não consegui verificar agora.' : upd.lastCheck.found ? 'Há uma versão nova!' : 'Estás na versão mais recente.') : null;
    return (
      <>
        <Row title={`Halation ${APP_VERSION}`} hint={msg ?? 'Procura uma versão nova quando quiseres.'}>
          <button className="btn sub" disabled={upd.phase === 'checking'} onClick={() => (upd.phase === 'available' ? useUpdater.setState({ open: true, mode: 'update' }) : upd.check(true))}>
            <RefreshCw size={14} className={upd.phase === 'checking' ? 'spin' : ''} /> {upd.phase === 'available' ? 'Ver atualização' : 'Procurar agora'}
          </button>
        </Row>
        <SwitchRow c={{ t: 'check', k: 'auto', l: 'Procurar atualizações sozinho', g: '', d: true }} value={st.autoUpdate} onChange={(v) => st.set({ autoUpdate: v })} />
        <div className="pop-title" style={{ marginTop: 18 }}>O que mudou em cada versão</div>
        <ul className="rel-list">
          {RELEASES.map((r) => (
            <li key={r.version}>
              <div>
                <b className="tnum">v{r.version}</b>
                <span>{r.headline}</span>
                {r.date && <small>{r.date}</small>}
              </div>
              <button className="btn sm solid" onClick={() => upd.openChangelog(r.version)}>
                Ver novidades
              </button>
            </li>
          ))}
        </ul>
      </>
    );
  }
  if (tab === 'diagnostico') return <Diagnostic />;
  if (tab === 'sobre')
    return (
      <div className="about">
        <BrandWordmark h={54} />
        <h4>Silvestre Dourado</h4>
        <p>Design e software.</p>
        <div className="about-links">
          <button className="btn sub" onClick={() => openExternal('https://github.com/SilesterGold9')}>
            GitHub · SilesterGold9
          </button>
        </div>
        <small className="tnum">Halation {APP_VERSION}</small>
      </div>
    );
  return (
    <>
      <Row title="Introdução" hint="O ecrã de boas-vindas e o ponto de partida.">
        <button className="btn sub" onClick={() => (ui.closeSettings(), onb.openWelcome())}>Rever</button>
      </Row>
      <Row title="Descobre" hint="O que a app faz e ainda não experimentaste.">
        <button className="btn sub" onClick={() => (ui.closeSettings(), useDiscover.getState().setOpen(true))}>Abrir</button>
      </Row>
      <Row title="Primeiros passos" hint={`${prog.done.length} de 5 concluídos`}>
        <button className="btn sub" onClick={() => (prog.resetChecklist(), ui.closeSettings())}>{prog.view === 'hidden' ? 'Mostrar' : 'Recomeçar'}</button>
      </Row>
      <Row title="Dicas das camadas" hint="As notas que aparecem na primeira vez que usas cada tipo.">
        <button className="btn sub" onClick={() => useProgress.setState({ tips: [] })}>Voltar a mostrar</button>
      </Row>
      <Row title="Atalhos de teclado" hint="Ctrl+K abre a paleta de comandos.">
        <button className="btn sub" onClick={() => (ui.closeSettings(), ui.setHelpOpen(true))}>Ver atalhos</button>
      </Row>
    </>
  );
}

export function Settings() {
  const open = useUI((s) => s.settingsOpen);
  const tab = useUI((s) => s.settingsTab);
  const close = useUI((s) => s.closeSettings);
  const openSettings = useUI((s) => s.openSettings);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [open, close]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onPointerDown={close}>
          <motion.div className="settings" role="dialog" aria-modal="true" aria-label="Definições" initial={{ opacity: 0, y: 14, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }} transition={{ type: 'spring', stiffness: 420, damping: 34 }} onPointerDown={(e) => e.stopPropagation()}>
            <nav aria-label="Secções">
              <h2>Definições</h2>
              {TABS.map((t) => (
                <button key={t.id} data-on={tab === t.id} onClick={() => openSettings(t.id)}>
                  <t.icon size={16} /> {t.label}
                  {tab === t.id && <Check size={14} className="nav-check" />}
                </button>
              ))}
            </nav>
            <section>
              <button className="btn icon ghost set-x" onClick={close} aria-label="Fechar" autoFocus>
                <X size={16} />
              </button>
              <h3>{TABS.find((t) => t.id === tab)!.label}</h3>
              <Panel tab={tab} />
            </section>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
