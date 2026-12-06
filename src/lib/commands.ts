import { useDiscover } from '../ui/Discover';
import { showGreeting } from '../ui/Greeting';
import { LOOKS } from '../engine/looks';
import { LAYER_TYPES } from '../engine/registry';
import { applyTheme, useStore } from '../state/store';
import { useLibrary } from '../state/library';
import { useUI } from '../state/ui';
import { exportGrainOverlay, exportPsd, exportPng, openProject, saveProject, surprise } from './actions';
import { importImage } from './imageImport';
import { MOD } from './platform';
import { allSizes } from './sizes';
import { useUpdater } from './updater';
import { useOnboarding } from '../state/onboarding';
import { useDocs } from '../state/docs';
export { score } from './fuzzy';

export interface Command {
  id: string;
  group: string;
  title: string;
  hint?: string;
  keys?: string;
  enabled?: boolean;
  run: () => void;
}

/** Lista de tudo o que a app faz, para a paleta Ctrl+K. Construída ao abrir, para refletir o estado atual. */
export function buildCommands(): Command[] {
  const st = useStore.getState();
  const ui = useUI.getState();
  const has = st.scene.layers.length > 0;
  const sel = st.selectedId;
  const cmds: Command[] = [
    { id: 'surprise', group: 'Ações', title: 'Surpreende-me', keys: 'R', run: surprise },
    { id: 'export', group: 'Ações', title: 'Exportar PNG', keys: `${MOD}+E`, enabled: has, run: () => exportPng() },
    { id: 'export-layers', group: 'Ações', title: 'Exportar camadas separadas', enabled: has, run: () => exportPng({ layers: true }) },
    { id: 'export-psd', group: 'Ações', title: 'Exportar PSD com camadas', enabled: has, run: exportPsd },
    { id: 'export-sel', group: 'Ações', title: 'Exportar só a camada selecionada', enabled: !!sel, run: () => exportPng({ onlySelected: true }) },
    { id: 'export-grain', group: 'Ações', title: 'Exportar overlay de grão', run: exportGrainOverlay },
    { id: 'copy', group: 'Ações', title: 'Copiar imagem', keys: `${MOD}+⇧+C`, enabled: has, run: () => exportPng({ clipboard: true }) },
    { id: 'save', group: 'Projeto', title: 'Guardar projeto', keys: `${MOD}+S`, run: saveProject },
    { id: 'open', group: 'Projeto', title: 'Abrir projeto', keys: `${MOD}+O`, run: openProject },
    { id: 'clear', group: 'Projeto', title: 'Limpar tudo', enabled: has, run: st.clear },
    { id: 'undo', group: 'Editar', title: 'Desfazer', keys: `${MOD}+Z`, enabled: st.past.length > 0, run: st.undo },
    { id: 'redo', group: 'Editar', title: 'Refazer', keys: `${MOD}+⇧+Z`, enabled: st.future.length > 0, run: st.redo },
    { id: 'history', group: 'Editar', title: 'Abrir histórico visual', run: () => setTimeout(() => ui.setHistoryOpen(true), 50) },
    { id: 'fit', group: 'Vista', title: 'Ajustar ao ecrã', keys: '0', run: ui.setFit },
    { id: 'zoom100', group: 'Vista', title: 'Zoom 100%', keys: '1', run: () => ui.zoomAt(1) },
    { id: 'guides', group: 'Vista', title: 'Guias de área segura (alternar)', keys: 'G', run: ui.cycleGuides },
    {
      id: 'theme',
      group: 'Vista',
      title: 'Alternar tema (sistema → escuro → claro)',
      run: () => {
        const next = st.theme === 'system' ? 'dark' : st.theme === 'dark' ? 'light' : 'system';
        st.setTheme(next);
        applyTheme(next);
      },
    },
    { id: 'motion', group: 'Ações', title: 'Movimento: exportar animação (MP4, GIF, WebM)', enabled: has, run: () => ui.openMotion() },
    { id: 'start', group: 'Ações', title: 'Começar: looks, exemplos e variações', run: () => ui.openStart('looks') },
    { id: 'doc-new', group: 'Projeto', title: 'Novo projeto em branco (separador)', keys: `${MOD}+T`, run: () => useDocs.getState().create() },
    { id: 'doc-dup', group: 'Projeto', title: 'Duplicar este projeto num separador', run: () => useDocs.getState().duplicate(useDocs.getState().active) },
    { id: 'doc-close', group: 'Projeto', title: 'Fechar este projeto', keys: `${MOD}+W`, run: () => useDocs.getState().close(useDocs.getState().active) },
    { id: 'doc-reopen', group: 'Projeto', title: 'Reabrir o último projeto fechado', keys: `${MOD}+⇧+T`, run: () => useDocs.getState().reopen() },
    { id: 'doc-next', group: 'Projeto', title: 'Projeto seguinte', keys: `${MOD}+Tab`, run: () => useDocs.getState().step(1) },
    { id: 'feedback', group: 'Ajuda', title: 'Enviar feedback ou reportar um problema…', run: () => ui.setFeedbackOpen(true) },
    { id: 'formats', group: 'Ações', title: 'Exportar em vários formatos…', run: () => ui.setFormatsOpen(true) },
    { id: 'examples', group: 'Ajuda', title: 'Ver exemplos e casos de uso', run: () => ui.openExamples() },
    { id: 'settings', group: 'Ajuda', title: 'Definições', keys: `${MOD}+,`, run: () => ui.openSettings() },
    { id: 'greeting', group: 'Ajuda', title: 'Ver o cartão de hoje', run: showGreeting },
    { id: 'perfil', group: 'Ajuda', title: 'Perfil', run: () => ui.openSettings('perfil') },
    { id: 'tour', group: 'Ajuda', title: 'Rever o guia de introdução', run: () => useOnboarding.getState().openWelcome() },
    { id: 'discover', group: 'Ajuda', title: 'Descobre: o que ainda não experimentaste', run: () => useDiscover.getState().setOpen(true) },
    { id: 'keys', group: 'Ajuda', title: 'Atalhos de teclado', keys: '?', run: () => ui.setHelpOpen(true) },
    { id: 'whatsnew', group: 'Ajuda', title: 'O que há de novo', run: () => useUpdater.getState().openChangelog() },
    { id: 'versions', group: 'Ajuda', title: 'Histórico de versões', run: () => ui.openSettings('novidades') },
    { id: 'update', group: 'Ajuda', title: 'Procurar atualizações', run: () => useUpdater.getState().check(true) },
  ];
  if (sel) {
    cmds.push(
      { id: 'dup', group: 'Camada', title: 'Duplicar camada', keys: `${MOD}+D`, run: () => st.duplicateLayer(sel) },
      { id: 'del', group: 'Camada', title: 'Apagar camada', keys: 'Del', run: () => st.removeLayer(sel) },
      { id: 'reroll', group: 'Camada', title: 'Nova seed (reroll)', run: () => st.rerollSeed(sel) },
      { id: 'rand-layer', group: 'Camada', title: 'Aleatorizar parâmetros da camada', run: () => st.randomizeLayer(sel) },
      { id: 'reset-layer', group: 'Camada', title: 'Repor camada', run: () => st.resetLayer(sel) },
    );
  }
  for (const T of LAYER_TYPES)
    cmds.push({ id: `add-${T.id}`, group: 'Adicionar camada', title: `Adicionar ${T.name}`, hint: T.blurb, run: () => (T.id === 'image' ? importImage() : st.addLayer(T.id)) });
  for (const l of LOOKS) cmds.push({ id: `look-${l.id}`, group: 'Looks', title: `Look: ${l.name}`, hint: l.blurb, run: () => applyScene(l.build()) });
  for (const l of useLibrary.getState().looks) cmds.push({ id: `mine-${l.id}`, group: 'Looks', title: `Meu look: ${l.name}`, run: () => applyScene(l.scene) });
  for (const z of allSizes()) cmds.push({ id: `size-${z.name}`, group: 'Tamanho', title: `Tamanho: ${z.name}`, hint: `${z.w} × ${z.h}`, run: () => st.setCanvas({ w: Math.min(8192, z.w), h: Math.min(8192, z.h) }) });
  return cmds;
}

function applyScene(s: import('../engine/types').Scene) {
  const cur = useStore.getState().scene;
  useStore.getState().randomize({ ...s, w: cur.w, h: cur.h, transparent: cur.transparent, dither: cur.dither });
}

