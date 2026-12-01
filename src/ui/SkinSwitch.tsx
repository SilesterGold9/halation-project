import { useEffect, useState } from 'react';

type Skin = 'current' | 'cash';
const KEY = 'halation-skin';

export function readSkin(): Skin {
  try {
    const q = new URLSearchParams(location.search).get('skin');
    if (q === 'cash' || q === 'current') return q;
    return localStorage.getItem(KEY) === 'current' ? 'current' : 'cash';
  } catch {
    return 'cash';
  }
}
export function applySkin(s: Skin) {
  document.documentElement.dataset.skin = s;
}

/** Só no protótipo: alterna entre o visual atual e a direção CashApp, sobre a mesma app. */
export function SkinSwitch() {
  const [skin, setSkin] = useState<Skin>(readSkin);
  useEffect(() => {
    applySkin(skin);
    try {
      localStorage.setItem(KEY, skin);
    } catch {
      /* ignora */
    }
  }, [skin]);
  return (
    <div className="skin-switch" role="group" aria-label="Visual">
      <button aria-pressed={skin === 'current'} onClick={() => setSkin('current')}>Atual</button>
      <button aria-pressed={skin === 'cash'} onClick={() => setSkin('cash')}>CashApp</button>
    </div>
  );
}
