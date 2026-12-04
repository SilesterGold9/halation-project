import { frameCount, frameScene, type Motion } from '../engine/motion';
import type { Scene } from '../engine/types';
import { Aborted, renderer, type Job } from '../render/client';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';
import { baseName } from './actions';
import { isTauri, revealInFolder, saveFile } from './platform';

export type MotionFormat = 'gif' | 'mp4' | 'webm' | 'png';
export const FORMATS: { id: MotionFormat; label: string; hint: string }[] = [
  { id: 'mp4', label: 'MP4', hint: 'O mais compatível: Instagram, WhatsApp, Premiere, CapCut.' },
  { id: 'webm', label: 'WebM', hint: 'Leve, para a web e OBS.' },
  { id: 'gif', label: 'GIF', hint: 'Funciona em todo o lado, mas só tem 256 cores: degradés ficam com bandas.' },
  { id: 'png', label: 'Sequência PNG', hint: 'Um PNG por frame num .zip, com transparência. Para After Effects e Premiere.' },
];

let cur: Job<any> | null = null;
let stop = false;
export const cancelMotion = () => {
  stop = true;
  cur?.cancel();
};

/** Tamanho do vídeo: o lado maior fica em `long`, mantendo a proporção da cena, sempre com medidas pares. */
export function motionSize(scene: Scene, long: number) {
  const k = long / Math.max(scene.w, scene.h);
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  return { w: even(scene.w * k), h: even(scene.h * k) };
}

export const videoSupported = () => typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';

async function codecFor(fmt: 'mp4' | 'webm', w: number, h: number, fps: number) {
  const list = fmt === 'mp4' ? ['avc1.64002A', 'avc1.4D402A', 'avc1.42E02A'] : ['vp09.00.40.08', 'vp09.00.10.08'];
  const bitrate = Math.round(Math.min(40e6, Math.max(2e6, w * h * fps * 0.12)));
  for (const codec of list) {
    try {
      const r = await VideoEncoder.isConfigSupported({ codec, width: w, height: h, bitrate, framerate: fps });
      if (r.supported) return { codec, bitrate };
    } catch {
      /* tenta o próximo */
    }
  }
  return null;
}

/** Corre `onFrame` para cada frame do loop, já renderizado. Devolve quando o loop acaba ou é cancelado. */
async function eachFrame(scene: Scene, m: Motion, w: number, h: number, png: boolean, onFrame: (i: number, n: number, img: ImageBitmap | Blob) => Promise<void>) {
  const n = frameCount(m);
  for (let i = 0; i < n; i++) {
    if (stop) throw new Aborted();
    const sc = frameScene(scene, i, n, m);
    cur = png ? renderer.png(sc, w, h) : renderer.bitmap(sc, w, h);
    const img = await cur.promise;
    cur = null;
    await onFrame(i, n, img);
  }
}

const done = (i: number, n: number, label: string) => useStore.getState().setExporting({ label, progress: (i + 1) / n });

