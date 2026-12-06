import { MotionConfig } from 'motion/react';
import { useEffect } from 'react';
import { exportPng, loadProjectText, openProject, saveProject, surprise } from '../lib/actions';
import { applyTheme, useStore } from '../state/store';
import { useUI } from '../state/ui';
import { Shortcuts, StatusBar, Toasts } from './Chrome';
import { Confirm } from './Confirm';
import { SkinSwitch } from './SkinSwitch';
import { addImageFile } from '../lib/imageImport';
import { WhatsNew } from './WhatsNew';
import { CommandPalette } from './CommandPalette';
import { Examples } from './Examples';
import { Formats } from './Formats';
import { Feedback } from './Feedback';
import { Settings } from './Settings';
import { Discover } from './Discover';
import { Greeting } from './Greeting';
import { Keepsake } from './Keepsake';
import { Checklist } from './Checklist';
import { detectSteps, useProgress } from '../state/progress';
import { startRecovery } from '../lib/recovery';
import { startFeedbackQueue } from '../lib/feedback';
import { startOpenWith } from '../lib/openWith';
import { startUpdater } from '../lib/updater';
import { Onboarding } from './Onboarding';
import { useOnboarding } from '../state/onboarding';
import { useDocs } from '../state/docs';
import { Inspector } from './Inspector';
import { LayersPanel } from './LayersPanel';
import { Stage } from './Stage';
import { Toolbar } from './Toolbar';

const isTyping = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  if (!el) return false;
  if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable) return true;
  if (el.tagName === 'INPUT') return !['range', 'checkbox', 'color', 'button'].includes((el as HTMLInputElement).type);
  return false;
};

function useGlobalKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = useStore.getState();
      const ui = useUI.getState();
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      const typing = isTyping(e.target);
      if (useOnboarding.getState().mode === 'welcome') return;

      if (e.key === 'Escape') {
        if (ui.helpOpen) ui.setHelpOpen(false);
        return;
      }
      if (mod && e.key === ',') {
        e.preventDefault();
        ui.openSettings();
        return;
      }
      if (mod && k === 'k') {
        e.preventDefault();
        ui.setPaletteOpen(!ui.paletteOpen);
        return;
      }
      if (ui.paletteOpen) return;
      if (mod) {
        if (typing && ['z', 'y', 'a', 'c', 'v', 'x'].includes(k)) return; // deixa o campo de texto tratar do seu próprio undo/copiar
        if (k === 'z') {
          e.preventDefault();
          e.shiftKey ? st.redo() : st.undo();
        } else if (k === 'y') {
          e.preventDefault();
          st.redo();
        } else if (k === 'e') {
          e.preventDefault();
          exportPng();
        } else if (k === 'c' && e.shiftKey) {
          e.preventDefault();
          exportPng({ clipboard: true });
        } else if (k === 's') {
          e.preventDefault();
          saveProject();
        } else if (k === 't' && !e.shiftKey) {
          e.preventDefault();
          useDocs.getState().create();
        } else if (k === 't' && e.shiftKey) {
          e.preventDefault();
          useDocs.getState().reopen();
        } else if (k === 'w') {
          e.preventDefault();
          useDocs.getState().close(useDocs.getState().active);
        } else if (e.key === 'Tab' || e.key === 'PageDown' || e.key === 'PageUp') {
          e.preventDefault();
          useDocs.getState().step(e.key === 'PageUp' || (e.key === 'Tab' && e.shiftKey) ? -1 : 1);
        } else if (k === 'o') {
          e.preventDefault();
          openProject();
        } else if (k === 'd' && st.selectedId) {
          e.preventDefault();
          st.duplicateLayer(st.selectedId);
        }
        return;
      }
      if (typing || e.altKey) return;

      const layers = st.scene.layers;
      const idx = layers.findIndex((l) => l.id === st.selectedId);
      switch (e.key) {
        case 'r':
        case 'R':
          surprise();
          break;
        case 'a':
        case 'A':
          e.preventDefault();
          ui.setAddOpen(true);
          break;
        case 'h':
        case 'H':
          if (st.selectedId) st.patchLayer(st.selectedId, { visible: !layers[idx].visible });
          break;
        case 'Delete':
        case 'Backspace':
          if (st.selectedId) st.removeLayer(st.selectedId);
          break;
        case ']':
          if (st.selectedId) st.moveLayer(st.selectedId, 1);
          break;
        case '[':
          if (st.selectedId) st.moveLayer(st.selectedId, -1);
          break;
        case 'ArrowUp':
          if (idx >= 0 && idx < layers.length - 1) {
            e.preventDefault();
            st.select(layers[idx + 1].id);
          }
          break;
        case 'ArrowDown':
          if (idx > 0) {
            e.preventDefault();
            st.select(layers[idx - 1].id);
          }
          break;
        case 'b':
        case 'B':
          if (!e.repeat) ui.setPeek('effects');
          break;
        case 'v':
        case 'V':
          if (!e.repeat) ui.setPeek('prev');
          break;
        case 'g':
        case 'G':
          ui.cycleGuides();
          break;
        case '0':
          ui.setFit();
          break;
        case '1':
          ui.zoomAt(1);
          break;
        case '+':
        case '=':
          ui.zoomAt(ui.zoom * 1.25);
          break;
        case '-':
        case '_':
          ui.zoomAt(ui.zoom / 1.25);
          break;
        case '?':
          ui.setHelpOpen(!ui.helpOpen);
          break;
        case 'F1':
          e.preventDefault();
          ui.setHelpOpen(true);
          break;
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (['b', 'v'].includes(e.key.toLowerCase())) useUI.getState().setPeek(null);
    };
    const clear = () => useUI.getState().setPeek(null);
    addEventListener('keydown', onKey);
    addEventListener('keyup', onUp);
    addEventListener('blur', clear);
    return () => {
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onUp);
      removeEventListener('blur', clear);
    };
  }, []);
}

