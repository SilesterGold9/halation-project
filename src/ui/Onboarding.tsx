import logo from '../assets/logo.png';
import { BrandMark, BrandWordmark } from './Brand';
import { ArrowRight, Check, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LOOKS, type Look } from '../engine/looks';
import { renderer } from '../render/client';
import { useOnboarding } from '../state/onboarding';
import { useStore } from '../state/store';
import { useSettings } from '../state/settings';
import { useUI } from '../state/ui';
import { screenSize } from '../lib/sizes';

/* ───────────── miniaturas dos looks (fila, uma de cada vez) ───────────── */
const SIZE = 320;
const cache = new Map<string, Promise<ImageBitmap>>();
let chain: Promise<unknown> = Promise.resolve();
function lookThumb(look: Look) {
  let p = cache.get(look.id);
  if (!p) {
    p = new Promise<ImageBitmap>((resolve, reject) => {
      chain = chain.then(async () => {
        try {
          const s = { ...look.build(), w: SIZE, h: SIZE, transparent: false };
          resolve(await renderer.bitmap(s, SIZE, SIZE).promise);
        } catch (e) {
          cache.delete(look.id);
          reject(e);
        }
      });
    });
    cache.set(look.id, p);
  }
  return p;
}

function LookCard({ look, on, onPick, i }: { look: Look; on: boolean; onPick: () => void; i: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    lookThumb(look)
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
  }, [look]);
  return (
    <motion.button
      className="ob-look"
      data-on={on}
      onClick={onPick}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.12 + i * 0.04, duration: 0.25 }}
      aria-pressed={on}
    >
      <canvas ref={ref} className="thumb" data-ready={ready} aria-hidden />
      <span className="ob-look-name">{look.name}</span>
      <i className="ob-look-check">
        <Check size={13} strokeWidth={3} />
      </i>
    </motion.button>
  );
}

/* ───────────── boas-vindas (cartões, no formato do modal de novidades) ───────────── */
const GOALS: { id: string; label: string; size: () => { w: number; h: number } }[] = [
  { id: 'tex', label: 'Textura para Photoshop', size: () => ({ w: 2048, h: 2048 }) },
  { id: 'wall', label: 'Wallpaper', size: () => ({ w: screenSize()?.w ?? 1920, h: screenSize()?.h ?? 1080 }) },
  { id: 'cover', label: 'Capa de álbum', size: () => ({ w: 3000, h: 3000 }) },
  { id: 'story', label: 'Stories', size: () => ({ w: 1080, h: 1920 }) },
];

function PickArt({ lookId }: { lookId: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    const look = LOOKS.find((l) => l.id === lookId) ?? LOOKS[0];
    const draw = (bm: ImageBitmap) => {
      const c = ref.current;
      if (!live || !c) return;
      c.width = bm.width;
      c.height = bm.height;
      c.getContext('2d')!.drawImage(bm, 0, 0);
    };
    lookThumb(look).then(draw).catch(() => {}); // instantâneo (miniatura em cache) …
    const N = 720; // … e depois a versão nítida
    renderer
      .bitmap({ ...look.build(), w: N, h: N, transparent: false }, N, N)
      .promise.then(draw)
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [lookId]);
  return <canvas ref={ref} className="ob-canvas" aria-hidden />;
}

const LAST = 2;

