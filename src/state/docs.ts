import { create } from 'zustand';
import { emptyScene, normalizeScene, uid } from '../engine/scene';
import type { Scene } from '../engine/types';
import { useStore } from './store';
import { useUI } from './ui';

/**
 * Vários projetos abertos ao mesmo tempo. O `useStore` continua a ser "o projeto ativo" (cena, camadas, histórico),
 * por isso nada do resto da app mudou: trocar de separador guarda o estado do ativo aqui e põe o outro no store.
 */
export interface Doc {
  id: string;
  /** número do "Sem nome N" */
  n: number;
  name: string | null;
  scene: Scene;
  selectedId: string | null;
  past: Scene[];
  future: Scene[];
}

const KEY = 'halation-docs-v1';
export const MAX_DOCS = 12;
const MAX_CLOSED = 6;

interface Docs {
  docs: Doc[];
  active: string;
  closed: Doc[];
  counter: number;
  /** abre um projeto novo num separador (em branco, ou com a cena dada) */
  create: (scene?: Scene, name?: string | null) => void;
  switchTo: (id: string) => void;
  close: (id: string) => void;
  closeOthers: (id: string) => void;
  duplicate: (id: string) => void;
  reopen: () => void;
  step: (dir: 1 | -1) => void;
}

const live = () => {
  const s = useStore.getState();
  return { scene: s.scene, selectedId: s.selectedId, past: s.past, future: s.future, name: s.projectName };
};

/** Nome a mostrar no separador. */
export const docLabel = (d: Doc, activeName: string | null, isActive: boolean) => (isActive ? activeName : d.name) || `Sem nome ${d.n}`;

function restore(): { docs: Doc[]; active: string; counter: number } {
  const s = useStore.getState();
  const mine = (id: string, n: number): Doc => ({ id, n, ...live(), name: s.projectName });
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (v && Array.isArray(v.items) && v.items.length) {
      const docs: Doc[] = [];
      for (const it of v.items) {
        if (typeof it.id !== 'string') continue;
        if (it.id === v.active) {
          docs.push({ ...mine(it.id, +it.n || docs.length + 1), name: typeof it.name === 'string' ? it.name : null });
        } else if (it.scene) {
          try {
            const scene = normalizeScene(it.scene);
            docs.push({ id: it.id, n: +it.n || docs.length + 1, name: typeof it.name === 'string' ? it.name : null, scene, selectedId: scene.layers.at(-1)?.id ?? null, past: [], future: [] });
          } catch {
            /* separador estragado: ignora */
          }
        }
      }
      if (docs.some((d) => d.id === v.active)) {
        const a = docs.find((d) => d.id === v.active)!;
        useStore.setState({ projectName: a.name });
        return { docs, active: v.active, counter: Math.max(+v.counter || 0, ...docs.map((d) => d.n)) };
      }
    }
  } catch {
    /* sem storage */
  }
  const id = uid();
  return { docs: [mine(id, 1)], active: id, counter: 1 };
}

const start = restore();