/** Largar um ficheiro .halation (ou .trippy antigo) na janela abre o projeto. */
function useDropProject() {
  useEffect(() => {
    const over = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
    };
    const drop = async (e: DragEvent) => {
      const f = e.dataTransfer?.files?.[0];
      if (!f) return;
      e.preventDefault();
      if (f.type.startsWith('image/')) return addImageFile(f);
      if (!/\.(halation|trippy|json)$/i.test(f.name)) return useStore.getState().toast('info', 'Larga uma imagem ou um projeto (.halation).');
      loadProjectText(f.name, await f.text());
    };
    addEventListener('dragover', over);
    addEventListener('drop', drop);
    return () => {
      removeEventListener('dragover', over);
      removeEventListener('drop', drop);
    };
  }, []);
}

export function App() {
  const theme = useStore((s) => s.theme);
  useGlobalKeys();
  useDropProject();
  useEffect(() => applyTheme(theme), [theme]);
  useEffect(() => startUpdater(), []);
  useEffect(() => {
    // onboarding: cada alteração à cena pode cumprir um passo; exportar também
    const un1 = useStore.subscribe((s, prev) => {
      const steps = detectSteps(prev.scene, s.scene);
      if (steps.length) useProgress.getState().mark(steps);
    });
    const un2 = useUI.subscribe((s, prev) => {
      if (s.exportDoneAt !== prev.exportDoneAt) useProgress.getState().mark(['export']);
    });
    return () => (un1(), un2());
  }, []);
  useEffect(() => {
    startRecovery();
    startFeedbackQueue();
    startOpenWith();
  }, []);
  useEffect(() => {
    // menu de contexto do browser/webview só em campos de texto — numa app nativa não faz sentido noutros sítios
    const h = (e: MouseEvent) => {
      if (!isTyping(e.target)) e.preventDefault();
    };
    addEventListener('contextmenu', h);
    return () => removeEventListener('contextmenu', h);
  }, []);
  return (
    <MotionConfig reducedMotion="user">
      <div className="app">
        <Toolbar />
        <LayersPanel />
        <Stage />
        <Inspector />
        <StatusBar />
        <Toasts />
        <Confirm />
        {__PROTO__ && <SkinSwitch />}
        <Settings />
        <Examples />
        <Formats />
        <Feedback />
        <Greeting />
        <Keepsake />
        <Checklist />
        <Discover />
        <WhatsNew />
        <CommandPalette />
        <Shortcuts />
        <Onboarding />
      </div>
    </MotionConfig>
  );
}