function Welcome() {
  const [i, setI] = useState(0);
  const [pick, setPick] = useState(LOOKS[0].id);
  const [goal, setGoal] = useState('tex');
  const name = useSettings((s) => s.name);
  const setName = (v: string) => useSettings.getState().set({ name: v });
  const finish = useOnboarding((s) => s.finish);
  const startTour = useOnboarding((s) => s.startTour);
  const load = useStore((s) => s.load);

  const apply = () => {
    const look = LOOKS.find((l) => l.id === pick)!;
    const cur = useStore.getState().scene;
    const g = GOALS.find((x) => x.id === goal)!.size();
    load({ ...look.build(), w: Math.min(8192, g.w), h: Math.min(8192, g.h), transparent: cur.transparent });
    useUI.getState().setFit();
  };
  const go = (tour: boolean) => () => {
    apply();
    tour ? startTour() : finish();
  };
  const next = () => setI((n) => Math.min(LAST, n + 1));
  const back = () => setI((n) => Math.max(0, n - 1));

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      if (e.key === 'ArrowLeft') back();
      if (e.key === 'ArrowRight' || e.key === 'Enter') (i === LAST ? go(true) : next)();
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  });

  const slide = { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -8 }, transition: { duration: 0.18 } };
  return (
    <motion.div className="scrim ob-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="ob" role="dialog" aria-modal="true" aria-label="Bem-vindo ao Halation" initial={{ y: 24, scale: 0.97, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: 12, opacity: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 32 }}>
        <aside className="ob-art">
          <PickArt lookId={pick} />
          <div className="ob-art-brand">
            <img src={logo} alt="" aria-hidden />
            <span className="wordmark">Halation</span>
          </div>
        </aside>
        <section className="ob-main">
          <div className="ob-steps" aria-hidden>
            {[0, 1, 2].map((n) => (
              <i key={n} data-on={n <= i} />
            ))}
          </div>
          <button className="btn icon ghost ob-x" aria-label="Saltar" title="Saltar (Esc)" onClick={finish}>
            <X size={16} />
          </button>
          <div className="ob-body">
            <AnimatePresence mode="wait" initial={false}>
              {i === 0 && (
                <motion.div key="0" {...slide}>
                  <span className="ob-kicker">Bem-vindo</span>
                  <h1 className="ob-title">Texturas com luz de película.</h1>
                  <p className="ob-sub">PNG transparente, offline.</p>
                  <input className="ob-name" value={name} maxLength={40} placeholder="Como te chamamos? (opcional)" aria-label="O teu nome" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') next(); }} />
                  <div className="ob-by">
                    <span>por</span>
                    <BrandWordmark h={20} />
                  </div>
                </motion.div>
              )}
              {i === 1 && (
                <motion.div key="1" {...slide}>
                  <h2 className="ob-h">Para quê?</h2>
                  <div className="ob-goals" role="radiogroup" aria-label="Objetivo">
                    {GOALS.map((g) => {
                      const z = g.size();
                      return (
                        <button key={g.id} role="radio" aria-checked={goal === g.id} data-on={goal === g.id} onClick={() => setGoal(g.id)}>
                          {g.label}
                          <small className="tnum">
                            {z.w}×{z.h}
                          </small>
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
              {i === 2 && (
                <motion.div key="2" {...slide}>
                  <h2 className="ob-h">Começa por aqui</h2>
                  <div className="ob-looks">
                    {LOOKS.map((l, n) => (
                      <LookCard key={l.id} look={l} i={n} on={pick === l.id} onPick={() => setPick(l.id)} />
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className="ob-foot">
            {i === 0 ? (
              <button className="btn ghost" onClick={finish}>
                Saltar
              </button>
            ) : (
              <button className="btn ghost" onClick={back}>
                Voltar
              </button>
            )}
            <span className="sp" />
            {i === LAST ? (
              <>
                <button className="btn sub" onClick={go(false)}>
                  Explorar
                </button>
                <button className="btn solid" onClick={go(true)} autoFocus>
                  Tour rápido <ArrowRight size={15} />
                </button>
              </>
            ) : (
              <button className="btn solid" onClick={next} autoFocus>
                {i === 0 ? 'Começar' : 'Seguinte'} <ArrowRight size={15} />
              </button>
            )}
          </div>
        </section>
      </motion.div>
    </motion.div>
  );
}

/* ───────────── tour guiado ───────────── */
type Place = 'right' | 'left' | 'below' | 'center' | 'add';
interface Step {
  target?: string;
  place: Place;
  dim?: boolean;
  /** último passo: despedida em cartão, com a assinatura */
  end?: boolean;
  title: string;
  body: string;
  /** Texto do desafio: o passo avança sozinho quando o utilizador faz isto. */
  task?: string;
  setup?: () => void;
  /** Devolve uma função de limpeza; chama advance() quando o utilizador cumprir o desafio. */
  watch?: (advance: () => void) => () => void;
}

const sel = () => useStore.getState().scene.layers;

const STEPS: Step[] = [
  {
    target: '.stage',
    place: 'center',
    dim: true,
    title: 'A tua tela',
    body: 'Zoom com a roda do rato. O que vês é o que exportas.',
  },
  {
    target: '.rail .layer-list',
    place: 'right',
    dim: true,
    title: 'Camadas',
    body: 'A de cima fica por cima. Arrasta para reordenar.',
  },
  {
    target: '.rail .panel-head .btn.solid',
    place: 'add',
    title: 'Adiciona uma camada',
    body: 'Escolhe um tipo.',
    task: 'Carrega em “Camada”',
    watch: (advance) => {
      const n = sel().length;
      return useStore.subscribe((s) => {
        if (s.scene.layers.length > n) advance();
      });
    },
  },
  {
    target: '.inspector',
    place: 'left',
    title: 'Afina',
    body: 'Mexe nos sliders. Ctrl+Z desfaz.',
    task: 'Mexe num slider',
    setup: () => {
      const l = sel();
      const st = useStore.getState();
      if (l.length && !l.some((x) => x.id === st.selectedId)) st.select(l[l.length - 1].id);
    },
    watch: (advance) => {
      const snap = () => {
        const st = useStore.getState();
        const l = st.scene.layers.find((x) => x.id === st.selectedId);
        return l ? JSON.stringify([l.p, l.opacity, l.blur, l.blend]) : '';
      };
      const base = snap();
      return useStore.subscribe(() => {
        if (snap() !== base) advance();
      });
    },
  },
  {
    target: '.palettes',
    place: 'right',
    title: 'Cores',
    body: 'Uma paleta pinta todas as camadas.',
    task: 'Carrega numa paleta',
    watch: (advance) => {
      const snap = () => JSON.stringify(sel().map((l) => l.colors));
      const base = snap();
      return useStore.subscribe(() => {
        if (snap() !== base) advance();
      });
    },
  },
  {
    target: '.toolbar .dice',
    place: 'below',
    title: 'Sem ideias?',
    body: 'Compõe uma cena nova. Atalho: R.',
    task: 'Carrega em “Surpreende-me”',
    watch: (advance) => {
      const first = sel()[0]?.id;
      return useStore.subscribe((s) => {
        if (s.scene.layers[0]?.id !== first) advance();
      });
    },
  },
  {
    target: '[data-tour="size"]',
    place: 'below',
    dim: true,
    title: 'Tamanho e fundo',
    body: 'Transparente deixa o PNG sem fundo.',
  },
  {
    target: '.toolbar .split',
    place: 'below',
    title: 'Exporta',
    body: 'PNG em qualidade total.',
    task: 'Carrega em “Exportar PNG”',
    watch: (advance) => {
      const t = useUI.getState().exportDoneAt;
      return useUI.subscribe((s) => {
        if (s.exportDoneAt !== t) advance();
      });
    },
  },
  {
    place: 'center',
    dim: true,
    end: true,
    title: 'Já sabes o essencial',
    body: '',
  },
];

const W = 340;
const PAD = 7;

function useRect(selector?: string) {
  const [r, setR] = useState<DOMRect | null>(null);
  useLayoutEffect(() => {
    if (!selector) return setR(null);
    const read = () => {
      const el = document.querySelector(selector);
      const n = el ? el.getBoundingClientRect() : null;
      setR((p) => (n && p && n.x === p.x && n.y === p.y && n.width === p.width && n.height === p.height ? p : n));
    };
    read();
    const t = setInterval(read, 120);
    addEventListener('resize', read);
    return () => {
      clearInterval(t);
      removeEventListener('resize', read);
    };
  }, [selector]);
  return r;
}

function place(p: Place, r: DOMRect | null, h: number, addOpen = false) {
  const vw = innerWidth;
  const vh = innerHeight;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  if (p === 'center' || !r) return { left: (vw - W) / 2, top: (vh - h) / 2 - 20 };
  if (p === 'add') {
    // menu fechado: o cartão fica colado ao botão; aberto: logo à direita do menu (372px)
    const left = addOpen ? r.left + 372 + 16 : r.right + 16;
    return { left: clamp(left, 12, vw - W - 12), top: clamp(addOpen ? r.bottom + 8 : r.top - 4, 64, vh - h - 40) };
  }
  if (p === 'right') return { left: Math.min(r.right + 18, vw - W - 12), top: clamp(r.top + 8, 64, vh - h - 40) };
  if (p === 'left') return { left: Math.max(12, r.left - W - 18), top: clamp(r.top + 24, 64, vh - h - 40) };
  return { left: clamp(r.right - W, 12, vw - W - 12), top: r.bottom + 16 };
}

function Farewell({ back, done }: { back: () => void; done: () => void }) {
  const name = useSettings((s) => s.name.trim());
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Enter' && done();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [done]);
  return (
    <motion.div className="scrim ob-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <motion.div className="ob ob-small" role="dialog" aria-modal="true" aria-label="Fim do tour" initial={{ y: 24, scale: 0.97, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 32 }}>
        <aside className="ob-art ob-gold">
          <BrandMark h={96} />
        </aside>
        <section className="ob-main">
          <div className="ob-body">
            <h2 className="ob-title">Já sabes o essencial{name ? `, ${name}` : ''}.</h2>
            <ul className="ob-tips">
              <li>
                <kbd>Ctrl</kbd> <kbd>S</kbd> guarda o projeto
              </li>
              <li>
                <kbd>?</kbd> mostra os atalhos
              </li>
              <li>
                Rever este tour: <b>Tour</b>, em baixo à direita
              </li>
            </ul>
          </div>
          <div className="ob-foot">
            <button className="btn ghost" onClick={back}>
              Voltar
            </button>
            <span className="sp" />
            <button className="btn sub" onClick={() => { done(); useUI.getState().openExamples(); }}>
              Ver exemplos
            </button>
            <button className="btn solid" onClick={done} autoFocus>
              Concluir
            </button>
          </div>
          <p className="ob-made">Feito por Silvestre Dourado</p>
        </section>
      </motion.div>
    </motion.div>
  );
}

function Tour() {
  const step = useOnboarding((s) => s.step);
  const setStep = useOnboarding((s) => s.setStep);
  const finish = useOnboarding((s) => s.finish);
  const S = STEPS[step];
  const last = step === STEPS.length - 1;
  const rect = useRect(S.target);
  const addOpen = useUI((s) => s.addOpen);
  const [ok, setOk] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(220);
  const next = () => (last ? finish() : setStep(step + 1));

  useLayoutEffect(() => {
    if (cardRef.current) setH(cardRef.current.offsetHeight);
  }, [step, ok]);

  useEffect(() => {
    setOk(false);
    S.setup?.();
    let timer: ReturnType<typeof setTimeout>;
    const off = S.watch?.(() => {
      setOk(true);
      timer = setTimeout(() => useOnboarding.getState().step === step && next(), 900);
    });
    return () => {
      off?.();
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [finish]);

  if (S.end) return <Farewell back={() => setStep(step - 1)} done={finish} />;

  const pos = place(S.place, rect, h, addOpen);
  const showSpot = !!(S.target && rect);

  return (
    <div className="tour" aria-live="polite">
      {showSpot ? (
        <motion.div
          className="spot"
          data-dim={!!S.dim}
          data-ok={ok}
          initial={false}
          animate={{ left: rect!.left - PAD, top: rect!.top - PAD, width: rect!.width + PAD * 2, height: rect!.height + PAD * 2 }}
          transition={{ type: 'spring', stiffness: 300, damping: 34 }}
        />
      ) : (
        S.dim && <div className="tour-dim" />
      )}
      <motion.div
        ref={cardRef}
        className="tip"
        role="dialog"
        aria-label={S.title}
        initial={false}
        animate={{ left: pos.left, top: pos.top }}
        transition={{ type: 'spring', stiffness: 300, damping: 34 }}
        style={{ width: W }}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4, transition: { duration: 0.08 } }}
            transition={{ duration: 0.18 }}
          >
            <div className="tip-top">
              <span className="tip-count tnum">
                {step + 1} / {STEPS.length}
              </span>
              <button className="btn ghost xs" onClick={finish}>
                Terminar tour
              </button>
            </div>
            <h3>{S.title}</h3>
            <p>{S.body}</p>
            {S.task && (
              <div className="task" data-ok={ok}>
                <i>{ok ? <Check size={12} strokeWidth={3} /> : null}</i>
                <span>{ok ? 'Boa!' : S.task}</span>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
        <div className="tip-foot">
          <div className="dots" aria-hidden>
            {STEPS.map((_, i) => (
              <i key={i} data-on={i === step} data-past={i < step} />
            ))}
          </div>
          <span className="sp" />
          {step > 0 && (
            <button className="btn ghost sm" onClick={() => setStep(step - 1)}>
              Voltar
            </button>
          )}
          <button className={`btn sm ${S.task && !ok ? 'sub' : 'solid'}`} onClick={next} autoFocus={false}>
            {last ? 'Concluir' : S.task && !ok ? 'Saltar passo' : 'Seguinte'}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

export function Onboarding() {
  const mode = useOnboarding((s) => s.mode);
  return (
    <>
      <AnimatePresence>{mode === 'welcome' && <Welcome key="w" />}</AnimatePresence>
      {mode === 'tour' && <Tour />}
    </>
  );
}
