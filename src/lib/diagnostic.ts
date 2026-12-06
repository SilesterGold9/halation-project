import { LAYER_TYPES } from '../engine/registry';
import { emptyScene, newLayer } from '../engine/scene';
import { renderer } from '../render/client';
import { APP_VERSION } from './updater';

export interface DiagRow {
  id: string;
  name: string;
  ms512: number;
  ms1024: number;
}
export interface DiagResult {
  header: string[];
  rows: DiagRow[];
  totalMs: number;
}

export const gpuName = () => {
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl') || c.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return ext && gl ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'desconhecida';
  } catch {
    return 'desconhecida';
  }
};

/** Mede cada tipo de camada sozinho (via o worker real do motor), a 512 e 1024 px. Devolve também o ambiente. */
export async function runDiagnostic(onProgress: (p: number, label: string) => void, aborted: () => boolean): Promise<DiagResult> {
  const t0 = performance.now();
  const types = LAYER_TYPES.filter((t) => t.id !== 'image');
  const rows: DiagRow[] = [];
  const time = async (type: (typeof types)[number], size: number) => {
    const layers = [...(type.post ? [newLayer('gradient')] : []), newLayer(type.id)];
    const sc = { ...emptyScene(), w: size, h: size, transparent: false, dither: false, layers };
    await renderer.bitmap(sc, size, size).promise.then((b) => b.close()); // aquecimento
    const t: number[] = [];
    for (let i = 0; i < 3; i++) {
      const s = performance.now();
      const bm = await renderer.bitmap(sc, size, size).promise;
      t.push(performance.now() - s);
      bm.close();
    }
    return Math.round(t.sort((a, b) => a - b)[1]);
  };
  for (let i = 0; i < types.length; i++) {
    if (aborted()) break;
    const T = types[i];
    onProgress(i / types.length, T.name);
    rows.push({ id: T.id, name: T.name, ms512: await time(T, 512), ms1024: await time(T, 1024) });
  }
  onProgress(1, 'Concluído');
  return {
    header: [
      `Halation ${APP_VERSION}`,
      `Motor: ${renderer.mode === 'worker' ? 'Web Worker' : 'thread principal (sem worker)'}`,
      `Núcleos: ${navigator.hardwareConcurrency ?? '?'} · Memória: ${(navigator as any).deviceMemory ?? '?'} GB`,
      `GPU: ${gpuName()}`,
      `Ecrã: ${screen.width}×${screen.height} @${devicePixelRatio}x`,
    ],
    rows,
    totalMs: Math.round(performance.now() - t0),
  };
}

export const diagToText = (r: DiagResult) =>
  [...r.header, '', 'camada · 512 px · 1024 px (ms)', ...r.rows.map((x) => `${x.id} · ${x.ms512} · ${x.ms1024}`), '', `Total ${(r.totalMs / 1000).toFixed(1)} s`].join('\n');
