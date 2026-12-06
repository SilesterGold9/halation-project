import { useStore } from '../state/store';

const KEY = 'halation-session-v1';
const get = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
const put = (v: string) => {
  try {
    localStorage.setItem(KEY, v);
  } catch {
    /* ignora */
  }
};

/**
 * Deteta se a sessão anterior acabou mal (crash, corte de energia, processo morto): a flag fica "open" porque
 * ao fechar bem passa a "closed". O trabalho já está no autosave; aqui só avisamos e oferecemos recomeçar.
 */
export function startRecovery() {
  const crashed = get() === 'open';
  if (crashed) {
    // guarda o que estava a ser desenhado quando a sessão anterior acabou mal (vai no relatório de feedback)
    try {
      const j = localStorage.getItem('halation-lastjob');
      if (j) localStorage.setItem('halation-crashjob', j);
    } catch {
      /* ignora */
    }
  }
  put('open');
  const close = () => put('closed');
  addEventListener('pagehide', close);
  addEventListener('beforeunload', close);
  // nunca perder o último gesto: grava assim que a janela fica escondida
  addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && useStore.getState().flushSave());
  addEventListener('unhandledrejection', () => useStore.getState().flushSave());
  if (crashed) {
    const st = useStore.getState();
    const n = st.scene.layers.length;
    if (n > 0)
      setTimeout(
        () =>
          st.toast('info', `A última sessão não fechou como devia. Recuperei o teu trabalho (${n} ${n === 1 ? 'camada' : 'camadas'}).`, {
            label: 'Começar do zero',
            run: () => useStore.getState().clear(),
          }),
        900,
      );
  }
}
