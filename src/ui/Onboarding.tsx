import { ArrowRight, Check, Disc3, Layers, Monitor, Repeat, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import logo from '../assets/logo.png';
import type { Look } from '../engine/looks';
import { frameScene, defaultMotion } from '../engine/motion';
import { GOALS, goalInfo, looksFor, type Goal } from '../engine/onboarding-plan';
import { TYPES } from '../engine/registry';
import { renderer } from '../render/client';
import { screenSize } from '../lib/sizes';
import { useLibrary } from '../state/library';
import { useOnboarding } from '../state/onboarding';
import { useSettings } from '../state/settings';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';
import { BrandWordmark } from './Brand';
import { lookThumb } from './lookThumb';
import { useDiscover } from './Discover';

/* ───────────── miniaturas dos looks (partilhadas com o cartão de hoje) ───────────── */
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
    <motion.button className="ob-look" data-on={on} onClick={onPick} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 + i * 0.04, duration: 0.25 }} aria-pressed={on}>
      <canvas ref={ref} className="thumb" data-ready={ready} aria-hidden />
      <span className="ob-look-name">{look.name}</span>
      <i className="ob-look-check">
        <Check size={13} strokeWidth={3} />
      </i>
    </motion.button>
  );
}

/* ───────────── a composição viva: o próprio motor a animar o look escolhido ───────────── */
const N = 20;
const S = 420;
function LiveArt({ look, calm }: { look: Look; calm: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    const frames: ImageBitmap[] = [];
    const m = { ...defaultMotion, amount: 0.3, liveGrain: false };
    const base = { ...look.build(), w: S, h: S, transparent: false };
    // mostra já uma imagem nítida (miniatura em cache) e depois os frames do movimento
    lookThumb(look)
      .then((bm) => {
        const c = ref.current;
        if (!live || !c || frames.length) return;
        c.width = c.height = bm.width;
        c.getContext('2d')!.drawImage(bm, 0, 0);
      })
      .catch(() => {});
    (async () => {
      for (let i = 0; i < (calm ? 1 : N) && live; i++) {
        try {
          const bm = await renderer.bitmap(frameScene(base, i, N, m), S, S, { skipDither: true }).promise;
          if (!live) return bm.close();
          frames.push(bm);
        } catch {
          return;
        }
      }
    })();
    let raf = 0;
    const t0 = performance.now();
    const draw = (now: number) => {
      const c = ref.current;
      if (c && frames.length) {
        if (c.width !== S) c.width = c.height = S;
        const g = c.getContext('2d')!;
        const full = frames.length === N;
        const f = full ? (((now - t0) / 7000) % 1) * N : 0;
        const a = Math.floor(f) % frames.length;
        const k = f - Math.floor(f);
        g.globalAlpha = 1;
        g.drawImage(frames[a], 0, 0);
        if (full && k > 0.002) {
          g.globalAlpha = k;
          g.drawImage(frames[(a + 1) % N], 0, 0);
          g.globalAlpha = 1;
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      live = false;
      cancelAnimationFrame(raf);
      frames.forEach((b) => b.close());
    };
  }, [look, calm]);
  return <canvas ref={ref} className="ob-canvas" aria-hidden />;
}

/* ───────────── a abertura: três passos, uma intenção ───────────── */
const ICON = { cover: Disc3, wall: Monitor, tex: Layers, loop: Repeat } as const;
const sizeOf = (g: Goal) => {
  const z = goalInfo(g).size;
  return z === 'screen' ? { w: screenSize()?.w ?? 1920, h: screenSize()?.h ?? 1080 } : z;
};
const LAST = 2;

function Welcome() {
  const [i, setI] = useState(0);
  const [goal, setGoal] = useState<Goal>('tex');
  const looks = useMemo(() => looksFor(goal), [goal]);
  const [pick, setPick] = useState<string>(() => looksFor('tex')[0].id);
  const look = looks.find((l) => l.id === pick) ?? looks[0];
  const name = useSettings((s) => s.name);
  const calm = useSettings((s) => s.motion === 'reduce') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finish = useOnboarding((s) => s.finish);
  const begin = useOnboarding((s) => s.begin);

  const choose = (g: Goal) => {
    setGoal(g);
    setPick(looksFor(g)[0].id);
    setI(2);
  };
  const open = () => {
    const cur = useStore.getState().scene;
    const z = sizeOf(goal);
    useStore.getState().load({ ...look.build(), w: Math.min(8192, z.w), h: Math.min(8192, z.h), transparent: cur.transparent });
    useUI.getState().setFit();
    useUI.getState().setInspTab('camada');
    begin(goal);
  };
  const next = () => setI((n) => Math.min(LAST, n + 1));
  const back = () => setI((n) => Math.max(0, n - 1));

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      if (e.key === 'ArrowLeft') back();
      if (e.key === 'Enter') (i === LAST ? open : i === 0 ? next : () => {})();
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  });

  const slide = { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -8 }, transition: { duration: 0.18 } };
  return (
    <motion.div className="scrim ob-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="ob" role="dialog" aria-modal="true" aria-label="Bem-vindo ao Halation" initial={{ y: 24, scale: 0.97, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: 12, opacity: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 32 }}>
        <aside className="ob-art">
          <LiveArt look={look} calm={calm} />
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
                  <h1 className="ob-title">Luz de película, no teu ecrã.</h1>
                  <p className="ob-sub">Texturas, capas e loops. Tudo offline.</p>
                  <input className="ob-name" value={name} maxLength={40} placeholder="Como te chamamos? (opcional)" aria-label="O teu nome" onChange={(e) => useSettings.getState().set({ name: e.target.value })} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') next(); }} />
                  <div className="ob-by">
                    <span>por</span>
                    <BrandWordmark h={20} />
                  </div>
                </motion.div>
              )}
              {i === 1 && (
                <motion.div key="1" {...slide}>
                  <h2 className="ob-h">O que vais criar?</h2>
                  <div className="ob-intents" role="group" aria-label="Objetivo">
                    {GOALS.map((g) => {
                      const Ico = ICON[g.id];
                      const z = sizeOf(g.id);
                      return (
                        <button key={g.id} data-on={goal === g.id} onClick={() => choose(g.id)} onPointerEnter={() => { setGoal(g.id); setPick(looksFor(g.id)[0].id); }}>
                          <Ico size={20} />
                          <b>{g.label}</b>
                          <span>{g.blurb}</span>
                          <small className="tnum">{g.id === 'loop' ? `${z.w}×${z.h} · vídeo` : `${z.w}×${z.h}`}</small>
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
              {i === 2 && (
                <motion.div key="2" {...slide}>
                  <h2 className="ob-h">Escolhe a primeira luz</h2>
                  <div className="ob-looks">
                    {looks.map((l, n) => (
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
              <button className="btn solid" onClick={open} autoFocus>
                Abrir no estúdio <ArrowRight size={15} />
              </button>
            ) : i === 0 ? (
              <button className="btn solid" onClick={next} autoFocus>
                Começar <ArrowRight size={15} />
              </button>
            ) : null}
          </div>
        </section>
      </motion.div>
    </motion.div>
  );
}

/* ───────────── o gesto guiado: um passo para fazer dele teu, outro para exportar ───────────── */
type Place = 'left' | 'below';
interface Step {
  target: string;
  place: Place;
  title: string;
  body: string;
  task: string;
  /** o último passo: cumprir → celebração */
  final?: boolean;
  setup?: () => void;
  watch: (advance: () => void) => () => void;
}

const snapLayers = () => JSON.stringify(useStore.getState().scene.layers.map((l) => [l.id, l.p, l.opacity, l.blur, l.blend, l.colors]));

function exportStep(goal: Goal): Step {
  const info = goalInfo(goal);
  return {
    target: '.toolbar .split',
    place: 'below',
    title: goal === 'loop' ? 'Exporta o loop' : `Exporta o teu ${goal === 'tex' ? 'PSD' : 'PNG'}`,
    body: goal === 'loop' ? 'Em Exportar › Movimento. O loop fecha sem soluço, em MP4, GIF ou WebM.' : goal === 'tex' ? 'Em Exportar › Photoshop, cada camada fica separada. Ou PNG, se preferires.' : `Em qualidade total, com o tamanho de ${sizeOf(goal).w}×${sizeOf(goal).h}.`,
    task: `Exporta (${info.output})`,
    final: true,
    watch: (advance) => {
      const t = useUI.getState().exportDoneAt;
      return useUI.subscribe((s) => {
        if (s.exportDoneAt !== t) advance();
      });
    },
  };
}

export function stepsFor(goal: Goal): Step[] {
  if (goal === 'loop')
    return [
      {
        target: '.insp-tabs button:nth-child(2)',
        place: 'left',
        title: 'Põe-no a mexer',
        body: 'No separador Movimento, cada camada tem a sua onda e a sua fase.',
        task: 'Abre o Movimento',
        setup: () => useUI.getState().setInspTab('camada'),
        watch: (advance) => useUI.subscribe((s) => void (s.inspTab === 'movimento' && advance())),
      },
      exportStep(goal),
    ];
  return [
    {
      target: '.inspector',
      place: 'left',
      title: 'Faz dele teu',
      body: 'Move um dos sliders de cima: são os que mais mudam o resultado. Ctrl+Z desfaz, e R compõe outra cena.',
      task: 'Move um slider',
      setup: () => {
        const st = useStore.getState();
        const L = st.scene.layers;
        const pick = L.find((l) => !TYPES[l.type].post && l.type !== 'gradient' && l.type !== 'grain') ?? L[0];
        if (pick) st.select(pick.id);
      },
      watch: (advance) => {
        const base = snapLayers();
        return useStore.subscribe(() => {
          if (snapLayers() !== base) advance();
        });
      },
    },
    exportStep(goal),
  ];
}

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

function place(p: Place, r: DOMRect | null, h: number) {
  const vw = innerWidth;
  const vh = innerHeight;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  if (!r) return { left: (vw - W) / 2, top: (vh - h) / 2 };
  if (p === 'left') return { left: Math.max(12, r.left - W - 18), top: clamp(r.top + 24, 64, vh - h - 40) };
  return { left: clamp(r.right - W, 12, vw - W - 12), top: r.bottom + 16 };
}

function Coach() {
  const step = useOnboarding((s) => s.step);
  const goal = useOnboarding((s) => s.goal) ?? 'tex';
  const setStep = useOnboarding((s) => s.setStep);
  const finish = useOnboarding((s) => s.finish);
  const steps = useMemo(() => stepsFor(goal), [goal]);
  const S = steps[Math.min(step, steps.length - 1)];
  const rect = useRect(S.target);
  const [ok, setOk] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(190);

  const done = () => {
    const o = useOnboarding.getState();
    if (S.final) {
      o.stamp('tExport');
      o.celebrate();
    } else if (step + 1 < steps.length) {
      o.stamp('tGesture');
      o.setStep(step + 1);
    } else o.finish();
  };

  useLayoutEffect(() => {
    if (cardRef.current) setH(cardRef.current.offsetHeight);
  }, [step, ok]);

  useEffect(() => {
    setOk(false);
    S.setup?.();
    let timer: ReturnType<typeof setTimeout>;
    const off = S.watch(() => {
      setOk(true);
      timer = setTimeout(() => useOnboarding.getState().step === step && done(), 900);
    });
    return () => {
      off();
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && finish();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [finish]);

  const pos = place(S.place, rect, h);
  return (
    <div className="tour" aria-live="polite">
      {rect && <motion.div className="spot" data-ok={ok} initial={false} animate={{ left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }} transition={{ type: 'spring', stiffness: 300, damping: 34 }} />}
      <motion.div ref={cardRef} className="tip" role="dialog" aria-label={S.title} initial={false} animate={{ left: pos.left, top: pos.top }} transition={{ type: 'spring', stiffness: 300, damping: 34 }} style={{ width: W }}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={step} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4, transition: { duration: 0.08 } }} transition={{ duration: 0.18 }}>
            <div className="tip-top">
              <span className="tip-count tnum">
                {step + 1} / {steps.length}
              </span>
              <button className="btn ghost xs" onClick={finish}>
                Saltar guia
              </button>
            </div>
            <h3>{S.title}</h3>
            <p>{S.body}</p>
            <div className="task" data-ok={ok}>
              <i>{ok ? <Check size={12} strokeWidth={3} /> : null}</i>
              <span>{ok ? 'Boa!' : S.task}</span>
            </div>
          </motion.div>
        </AnimatePresence>
        {!ok && (
          <div className="tip-foot">
            <span className="sp" />
            <button className="btn ghost sm" onClick={() => (S.final ? finish() : done())}>
              {S.final ? 'Agora não' : 'Saltar passo'}
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
}

/* ───────────── a celebração do primeiro export (já inclui dar-lhe nome) ───────────── */
const SPARKS = Array.from({ length: 22 }, (_, i) => ({ a: (i / 22) * 360 + (i % 3) * 7, d: 70 + (i % 4) * 26, s: 5 + (i % 3) * 3, c: i % 4 }));
const fmt = (ms: number) => {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
};

function Celebrate() {
  const goal = useOnboarding((s) => s.goal);
  const t0 = useOnboarding((s) => s.t0);
  const tExport = useOnboarding((s) => s.tExport);
  const finish = useOnboarding((s) => s.finish);
  const info = goalInfo(goal);
  const noun = goal === 'loop' ? 'o teu primeiro loop' : goal === 'cover' ? 'a tua primeira capa' : goal === 'wall' ? 'o teu primeiro wallpaper' : 'a tua primeira textura';
  const suggestion = useMemo(() => `${info.label} de ${new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'long' }).format(new Date())}`, [info.label]);
  const [val, setVal] = useState('');
  const took = t0 && tExport > t0 ? fmt(tExport - t0) : '';

  const close = () => {
    finish();
    setTimeout(() => useDiscover.getState().setOpen(true), 350);
  };
  const save = () => {
    const name = (val.trim() || suggestion).slice(0, 60);
    useStore.getState().setProjectName(name);
    const saved = useLibrary.getState().saveLook(useStore.getState().scene, name);
    useStore.getState().toast('success', `“${saved}” guardado na biblioteca`);
    close();
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <motion.div className="scrim ob-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="cele" role="dialog" aria-modal="true" aria-label="Primeiro export" initial={{ y: 24, scale: 0.95, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: 10, opacity: 0 }} transition={{ type: 'spring', stiffness: 360, damping: 26 }}>
        <div className="ob-burst" aria-hidden>
          {SPARKS.map((p, i) => (
            <i key={i} data-c={p.c} style={{ ['--a' as string]: `${p.a}deg`, ['--d' as string]: `${p.d}px`, width: p.s, height: p.s }} />
          ))}
        </div>
        <span className="cele-badge" aria-hidden>
          <Check size={26} strokeWidth={3} />
        </span>
        <h2>Fizeste {noun}.</h2>
        <p>{took ? `Do primeiro clique ao ficheiro: ${took}. ` : ''}Dá-lhe um nome e guardamos o look na biblioteca.</p>
        <input value={val} maxLength={60} placeholder={suggestion} aria-label="Nome da criação" autoFocus onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') save(); }} />
        <div className="cele-act">
          <button className="btn ghost" onClick={close}>
            Agora não
          </button>
          <button className="btn solid" onClick={save}>
            Guardar
          </button>
        </div>
        <small>Depois mostramos-te o que mais há para descobrir.</small>
      </motion.div>
    </motion.div>
  );
}

export function Onboarding() {
  const mode = useOnboarding((s) => s.mode);
  return (
    <>
      <AnimatePresence>{mode === 'welcome' && <Welcome key="w" />}</AnimatePresence>
      {mode === 'coach' && <Coach />}
      <AnimatePresence>{mode === 'celebrate' && <Celebrate key="c" />}</AnimatePresence>
    </>
  );
}