export async function buildMotion(scene: Scene, m: Motion, fmt: MotionFormat, long: number): Promise<{ blob: Blob; ext: string; w: number; h: number; n: number }> {
  stop = false;
  const { w, h } = motionSize(scene, long);
  const n = frameCount(m);
  // vídeo e GIF não têm transparência: assentam sobre a cor de fundo
  const flat: Scene = fmt === 'png' ? scene : { ...scene, transparent: false };

  if (fmt === 'png') {
    const { Zip, ZipPassThrough } = await import('fflate');
    const parts: BlobPart[] = [];
    const zip = new Zip((err, chunk) => {
      if (!err) parts.push(chunk as unknown as BlobPart);
    });
    await eachFrame(flat, m, w, h, true, async (i, _n, img) => {
      const f = new ZipPassThrough(`${baseName()}_${String(i + 1).padStart(4, '0')}.png`);
      zip.add(f);
      f.push(new Uint8Array(await (img as Blob).arrayBuffer()), true);
      done(i, n, `Frame ${i + 1}/${n}`);
    });
    zip.end();
    return { blob: new Blob(parts, { type: 'application/zip' }), ext: 'zip', w, h, n };
  }

  if (fmt === 'gif') {
    const { GIFEncoder, quantize, applyPalette } = await import('gifenc');
    const gif = GIFEncoder();
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true })!;
    const delay = Math.round(1000 / m.fps);
    await eachFrame(flat, m, w, h, false, async (i, _n, img) => {
      x.drawImage(img as ImageBitmap, 0, 0);
      (img as ImageBitmap).close();
      const { data } = x.getImageData(0, 0, w, h);
      const palette = quantize(data, 256);
      gif.writeFrame(applyPalette(data, palette), w, h, { palette, delay, repeat: 0 });
      done(i, n, `Frame ${i + 1}/${n}`);
    });
    gif.finish();
    return { blob: new Blob([gif.bytes() as BlobPart], { type: 'image/gif' }), ext: 'gif', w, h, n };
  }

  if (!videoSupported()) throw new Error('Este sistema não sabe codificar vídeo. Usa GIF ou a sequência PNG.');
  const cfg = await codecFor(fmt, w, h, m.fps);
  if (!cfg) throw new Error(fmt === 'mp4' ? 'Este sistema não codifica MP4 (H.264). Experimenta WebM ou GIF.' : 'Este sistema não codifica WebM. Experimenta MP4 ou GIF.');
  // as bibliotecas de muxing só se carregam quando se exporta vídeo
  const { ArrayBufferTarget: Mp4Target, Muxer: Mp4Muxer } = await import('mp4-muxer');
  const { ArrayBufferTarget: WebmTarget, Muxer: WebmMuxer } = await import('webm-muxer');
  const target: any = fmt === 'mp4' ? new Mp4Target() : new WebmTarget();
  const muxer: any =
    fmt === 'mp4'
      ? new Mp4Muxer({ target, video: { codec: 'avc', width: w, height: h }, fastStart: 'in-memory' })
      : new WebmMuxer({ target, video: { codec: 'V_VP9', width: w, height: h, frameRate: m.fps } });
  let encErr: unknown = null;
  const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => (encErr = e) });
  enc.configure({ codec: cfg.codec, width: w, height: h, bitrate: cfg.bitrate, framerate: m.fps });
  await eachFrame(flat, m, w, h, false, async (i, _n, img) => {
    if (encErr) throw encErr;
    const vf = new VideoFrame(img as ImageBitmap, { timestamp: Math.round((i * 1e6) / m.fps), duration: Math.round(1e6 / m.fps) });
    enc.encode(vf, { keyFrame: i % (m.fps * 2) === 0 });
    vf.close();
    (img as ImageBitmap).close();
    // não deixa a fila do codificador crescer sem limite
    while (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 4));
    done(i, n, `Frame ${i + 1}/${n}`);
  });
  await enc.flush();
  enc.close();
  if (encErr) throw encErr;
  muxer.finalize();
  const buf = target.buffer;
  return { blob: new Blob([buf], { type: fmt === 'mp4' ? 'video/mp4' : 'video/webm' }), ext: fmt, w, h, n };
}

export async function exportMotion(m: Motion, fmt: MotionFormat, long: number) {
  const st = useStore.getState();
  if (st.exporting) return;
  const { scene, toast, setExporting } = st;
  if (!scene.layers.some((l) => l.visible && l.type !== 'grain')) return toast('info', 'Adiciona uma camada visível para animar.');
  setExporting({ label: 'A preparar a animação', progress: 0 });
  try {
    const out = await buildMotion(scene, m, fmt, long);
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const res = await saveFile(out.blob, `${baseName()}-${stamp}.${out.ext}`, out.ext, FORMATS.find((f) => f.id === fmt)!.label);
    if (res.status === 'saved') {
      toast('success', `Guardado ${res.name} · ${out.n} frames · ${(out.blob.size / 1048576).toFixed(1)} MB`, 'path' in res && res.path && isTauri() ? { label: 'Mostrar na pasta', run: () => revealInFolder(res.path!) } : undefined);
      useUI.getState().markExported();
    }
  } catch (e) {
    if (e instanceof Aborted) toast('info', 'Exportação cancelada.');
    else toast('error', `Não foi possível criar a animação: ${String((e as any)?.message ?? e)}`);
  } finally {
    cur = null;
    setExporting(null);
  }
}
