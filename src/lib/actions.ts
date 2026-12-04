import { TYPES } from '../engine/registry';
import { newLayer, normalizeScene } from '../engine/scene';
import type { Scene } from '../engine/types';
import { buildPsd, psdFit } from './psd';
import { cancelMotion } from './motion-export';
import { estimateRamMB, fitSize, fmtRam, ramBudgetMB } from '../engine/memory';
import { smartScene } from '../engine/shuffle';
import { tagSrgb as tagSrgbRaw } from './png';
import { useSettings } from '../state/settings';

const tagSrgb = (b: Blob) => (useSettings.getState().tagProfile ? tagSrgbRaw(b) : Promise.resolve(b));
import { Aborted, renderer, type Job } from '../render/client';
import { useDocs } from '../state/docs';
import { useStore } from '../state/store';
import { useExportPrefs, useUI } from '../state/ui';
import { copyPng, isTauri, openTextFile, revealInFolder, saveFile, saveFiles } from './platform';

let job: Job<Blob> | null = null;

/** Nome-base dos ficheiros: o nome da criação, se a pessoa lhe deu um. */
export const baseName = () => {
  const n = useStore.getState().projectName;
  const slug = (n ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase();
  return slug || 'halation';
};
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
const mb = (b: Blob) => (b.size / 1048576).toFixed(b.size > 10485760 ? 0 : 1);

function friendly(e: unknown) {
  const msg = String((e as any)?.message ?? e);
  if (/memory|alloc|size|large|grande|RangeError/i.test(msg))
    return 'Sem memória para este tamanho. Fecha outras janelas pesadas (browser, Photoshop) ou exporta mais pequeno, ex.: 4096 px. Podes sempre usar “Só a camada selecionada” em duas passagens.';
  return `Algo correu mal: ${msg}`;
}

/** Ação "Mostrar na pasta" para o toast (só existe na app instalada, onde há caminho real). */
const reveal = (path?: string) => (path && isTauri() ? { label: 'Mostrar na pasta', run: () => revealInFolder(path) } : undefined);

export function cancelExport() {
  job?.cancel();
  cancelMotion();
}

/** Exporta o PNG (cena inteira, ou só a camada selecionada) para ficheiro ou para a área de transferência. */
export async function exportPng(opts: { onlySelected?: boolean; clipboard?: boolean; layers?: boolean } = {}) {
  const st = useStore.getState();
  if (st.exporting) return;
  const { scene, selectedId, toast, setExporting } = st;
  if (!scene.layers.length) return toast('info', 'Adiciona uma camada antes de exportar.');
  if (opts.onlySelected && !selectedId) return toast('info', 'Seleciona uma camada primeiro.');
  const sc = useExportPrefs.getState().scale;
  let w = Math.max(64, Math.min(8192, Math.round(scene.w * sc))),
    h = Math.max(64, Math.min(8192, Math.round(scene.h * sc)));
  const need = estimateRamMB(scene, w, h), budget = ramBudgetMB();
  if (need > budget) {
    const fit = fitSize(scene, budget);
    const choice = await useUI.getState().askConfirm({
      title: 'Este tamanho é pesado',
      body: `${w} × ${h} precisa de cerca de ${fmtRam(need)} de RAM e este computador aguenta à vontade uns ${fmtRam(budget)}. Pode falhar a meio ou ficar muito lento.`,
      actions: [
        { id: 'fit', label: `Exportar a ${fit.w} × ${fit.h}`, primary: true },
        { id: 'full', label: 'Tentar mesmo assim' },
      ],
    });
    if (!choice) return;
    if (choice === 'fit') ({ w, h } = fit);
  }
  const label = `A renderizar ${w} × ${h}`;
  setExporting({ label, progress: null });
  try {
    if (opts.layers) {
      const list = scene.layers.filter((l) => l.visible && !TYPES[l.type].post);
      if (!list.length) return toast('info', 'Não há camadas geradoras visíveis para exportar.');
      const files: { name: string; blob: Blob }[] = [];
      for (let n = 0; n < list.length; n++) {
        const L = list[n];
        const lab = `Camada ${n + 1}/${list.length} · ${L.name}`;
        setExporting({ label: lab, progress: n / list.length });
        job = renderer.png({ ...scene, transparent: true }, w, h, { only: L.id });
        const b = await tagSrgb(await job.promise);
        files.push({ name: `${String(n + 1).padStart(2, '0')}-${L.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'camada'}.png`, blob: b });
      }
      const res = await saveFiles(files);
      if (res.status === 'saved') {
        toast('success', `${files.length} camadas guardadas em ${res.where}`, reveal(res.first));
        useUI.getState().markExported();
      }
      return;
    }
    job = renderer.png(scene, w, h, {
      only: opts.onlySelected ? selectedId : null,
      onProgress: (progress) => useStore.getState().setExporting({ label, progress }),
    });
    const blob = await tagSrgb(await job.promise);
    if (opts.clipboard) {
      await copyPng(blob);
      toast('success', 'Copiado. Cola no Photoshop com Ctrl+V.');
    } else {
      const res = await saveFile(blob, `${baseName()}-${stamp()}${opts.onlySelected ? '-camada' : ''}.png`, 'png', 'Imagem PNG');
      if (res.status === 'saved') toast('success', `Guardado ${res.name} · ${mb(blob)} MB`, reveal(res.path));
      else return;
    }
    useUI.getState().markExported();
  } catch (e) {
    if (e instanceof Aborted) toast('info', 'Exportação cancelada.');
    else toast('error', opts.clipboard ? `Não foi possível copiar: ${friendly(e)}` : friendly(e));
  } finally {
    job = null;
    setExporting(null);
  }
}

/** Exporta várias cenas (ex.: variações escolhidas) como PNGs numa pasta, à escala de exportação escolhida. */
export async function exportScenes(scenes: Scene[], base: string) {
  const st = useStore.getState();
  if (st.exporting || !scenes.length) return;
  const sc = useExportPrefs.getState().scale;
  const cur = st.scene;
  let w = Math.max(64, Math.min(8192, Math.round(cur.w * sc))),
    h = Math.max(64, Math.min(8192, Math.round(cur.h * sc)));
  const fit = fitSize({ ...cur, w, h }, ramBudgetMB());
  const shrunk = fit.w < w;
  if (shrunk) ({ w, h } = fit);
  try {
    const files: { name: string; blob: Blob }[] = [];
    for (let i = 0; i < scenes.length; i++) {
      st.setExporting({ label: `A renderizar ${i + 1}/${scenes.length}`, progress: i / scenes.length });
      job = renderer.png({ ...scenes[i], w: cur.w, h: cur.h, transparent: cur.transparent, dither: cur.dither }, w, h);
      files.push({ name: `${base}-${String(i + 1).padStart(2, '0')}.png`, blob: await tagSrgb(await job.promise) });
    }
    const res = await saveFiles(files);
    if (res.status === 'saved') {
      st.toast('success', `${files.length} imagens guardadas em ${res.where}${shrunk ? ` · reduzidas a ${w} × ${h} por falta de RAM` : ''}`, reveal(res.first));
      useUI.getState().markExported();
    }
  } catch (e) {
    if (e instanceof Aborted) st.toast('info', 'Exportação cancelada.');
    else st.toast('error', friendly(e));
  } finally {
    job = null;
    st.setExporting(null);
  }
}

/** Exporta a mesma cena em vários formatos de uma vez (cada um reenquadrado), PNGs numa pasta. */
export async function exportFormats(sizes: { name: string; w: number; h: number }[]) {
  const st = useStore.getState();
  if (st.exporting || !sizes.length) return;
  if (!st.scene.layers.length) return st.toast('info', 'Adiciona uma camada antes de exportar.');
  const cur = st.scene;
  const base = baseName();
  const slug = (n: string) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'formato';
  let shrunk = 0;
  try {
    const files: { name: string; blob: Blob }[] = [];
    for (let i = 0; i < sizes.length; i++) {
      const z = sizes[i];
      let w = Math.max(64, Math.min(8192, z.w)),
        h = Math.max(64, Math.min(8192, z.h));
      const fit = fitSize({ ...cur, w, h }, ramBudgetMB());
      if (fit.w < w) {
        ({ w, h } = fit);
        shrunk++;
      }
      st.setExporting({ label: `Formato ${i + 1}/${sizes.length} · ${z.name}`, progress: i / sizes.length });
      job = renderer.png({ ...cur, w: z.w, h: z.h }, w, h);
      files.push({ name: `${base}-${slug(z.name)}-${w}x${h}.png`, blob: await tagSrgb(await job.promise) });
    }
    const res = await saveFiles(files);
    if (res.status === 'saved') {
      st.toast('success', `${files.length} formatos guardados em ${res.where}${shrunk ? ` · ${shrunk} reduzido(s) por falta de RAM` : ''}`, reveal(res.first));
      useUI.getState().markExported();
    }
  } catch (e) {
    if (e instanceof Aborted) st.toast('info', 'Exportação cancelada.');
    else st.toast('error', friendly(e));
  } finally {
    job = null;
    st.setExporting(null);
  }
}

/** Overlay de grão: cinzento 50% com o grão da cena (ou um por defeito), para Overlay / Soft light no Photoshop. */
/** Exporta um PSD com uma camada por gerador (nome, opacidade e mistura preservados). */
export async function exportPsd() {
  const st = useStore.getState();
  if (st.exporting) return;
  const { scene, toast, setExporting } = st;
  const asLayer = (l: (typeof scene.layers)[number]) => !!(TYPES[l.type].layerize && TYPES[l.type].layerMode?.(l));
  const n = scene.layers.filter((l) => l.visible && (!TYPES[l.type].post || l.type === 'grain' || asLayer(l))).length;
  if (!scene.layers.some((l) => l.visible && !TYPES[l.type].post)) return toast('info', 'Adiciona pelo menos uma camada geradora visível para exportar em PSD.');
  const sc = useExportPrefs.getState().scale;
  const want = { w: Math.max(64, Math.min(8192, Math.round(scene.w * sc))), h: Math.max(64, Math.min(8192, Math.round(scene.h * sc))) };
  const fit = psdFit(n, want.w, want.h, ramBudgetMB());
  const { w, h } = fit;
  if (fit.scaled) toast('info', `O PSD precisa de muita memória: exportei a ${w} × ${h} em vez de ${want.w} × ${want.h}.`);
  const fx = scene.layers.filter((l) => l.visible && TYPES[l.type].post && l.type !== 'grain' && !asLayer(l)).map((l) => l.name).filter((n, i, a) => a.indexOf(n) === i);
  let refVisible = false;
  if (fx.length) {
    const choice = await useUI.getState().askConfirm({
      title: 'Onde ficam os efeitos?',
      body: `${fx.join(', ')} não existem como camadas no Photoshop, vão numa camada “Referência” por cima de tudo. Visível mostra os efeitos mas tapa o resto; escondida deixa as camadas livres.`,
      actions: [
        { id: 'visible', label: 'Referência visível', primary: true },
        { id: 'hidden', label: 'Escondida' },
      ],
    });
    if (!choice) return;
    refVisible = choice === 'visible';
  }
  setExporting({ label: 'A preparar o PSD', progress: 0 });
  try {
    const out = await buildPsd(scene, w, h, (j) => (job = j), (label, progress) => useStore.getState().setExporting({ label, progress }), refVisible);
    const res = await saveFile(out.blob, `${baseName()}-${stamp()}.psd`, 'psd', 'Photoshop');
    if (res.status !== 'saved') return;
    toast('success', `PSD guardado · ${out.layers} camadas · ${mb(out.blob)} MB${out.hasFx ? '. Os efeitos estão na camada “Referência”.' : ''}`, reveal(res.path));
    useUI.getState().markExported();
  } catch (e) {
    if (e instanceof Aborted) toast('info', 'Exportação cancelada.');
    else toast('error', friendly(e));
  } finally {
    job = null;
    setExporting(null);
  }
}

export async function exportGrainOverlay() {
  const st = useStore.getState();
  if (st.exporting) return;
  const { scene } = st;
  const sc = useExportPrefs.getState().scale;
  const w = Math.max(64, Math.min(8192, Math.round(scene.w * sc))),
    h = Math.max(64, Math.min(8192, Math.round(scene.h * sc)));
  const base = scene.layers.find((l) => l.type === 'grain') ?? newLayer('grain');
  const g = { ...JSON.parse(JSON.stringify(base)), visible: true, opacity: 1, blend: 'source-over', blur: 0 };
  g.p.mono = true;
  g.p.dither = 0;
  const only = { ...scene, w, h, transparent: false, bg: '#808080', dither: false, layers: [g] };
  st.setExporting({ label: 'A renderizar o grão', progress: null });
  try {
    job = renderer.png(only, w, h);
    const blob = await tagSrgb(await job.promise);
    const res = await saveFile(blob, `${baseName()}-grao-overlay-${stamp()}.png`, 'png', 'Imagem PNG');
    if (res.status === 'saved') {
      st.toast('success', 'Grão guardado. No Photoshop: camada por cima → modo Overlay ou Soft light.', reveal(res.path));
      useUI.getState().markExported();
    }
  } catch (e) {
    st.toast('error', friendly(e));
  } finally {
    job = null;
    st.setExporting(null);
  }
}

export async function saveProject() {
  const { scene, toast, setProjectName } = useStore.getState();
  const blob = new Blob([JSON.stringify(scene, null, 1)], { type: 'application/json' });
  try {
    const res = await saveFile(blob, `halation-${stamp()}.halation`, 'halation', 'Projeto Halation');
    if (res.status === 'saved') {
      setProjectName(res.name);
      toast('success', `Projeto guardado: ${res.name}`);
    }
  } catch (e) {
    toast('error', `Não foi possível guardar: ${String((e as any)?.message ?? e)}`);
  }
}

export function loadProjectText(name: string, text: string) {
  const { load, toast } = useStore.getState();
  try {
    const raw = JSON.parse(text);
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.layers)) throw new Error('formato inválido');
    // abre num separador novo, a não ser que o atual esteja vazio
    if (useStore.getState().scene.layers.length) useDocs.getState().create(normalizeScene(raw), name);
    else load(raw, name);
    toast('success', `Aberto: ${name}`);
  } catch {
    toast('error', 'Esse ficheiro não é um projeto Halation válido.');
  }
}

