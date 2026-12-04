import { Crosshair, Film, Pause, Play } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { animatable, frameCount, frameScene, isPosKey, isSpin, layerAnimates } from '../engine/motion';
import { TYPES } from '../engine/registry';
import type { CheckControl, Layer, RangeControl, SelectControl, Wave } from '../engine/types';
import { exportMotion, FORMATS, motionSize, videoSupported, type MotionFormat } from '../lib/motion-export';
import { renderer } from '../render/client';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';
import { SelectRow, Section, SliderRow, SwitchRow } from './controls';
import { TYPE_ICONS } from './icons';

const R = (k: string, l: string, min: number, max: number, step: number, d: number, u?: string): RangeControl => ({ t: 'range', k, l, g: '', min, max, step, d, u });
const PREVIEW_FRAMES = 36;
const SIZES: [string, string][] = [['480', '480 px'], ['720', '720 px'], ['1080', '1080 px'], ['1920', '1920 px']];
const WAVES: [Wave, string][] = [
  ['sine', 'Suave (seno)'],
  ['noise', 'Orgânico (ruído)'],
  ['pingpong', 'Linear (ping-pong)'],
  ['ease', 'Cinematográfico (easing)'],
];
const SPEEDS: [string, string][] = [['1', '1×'], ['2', '2×'], ['3', '3×'], ['4', '4×']];

