import { renderer } from '../render/client';
import { useStore } from '../state/store';
import { gpuName } from './diagnostic';
import { FEEDBACK_ENDPOINT, FEEDBACK_WHATSAPP } from './feedback-config';
import { isTauri, openExternal } from './platform';
import { APP_VERSION } from './updater';

export type FeedbackKind = 'bug' | 'ideia' | 'elogio';
export const KIND_LABEL: Record<FeedbackKind, string> = { bug: 'Problema', ideia: 'Ideia', elogio: 'Elogio' };

export interface FeedbackItem {
  id: string;
  at: string;
  kind: FeedbackKind;
  message: string;
  contact: string;
  report: string;
  screenshot: string | null;
  scene: string | null;
}

export const hasEndpoint = () => !!FEEDBACK_ENDPOINT;
export const hasWhatsApp = () => !!FEEDBACK_WHATSAPP;
export const channel = () => (APP_VERSION.includes('-') ? 'beta' : 'estável');

/** Dados técnicos que ajudam a perceber o problema. Nada pessoal: nem nome, nem ficheiros, nem caminhos. */
const crashNote = () => {
  try {
    const j = JSON.parse(localStorage.getItem('halation-crashjob') || 'null');
    return j ? `Última sessão acabou mal a desenhar: ${j.w}×${j.h} · ${(j.layers ?? []).join(', ')}` : null;
  } catch {
    return null;
  }
};

export function buildReport(): string {
  const sc = useStore.getState().scene;
  const crash = crashNote();
  return [
    `Halation ${APP_VERSION} (${channel()})`,
    `Sistema: ${navigator.platform} · ${isTauri() ? 'app' : 'navegador'}`,
    `Motor: ${renderer.mode === 'worker' ? 'Web Worker' : 'thread principal'}`,
    `Núcleos: ${navigator.hardwareConcurrency ?? '?'} · Memória: ${(navigator as any).deviceMemory ?? '?'} GB`,
    `GPU: ${gpuName()}`,
    `Ecrã: ${screen.width}×${screen.height} @${devicePixelRatio}x`,
    `Cena: ${sc.w}×${sc.h} · ${sc.layers.length} camadas (${sc.layers.map((l) => l.type).join(', ')})`,
    ...(crash ? [crash] : []),
  ].join('\n');
}

/** Captura da cena atual em JPEG pequeno (até 960 px), em data URL. */
export async function captureScreenshot(): Promise<string | null> {
  try {
    const sc = useStore.getState().scene;
    const k = 960 / Math.max(sc.w, sc.h);
    const w = Math.max(64, Math.round(sc.w * Math.min(1, k)));
    const h = Math.max(64, Math.round(sc.h * Math.min(1, k)));
    const bm = await renderer.bitmap({ ...sc, transparent: false }, w, h).promise;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = sc.bg;
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bm, 0, 0);
    bm.close();
    return c.toDataURL('image/jpeg', 0.82);
  } catch {
    return null;
  }
}

export const sceneJson = () => JSON.stringify(useStore.getState().scene);

/* ---------- fila local: o que não foi enviado fica para depois ---------- */
const QKEY = 'halation-feedback-queue-v1';
const readQ = (): FeedbackItem[] => {
  try {
    const v = JSON.parse(localStorage.getItem(QKEY) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};
const writeQ = (q: FeedbackItem[]) => {
  try {
    localStorage.setItem(QKEY, JSON.stringify(q.slice(-5)));
  } catch {
    // quota cheia: tenta sem as partes pesadas
    try {
      localStorage.setItem(QKEY, JSON.stringify(q.slice(-5).map((x) => ({ ...x, screenshot: null, scene: null }))));
    } catch {
      /* sem armazenamento */
    }
  }
};
export const queued = () => readQ().length;

async function post(item: FeedbackItem) {
  if (!FEEDBACK_ENDPOINT) throw new Error('sem endpoint');
  // text/plain + no-cors: o Apps Script não responde a pré-pedidos CORS. Não dá para ler a resposta; um erro de rede rejeita.
  await fetch(FEEDBACK_ENDPOINT, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...item, version: APP_VERSION, channel: channel() }) });
}

/** Envia já; se falhar (sem rede, sem endpoint) guarda na fila. Devolve o que aconteceu. */
export async function submit(item: FeedbackItem): Promise<'sent' | 'queued'> {
  if (navigator.onLine !== false && FEEDBACK_ENDPOINT) {
    try {
      await post(item);
      return 'sent';
    } catch {
      /* cai para a fila */
    }
  }
  writeQ([...readQ(), item]);
  return 'queued';
}

/** Tenta enviar o que ficou na fila (ao abrir a app e quando a rede volta). */
export async function flushQueue() {
  if (!FEEDBACK_ENDPOINT || navigator.onLine === false) return;
  let q = readQ();
  for (const it of q.slice()) {
    try {
      await post(it);
      q = q.filter((x) => x.id !== it.id);
      writeQ(q);
    } catch {
      break;
    }
  }
}

export function startFeedbackQueue() {
  setTimeout(flushQueue, 4000);
  addEventListener('online', () => flushQueue());
}

/** Plano B: o texto completo, pronto a colar ou a enviar por WhatsApp. */
export const asText = (it: Pick<FeedbackItem, 'kind' | 'message' | 'contact' | 'report'>) => `[Halation · ${KIND_LABEL[it.kind]}]\n${it.message}\n${it.contact ? `\nContacto: ${it.contact}\n` : ''}\n${it.report}`;

export const openWhatsApp = (text: string) => openExternal(`https://wa.me/${FEEDBACK_WHATSAPP}?text=${encodeURIComponent(text)}`);