export async function openProject() {
  try {
    const f = await openTextFile(['halation', 'trippy'], 'Projeto Halation');
    if (f) loadProjectText(f.name, f.text);
  } catch (e) {
    useStore.getState().toast('error', `Não foi possível abrir: ${String((e as any)?.message ?? e)}`);
  }
}

let surpriseToken = 0;
/** "Surpreende-me": gera vários candidatos, mede cada um em miniatura e aplica um dos melhores. */
export async function surprise() {
  const my = ++surpriseToken;
  const st = useStore.getState();
  const N = 112;
  try {
    const sh = useUI.getState().shuffle;
    const scene = await smartScene(
      st.scene,
      async (s) => {
        const bm = await renderer.bitmap({ ...s, w: N, h: N, transparent: false }, N, N).promise;
        const c = document.createElement('canvas');
        c.width = N;
        c.height = N;
        const cx = c.getContext('2d', { willReadFrequently: true })!;
        cx.drawImage(bm, 0, 0);
        bm.close();
        return { data: cx.getImageData(0, 0, N, N).data, w: N, h: N };
      },
      { mode: sh.mode, locks: sh.locks },
    );
    if (my === surpriseToken) useStore.getState().randomize(scene);
  } catch {
    if (my === surpriseToken) useStore.getState().randomize();
  }
}
