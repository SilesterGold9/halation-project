import { History as HistoryIcon } from 'lucide-react';
import { useMemo } from 'react';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';
import { Tile } from './Gallery';
import { Popover } from './Popover';

const SHOW = 20;

/** Histórico visual: miniaturas dos últimos estados; clicar salta para esse ponto (e dá para voltar com Refazer). */
export function HistoryMenu() {
  const open = useUI((s) => s.historyOpen);
  const setOpen = useUI((s) => s.setHistoryOpen);
  const past = useStore((s) => s.past);
  const scene = useStore((s) => s.scene);
  const future = useStore((s) => s.future);
  const jumpTo = useStore((s) => s.jumpTo);
  const items = useMemo(() => {
    if (!open) return [];
    const all = [...past, scene, ...future];
    const cur = past.length;
    const from = Math.max(0, Math.min(cur - Math.floor(SHOW / 2), all.length - SHOW));
    return all.slice(from, from + SHOW).map((sc, j) => ({ sc, index: from + j, cur: from + j === cur })).reverse();
  }, [open, past, scene, future]);
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      align="start"
      className="gal-pop hist-pop"
      trigger={
        <button className="btn icon" disabled={!past.length && !future.length} onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Histórico" title="Histórico visual">
          <HistoryIcon size={16} />
        </button>
      }
    >
      <div className="pop-title">Histórico · mais recente primeiro</div>
      <div className="gal-grid">
        {items.map(({ sc, index, cur }) => (
          <Tile key={index} scene={sc} size={128} label={cur ? 'Agora' : undefined} sel={cur} onPick={() => { jumpTo(index); setOpen(false); }} />
        ))}
      </div>
    </Popover>
  );
}
