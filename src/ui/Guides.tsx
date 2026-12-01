import type { Guides as Mode } from '../state/ui';

/** Guias por cima do canvas (não exportadas): área segura, recortes de redes sociais e regra dos terços. */
export function Guides({ mode, w, h }: { mode: Mode; w: number; h: number }) {
  const ratio = h / w;
  const stories = ratio > 1.7; // 9:16
  const square = Math.abs(ratio - 1) < 0.02;
  const portrait45 = Math.abs(ratio - 1.25) < 0.03;
  const line = { stroke: 'rgba(255,255,255,.9)', strokeWidth: 1.2, vectorEffect: 'non-scaling-stroke' as const, fill: 'none' };
  const shade = 'rgba(255,60,60,.22)';
  return (
    <svg className="guides" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden>
      {mode === 'thirds' ? (
        <>
          {[1, 2].map((i) => (
            <g key={i}>
              <line x1={(w * i) / 3} y1={0} x2={(w * i) / 3} y2={h} {...line} />
              <line x1={0} y1={(h * i) / 3} x2={w} y2={(h * i) / 3} {...line} />
            </g>
          ))}
          <circle cx={w / 2} cy={h / 2} r={Math.min(w, h) * 0.012} {...line} />
        </>
      ) : (
        <>
          {/* margem de segurança geral (5%) */}
          <rect x={w * 0.05} y={h * 0.05} width={w * 0.9} height={h * 0.9} {...line} strokeDasharray="6 5" />
          <line x1={w / 2 - w * 0.02} y1={h / 2} x2={w / 2 + w * 0.02} y2={h / 2} {...line} />
          <line x1={w / 2} y1={h / 2 - w * 0.02} x2={w / 2} y2={h / 2 + w * 0.02} {...line} />
          {stories && (
            <>
              {/* zonas cobertas pela interface dos Stories: topo ~13%, fundo ~18% */}
              <rect x={0} y={0} width={w} height={h * 0.13} fill={shade} />
              <rect x={0} y={h * 0.82} width={w} height={h * 0.18} fill={shade} />
            </>
          )}
          {square && <circle cx={w / 2} cy={h / 2} r={w / 2} {...line} strokeDasharray="2 6" />}
          {portrait45 && <rect x={0} y={h * 0.0625} width={w} height={w} {...line} strokeDasharray="2 6" />}
        </>
      )}
    </svg>
  );
}
