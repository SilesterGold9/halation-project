import type { BlendMode, Layer as PsdLayer } from 'ag-psd';
import { TYPES } from '../engine/registry';
import type { Scene } from '../engine/types';
import { renderer, type Job } from '../render/client';

/** Modos de mistura do canvas → nomes do Photoshop. */
export const PSD_BLEND: Record<string, BlendMode> = {
  'source-over': 'normal',
  multiply: 'multiply',
  screen: 'screen',
  overlay: 'overlay',
  'soft-light': 'soft light',
  'hard-light': 'hard light',
  difference: 'difference',
  exclusion: 'exclusion',
  lighter: 'linear dodge',
  'color-dodge': 'color dodge',
  hue: 'hue',
  color: 'color',
  luminosity: 'luminosity',
};

/** Memória prevista: cada camada em RGBA + o ficheiro a ser montado (≈ outra vez o mesmo). */
export const psdBytes = (n: number, w: number, h: number) => (n + 2) * w * h * 4 * 2;

/** Maior tamanho (mesma proporção) que cabe no orçamento de RAM, arredondado a 16. */
export function psdFit(n: number, w: number, h: number, budgetMB: number) {
  const k = Math.sqrt((budgetMB * 1048576) / psdBytes(n, w, h));
  if (k >= 1) return { w, h, scaled: false };
  return { w: Math.max(64, Math.floor((w * k) / 16) * 16), h: Math.max(64, Math.floor((h * k) / 16) * 16), scaled: true };
}

async function toImageData(bm: ImageBitmap, w: number, h: number): Promise<ImageData> {
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const x = (c as any).getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  x.drawImage(bm, 0, 0);
  bm.close();
  const d = x.getImageData(0, 0, w, h);
  (c as any).width = 0; // liberta a memória do canvas
  return d;
}

export interface PsdProgress {
  (label: string, progress: number): void;
}

/**
 * Monta o PSD: Fundo (cor), uma camada por gerador visível (nome, opacidade e mistura como no Halation)
 * grão, bloom, halation e vinheta como camadas próprias e, se sobrarem efeitos que não têm equivalente (aberração, grade…), uma camada "Referência" com o resultado final.
 * O compósito do PSD é sempre o resultado final, por isso as miniaturas e o Photoshop mostram a imagem certa.
 */
export async function buildPsd(scene: Scene, w: number, h: number, onJob: (j: Job<any>) => void, progress: PsdProgress, refVisible = false): Promise<{ blob: Blob; layers: number; hasFx: boolean }> {
  // geradores, grão, bloom, halation e vinheta viram camadas próprias; os restantes efeitos (aberração, grade…) só existem na Referência
  const postMode = (l: Scene['layers'][number]) => (TYPES[l.type].layerize ? TYPES[l.type].layerMode?.(l) ?? null : null);
  const items = scene.layers.filter((l) => l.visible && (!TYPES[l.type].post || l.type === 'grain' || postMode(l)));
  const hasFx = scene.layers.some((l) => l.visible && TYPES[l.type].post && l.type !== 'grain' && !postMode(l));
  const steps = items.length + 1;
  const children: PsdLayer[] = [];

  if (!scene.transparent) {
    const c = new Uint8ClampedArray(w * h * 4);
    const m = /^#?([0-9a-f]{6})$/i.exec(scene.bg);
    const n = m ? parseInt(m[1], 16) : 0;
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    for (let i = 0; i < c.length; i += 4) (c[i] = r), (c[i + 1] = g), (c[i + 2] = b), (c[i + 3] = 255);
    children.push({ name: 'Fundo', imageData: { width: w, height: h, data: c } as ImageData });
  }

  for (let i = 0; i < items.length; i++) {
    const L = items[i];
    progress(`Camada ${i + 1}/${items.length} · ${L.name}`, i / steps);
    if (L.type === 'grain') {
      // o grão é um efeito sobre tudo; como camada fica cinzento 50% com ruído em Overlay, que é como se usa no Photoshop
      const g = { ...JSON.parse(JSON.stringify(L)), visible: true, opacity: 1, blend: 'source-over', blur: 0 };
      g.p.mono = true;
      g.p.dither = 0;
      const job = renderer.bitmap({ ...scene, transparent: false, bg: '#808080', dither: false, layers: [g] }, w, h);
      onJob(job);
      const imageData = await toImageData(await job.promise, w, h);
      children.push({ name: L.name, opacity: L.opacity, blendMode: 'overlay', imageData });
      continue;
    }
    if (TYPES[L.type].post) {
      // efeito como camada: preto/transparente onde não faz nada, em Screen/Add (glow) ou Normal (vinheta)
      const sc2: Scene = { ...scene, layers: scene.layers.map((x) => (x.id === L.id ? { ...x, opacity: 1 } : x)) };
      const job = renderer.bitmap(sc2, w, h, { only: L.id });
      onJob(job);
      const imageData = await toImageData(await job.promise, w, h);
      children.push({ name: L.name, opacity: L.opacity, blendMode: PSD_BLEND[postMode(L)!] ?? 'normal', imageData });
      continue;
    }
    // opacidade a 1 no pixel: vai como propriedade da camada do PSD, para a poderes mexer no Photoshop
    const sc: Scene = { ...scene, transparent: true, layers: scene.layers.map((x) => (x.id === L.id ? { ...x, opacity: 1 } : x)) };
    const job = renderer.bitmap(sc, w, h, { only: L.id });
    onJob(job);
    const imageData = await toImageData(await job.promise, w, h);
    children.push({ name: L.name, opacity: L.opacity, blendMode: PSD_BLEND[L.blend] ?? 'normal', imageData });
  }

  progress('Resultado final', items.length / steps);
  const full = renderer.bitmap(scene, w, h);
  onJob(full);
  const composite = await toImageData(await full.promise, w, h);
  if (hasFx) children.push({ name: 'Referência (com efeitos)', hidden: !refVisible, imageData: composite });

  progress('A montar o ficheiro', 0.95);
  await new Promise((r) => setTimeout(r, 30)); // deixa a interface respirar antes do trabalho pesado
  const { writePsd } = await import('ag-psd'); // só se carrega quando se exporta PSD
  const buf = writePsd({ width: w, height: h, imageData: composite, children }, { generateThumbnail: false, trimImageData: false });
  return { blob: new Blob([buf], { type: 'image/vnd.adobe.photoshop' }), layers: children.length, hasFx };
}