export const useDocs = create<Docs>((set, get) => {
  /** Guarda no separador ativo o que está agora no store. */
  const sync = () => set((d) => ({ docs: d.docs.map((x) => (x.id === d.active ? { ...x, ...live() } : x)) }));
  const apply = (d: Doc) => {
    useStore.setState({ scene: d.scene, selectedId: d.selectedId ?? d.scene.layers.at(-1)?.id ?? null, past: d.past, future: d.future, projectName: d.name, lastKey: null });
    useUI.getState().setFit();
    useStore.getState().flushSave();
  };
  const busy = () => {
    if (useStore.getState().exporting) {
      useStore.getState().toast('info', 'Espera que a exportação acabe para trocar de projeto.');
      return true;
    }
    return false;
  };
  const activate = (d: Doc) => {
    set({ active: d.id });
    apply(d);
  };

  return {
    docs: start.docs,
    active: start.active,
    closed: [],
    counter: start.counter,
    create: (scene, name = null) => {
      if (busy()) return;
      if (get().docs.length >= MAX_DOCS) return useStore.getState().toast('info', `Máximo de ${MAX_DOCS} projetos abertos.`);
      sync();
      const cur = useStore.getState().scene;
      const sc = scene ?? { ...emptyScene(), w: cur.w, h: cur.h, bg: cur.bg, transparent: cur.transparent, dither: cur.dither };
      const n = get().counter + 1;
      const doc: Doc = { id: uid(), n, name, scene: sc, selectedId: sc.layers.at(-1)?.id ?? null, past: [], future: [] };
      set((d) => ({ docs: [...d.docs, doc], counter: n }));
      activate(doc);
    },
    switchTo: (id) => {
      if (id === get().active || busy()) return;
      const t = get().docs.find((d) => d.id === id);
      if (!t) return;
      sync();
      activate(get().docs.find((d) => d.id === id)!);
    },
    close: (id) => {
      if (busy()) return;
      sync();
      const { docs, active } = get();
      const i = docs.findIndex((d) => d.id === id);
      if (i < 0) return;
      const gone = docs[i];
      const rest = docs.filter((d) => d.id !== id);
      set((d) => ({ closed: [gone, ...d.closed].slice(0, MAX_CLOSED) }));
      const toast = () =>
        useStore.getState().toast('info', `«${docLabel(gone, null, false)}» fechado.`, { label: 'Reabrir', run: () => get().reopen() });
      if (!rest.length) {
        // o último fecha-se para um projeto em branco: há sempre um aberto
        const doc: Doc = { id: uid(), n: get().counter + 1, name: null, scene: { ...emptyScene() }, selectedId: null, past: [], future: [] };
        set({ docs: [doc], counter: doc.n });
        activate(doc);
      } else {
        set({ docs: rest });
        if (id === active) activate(rest[Math.min(i, rest.length - 1)]);
      }
      toast();
    },
    closeOthers: (id) => {
      if (busy()) return;
      sync();
      const { docs } = get();
      const keep = docs.find((d) => d.id === id);
      if (!keep) return;
      set((d) => ({ closed: [...docs.filter((x) => x.id !== id), ...d.closed].slice(0, MAX_CLOSED), docs: [keep] }));
      if (get().active !== id) activate(keep);
    },
    duplicate: (id) => {
      if (busy()) return;
      sync();
      const src = get().docs.find((d) => d.id === id);
      if (!src) return;
      const copy: Scene = JSON.parse(JSON.stringify(src.scene));
      get().create(copy, src.name ? `${src.name} (cópia)` : null);
    },
    reopen: () => {
      const [d, ...rest] = get().closed;
      if (!d || busy()) return;
      if (get().docs.length >= MAX_DOCS) return useStore.getState().toast('info', `Máximo de ${MAX_DOCS} projetos abertos.`);
      sync();
      set({ closed: rest, docs: [...get().docs, d] });
      activate(d);
    },
    step: (dir) => {
      const { docs, active } = get();
      if (docs.length < 2) return;
      const i = docs.findIndex((d) => d.id === active);
      get().switchTo(docs[(i + dir + docs.length) % docs.length].id);
    },
  };
});

/* ---- persistência: o ativo já vai no autosave da cena; aqui a lista, os nomes e os outros separadores ---- */
let timer = 0;
const persist = () => {
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    const { docs, active, counter } = useDocs.getState();
    const name = useStore.getState().projectName;
    try {
      localStorage.setItem(KEY, JSON.stringify({ active, counter, items: docs.map((d) => (d.id === active ? { id: d.id, n: d.n, name } : { id: d.id, n: d.n, name: d.name, scene: d.scene })) }));
    } catch {
      /* quota (imagens grandes): o ativo continua guardado à parte */
    }
  }, 500);
};
useDocs.subscribe(persist);
useStore.subscribe((s, prev) => {
  if (s.projectName !== prev.projectName) persist();
});
addEventListener('pagehide', () => {
  // grava já o que estiver pendente
  const { docs, active, counter } = useDocs.getState();
  const name = useStore.getState().projectName;
  try {
    localStorage.setItem(KEY, JSON.stringify({ active, counter, items: docs.map((d) => (d.id === active ? { id: d.id, n: d.n, name } : { id: d.id, n: d.n, name: d.name, scene: d.scene })) }));
  } catch {
    /* ignora */
  }
});