function Preview() {
  const scene = useStore((s) => s.scene);
  const m = useUI((s) => s.motion);
  const cv = useRef<HTMLCanvasElement>(null);
  const frames = useRef<ImageBitmap[]>([]);
  const [ready, setReady] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [pos, setPos] = useState(0);
  const posRef = useRef(0);
  const playRef = useRef(true);
  playRef.current = playing;

  useEffect(() => {
    let dead = false;
    const jobs: { cancel: () => void }[] = [];
    const t = setTimeout(async () => {
      const old = frames.current;
      frames.current = [];
      old.forEach((b) => b.close());
      setReady(0);
      const { w, h } = motionSize(scene, 300);
      const fc = frameCount(m);
      const out: ImageBitmap[] = [];
      try {
        for (let i = 0; i < PREVIEW_FRAMES; i++) {
          if (dead) break;
          const j = renderer.bitmap(frameScene(scene, Math.round((i / PREVIEW_FRAMES) * fc), fc, m), w, h, { skipDither: true });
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
  }, [scene, m]);

  useEffect(() => {
    let raf = 0,
      last = performance.now(),
      tick2 = 0;
    const tick = (now: number) => {
      const fs = frames.current;
      const c = cv.current;
      if (playRef.current) {
        posRef.current = (posRef.current + (now - last) / 1000 / m.duration) % 1;
        if (++tick2 % 4 === 0) setPos(posRef.current);
      }
      last = now;
      if (fs.length && c) {
        const i = Math.floor(posRef.current * fs.length) % fs.length;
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
  }, [m.duration]);

  useEffect(
    () => () => {
      frames.current.forEach((b) => b.close());
      frames.current = [];
    },
    [],
  );

  return (
    <div className="mp-prev">
      <div className="mo-stage mp-stage">
        <canvas ref={cv} className="mo-cv" />
        {ready < 1 && <div className="mo-prog" style={{ width: `${ready * 100}%` }} />}
      </div>
      <div className="mp-scrub">
        <button className="btn icon" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pausar' : 'Reproduzir'} title={playing ? 'Pausar' : 'Reproduzir'}>
          {playing ? <Pause size={14} /> : <Play size={14} />}
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.001}
          value={pos}
          aria-label="Posição no loop"
          onChange={(e) => {
            setPlaying(false);
            posRef.current = +e.target.value;
            setPos(+e.target.value);
          }}
        />
      </div>
    </div>
  );
}

function LayerDetail({ L }: { L: Layer }) {
  const patch = useStore((s) => s.patchMotion);
  const setParams = useStore((s) => s.setParams);
  const mo = L.mo ?? {};
  const params = useMemo(() => animatable(L), [L.type]);
  const pos = params.filter((c) => isPosKey(c.k));
  const spin = TYPES[L.type].params.some((c) => c.t === 'range' && isSpin(c));
  const pinned = (c: RangeControl) => !!mo.pin?.includes(c.k) || (!!mo.pinPos && isPosKey(c.k));
  const waveCtl: SelectControl = { t: 'select', k: 'w', l: 'Forma do movimento', g: '', o: WAVES, d: 'sine' };
  const speedCtl: SelectControl = { t: 'select', k: 's', l: 'Velocidade', g: '', o: SPEEDS, d: '1' };
  const posCtl: CheckControl = { t: 'check', k: 'pp', l: 'Fixar posição (não se desloca)', g: '', d: false };
  const spinCtl: CheckControl = { t: 'check', k: 'sp', l: 'Girar 360° (ângulos dão a volta)', g: '', d: false };
  if (!layerAnimates(L)) return <p className="mo-hint">Esta camada está parada. Liga-a para ajustar o movimento.</p>;
  return (
    <div className="mp-detail">
      <SelectRow c={waveCtl} value={mo.wave ?? 'sine'} onChange={(v) => patch(L.id, { wave: v as Wave })} />
      <SelectRow c={speedCtl} value={String(mo.speed ?? 1)} onChange={(v) => patch(L.id, { speed: +v })} />
      {L.type === 'grain' && <p className="mo-hint">O grão muda a cada frame (ver «Grão vivo» em Loop).</p>}
      <SliderRow c={R('ph', 'Fase (atraso no ciclo)', 0, 1, 0.01, 0)} value={mo.phase ?? 0} onChange={(v) => patch(L.id, { phase: v }, 'phase')} />
      <SliderRow c={R('am', 'Intensidade desta camada', 0, 2, 0.05, 1)} value={mo.amount ?? 1} onChange={(v) => patch(L.id, { amount: v }, 'amount')} />
      {pos.length > 0 && (
        <>
          <SwitchRow c={posCtl} value={!!mo.pinPos} onChange={(v) => patch(L.id, { pinPos: v })} />
          {mo.pinPos && (
            <button className="btn sub mp-center" onClick={() => setParams(L.id, Object.fromEntries(pos.map((c) => [c.k, c.d])), 'mo-center')}>
              <Crosshair size={14} /> Centrar (repõe a posição original)
            </button>
          )}
        </>
      )}
      {spin && <SwitchRow c={spinCtl} value={!!mo.spin} onChange={(v) => patch(L.id, { spin: v })} />}
      {params.length > 0 && <div className="mp-chips-t">Parâmetros que animam</div>}
      <div className="mp-chips">
        {params.map((c) => (
          <button
            key={c.k}
            className="mp-chip"
            data-on={!pinned(c)}
            disabled={!!mo.pinPos && isPosKey(c.k)}
            title={pinned(c) ? 'Fixo: clica para voltar a animar' : 'Anima: clica para fixar'}
            onClick={() => patch(L.id, { pin: pinned(c) ? (mo.pin ?? []).filter((k) => k !== c.k) : [...(mo.pin ?? []), c.k] })}
          >
            {c.l}
          </button>
        ))}
      </div>
    </div>
  );
}

export function MotionPanel() {
  const scene = useStore((s) => s.scene);
  const sel = useStore((s) => s.selectedId);
  const select = useStore((s) => s.select);
  const patch = useStore((s) => s.patchMotion);
  const bulk = useStore((s) => s.motionBulk);
  const exporting = useStore((s) => s.exporting);
  const m = useUI((s) => s.motion);
  const setMotion = useUI((s) => s.setMotion);
  const { fmt, size } = useUI((s) => s.mexp);
  const setMexp = useUI((s) => s.setMexp);
  const [open, setOpen] = useState({ cam: true, glob: true, exp: true });
  const layers = useMemo(() => scene.layers.slice().reverse(), [scene.layers]);
  const on = layers.filter((l) => layerAnimates(l) && l.visible).length;
  const n = frameCount(m);
  const info = FORMATS.find((f) => f.id === fmt)!;
  const noVideo = (fmt === 'mp4' || fmt === 'webm') && !videoSupported();
  const sz = motionSize(scene, +size);
  const grainCtl: CheckControl = { t: 'check', k: 'g', l: 'Grão vivo (muda a cada frame)', g: '', d: true };
  const fmtCtl: SelectControl = { t: 'select', k: 'fmt', l: 'Formato', g: '', o: FORMATS.map((f) => [f.id, f.label]), d: 'mp4' };
  const sizeCtl: SelectControl = { t: 'select', k: 'size', l: 'Tamanho (lado maior)', g: '', o: SIZES, d: '1080' };
  const tg = (k: keyof typeof open) => setOpen((o) => ({ ...o, [k]: !o[k] }));

  if (!layers.length)
    return (
      <div className="empty-side">
        <p>Adiciona camadas para as pores a mexer.</p>
      </div>
    );

  return (
    <div className="mp">
      <Preview />
      <Section title={`Camadas que animam (${on}/${layers.length})`} open={open.cam} onToggle={() => tg('cam')}>
        <div className="mp-bulk">
          <button className="btn sub" onClick={() => bulk(() => true)}>Todas</button>
          <button className="btn sub" onClick={() => bulk((l) => l.id === sel)} disabled={!sel}>Só a selecionada</button>
          <button className="btn sub" onClick={() => bulk((l) => !layerAnimates(l))}>Inverter</button>
        </div>
        <div className="mp-list">
          {layers.map((l) => {
            const Icon = TYPE_ICONS[l.type];
            const animates = layerAnimates(l);
            return (
              <div key={l.id} className="mp-layer" data-sel={sel === l.id} data-off={!animates}>
                <div className="mp-row">
                  <button className="mp-sw" role="switch" aria-checked={animates} aria-label={`Animar ${l.name}`} data-on={animates} onClick={() => patch(l.id, { on: !animates })} />
                  <button className="mp-name" onClick={() => select(sel === l.id ? null : l.id)} title="Ajustar o movimento desta camada">
                    <Icon size={14} />
                    <span>{l.name}</span>
                    {!l.visible && <small>oculta</small>}
                  </button>
                </div>
                {sel === l.id && <LayerDetail L={l} />}
              </div>
            );
          })}
        </div>
      </Section>
      <Section title="Loop" open={open.glob} onToggle={() => tg('glob')}>
        <SliderRow c={R('duration', 'Duração do loop', 2, 12, 1, 6, 's')} value={m.duration} onChange={(v) => setMotion({ duration: v })} />
        <SliderRow c={R('amount', 'Intensidade', 0, 1, 0.01, 0.35)} value={m.amount} onChange={(v) => setMotion({ amount: v })} />
        <SliderRow c={R('cycles', 'Ciclos por loop', 1, 3, 1, 1)} value={m.cycles} onChange={(v) => setMotion({ cycles: v as 1 | 2 | 3 })} />
        <SliderRow c={R('fps', 'Frames por segundo', 24, 60, 6, 30)} value={m.fps} onChange={(v) => setMotion({ fps: [24, 30, 60].reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a)) })} />
        <SwitchRow c={grainCtl} value={m.liveGrain} onChange={(v) => setMotion({ liveGrain: v })} />
      </Section>
      <Section title="Exportar" open={open.exp} onToggle={() => tg('exp')}>
        <SelectRow c={fmtCtl} value={fmt} onChange={(v) => setMexp({ fmt: v as MotionFormat })} />
        <p className="mo-hint">{noVideo ? 'Este sistema não codifica vídeo. Usa GIF ou a sequência PNG.' : info.hint}</p>
        <SelectRow c={sizeCtl} value={size} onChange={(v) => setMexp({ size: v })} />
        <div className="mo-foot">
          <span className="tnum">
            {sz.w} × {sz.h} · {n} frames · {m.duration}s
          </span>
          <button className="btn solid" disabled={!!exporting || noVideo} onClick={() => exportMotion(m, fmt, +size)}>
            <Film size={15} /> Exportar
          </button>
        </div>
      </Section>
    </div>
  );
}
