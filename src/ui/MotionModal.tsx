import { Film, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { frameCount, frameScene } from '../engine/motion';
import type { CheckControl, RangeControl, SelectControl } from '../engine/types';
import { exportMotion, FORMATS, motionSize, videoSupported, type MotionFormat } from '../lib/motion-export';
import { renderer } from '../render/client';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';
import { SelectRow, SliderRow, SwitchRow } from './controls';

const R = (k: string, l: string, min: number, max: number, step: number, d: number, u?: string): RangeControl => ({ t: 'range', k, l, g: '', min, max, step, d, u });
const PREVIEW_FRAMES = 40;
const SIZES: [string, string][] = [['480', '480 px'], ['720', '720 px'], ['1080', '1080 px'], ['1920', '1920 px']];

export function MotionModal() {
  const open = useUI((s) => s.motionOpen);
  const close = useUI((s) => s.closeMotion);
  const m = useUI((s) => s.motion);
  const setMotion = useUI((s) => s.setMotion);
  const scene = useStore((s) => s.scene);
  const exporting = useStore((s) => s.exporting);
  const [fmt, setFmt] = useState<MotionFormat>('mp4');
  const [size, setSize] = useState('1080');
  const [ready, setReady] = useState(0);
  const cv = useRef<HTMLCanvasElement>(null);
  const frames = useRef<ImageBitmap[]>([]);

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [open, close]);

  // pré-visualização: renderiza ~40 frames pequenos ao longo do loop e repete-os
  useEffect(() => {
    if (!open) return;
    let dead = false;
    const jobs: { cancel: () => void }[] = [];
    const t = setTimeout(async () => {
      const old = frames.current;
      frames.current = [];
      old.forEach((b) => b.close());
      setReady(0);
      const { w, h } = motionSize(scene, 420);
      const fc = frameCount(m);
      const out: ImageBitmap[] = [];
      try {
        for (let i = 0; i < PREVIEW_FRAMES; i++) {
          if (dead) break;
          const j = renderer.bitmap(frameScene(scene, Math.round((i / PREVIEW_FRAMES) * fc), fc, m), w, h);
          jobs.push(j);
          out.push(await j.promise);
          setReady((i + 1) / PREVIEW_FRAMES);
          if (i === 0 && cv.current) {
            cv.current.width = w;
            cv.current.height = h;
          }
        }
      } catch {
        /* cancelado */
      }
      if (dead) out.forEach((b) => b.close());
      else frames.current = out;
    }, 350);
    return () => {
      dead = true;
      clearTimeout(t);
      jobs.forEach((j) => j.cancel());
    };
  }, [open, scene, m]);

  useEffect(() => {
    if (!open) return;
    let raf = 0,
      t0 = performance.now();
    const tick = (now: number) => {
      const fs = frames.current;
      const c = cv.current;
      if (fs.length && c) {
        const i = Math.floor(((now - t0) / 1000 / m.duration) * fs.length) % fs.length;
        const x = c.getContext('2d')!;
        if (c.width !== fs[0].width) {
          c.width = fs[0].width;
          c.height = fs[0].height;
        }
        x.clearRect(0, 0, c.width, c.height);
        x.drawImage(fs[i], 0, 0);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [open, m.duration]);

  useEffect(
    () => () => {
      frames.current.forEach((b) => b.close());
      frames.current = [];
    },
    [],
  );

  const n = frameCount(m);
  const info = FORMATS.find((f) => f.id === fmt)!;
  const noVideo = (fmt === 'mp4' || fmt === 'webm') && !videoSupported();
  const sz = motionSize(scene, +size);
  const fmtCtl: SelectControl = { t: 'select', k: 'fmt', l: 'Formato', g: '', o: FORMATS.map((f) => [f.id, f.label]), d: 'mp4' };
  const sizeCtl: SelectControl = { t: 'select', k: 'size', l: 'Tamanho (lado maior)', g: '', o: SIZES, d: '1080' };
  const grainCtl: CheckControl = { t: 'check', k: 'g', l: 'Grão vivo (muda a cada frame)', g: '', d: true };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && close()}>
          <motion.section role="dialog" aria-modal="true" aria-label="Movimento" className="mo-sheet" initial={{ y: 24, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 12, opacity: 0 }} transition={{ type: 'spring', stiffness: 360, damping: 34 }}>
            <header className="ex-head">
              <div>
                <span className="ob-kicker">Movimento</span>
                <h2>Põe isto a mexer</h2>
                <p>Os parâmetros de cada camada oscilam à volta dos valores que escolheste. O loop fecha sem salto. O texto acrescentas no teu editor de vídeo.</p>
              </div>
              <button className="btn icon ghost" onClick={close} aria-label="Fechar" title="Fechar (Esc)">
                <X size={16} />
              </button>
            </header>
            <div className="mo-body">
              <div className="mo-stage">
                <canvas ref={cv} className="mo-cv" />
                {ready < 1 && <div className="mo-prog" style={{ width: `${ready * 100}%` }} />}
              </div>
              <div className="mo-ctl">
                <SliderRow c={R('duration', 'Duração do loop', 2, 12, 1, 6, 's')} value={m.duration} onChange={(v) => setMotion({ duration: v })} />
                <SliderRow c={R('amount', 'Intensidade', 0, 1, 0.01, 0.35)} value={m.amount} onChange={(v) => setMotion({ amount: v })} />
                <SliderRow c={R('cycles', 'Ciclos por loop', 1, 3, 1, 1)} value={m.cycles} onChange={(v) => setMotion({ cycles: v as 1 | 2 | 3 })} />
                <SliderRow c={R('fps', 'Frames por segundo', 24, 60, 6, 30)} value={m.fps} onChange={(v) => setMotion({ fps: ([24, 30, 60].reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a)) as 24 | 30 | 60) })} />
                <SwitchRow c={grainCtl} value={m.liveGrain} onChange={(v) => setMotion({ liveGrain: v })} />
                <div className="mo-sep" />
                <SelectRow c={fmtCtl} value={fmt} onChange={(v) => setFmt(v as MotionFormat)} />
                <p className="mo-hint">{noVideo ? 'Este sistema não codifica vídeo. Usa GIF ou a sequência PNG.' : info.hint}</p>
                <SelectRow c={sizeCtl} value={size} onChange={setSize} />
                <div className="mo-foot">
                  <span className="tnum">
                    {sz.w} × {sz.h} · {n} frames · {m.duration}s
                  </span>
                  <button className="btn solid" disabled={!!exporting || noVideo} onClick={() => exportMotion(m, fmt, +size)}>
                    <Film size={15} /> Exportar
                  </button>
                </div>
              </div>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
