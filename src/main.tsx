import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { ErrorBoundary } from './ui/ErrorBoundary';
import './styles.css';
import { applyMotion, useSettings } from './state/settings';
import './skin-cash.css';
import { applySkin, readSkin } from './ui/SkinSwitch';

applySkin(readSkin());
applyMotion(useSettings.getState().motion);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
