import { Lock, Unlock } from 'lucide-react';
import { resetShuffleMemory, type ShuffleMode } from '../engine/shuffle';
import { surprise } from '../lib/actions';
import { useUI } from '../state/ui';

const SH_MODES: { id: ShuffleMode; name: string; desc: string }[] = [
  { id: 'novo', name: 'Novo', desc: 'Foge ao que já viste: heróis e paletas não repetem' },
  { id: 'puro', name: 'Puro', desc: 'Sorteio livre, sem memória' },
  { id: 'perto', name: 'Perto', desc: 'Mantém paleta e herói, varia o resto' },
];
const SH_LOCKS = [
  { k: 'pal', name: 'Paleta' },
  { k: 'hero', name: 'Herói' },
  { k: 'bg', name: 'Fundo' },
] as const;

/** Modos e cadeados do Surpreende-me (vive dentro do «Começar»). */
export function ShufflePanel({ onDone }: { onDone?: () => void }) {
  const sh = useUI((s) => s.shuffle);
  const set = useUI((s) => s.setShuffle);
  return (
    <div className="sh-panel">
      <button className="btn solid" onClick={() => (onDone?.(), surprise())}>
        Surpreende-me <kbd>R</kbd>
      </button>
      <div className="pop-title">Modo</div>
      {SH_MODES.map((m) => (
        <button key={m.id} className="pop-item" data-on={sh.mode === m.id} onClick={() => set({ mode: m.id })}>
          <b>{m.name}</b>
          <span className="dim">{m.desc}</span>
        </button>
      ))}
      <div className="pop-title">Cadeados</div>
      <div className="size-grid">
        {SH_LOCKS.map((l) => (
          <button key={l.k} className="size-chip" data-on={sh.locks[l.k]} onClick={() => set({ locks: { [l.k]: !sh.locks[l.k] } })}>
            <b>
              {sh.locks[l.k] ? <Lock size={11} /> : <Unlock size={11} />} {l.name}
            </b>
          </button>
        ))}
      </div>
      <button className="pop-item" onClick={() => resetShuffleMemory()}>
        <span className="dim">Esquecer o histórico</span>
      </button>
    </div>
  );
}
