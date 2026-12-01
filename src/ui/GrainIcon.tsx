import type { LucideProps } from 'lucide-react';

/** Ícone próprio do Grão: quadrado arredondado com pontos de tamanhos diferentes, como película ampliada. */
export function GrainIcon({ size = 24, strokeWidth = 2, className }: LucideProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="8.5" cy="8.5" r="0.6" fill="currentColor" />
      <circle cx="14" cy="7.5" r="0.4" fill="currentColor" />
      <circle cx="16.5" cy="12" r="0.8" fill="currentColor" />
      <circle cx="11" cy="12.5" r="0.5" fill="currentColor" />
      <circle cx="7.5" cy="15.5" r="0.4" fill="currentColor" />
      <circle cx="13.5" cy="16.5" r="0.7" fill="currentColor" />
      <circle cx="17" cy="16.8" r="0.3" fill="currentColor" />
    </svg>
  );
}
