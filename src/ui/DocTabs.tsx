import { Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MAX_DOCS, docLabel, useDocs } from '../state/docs';
import { useStore } from '../state/store';

/** Os projetos abertos, como separadores no topo do palco. */
export function DocTabs() {
  const docs = useDocs((s) => s.docs);
  const active = useDocs((s) => s.active);
  const { switchTo, close, create } = useDocs.getState();
  const activeName = useStore((s) => s.projectName);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);

  useEffect(() => {
    if (!menu) return;
    const off = () => setMenu(null);
    addEventListener('pointerdown', off);
    addEventListener('keydown', off);
    return () => {
      removeEventListener('pointerdown', off);
      removeEventListener('keydown', off);
    };
  }, [menu]);

  return (
    <div className="dtabs" role="tablist" aria-label="Projetos abertos" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      {docs.map((d) => {
        const on = d.id === active;
        const label = docLabel(d, activeName, on);
        return (
          <div
            key={d.id}
            className="dtab"
            role="tab"
            aria-selected={on}
            data-on={on}
            tabIndex={0}
            title={label}
            onClick={() => switchTo(d.id)}
            onAuxClick={(e) => e.button === 1 && close(d.id)}
            onContextMenu={(e) => {
              e.preventDefault();
              setMenu({ id: d.id, x: e.clientX, y: e.clientY });
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') switchTo(d.id);
            }}
          >
            <span>{label}</span>
            {(docs.length > 1 || d.scene.layers.length > 0 || on) && (
              <button
                className="dtab-x"
                aria-label={`Fechar ${label}`}
                title="Fechar (Ctrl+W)"
                onClick={(e) => {
                  e.stopPropagation();
                  close(d.id);
                }}
              >
                <X size={12} />
              </button>
            )}
          </div>
        );
      })}
      <button className="dtab-add" aria-label="Novo projeto" title="Novo projeto em branco (Ctrl+T)" disabled={docs.length >= MAX_DOCS} onClick={() => create()}>
        <Plus size={14} />
      </button>
      {menu && (
        <div className="dtab-menu menu" style={{ left: menu.x, top: menu.y }} onPointerDown={(e) => e.stopPropagation()}>
          <button className="menu-item" onClick={() => (useDocs.getState().duplicate(menu.id), setMenu(null))}>
            Duplicar
          </button>
          <button className="menu-item" onClick={() => (close(menu.id), setMenu(null))}>
            Fechar
          </button>
          <button className="menu-item" disabled={docs.length < 2} onClick={() => (useDocs.getState().closeOthers(menu.id), setMenu(null))}>
            Fechar os outros
          </button>
        </div>
      )}
    </div>
  );
}
