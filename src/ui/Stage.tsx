import logo from '../assets/logo.png';
import { Compass, Dices, LayoutGrid, Plus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { surprise } from '../lib/actions';
import { TYPES } from '../engine/registry';
import { DocTabs } from './DocTabs';
import { Guides } from './Guides';
import { Handles, HandlesToggle } from './Handles';
import { Aborted, renderer } from '../render/client';
import { useOnboarding } from '../state/onboarding';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';
import { useSettings } from '../state/settings';

const PAD = 64;

export function Stage() {
  const realScene = useStore((s) => s.scene);
  const prevScene = useStore((s) => s.past.at(-1));
  const peek = useUI((s) => s.peek);
  const guides = useUI((s) => s.guides);
  const preview = useUI((s) => s.preview);
  const scene = useMemo(() => {
    if (preview)
      return { ...realScene, layers: realScene.layers.map((l) => (l.id === preview.id ? { ...l, ...(preview.blend ? { blend: preview.blend } : {}), p: { ...l.p, ...preview.p } } : l)) };
    if (peek === 'effects') return { ...realScene, layers: realScene.layers.map((l) => (TYPES[l.type].post ? { ...l, visible: false } : l)) };
    if (peek === 'prev' && prevScene) return { ...prevScene, w: realScene.w, h: realScene.h };
    return realScene;
  }, [realScene, prevScene, peek, preview]);
  const toast = useStore((s) => s.toast);
  const { zoom, fit, pan } = useUI();
  const boxRef = useRef<HTMLDivElement>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [dragging, setDragging] = useState(false);
  const [first, setFirst] = useState(true);
  const token = useRef(0);
  const errored = useRef(false);
  const empty = scene.layers.length === 0;

  /* ---- tamanho do palco ---- */
  useEffect(() => {
    const el = boxRef.current!;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setBox({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const fitZoom = useMemo(() => {
    if (!box.w) return 1;
    return Math.max(0.05, Math.min((box.w - PAD) / scene.w, (box.h - PAD) / scene.h, 8));
  }, [box, scene.w, scene.h]);

  useEffect(() => {
    if (fit && Math.abs(useUI.getState().zoom - fitZoom) > 1e-4) useUI.getState().setZoom(fitZoom, true);
  }, [fit, fitZoom]);
  const z = fit ? fitZoom : zoom;

  /* ---- resolução do preview: acompanha o zoom (nítido ao ampliar) mas nunca passa de 1600 px ---- */
  const previewDither = useSettings((s) => s.previewDither);
  const dpr = typeof devicePixelRatio === 'number' ? devicePixelRatio : 1;
  const long = Math.max(scene.w, scene.h);
  // parado há um instante e ampliado: afina até 3200 px, para o grão e os detalhes serem os de verdade
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    setSettled(false);
    const t = setTimeout(() => setSettled(true), 700);
    return () => clearTimeout(t);
  }, [scene, z, box]);
  const want = Math.min(settled ? 3200 : 1600, Math.max(480, Math.ceil((long * z * dpr) / 200) * 200));
  const k = Math.min(1, want / long);
  // durante edições rápidas (arrastar um slider) renderiza a meia resolução e afina logo a seguir
  const [tick, setTick] = useState(0);
  const draftRef = useRef(false);
  const lastChange = useRef(0);
  const lastScene = useRef(scene);
  if (lastScene.current !== scene) {
    const now = performance.now();
    draftRef.current = now - lastChange.current < 300;
    lastChange.current = now;
    lastScene.current = scene;
  }
  const draft = draftRef.current;
  const kk = draft ? k * 0.5 : k;
  const pw = Math.max(1, Math.round(scene.w * kk));
  const ph = Math.max(1, Math.round(scene.h * kk));

  useEffect(() => {
    if (empty) {
      useUI.getState().setBusy(false);
      return;
    }
    const my = ++token.current;
    const t0 = performance.now();
    const busyTimer = setTimeout(() => token.current === my && useUI.getState().setBusy(true), 120);
    const refine = draft ? setTimeout(() => { draftRef.current = false; setTick((n) => n + 1); }, 220) : 0;
    const job = renderer.bitmap(scene, pw, ph, { cache: true, skipDither: !previewDither });
    job.promise
      .then((bm) => {
        if (token.current !== my) return bm.close();
        const c = cvRef.current;
        if (c) {
          c.width = bm.width;
          c.height = bm.height;
          c.getContext('2d')!.drawImage(bm, 0, 0);
        }
        bm.close();
        errored.current = false;
        setFirst(false);
        useUI.getState().setMs(Math.round(performance.now() - t0));
        useUI.getState().setBusy(false);
      })
      .catch((e) => {
        if (e instanceof Aborted || token.current !== my) return;
        useUI.getState().setBusy(false);
        if (!errored.current) {
          errored.current = true;
          toast('error', 'O preview falhou. Ajusta um parâmetro e tenta outra vez.');
        }
      })
      .finally(() => clearTimeout(busyTimer));
    return () => {
      clearTimeout(busyTimer);
      clearTimeout(refine);
      job.cancel();
    };
  }, [scene, pw, ph, empty, toast, tick, previewDither]);

  /* ---- zoom com a roda (para o cursor) e pinch ---- */
  useEffect(() => {
    const el = boxRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const px = e.clientX - r.left - r.width / 2;
      const py = e.clientY - r.top - r.height / 2;
      const ui = useUI.getState();
      const cur = ui.fit ? fitZoomRef.current : ui.zoom;
      if (ui.fit) ui.setZoom(cur, false);
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016));
      useUI.getState().zoomAt(cur * factor, px, py);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);
  const fitZoomRef = useRef(fitZoom);
  fitZoomRef.current = fitZoom;

  /* ---- pan ao arrastar ---- */
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.button !== 1) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
    setDragging(true);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    useUI.getState().setPan({ x: d.px + e.clientX - d.x, y: d.py + e.clientY - d.y });
  };
  const onUp = () => {
    drag.current = null;
    setDragging(false);
  };

  const dw = scene.w * z;
  const dh = scene.h * z;

  return (
    <main
      className="stage"
      ref={boxRef}
      data-dragging={dragging}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onDoubleClick={() => useUI.getState().setFit()}
      aria-label="Pré-visualização"
    >
      <DocTabs />
      <BusyLine />
      <motion.div
        className="frame"
        data-checker={scene.transparent}
        style={{ width: dw, height: dh, left: box.w / 2 - dw / 2 + pan.x, top: box.h / 2 - dh / 2 + pan.y }}
        animate={{ opacity: empty ? 0.35 : first ? 0 : 1, scale: first && !empty ? 0.985 : 1 }}
        transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
      >
        <canvas ref={cvRef} style={{ width: '100%', height: '100%' }} />
        {guides !== 'off' && <Guides mode={guides} w={scene.w} h={scene.h} />}
      </motion.div>
      <div className="hdls-pos" style={{ width: dw, height: dh, left: box.w / 2 - dw / 2 + pan.x, top: box.h / 2 - dh / 2 + pan.y }}>
        <Handles z={z} w={scene.w} h={scene.h} />
      </div>
      <HandlesToggle />
      {peek && (
        <div className="peek-badge" role="status">
          {peek === 'effects' ? 'Sem efeitos' : prevScene ? 'Antes da última alteração' : 'Sem alterações anteriores'}
        </div>
      )}

      <AnimatePresence>
        {empty && (
          <motion.div
            className="empty"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            <img className="empty-mark" src={logo} alt="" aria-hidden />
            <h2>Uma tela em branco</h2>
            <p>Começa com uma composição aleatória, ou monta a tua camada a camada.</p>
            <div className="empty-acts">
              <button className="btn solid" onClick={surprise}>
                <Dices size={16} /> Surpreende-me
              </button>
              <button className="btn sub" onClick={() => useUI.getState().openStart('looks')}>
                <LayoutGrid size={16} /> Começar de um look
              </button>
              <button className="btn sub" onClick={() => useUI.getState().setAddOpen(true)}>
                <Plus size={16} /> Adicionar camada
              </button>
              <button className="btn ghost" onClick={() => useOnboarding.getState().openWelcome()}>
                <Compass size={16} /> Como funciona
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}

/** Linha fina de progresso no topo do palco; só aparece se o render demorar (sem flicker em renders rápidos). */
function BusyLine() {
  const busy = useUI((s) => s.busy);
  return (
    <AnimatePresence>
      {busy && (
        <motion.div className="busy-line" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} aria-hidden>
          <i />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
