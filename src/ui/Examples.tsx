import { ArrowUpRight, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { LOOKS } from '../engine/looks';
import { renderer } from '../render/client';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';

/** Exemplos reais: o fundo vem do Halation; o texto é o que farias no Photoshop (aqui só para mostrar o conjunto). */
type Ex = {
  id: string;
  cat: string;
  title: string;
  why: string;
  look: string;
  w: number;
  h: number;
  ink: string;
  over: { t: string; s: CSSProperties; serif?: boolean }[];
};
const CATS = [
  ['all', 'Tudo'],
  ['eventos', 'Eventos'],
  ['conteudo', 'Conteúdo'],
  ['musica', 'Música'],
  ['perfil', 'Perfil e portfólio'],
  ['arte', 'Arte e print'],
] as const;

const EXAMPLES: Ex[] = [
  {
    id: 'story', cat: 'eventos', title: 'Story de evento', why: 'Fundo de 1080×1920 com halftone. Pontos e grão aguentam texto grande.',
    look: 'halftone', w: 1080, h: 1920, ink: '#f5f1e8',
    over: [
      { t: 'Lubango · Sex 12.12', s: { left: '6%', top: '5%', fontSize: '3.4cqw', fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase' } },
      { t: 'ÚLTIMA SEXTA', s: { left: '5%', top: '30%', width: '70%', fontSize: '24cqw', lineHeight: 0.84, letterSpacing: '-.06em', fontWeight: 800, color: '#0b0b0b' } },
      { t: 'do ano.', s: { left: '6%', bottom: '10%', fontSize: '10cqw', lineHeight: 1 }, serif: true },
    ],
  },
  {
    id: 'single', cat: 'musica', title: 'Capa de single', why: 'Quadrado 3000×3000 sem pagar por stock. O grão dá carácter.',
    look: 'aurora', w: 3000, h: 3000, ink: '#eafff6',
    over: [
      { t: 'Noite', s: { left: '6%', bottom: '24%', fontSize: '18cqw', lineHeight: 0.85, letterSpacing: '-.06em', fontWeight: 800 } },
      { t: 'longa', s: { left: '6%', bottom: '6%', fontSize: '18cqw', lineHeight: 0.85 }, serif: true },
    ],
  },
  {
    id: 'thumb', cat: 'conteudo', title: 'Thumbnail', why: 'Cor forte lê-se pequena. Chrome líquido destaca-se no feed.',
    look: 'chrome', w: 1920, h: 1080, ink: '#fff',
    over: [{ t: 'FIZ ISTO SEM NET', s: { left: '5%', top: '8%', width: '70%', fontSize: '14cqw', lineHeight: 0.84, letterSpacing: '-.06em', fontWeight: 800 } }],
  },
  {
    id: 'banner', cat: 'perfil', title: 'Banner de perfil', why: 'Faixa larga para LinkedIn, X ou YouTube, com zona livre para o texto.',
    look: 'aurora', w: 3168, h: 792, ink: '#f2fff9',
    over: [
      { t: 'Design e software.', s: { right: '4%', top: '28%', fontSize: '6cqw', letterSpacing: '-.04em', fontWeight: 800 } },
      { t: 'feito com intenção', s: { right: '4%', top: '58%', fontSize: '3.6cqw' }, serif: true },
    ],
  },
  {
    id: 'poster', cat: 'arte', title: 'Poster tipográfico', why: 'Letras gigantes com a fita Möbius (PNG transparente) por cima. Máscara no Photoshop.',
    look: 'mobius', w: 4000, h: 5000, ink: '#ff6a2b',
    over: [{ t: 'MÖBIUS', s: { left: '3%', top: '40%', fontSize: '26cqw', letterSpacing: '-.07em', fontWeight: 800, lineHeight: 0.8, opacity: 0.92 } }],
  },
  {
    id: 'slide', cat: 'perfil', title: 'Capa de slides', why: 'Título 16:9 para apresentações. Com mármore vivo, usa texto grande e branco.',
    look: 'marble', w: 1920, h: 1080, ink: '#fff',
    over: [
      { t: 'Sistemas distribuídos', s: { left: '6%', bottom: '24%', fontSize: '8cqw', lineHeight: 0.9, letterSpacing: '-.05em', fontWeight: 800 } },
      { t: 'seminário · semana 3', s: { left: '6%', bottom: '10%', fontSize: '3.6cqw' }, serif: true },
    ],
  },
  {
    id: 'flyer', cat: 'eventos', title: 'Flyer experimental', why: 'Blend "diferença" entre texto e textura: a cor do texto muda com o fundo.',
    look: 'chrome', w: 2160, h: 2700, ink: '#fff',
    over: [
      { t: 'LÍQUIDO', s: { left: '2%', top: '38%', fontSize: '22cqw', letterSpacing: '-.07em', fontWeight: 800, mixBlendMode: 'difference' } },
      { t: 'formas que nunca param', s: { left: '8%', top: '12%', fontSize: '7cqw', transform: 'rotate(-5deg)' }, serif: true },
    ],
  },
  {
    id: 'wall', cat: 'arte', title: 'Wallpaper', why: 'Sem texto nenhum. 1080×2340 para o telemóvel, ou o tamanho do teu ecrã.',
    look: 'mobius', w: 1080, h: 2340, ink: '#fff', over: [],
  },
];

function Art({ ex }: { ex: Ex }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    const look = LOOKS.find((l) => l.id === ex.look) ?? LOOKS[0];
    const k = 520 / Math.max(ex.w, ex.h);
    const w = Math.max(64, Math.round(ex.w * k));
    const h = Math.max(64, Math.round(ex.h * k));
    renderer
      .bitmap({ ...look.build(), w, h, transparent: false }, w, h)
      .promise.then((bm) => {
        const c = ref.current;
        if (!live || !c) return;
        c.width = w;
        c.height = h;
        c.getContext('2d')!.drawImage(bm, 0, 0);
        c.dataset.ready = '1';
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [ex]);
  return <canvas ref={ref} className="ex-canvas" aria-hidden />;
}

function Card({ ex, onUse }: { ex: Ex; onUse: () => void }) {
  return (
    <motion.article layout initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ type: 'spring', stiffness: 380, damping: 32 }} className="ex-card">
      <div className="ex-art" style={{ aspectRatio: `${ex.w} / ${ex.h}`, color: ex.ink }}>
        <Art ex={ex} />
        {ex.over.map((o, i) => (
          <span key={i} className={o.serif ? 'ex-t serif' : 'ex-t'} style={{ position: 'absolute', ...o.s }}>
            {o.t}
          </span>
        ))}
      </div>
      <div className="ex-meta">
        <div>
          <h3>{ex.title}</h3>
          <p>{ex.why}</p>
          <small>
            {ex.w}×{ex.h}
          </small>
        </div>
        <button className="btn solid sm" onClick={onUse}>
          Usar este fundo <ArrowUpRight size={14} />
        </button>
      </div>
    </motion.article>
  );
}

export function Examples() {
  const open = useUI((s) => s.examplesOpen);
  const close = useUI((s) => s.closeExamples);
  const [cat, setCat] = useState<(typeof CATS)[number][0]>('all');
  const load = useStore((s) => s.load);

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [open, close]);

  const use = (ex: Ex) => {
    const look = LOOKS.find((l) => l.id === ex.look) ?? LOOKS[0];
    const cur = useStore.getState().scene;
    load({ ...look.build(), w: Math.min(8192, ex.w), h: Math.min(8192, ex.h), transparent: cur.transparent });
    useUI.getState().setFit();
    close();
    useStore.getState().toast('success', `“${ex.title}” pronto. O texto faz-se no teu editor (Photoshop, Photocraft…).`);
  };
  const list = EXAMPLES.filter((e) => cat === 'all' || e.cat === cat);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="scrim ex-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && close()}>
          <motion.section role="dialog" aria-modal="true" aria-label="Exemplos" className="ex-sheet" initial={{ y: 40, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 24, opacity: 0 }} transition={{ type: 'spring', stiffness: 340, damping: 34 }}>
            <header className="ex-head">
              <div>
                <span className="ob-kicker">Exemplos</span>
                <h2>O que dá para fazer com isto</h2>
                <p>O fundo é da Halation. O texto é o que acrescentas depois. Escolhe um e começa já no tamanho certo.</p>
              </div>
              <button className="btn icon ghost" onClick={close} aria-label="Fechar" title="Fechar (Esc)">
                <X size={16} />
              </button>
            </header>
            <div className="ex-cats" role="tablist">
              {CATS.map(([id, label]) => (
                <button key={id} role="tab" aria-selected={cat === id} data-on={cat === id} onClick={() => setCat(id)}>
                  {label}
                </button>
              ))}
            </div>
            <div className="ex-grid">
              <div className="ex-cols">
                <AnimatePresence mode="popLayout">
                  {list.map((ex) => (
                    <Card key={ex.id} ex={ex} onUse={() => use(ex)} />
                  ))}
                </AnimatePresence>
              </div>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
